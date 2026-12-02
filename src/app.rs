use laravel::foundation::ApplicationBuilder;
use laravel::http::middleware::{ConvertEmptyStringsToNull, TrimStrings};
use laravel::{Application, inertia, model};

use crate::http::middleware::{HandleInertiaRequests, example_middleware};
use crate::models::User;
use crate::routes;

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(laravel::db::migrations!("database/migrations"))
        .with_schema(laravel::db::schema!("database/schema"))
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_middleware(|middleware, _| {
            if let Ok(proxies) = std::env::var("TRUSTED_PROXIES")
                && let Err(error) = middleware.try_trust_proxies(proxies.split(','))
            {
                tracing::warn!("trusting no proxies: {error}");
            }

            // The post editor sends its blocks as one JSON field: code and empty captions stay as typed...
            middleware.replace(TrimStrings::except(["blocks"]));
            middleware.replace(ConvertEmptyStringsToNull::except(["blocks"]));

            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests))
                    .append(example_middleware);
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
