use laravel::db::{self, seeder};
use laravel::model::create;

use crate::models::{Block, CalloutTone, Post, User};

/// A local admin (test@example.com / password) and a post with every kind of block.
/// Run with `laravel db:seed demo`; it does nothing outside the local environment.
#[seeder(without_events)]
pub async fn demo() -> laravel::Result<()> {
    if !laravel::config().app.env.is_local() {
        tracing::warn!("the demo seeder only runs locally: it creates an admin whose password is `password`");

        return Ok(());
    }

    if User::first_where(User::email.eq("test@example.com")).await?.is_none() {
        create!(User::factory().admin() {
            name: "Test Admin",
            email: "test@example.com",
            password: "password",
        })
        .await?;
    }

    if Post::first_where(Post::slug.eq("hello-blocks")).await?.is_some() {
        return Ok(());
    }

    let blocks = db::Json(demo_blocks());

    create!(Post {
        title: "Hello, blocks",
        slug: "hello-blocks",
        excerpt: "A tour of every block the editor offers.",
        blocks,
        published_at: laravel::now(),
    })
    .await?;

    Ok(())
}

fn demo_blocks() -> Vec<Block> {
    let id = |n: u8| format!("demo-{n}");

    vec![
        Block::Paragraph {
            id: id(1),
            text: "This post shows each block. Text can be **bold**, *italic*, `code`, or a [link](/blog).".into(),
        },
        Block::Heading {
            id: id(2),
            level: 2,
            text: "Lists and quotes".into(),
        },
        Block::List {
            id: id(3),
            ordered: false,
            items: vec![
                "Drag blocks to reorder them".into(),
                "Add one between others with +".into(),
            ],
        },
        Block::Quote {
            id: id(4),
            text: "Simple things should be simple.".into(),
            cite: Some("Alan Kay".into()),
        },
        Block::Callout {
            id: id(5),
            tone: CalloutTone::Info,
            title: Some("Tip".into()),
            text: "Switch to Preview in the editor to see the post as readers will.".into(),
        },
        Block::Divider { id: id(6) },
        Block::Heading {
            id: id(7),
            level: 2,
            text: "Code".into(),
        },
        Block::Code {
            id: id(8),
            language: "rust".into(),
            code: "fn main() {\n    println!(\"Hello, blocks!\");\n}\n".into(),
        },
        Block::Embed {
            id: id(9),
            url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ".into(),
            caption: Some("A video block".into()),
        },
    ]
}
