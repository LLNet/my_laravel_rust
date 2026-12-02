# Deploying

The server runs everything in Docker: Caddy (HTTPS) → the app, plus the
server-side rendering process (`ssr`), a queue worker, the scheduler and
Postgres. Images are built on your PC and sent over
SSH by `push.sh`; the server needs only Docker.

## First time

1. A server with Docker (`curl -fsSL https://get.docker.com | sh`), ports 80
   and 443 open, and your domain's A record (and `www`) pointing at it.
2. From your PC: `server/push.sh user@server` — it copies this folder to
   `/srv/my-laravel` and stops, because there is no `.env` yet.
3. On the server:
   ```sh
   cd /srv/my-laravel
   cp .env.example .env
   nano .env   # DOMAIN, APP_KEY (cargo run -- key:generate --show), DB_PASSWORD (openssl rand -hex 24)
   ```
4. From your PC again: `server/push.sh user@server`. Migrations run, the site
   starts, and Caddy fetches the certificate.
5. Make your admin account (asks for email, name and password), then sign in
   at `https://your-domain/login`:
   ```sh
   docker compose run --rm -it migrate admin:create
   ```

## Every deploy

`server/push.sh user@server` — builds, sends only what changed, migrates, and
restarts what has a new image. Visitors see a maintenance page for the few
seconds the app restarts.

## On the server

| What | Command |
| --- | --- |
| Status | `docker compose ps` |
| Logs | `docker compose logs -f app` |
| An app command | `docker compose run --rm migrate <command>` (e.g. `db:seed --force`) |
| Database shell | `docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB"'` |
| Backup now | `./backup.sh` (add it to cron: see the top of the file) |
| Restore | `./restore.sh backups/my-laravel-….sql.gz` |
| Restart | `docker compose restart app ssr worker scheduler` (`ssr` shares the app's network, so restart it with the app) |
| New admin | `docker compose run --rm -it migrate admin:create` |
| Firewall scan now | `docker compose run --rm migrate firewall:scan` |
| Blocklist Caddy uses | `docker compose exec caddy cat /firewall/blocked.caddy` |

Keep the `postgres`, `storage` and `caddy_data` volumes: they hold the
database, uploaded files and certificates.

## Firewall

Caddy writes every request as JSON to the `caddy_logs` volume. Each minute the
scheduler reads the new lines and blocks addresses that ask for scanner paths
(`/wp-login.php`, `/.env` …), send too many requests in a minute, or hit many
missing pages. Blocks are listed, added and removed in the admin under
**Firewall**. The app writes them to `/firewall/blocked.caddy` (the `firewall`
volume); Caddy checks that file every 5 seconds and reloads when it changes,
so blocked addresses get a `403` without reaching the app.

Put your own address in `FIREWALL_ALLOW` in `.env` so you can never lock
yourself out; private and Docker addresses are never blocked. The limits are
in `.env.example`.
