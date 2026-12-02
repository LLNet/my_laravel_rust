mod admin;
mod firewall;
mod inspire;

use laravel::prelude::ToSpan;
use laravel::schedule::{self, Schedule};

use crate::actions;

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();

    schedule
        .call(scan_firewall)
        .name("firewall:scan")
        .every_minute()
        .without_overlapping_for(10.minutes());
}

async fn scan_firewall() -> laravel::Result<()> {
    actions::firewall::scan().await?;

    Ok(())
}
