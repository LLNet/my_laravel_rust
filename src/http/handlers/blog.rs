use laravel::inertia::{self, Page, props};
use serde::Serialize;

use crate::models::Post;

pub async fn index() -> laravel::Result<Page> {
    let posts = Post::query()
        .filter(Post::published_at.is_past())
        .order_by(Post::published_at.desc())
        .order_by(Post::id.desc())
        .paginate(10)
        .await?
        .map(|post| PostSummary {
            title: post.title,
            slug: post.slug,
            excerpt: post.excerpt,
            published_at: post.published_at,
        });

    Ok(inertia::render("Blog/Index", props! { posts }))
}

pub async fn show(post: Post) -> laravel::Result<Page> {
    if !post.is_published() {
        laravel::abort!(404);
    }

    Ok(inertia::render("Blog/Show", props! { post }))
}

#[derive(Serialize)]
struct PostSummary {
    title: String,
    slug: String,
    excerpt: Option<String>,
    published_at: Option<laravel::time::Timestamp>,
}
