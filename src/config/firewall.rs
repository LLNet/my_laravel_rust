use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct Firewall {
    /// Addresses never blocked, such as your own, comma separated.
    #[env("FIREWALL_ALLOW", separator = ",")]
    pub allow: Vec<String>,

    /// Requests for scanner paths (`/wp-login.php`, `/.env` …) that get an address blocked.
    #[env("FIREWALL_MAX_PROBES", default = 3)]
    pub max_probes: u32,

    /// Requests in one minute that get an address blocked.
    #[env("FIREWALL_MAX_REQUESTS_PER_MINUTE", default = 300)]
    pub max_requests_per_minute: u32,

    /// `404` answers in one scan that get an address blocked.
    #[env("FIREWALL_MAX_NOT_FOUND", default = 40)]
    pub max_not_found: u32,

    /// How long an automatic block lasts.
    #[env("FIREWALL_BLOCK_HOURS", default = 24)]
    pub block_hours: i64,
}
