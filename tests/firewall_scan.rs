use std::net::IpAddr;

use app::actions::firewall;
use app::models::BlockedIp;
use laravel::storage;
use laravel::testing::prelude::*;

fn line(ip: &str, uri: &str, status: u16, ts: f64) -> String {
    json!({
        "level": "info",
        "ts": ts,
        "logger": "http.log.access",
        "msg": "handled request",
        "request": { "remote_ip": ip, "client_ip": ip, "method": "GET", "uri": uri },
        "status": status,
    })
    .to_string()
        + "\n"
}

async fn write_log(lines: &[String]) -> laravel::Result<()> {
    storage::disk("caddy_logs")?
        .put(firewall::ACCESS_LOG, lines.concat())
        .await?;

    Ok(())
}

async fn blocklist() -> laravel::Result<String> {
    let bytes = storage::disk("firewall")?.get(firewall::BLOCKLIST).await?;

    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

fn allow_own_address() -> Application {
    app::testing::configure()
        .with_env("FIREWALL_ALLOW", "203.0.113.50")
        .create()
}

#[laravel::test]
async fn scanners_are_blocked(_app: Application) -> laravel::Result<()> {
    let _logs = storage::fake("caddy_logs")?;
    let _firewall = storage::fake("firewall")?;

    write_log(&[
        line("203.0.113.9", "/wp-login.php", 404, 1_000.0),
        line("203.0.113.9", "/.env", 404, 1_001.0),
        line("203.0.113.9", "/.git/config", 404, 1_002.0),
        line("198.51.100.7", "/blog", 200, 1_003.0),
    ])
    .await?;

    let report = firewall::scan().await?;

    assert_eq!(report.requests, 4);
    assert_eq!(report.blocked, ["203.0.113.9"]);

    let blocked = BlockedIp::first_where(BlockedIp::ip.eq("203.0.113.9".parse::<IpAddr>()?))
        .await?
        .expect("the scanner is blocked");

    assert_eq!(blocked.reason, "Probed scanner paths");
    assert_eq!(blocked.hits, 3);
    assert_eq!(blocked.sample_path.as_deref(), Some("/wp-login.php"));
    assert!(blocked.expires_at.is_some());

    let snippet = blocklist().await?;
    assert!(
        snippet.contains("@firewall_blocked client_ip 203.0.113.9\n"),
        "{snippet}"
    );
    assert!(!snippet.contains("198.51.100.7"));

    Ok(())
}

#[laravel::test]
async fn floods_are_blocked(_app: Application) -> laravel::Result<()> {
    let _logs = storage::fake("caddy_logs")?;
    let _firewall = storage::fake("firewall")?;

    let flood: Vec<String> = (0..300)
        .map(|n| line("198.51.100.20", "/", 200, 6_000.0 + f64::from(n) / 10.0))
        .collect();
    write_log(&flood).await?;

    let report = firewall::scan().await?;

    assert_eq!(report.blocked, ["198.51.100.20"]);

    Ok(())
}

#[laravel::test]
async fn busy_but_normal_visitors_are_left_alone(_app: Application) -> laravel::Result<()> {
    let _logs = storage::fake("caddy_logs")?;
    let _firewall = storage::fake("firewall")?;

    let visits: Vec<String> = (0..100)
        .map(|n| line("198.51.100.21", "/blog", 200, 6_000.0 + f64::from(n)))
        .collect();
    write_log(&visits).await?;

    assert!(firewall::scan().await?.blocked.is_empty());
    assert!(blocklist().await?.lines().all(|line| line.starts_with('#')));

    Ok(())
}

#[laravel::test(app = allow_own_address)]
async fn local_and_allowed_addresses_are_never_blocked(_app: Application) -> laravel::Result<()> {
    let _logs = storage::fake("caddy_logs")?;
    let _firewall = storage::fake("firewall")?;

    let probes: Vec<String> = ["172.30.0.4", "127.0.0.1", "203.0.113.50"]
        .iter()
        .flat_map(|ip| (0..5).map(move |n| line(ip, "/.env", 404, 1_000.0 + f64::from(n))))
        .collect();
    write_log(&probes).await?;

    assert!(firewall::scan().await?.blocked.is_empty());

    Ok(())
}

#[laravel::test]
async fn each_scan_reads_only_new_lines(_app: Application) -> laravel::Result<()> {
    let _logs = storage::fake("caddy_logs")?;
    let _firewall = storage::fake("firewall")?;

    let mut lines: Vec<String> = (0..3)
        .map(|n| line("203.0.113.9", "/.env", 404, 1_000.0 + f64::from(n)))
        .collect();
    write_log(&lines).await?;

    assert_eq!(firewall::scan().await?.blocked, ["203.0.113.9"]);

    BlockedIp::query().delete().await?;

    lines.push(line("198.51.100.7", "/blog", 200, 1_010.0));
    write_log(&lines).await?;

    let report = firewall::scan().await?;

    assert_eq!(report.requests, 1);
    assert!(report.blocked.is_empty());

    Ok(())
}

#[laravel::test]
async fn a_half_written_line_waits_for_the_next_scan(_app: Application) -> laravel::Result<()> {
    let _logs = storage::fake("caddy_logs")?;
    let _firewall = storage::fake("firewall")?;

    let full = line("198.51.100.7", "/blog", 200, 1_000.0);
    storage::disk("caddy_logs")?
        .put(firewall::ACCESS_LOG, format!("{full}{}", &full[..20]))
        .await?;

    assert_eq!(firewall::scan().await?.requests, 1);

    storage::disk("caddy_logs")?
        .put(firewall::ACCESS_LOG, format!("{full}{full}"))
        .await?;

    assert_eq!(firewall::scan().await?.requests, 1);

    Ok(())
}

#[laravel::test]
async fn a_missing_log_is_not_an_error(_app: Application) -> laravel::Result<()> {
    let _logs = storage::fake("caddy_logs")?;
    let _firewall = storage::fake("firewall")?;

    assert_eq!(firewall::scan().await?.requests, 0);

    Ok(())
}

#[laravel::test]
async fn expired_blocks_are_removed(app: Application) -> laravel::Result<()> {
    let _logs = storage::fake("caddy_logs")?;
    let _firewall = storage::fake("firewall")?;

    let ip: IpAddr = "203.0.113.9".parse()?;
    firewall::block(
        ip,
        "Probed scanner paths",
        3,
        None,
        Some(laravel::now().plus(1.hour()).into()),
    )
    .await?;

    assert!(blocklist_after_scan().await?.contains("203.0.113.9"));

    app.travel(2.hours());

    assert!(!blocklist_after_scan().await?.contains("203.0.113.9"));
    app.assert_database_count("blocked_ips", 0).await;

    Ok(())
}

async fn blocklist_after_scan() -> laravel::Result<String> {
    firewall::scan().await?;

    blocklist().await
}

#[test]
fn scanner_paths_are_recognised() {
    for uri in [
        "/wp-admin/",
        "/xmlrpc.php",
        "/.env.production",
        "/index.php?x=1",
        "/backup.sql",
        "/a.php/b",
    ] {
        assert!(firewall::is_probe(uri), "{uri}");
    }

    for uri in [
        "/",
        "/blog/hello",
        "/admin/posts",
        "/storage/posts/a.png",
        "/build/assets/app.js",
    ] {
        assert!(!firewall::is_probe(uri), "{uri}");
    }
}
