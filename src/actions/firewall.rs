use std::collections::HashMap;
use std::net::IpAddr;

use laravel::cache;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::storage::{self, NotFound};
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::config::firewall::Firewall;
use crate::models::BlockedIp;

pub const ACCESS_LOG: &str = "access.log";
pub const BLOCKLIST: &str = "blocked.caddy";

const OFFSET_KEY: &str = "firewall:log-offset";
const LAST_SCAN_KEY: &str = "firewall:last-scan";
const MAX_LOG_BYTES: u64 = 64 * 1024 * 1024;

/// What one pass over the access log found, kept for the admin dashboard.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct ScanReport {
    pub scanned_at: Option<Timestamp>,
    pub requests: usize,
    pub blocked: Vec<String>,
}

/// Reads the access log lines Caddy wrote since the last scan, blocks addresses that behave
/// like scanners or floods, and rewrites Caddy's blocklist.
pub async fn scan() -> laravel::Result<ScanReport> {
    let config = laravel::config();
    let firewall = config.section::<Firewall>();

    let entries = read_new_entries().await?;
    let offenders = find_offenders(&entries, firewall);

    let mut blocked = Vec::new();

    for offender in offenders {
        if is_exempt(offender.ip, firewall) || is_blocked(offender.ip).await? {
            continue;
        }

        let expires_at = laravel::now().plus(firewall.block_hours.hours());

        block(
            offender.ip,
            &offender.reason,
            offender.hits,
            offender.sample_path,
            Some(expires_at.into()),
        )
        .await?;

        blocked.push(offender.ip.to_string());
    }

    BlockedIp::query()
        .filter(BlockedIp::expires_at.is_past())
        .delete()
        .await?;

    write_blocklist().await?;

    let report = ScanReport {
        scanned_at: Some(laravel::now().into()),
        requests: entries.len(),
        blocked,
    };

    cache::put(LAST_SCAN_KEY, &report, 30.days()).await?;

    Ok(report)
}

pub async fn last_scan() -> laravel::Result<Option<ScanReport>> {
    cache::get(LAST_SCAN_KEY).await
}

/// Blocks an address, or renews the block of one that is already listed.
pub async fn block(
    ip: IpAddr,
    reason: &str,
    hits: i64,
    sample_path: Option<String>,
    expires_at: Option<Timestamp>,
) -> laravel::Result<BlockedIp> {
    if let Some(mut existing) = BlockedIp::first_where(BlockedIp::ip.eq(ip)).await? {
        update!(existing {
            reason,
            hits,
            sample_path,
            expires_at
        })
        .await?;

        return Ok(existing);
    }

    create!(BlockedIp {
        ip,
        reason,
        hits,
        sample_path,
        expires_at
    })
    .await
}

/// Writes every active block as a Caddyfile snippet. Caddy's container notices the change and reloads.
pub async fn write_blocklist() -> laravel::Result<()> {
    let ips: Vec<String> = BlockedIp::query()
        .filter(BlockedIp::expires_at.is_null() | BlockedIp::expires_at.is_future())
        .order_by(BlockedIp::id.asc())
        .get()
        .await?
        .into_iter()
        .map(|blocked| blocked.ip.to_string())
        .collect();

    let snippet = blocklist_snippet(&ips);

    let disk = storage::disk("firewall")?;

    if disk.exists(BLOCKLIST).await? && disk.get(BLOCKLIST).await?.as_ref() == snippet.as_bytes() {
        return Ok(());
    }

    disk.put(BLOCKLIST, snippet).await?;

    Ok(())
}

pub fn blocklist_snippet(ips: &[String]) -> String {
    let header = "# Written by the app's firewall from the blocked_ips table. Edits here are overwritten.\n";

    if ips.is_empty() {
        return header.to_owned();
    }

    format!(
        "{header}@firewall_blocked client_ip {}\nroute @firewall_blocked {{\n\trespond \"Forbidden\" 403\n}}\n",
        ips.join(" ")
    )
}

/// Paths only vulnerability scanners ask for, the same list Caddy answers with a `404` itself.
pub fn is_probe(uri: &str) -> bool {
    let path = uri.split(['?', '#']).next().unwrap_or_default().to_ascii_lowercase();

    const PREFIXES: [&str; 13] = [
        "/wp-",
        "/xmlrpc",
        "/.env",
        "/.git",
        "/.aws",
        "/.ssh",
        "/.svn",
        "/phpmyadmin",
        "/vendor/",
        "/cgi-bin/",
        "/server-status",
        "/actuator",
        "/boaform",
    ];
    const SUFFIXES: [&str; 5] = [".php", ".sql", ".sql.gz", ".bak", ".swp"];

    PREFIXES.iter().any(|prefix| path.starts_with(prefix))
        || SUFFIXES.iter().any(|suffix| path.ends_with(suffix))
        || path.contains(".php/")
}

#[derive(Debug, Deserialize)]
struct LogEntry {
    ts: f64,
    status: u16,
    request: LogRequest,
}

#[derive(Debug, Deserialize)]
struct LogRequest {
    client_ip: Option<String>,
    remote_ip: String,
    uri: String,
}

impl LogEntry {
    fn ip(&self) -> Option<IpAddr> {
        self.request
            .client_ip
            .as_deref()
            .unwrap_or(&self.request.remote_ip)
            .parse()
            .ok()
    }
}

struct Offender {
    ip: IpAddr,
    reason: String,
    hits: i64,
    sample_path: Option<String>,
}

#[derive(Default)]
struct Activity {
    probes: u32,
    not_found: u32,
    per_minute: HashMap<i64, u32>,
    sample_path: Option<String>,
}

async fn read_new_entries() -> laravel::Result<Vec<LogEntry>> {
    let contents = match storage::disk("caddy_logs")?
        .get_with_limit(ACCESS_LOG, MAX_LOG_BYTES)
        .await
    {
        Ok(contents) => contents,
        Err(error) if error.is::<NotFound>() => return Ok(Vec::new()),
        Err(error) => return Err(error),
    };

    let mut offset = cache::get::<usize>(OFFSET_KEY).await?.unwrap_or(0);

    // Caddy rolled the log over to a fresh file...
    if offset > contents.len() {
        offset = 0;
    }

    // A line Caddy is still writing has no newline yet; it's read on the next scan...
    let Some(end) = contents[offset..]
        .iter()
        .rposition(|byte| *byte == b'\n')
        .map(|last| offset + last + 1)
    else {
        return Ok(Vec::new());
    };

    cache::put(OFFSET_KEY, end, 365.days()).await?;

    Ok(contents[offset..end]
        .split(|byte| *byte == b'\n')
        .filter_map(|line| serde_json::from_slice(line).ok())
        .collect())
}

fn find_offenders(entries: &[LogEntry], firewall: &Firewall) -> Vec<Offender> {
    let mut activity: HashMap<IpAddr, Activity> = HashMap::new();

    for entry in entries {
        let Some(ip) = entry.ip() else { continue };
        let seen = activity.entry(ip).or_default();

        *seen.per_minute.entry((entry.ts / 60.0) as i64).or_default() += 1;

        if is_probe(&entry.request.uri) {
            seen.probes += 1;
            seen.sample_path.get_or_insert_with(|| truncate(&entry.request.uri));
        } else if entry.status == 404 {
            seen.not_found += 1;
        }
    }

    activity
        .into_iter()
        .filter_map(|(ip, seen)| {
            let busiest_minute = seen.per_minute.values().copied().max().unwrap_or(0);

            let (reason, hits) = if seen.probes >= firewall.max_probes {
                ("Probed scanner paths", seen.probes)
            } else if busiest_minute >= firewall.max_requests_per_minute {
                ("Too many requests in a minute", busiest_minute)
            } else if seen.not_found >= firewall.max_not_found {
                ("Too many missing pages", seen.not_found)
            } else {
                return None;
            };

            Some(Offender {
                ip,
                reason: reason.to_owned(),
                hits: hits.into(),
                sample_path: seen.sample_path,
            })
        })
        .collect()
}

/// Loopback and private addresses are Docker, the host, or the LAN: never blocked.
pub fn is_exempt(ip: IpAddr, firewall: &Firewall) -> bool {
    let local = match ip {
        IpAddr::V4(ip) => ip.is_loopback() || ip.is_private() || ip.is_link_local() || ip.is_unspecified(),
        IpAddr::V6(ip) => ip.is_loopback() || ip.is_unspecified() || ip.is_unique_local(),
    };

    local
        || firewall
            .allow
            .iter()
            .any(|allowed| allowed.trim().parse::<IpAddr>().is_ok_and(|allowed| allowed == ip))
}

async fn is_blocked(ip: IpAddr) -> laravel::Result<bool> {
    BlockedIp::query()
        .filter(BlockedIp::ip.eq(ip))
        .filter(BlockedIp::expires_at.is_null() | BlockedIp::expires_at.is_future())
        .exists()
        .await
}

fn truncate(uri: &str) -> String {
    uri.chars().take(500).collect()
}
