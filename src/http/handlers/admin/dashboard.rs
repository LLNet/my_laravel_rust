use laravel::inertia::{self, Page, props};

use crate::actions::firewall;
use crate::models::{BlockedIp, Post};

#[laravel::auth::page(home)]
pub async fn show() -> laravel::Result<Page> {
    let posts = Post::query().count().await?;
    let published = Post::query().filter(Post::published_at.is_past()).count().await?;
    let blocked = BlockedIp::query()
        .filter(BlockedIp::expires_at.is_null() | BlockedIp::expires_at.is_future())
        .count()
        .await?;
    let recent_blocks = BlockedIp::query()
        .order_by(BlockedIp::created_at.desc())
        .limit(5)
        .get()
        .await?;
    let last_scan = firewall::last_scan().await?;

    Ok(inertia::render(
        "Admin/Dashboard",
        props! {
            stats => props! { posts, published, blocked },
            recent_blocks,
            last_scan,
        },
    ))
}
