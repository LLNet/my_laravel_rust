use std::net::IpAddr;

use app::actions::firewall;
use app::models::{BlockedIp, User};
use laravel::model::create;
use laravel::storage;
use laravel::testing::prelude::*;

async fn blocklist() -> laravel::Result<String> {
    let bytes = storage::disk("firewall")?.get(firewall::BLOCKLIST).await?;

    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

#[laravel::test]
async fn admins_see_the_blocked_addresses(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    BlockedIp::factory().count(3).create().await?;

    app.get("/admin/blocked-ips")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .component("Admin/BlockedIps/Index")
        .has_count("blocked_ips.data", 3)
        .has("last_scan");

    Ok(())
}

#[laravel::test]
async fn admins_block_an_address_by_hand(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let _firewall = storage::fake("firewall")?;

    app.post("/admin/blocked-ips")
        .acting_as(&admin)
        .form([("ip", "198.51.100.30"), ("reason", "Spam"), ("length", "forever")])
        .await
        .assert_redirect_to("/admin/blocked-ips");

    let blocked = BlockedIp::first_where(BlockedIp::ip.eq("198.51.100.30".parse::<IpAddr>()?))
        .await?
        .expect("the address is blocked");

    assert_eq!(blocked.reason, "Spam");
    assert_eq!(blocked.expires_at, None);
    assert!(blocklist().await?.contains("198.51.100.30"));

    Ok(())
}

#[laravel::test]
async fn private_addresses_cannot_be_blocked(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let _firewall = storage::fake("firewall")?;

    app.post("/admin/blocked-ips")
        .acting_as(&admin)
        .form([("ip", "172.30.0.2"), ("reason", "Oops"), ("length", "day")])
        .await
        .assert_invalid(&["ip"]);

    app.post("/admin/blocked-ips")
        .acting_as(&admin)
        .form([("ip", "not an address"), ("reason", "Oops"), ("length", "day")])
        .await
        .assert_invalid(&["ip"]);

    app.assert_database_count("blocked_ips", 0).await;

    Ok(())
}

#[laravel::test]
async fn admins_unblock_an_address(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let _firewall = storage::fake("firewall")?;
    let blocked = create!(BlockedIp::factory() { ip: "198.51.100.31".parse::<IpAddr>()? }).await?;

    firewall::write_blocklist().await?;
    assert!(blocklist().await?.contains("198.51.100.31"));

    app.delete(format!("/admin/blocked-ips/{}", blocked.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/admin/blocked-ips");

    app.assert_model_missing(&blocked).await;
    assert!(!blocklist().await?.contains("198.51.100.31"));

    Ok(())
}

#[laravel::test]
async fn users_who_are_not_admins_cannot_change_blocks(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let blocked = BlockedIp::factory().create().await?;

    app.delete(format!("/admin/blocked-ips/{}", blocked.id))
        .acting_as(&user)
        .await
        .assert_forbidden();

    app.assert_model_exists(&blocked).await;

    Ok(())
}
