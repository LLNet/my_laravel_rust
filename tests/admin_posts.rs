use app::models::{Block, Post, User};
use laravel::db;
use laravel::http::client::Attachment;
use laravel::model::create;
use laravel::storage;
use laravel::testing::prelude::*;

fn blocks() -> String {
    json!([
        { "type": "heading", "id": "a", "level": 2, "text": "Hello" },
        { "type": "paragraph", "id": "b", "text": "Some **bold** words." },
        { "type": "code", "id": "c", "language": "rust", "code": "    fn main() {}\n" },
        { "type": "image", "id": "d", "url": "/storage/posts/cat.png", "alt": "", "caption": null },
    ])
    .to_string()
}

#[laravel::test]
async fn admins_see_the_posts(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    Post::factory().count(2).create().await?;

    app.get("/admin/posts")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .component("Admin/Posts/Index")
        .has_count("posts.data", 2);

    Ok(())
}

#[laravel::test]
async fn admins_create_a_post_from_blocks(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    app.post("/admin/posts")
        .acting_as(&admin)
        .json(json!({
            "title": "First post",
            "slug": "first-post",
            "excerpt": "",
            "blocks": blocks(),
            "published": true,
        }))
        .await
        .assert_redirect();

    let post = Post::first_where(Post::slug.eq("first-post"))
        .await?
        .expect("the post was created");

    assert_eq!(post.blocks.len(), 4);
    assert!(post.is_published());
    assert!(matches!(&post.blocks[2], Block::Code { code, .. } if code == "    fn main() {}\n"));
    assert!(matches!(&post.blocks[3], Block::Image { alt, .. } if alt.is_empty()));

    Ok(())
}

#[laravel::test]
async fn each_block_is_validated(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    let blocks = json!([
        { "type": "paragraph", "id": "a", "text": "Fine." },
        { "type": "heading", "id": "b", "level": 9, "text": "" },
        { "type": "embed", "id": "c", "url": "https://evil.example/video", "caption": null },
    ]);

    app.post("/admin/posts")
        .acting_as(&admin)
        .json(json!({ "title": "Post", "slug": "post", "blocks": blocks.to_string() }))
        .await
        .assert_invalid(&["blocks.1.text", "blocks.1.level", "blocks.2.url"])
        .assert_valid(&["blocks.0.text"]);

    app.assert_database_count("posts", 0).await;

    Ok(())
}

#[laravel::test]
async fn unknown_block_types_are_rejected(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    app.post("/admin/posts")
        .acting_as(&admin)
        .json(json!({ "title": "Post", "slug": "post", "blocks": r#"[{"type":"script","id":"a"}]"# }))
        .await
        .assert_invalid(&["blocks"]);

    Ok(())
}

#[laravel::test]
async fn slugs_must_be_free(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    create!(Post::factory() { slug: "taken" }).await?;

    app.post("/admin/posts")
        .acting_as(&admin)
        .json(json!({ "title": "Post", "slug": "taken", "blocks": "[]" }))
        .await
        .assert_invalid(&["slug"]);

    Ok(())
}

#[laravel::test]
async fn saving_a_post_keeps_its_slug_and_publish_date(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let post = create!(Post::factory() { slug: "kept" }).await?;

    app.put(format!("/admin/posts/{}", post.id))
        .acting_as(&admin)
        .json(json!({ "title": "New title", "slug": "kept", "blocks": blocks(), "published": true }))
        .await
        .assert_redirect();

    let saved = Post::find_or_fail(post.id).await?;

    assert_eq!(saved.title, "New title");
    assert_eq!(saved.published_at, post.published_at);
    assert_eq!(saved.blocks.len(), 4);

    Ok(())
}

#[laravel::test]
async fn unpublishing_hides_a_post(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let post = Post::factory().create().await?;

    app.put(format!("/admin/posts/{}", post.id))
        .acting_as(&admin)
        .json(json!({ "title": post.title, "slug": post.slug, "blocks": "[]", "published": false }))
        .await
        .assert_redirect();

    app.get(format!("/blog/{}", post.slug)).await.assert_not_found();

    Ok(())
}

#[laravel::test]
async fn admins_delete_a_post(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let post = Post::factory().create().await?;

    app.delete(format!("/admin/posts/{}", post.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/admin/posts");

    app.assert_model_missing(&post).await;

    Ok(())
}

#[laravel::test]
async fn users_who_are_not_admins_cannot_write_posts(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.post("/admin/posts")
        .acting_as(&user)
        .json(json!({ "title": "Post", "slug": "post", "blocks": "[]" }))
        .await
        .assert_forbidden();

    app.assert_database_count("posts", 0).await;

    Ok(())
}

#[laravel::test]
async fn admins_upload_images_for_blocks(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let disk = storage::fake("public")?;

    let response = app
        .post("/admin/post-images")
        .acting_as(&admin)
        .header("accept", "application/json")
        .attach("image", Attachment::from_path("tests/fixtures/pixel.png"))
        .await;

    response.assert_ok();

    let url = response.json()["url"]
        .as_str()
        .expect("the upload answers with a url")
        .to_owned();
    assert!(url.starts_with("/storage/posts/"), "{url}");

    disk.assert_exists(url.trim_start_matches("/storage/")).await;

    Ok(())
}

#[laravel::test]
async fn uploads_must_be_images(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let _disk = storage::fake("public")?;

    app.post("/admin/post-images")
        .acting_as(&admin)
        .header("accept", "application/json")
        .attach("image", Attachment::from_data("<svg onload=alert(1)>", "x.svg"))
        .await
        .assert_invalid(&["image"]);

    Ok(())
}

#[laravel::test]
async fn the_blog_lists_only_published_posts(app: Application) -> laravel::Result<()> {
    create!(Post::factory() { title: "Out now" }).await?;
    create!(Post::factory().draft() { title: "Still a draft" }).await?;

    app.get("/blog")
        .await
        .assert_inertia()
        .component("Blog/Index")
        .has_count("posts.data", 1)
        .equals("posts.data.0.title", "Out now");

    Ok(())
}

#[laravel::test]
async fn a_published_post_shows_its_blocks(app: Application) -> laravel::Result<()> {
    let blocks = db::Json(vec![Block::Paragraph {
        id: "a".into(),
        text: "Hi".into(),
    }]);
    let post = create!(Post::factory() { slug: "hello", blocks }).await?;

    app.get("/blog/hello")
        .await
        .assert_inertia()
        .component("Blog/Show")
        .equals("post.id", post.id)
        .equals("post.blocks.0.type", "paragraph");

    Ok(())
}

#[laravel::test]
async fn drafts_are_not_public(app: Application) -> laravel::Result<()> {
    create!(Post::factory().draft() { slug: "secret" }).await?;

    app.get("/blog/secret").await.assert_not_found();

    Ok(())
}
