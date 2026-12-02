use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::LimitBody;
use laravel::prelude::*;
use laravel::routing::{Action, resource};

use crate::http::handlers::admin::{blocked_ips, dashboard, post_images, posts};
use crate::http::handlers::{blog, sessions, welcome};
use crate::http::middleware::ensure_admin;

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);

    route.get("/blog", blog::index);
    route.get("/blog/{post:slug}", blog::show);

    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", sessions::create);
        route.post("/login", sessions::store);
    });

    route.post("/logout", sessions::destroy).middleware(Authenticate);

    route
        .prefix("/admin")
        .middleware((Authenticate, ensure_admin))
        .group(|route| {
            route.get("/", dashboard::show);

            resource!(posts)
                .except([Action::Show])
                .middleware_for([Action::Store, Action::Update], LimitBody::megabytes(8));
            resource!(post_images::{store});
            resource!(blocked_ips::{index, store, destroy});
        });

    route.fallback(async || laravel::abort(404));
}
