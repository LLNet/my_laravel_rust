#!/usr/bin/env bash
# Everyday commands for local development.
#
# Usage: ./dev.sh setup|up|down|reset|run|migrate|fresh|db|logs|image
#
# First time:  ./dev.sh setup && ./dev.sh run   then open http://localhost
set -euo pipefail
cd "$(dirname "$0")"

# Postgres + Caddy for development (dev/compose.yaml)
dc() { mkdir -p storage/caddy-logs storage/firewall; docker compose -f dev/compose.yaml "$@"; }
app() { cargo run -q -- "$@"; }

step=0
total=6
say() { step=$((step + 1)); printf '\n\033[1;34m[%d/%d]\033[0m %s\n' "$step" "$total" "$*"; }
ok() { printf '      \033[32m✓\033[0m %s\n' "$*"; }
fail() { printf '      \033[31m✗\033[0m %s\n' "$*" >&2; exit 1; }

setup() {
	say "checking tools"
	for tool in docker cargo npm; do
		command -v "$tool" >/dev/null || fail "$tool is not installed"
		ok "$tool"
	done
	docker compose version >/dev/null 2>&1 || fail "docker compose is not installed"
	ok "docker compose"

	say "frontend packages (npm ci)"
	if [ -d node_modules ] && [ node_modules/.package-lock.json -nt package-lock.json ]; then
		ok "up to date"
	else
		npm ci --no-audit --no-fund
		ok "installed"
	fi

	say "starting Postgres + Caddy"
	dc up -d --wait
	ok "postgres on 127.0.0.1:5432, caddy on http://localhost"

	say "compiling the app (the first time takes a few minutes)"
	cargo build
	ok "built"

	say "settings (.env)"
	if [ ! -f .env ]; then
		# key:generate copies .env.example to .env and writes APP_KEY
		app key:generate
		sed -i 's#^APP_URL=.*#APP_URL=http://localhost#' .env
		ok "created .env with a new APP_KEY"
	elif ! grep -qE '^APP_KEY=.+' .env; then
		app key:generate
		ok "added APP_KEY"
	else
		ok ".env already there (left as is)"
	fi

	say "database migrations"
	app migrate
	ok "migrated"

	printf '\n\033[1;32mAll set.\033[0m Now: ./dev.sh run   then open http://localhost\n'
}

case "${1:-}" in
	setup)   setup ;;
	up)      dc up -d --wait ;;     # start Postgres + Caddy
	down)    dc down ;;             # stop, keep data
	reset)   dc down -v ;;          # stop and wipe the database
	run)     npm run dev ;;         # server + queue worker + Vite, reloading on change
	migrate) app migrate ;;
	fresh)   app migrate:fresh --seed ;;  # drop everything, migrate, seed
	db)      dc exec postgres psql -U postgres laravel ;;  # SQL shell on the dev database
	logs)    dc logs -f ;;
	image)   # build the production images here, to try them (server/push.sh sends them)
		docker build -f server/Dockerfile -t my-laravel:latest .
		docker build -t my-laravel-caddy:latest server/caddy
		;;
	*)
		echo "usage: $0 setup|up|down|reset|run|migrate|fresh|db|logs|image" >&2
		exit 1
		;;
esac
