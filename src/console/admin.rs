use laravel::console::{Console, command};
use laravel::model::{create, update};

use crate::models::User;

/// Create an admin who can sign in to /admin, or make an existing user one.
#[command("admin:create")]
pub async fn create_admin(console: &mut Console) -> laravel::Result<()> {
    let email = console
        .ask("Email address")
        .required(true)
        .validate(|email: &String| {
            if email.contains('@') {
                Ok(())
            } else {
                Err("Enter an email address.")
            }
        })
        .await?
        .trim()
        .to_lowercase();

    if let Some(mut user) = User::first_where(User::email.eq(&email)).await? {
        update!(user { is_admin: true }).await?;

        console.success(format!("{email} is now an admin. Their password is unchanged."));

        return Ok(());
    }

    let name = console.ask("Name").required(true).await?;
    let password = console
        .password("Password")
        .required(true)
        .validate(|password: &String| {
            if password.chars().count() >= 12 {
                Ok(())
            } else {
                Err("Use at least 12 characters.")
            }
        })
        .await?;

    create!(User {
        name: &name,
        email: &email,
        password: &password,
        email_verified_at: laravel::now(),
        is_admin: true,
    })
    .await?;

    console.success(format!("Admin {email} created. Sign in at /login."));

    Ok(())
}
