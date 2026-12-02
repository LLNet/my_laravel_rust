use std::net::IpAddr;

use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

/// An address the firewall refuses at Caddy, found in the access log or added by an admin.
#[model]
pub struct BlockedIp {
    pub id: i64,
    pub ip: IpAddr,
    pub reason: String,
    #[default]
    pub hits: i64,
    pub sample_path: Option<String>,
    /// `None` blocks the address until an admin removes it.
    pub expires_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[factory(BlockedIp)]
pub struct BlockedIpFactory;

impl BlockedIpFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<BlockedIp> {
        create!(BlockedIp {
            ip: fake.ipv6().parse::<IpAddr>().expect("faker gives a valid IPv6 address"),
            reason: "Probed scanner paths",
        })
    }
}
