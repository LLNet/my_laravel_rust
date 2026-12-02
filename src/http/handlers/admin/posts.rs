use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::validation::{InvalidInput, invalid};

use crate::models::{Block, Post};

pub const CODE_LANGUAGES: [&str; 16] = [
    "plain",
    "shell",
    "rust",
    "typescript",
    "tsx",
    "javascript",
    "jsx",
    "json",
    "html",
    "css",
    "sql",
    "python",
    "go",
    "yaml",
    "markdown",
    "cpp",
];

#[laravel::input(fills = Post)]
#[validate(authenticated)]
pub struct PostForm {
    #[validate(required, max_length(255))]
    title: String,
    #[transform(lowercase)]
    #[validate(
        required,
        max_length(255),
        regex(r"\A[a-z0-9]+(?:-[a-z0-9]+)*\z").message("Use lowercase letters, numbers and dashes.")
    )]
    slug: String,
    #[validate(max_length(500))]
    excerpt: Option<String>,
    /// The editor's block list as JSON text, kept untrimmed (src/app.rs) and parsed by `check`...
    #[fill(skip)]
    #[serde(default)]
    #[validate(json)]
    blocks: String,
    #[fill(skip)]
    #[serde(default)]
    published: bool,
}

pub async fn index() -> laravel::Result<Page> {
    let posts = Post::query()
        .order_by(Post::created_at.desc())
        .order_by(Post::id.desc())
        .paginate(20)
        .await?;

    Ok(inertia::render("Admin/Posts/Index", props! { posts }))
}

pub async fn create() -> Page {
    inertia::render(
        "Admin/Posts/Edit",
        props! { post => None::<Post>, languages => CODE_LANGUAGES },
    )
}

pub async fn store(Valid(form): Valid<PostForm>) -> laravel::Result<Redirect> {
    let blocks = db::Json(check(&form, None).await?);
    let published_at = form.published.then(laravel::now);

    let post = create!(Post {
        blocks,
        published_at,
        ..&form
    })
    .await?;

    inertia::flash("toast", "Post created.")?;

    Ok(redirect!(edit, &post))
}

pub async fn edit(post: Post) -> Page {
    inertia::render("Admin/Posts/Edit", props! { post, languages => CODE_LANGUAGES })
}

pub async fn update(mut post: Post, Valid(form): Valid<PostForm>) -> laravel::Result<Redirect> {
    let blocks = db::Json(check(&form, Some(&post)).await?);
    let published_at: Option<Timestamp> = form
        .published
        .then(|| post.published_at.unwrap_or_else(|| laravel::now().into()));

    update!(post {
        blocks,
        published_at,
        ..&form
    })
    .await?;

    inertia::flash("toast", "Post saved.")?;

    Ok(redirect!(edit, &post))
}

pub async fn destroy(post: Post) -> laravel::Result<Redirect> {
    post.delete().await?;

    inertia::flash("toast", "Post deleted.")?;

    Ok(redirect!(index))
}

/// Checks what the field rules can't: a free slug, and each block's own fields.
async fn check(form: &PostForm, current: Option<&Post>) -> laravel::Result<Vec<Block>> {
    let mut errors = InvalidInput::new();

    let blocks = match serde_json::from_str::<Vec<Block>>(&form.blocks) {
        Ok(blocks) if blocks.len() <= 200 => blocks,
        Ok(_) => invalid!(blocks => "A post may have at most 200 blocks."),
        Err(_) if form.blocks.trim().is_empty() => Vec::new(),
        Err(_) => invalid!(blocks => "The blocks could not be read. Reload the editor and try again."),
    };

    let taken = Post::query()
        .filter(Post::slug.eq(&form.slug))
        .when(current.is_some(), |query| {
            query.filter(Post::id.ne(current.map_or(0, |post| post.id)))
        })
        .exists()
        .await?;

    if taken {
        errors.add("slug", "Another post already uses this slug.");
    }

    for (index, block) in blocks.iter().enumerate() {
        for (field, message) in block_problems(block) {
            errors.add(format!("blocks.{index}.{field}"), message);
        }
    }

    if errors.is_empty() {
        Ok(blocks)
    } else {
        Err(errors.into())
    }
}

fn block_problems(block: &Block) -> Vec<(&'static str, String)> {
    let mut problems = Vec::new();

    match block {
        Block::Heading {
            level, text: heading, ..
        } => {
            text(&mut problems, "text", heading, 200, true);

            if !(2..=4).contains(level) {
                problems.push(("level", "Pick a heading level from 2 to 4.".into()));
            }
        }
        Block::Paragraph { text: body, .. } => text(&mut problems, "text", body, 10_000, true),
        Block::Quote { text: quote, cite, .. } => {
            text(&mut problems, "text", quote, 2_000, true);
            text(&mut problems, "cite", cite.as_deref().unwrap_or_default(), 200, false);
        }
        Block::List { items, .. } => {
            if items.is_empty() || items.len() > 100 {
                problems.push(("items", "A list needs from 1 to 100 items.".into()));
            }

            for item in items {
                text(&mut problems, "items", item, 1_000, true);
            }
        }
        Block::Image { url, alt, caption, .. } => {
            text(&mut problems, "alt", alt, 300, false);
            text(
                &mut problems,
                "caption",
                caption.as_deref().unwrap_or_default(),
                500,
                false,
            );

            if !is_image_url(url) {
                problems.push(("url", "Upload an image or use an https:// address.".into()));
            }
        }
        Block::Gallery { images, .. } => {
            if images.is_empty() || images.len() > 24 {
                problems.push(("images", "A gallery needs from 1 to 24 images.".into()));
            }

            if images
                .iter()
                .any(|image| !is_image_url(&image.url) || image.alt.chars().count() > 300)
            {
                problems.push(("images", "Every image needs an upload or an https:// address.".into()));
            }
        }
        Block::Code { language, code, .. } => {
            text(&mut problems, "code", code, 50_000, true);

            if !CODE_LANGUAGES.contains(&language.as_str()) {
                problems.push(("language", "Pick a language from the list.".into()));
            }
        }
        Block::Callout { title, text: body, .. } => {
            text(&mut problems, "title", title.as_deref().unwrap_or_default(), 200, false);
            text(&mut problems, "text", body, 2_000, true);
        }
        Block::Embed { url, caption, .. } => {
            text(
                &mut problems,
                "caption",
                caption.as_deref().unwrap_or_default(),
                500,
                false,
            );

            if !is_video_url(url) {
                problems.push(("url", "Use a YouTube or Vimeo link.".into()));
            }
        }
        Block::Divider { .. } => {}
    }

    problems
}

fn text(problems: &mut Vec<(&'static str, String)>, field: &'static str, value: &str, max: usize, required: bool) {
    if required && value.trim().is_empty() {
        problems.push((field, format!("The {field} is required.")));
    } else if value.chars().count() > max {
        problems.push((field, format!("The {field} may be at most {max} characters.")));
    }
}

fn is_image_url(url: &str) -> bool {
    (url.starts_with("/storage/") || url.starts_with("https://")) && !url.contains(['"', '<', '>', ' '])
}

fn is_video_url(url: &str) -> bool {
    const PREFIXES: [&str; 5] = [
        "https://www.youtube.com/watch?v=",
        "https://youtube.com/watch?v=",
        "https://youtu.be/",
        "https://vimeo.com/",
        "https://www.vimeo.com/",
    ];

    PREFIXES
        .iter()
        .any(|prefix| url.starts_with(prefix) && url.len() > prefix.len())
}
