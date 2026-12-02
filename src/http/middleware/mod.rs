mod handle_inertia_requests;

use laravel::auth::Auth;
use laravel::http::{Next, middleware};
use laravel::prelude::*;

pub use handle_inertia_requests::HandleInertiaRequests;

use crate::models::User;

#[middleware]
pub async fn example_middleware(request: Request, next: Next) -> Response {
    next.run(request).await
}

#[middleware]
pub async fn ensure_admin(auth: Auth<User>, request: Request, next: Next) -> laravel::Result<Response> {
    if !auth.user().await?.is_some_and(|user| user.is_admin) {
        laravel::abort!(403);
    }

    Ok(next.run(request).await)
}
