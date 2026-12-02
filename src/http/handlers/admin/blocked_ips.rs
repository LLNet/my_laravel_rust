use std::net::IpAddr;

use laravel::config::Section;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::validation::invalid;
use serde::{Deserialize, Serialize};

use crate::actions::firewall;
use crate::config::firewall::Firewall;
use crate::models::BlockedIp;

#[derive(Clone, Copy, Debug, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum BlockLength {
    Day,
    Week,
    Forever,
}

#[laravel::input]
#[validate(authenticated)]
pub struct NewBlock {
    #[validate(required)]
    ip: IpAddr,
    #[validate(required, max_length(255))]
    reason: String,
    length: BlockLength,
}

pub async fn index() -> laravel::Result<Page> {
    let blocked_ips = BlockedIp::query()
        .order_by(BlockedIp::created_at.desc())
        .order_by(BlockedIp::id.desc())
        .paginate(25)
        .await?;
    let last_scan = firewall::last_scan().await?;

    Ok(inertia::render(
        "Admin/BlockedIps/Index",
        props! { blocked_ips, last_scan },
    ))
}

pub async fn store(firewall_config: Section<Firewall>, Valid(input): Valid<NewBlock>) -> laravel::Result<Redirect> {
    if firewall::is_exempt(input.ip, &firewall_config) {
        invalid!(ip => "This address is local or on FIREWALL_ALLOW, so it is never blocked.");
    }

    let expires_at = match input.length {
        BlockLength::Day => Some(laravel::now().plus(1.day()).into()),
        BlockLength::Week => Some(laravel::now().plus(1.week()).into()),
        BlockLength::Forever => None,
    };

    firewall::block(input.ip, &input.reason, 0, None, expires_at).await?;
    firewall::write_blocklist().await?;

    inertia::flash("toast", format!("{} is blocked.", input.ip))?;

    Ok(redirect!(index))
}

pub async fn destroy(blocked_ip: BlockedIp) -> laravel::Result<Redirect> {
    let ip = blocked_ip.ip;

    blocked_ip.delete().await?;
    firewall::write_blocklist().await?;

    inertia::flash("toast", format!("{ip} is unblocked."))?;

    Ok(redirect!(index))
}
