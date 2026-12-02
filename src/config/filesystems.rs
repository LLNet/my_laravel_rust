use laravel::config::filesystems::{Filesystems, LocalDisk};
use laravel::config::{self, Env};

#[config::section]
fn filesystems(env: &Env) -> Filesystems {
    let mut filesystems = Filesystems::from_env(env);

    // Caddy writes its access log here; the firewall reads it...
    filesystems.add_disk(
        "caddy_logs",
        LocalDisk::new(
            env.get::<String>("CADDY_LOG_DIR")
                .unwrap_or_else(|| "storage/caddy-logs".into()),
        ),
    );

    // The firewall writes the blocklist here; Caddy imports it and reloads when it changes...
    filesystems.add_disk(
        "firewall",
        LocalDisk::new(
            env.get::<String>("FIREWALL_DIR")
                .unwrap_or_else(|| "storage/firewall".into()),
        ),
    );

    filesystems
}
