use laravel::console::{Console, command};

use crate::actions::firewall;

/// Read Caddy's new access log lines, block abusive addresses, and rewrite the blocklist.
#[command("firewall:scan")]
pub async fn scan(console: &mut Console) -> laravel::Result<()> {
    let report = firewall::scan().await?;

    console.info(format!("Read {} requests.", report.requests));

    for ip in &report.blocked {
        console.warn(format!("Blocked {ip}"));
    }

    Ok(())
}
