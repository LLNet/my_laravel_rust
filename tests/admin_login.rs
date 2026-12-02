use app::models::User;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn guests_are_sent_to_the_login_page(app: Application) {
    app.get("/admin").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn the_login_page_renders(app: Application) {
    app.get("/login").await.assert_inertia().component("Auth/Login");
}

#[laravel::test]
async fn users_who_are_not_admins_cannot_open_the_admin(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.get("/admin").acting_as(&user).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn admins_can_log_in(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory().admin() { password: "correct horse battery" }).await?;

    let response = app
        .post("/login")
        .form([("email", admin.email.as_str()), ("password", "correct horse battery")])
        .await;

    response.assert_redirect_to("/admin").assert_authenticated_as(&admin);

    app.get("/admin")
        .with_cookies_from(&response)
        .await
        .assert_inertia()
        .component("Admin/Dashboard")
        .has("stats");

    Ok(())
}

#[laravel::test]
async fn users_who_are_not_admins_cannot_log_in(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "correct horse battery" }).await?;

    app.post("/login")
        .from("/login")
        .form([("email", user.email.as_str()), ("password", "correct horse battery")])
        .await
        .assert_redirect_back_with_errors(&["email"])
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn a_wrong_password_is_rejected(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    app.post("/login")
        .from("/login")
        .form([("email", admin.email.as_str()), ("password", "wrong password")])
        .await
        .assert_invalid(&["email"])
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn admins_can_log_out(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    app.post("/logout")
        .acting_as(&admin)
        .await
        .assert_redirect_to("/login")
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn the_admin_create_command_makes_an_admin(app: Application) -> laravel::Result<()> {
    app.command("admin:create")
        .expects_question("Email address", "Owner@Example.com")
        .expects_question("Name", "Owner")
        .expects_password("Password", "a long enough password")
        .await
        .assert_successful();

    let admin = User::first_where(User::email.eq("owner@example.com"))
        .await?
        .expect("the admin exists");
    assert!(admin.is_admin);

    Ok(())
}

#[laravel::test]
async fn the_admin_create_command_promotes_an_existing_user(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.command("admin:create")
        .expects_question("Email address", &user.email)
        .await
        .assert_successful();

    assert!(User::find_or_fail(user.id).await?.is_admin);

    Ok(())
}
