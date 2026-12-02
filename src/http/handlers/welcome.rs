use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};

pub async fn show() -> Page {
    head::merge(
        Head::new()
            .exact_title("LNL")
            .description("Code, servers and the things I build."),
    );

    inertia::render("Welcome", props! { laravelVersion => laravel::VERSION })
}
