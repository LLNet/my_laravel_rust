use laravel::http::UploadedFile;
use laravel::prelude::*;
use laravel::storage;
use serde_json::{Value, json};

#[laravel::input]
#[validate(authenticated)]
pub struct NewImage {
    #[validate(required, image, max_kilobytes(8192))]
    image: UploadedFile,
}

/// Stores an image for the post editor and answers with its public URL.
pub async fn store(Valid(form): Valid<NewImage>) -> laravel::Result<Json<Value>> {
    let path = form.image.store("posts").disk("public").await?;
    let url = storage::disk("public")?.url(&path).await?;

    Ok(Json(json!({ "url": relative(&url) })))
}

/// `/storage/posts/…` rather than a full URL, so posts survive a change of domain...
fn relative(url: &str) -> String {
    url.find("/storage/")
        .map_or_else(|| url.to_owned(), |start| url[start..].to_owned())
}
