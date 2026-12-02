#!/usr/bin/env bash
# Build the images here (the app, and Caddy with our Caddyfile inside) and put
# them on the server, together with the files from this folder. The server
# needs Docker, nothing else: no source code, no Rust, no Node, no registry.
#
# Usage: ./push.sh user@server [folder on the server, default /srv/my-laravel]
#        PLATFORM=linux/arm64 ./push.sh user@server     # ARM server
#        SEED=1 ./push.sh user@server                   # also run db:seed
set -euo pipefail
cd "$(dirname "$0")"

HOST=${1:?usage: ./push.sh user@server [folder]}
DIR=${2:-/srv/my-laravel}
PLATFORM=${PLATFORM:-linux/amd64}
IMAGE=my-laravel:latest
CADDY_IMAGE=my-laravel-caddy:latest

step=0
total=5
say() { step=$((step + 1)); printf '\n\033[1;34m[%d/%d]\033[0m %s\n' "$step" "$total" "$*"; }

say "build $IMAGE ($PLATFORM)"
docker build --platform "$PLATFORM" -f Dockerfile -t "$IMAGE" ..

say "build $CADDY_IMAGE ($PLATFORM)"
docker build --platform "$PLATFORM" -t "$CADDY_IMAGE" caddy

say "copy files to $HOST:$DIR"
# One tar stream over ssh, not scp (some servers turn SFTP off). .env is
# never sent; the server's own stays.
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/backups"
cp compose.yaml backup.sh restore.sh .env.example README.md "$STAGE/"
chmod +x "$STAGE/backup.sh" "$STAGE/restore.sh"
tar -C "$STAGE" -czf - . | ssh "$HOST" "mkdir -p '$DIR' && tar -xzf - -C '$DIR' --no-same-owner --no-overwrite-dir"

say "send images"
# An image the server already has (same id: nothing changed, e.g. Caddy when
# the Caddyfile didn't) isn't sent again.
send() {
	local image=$1 here there
	here=$(docker image inspect -f '{{.Id}}' "$image")
	there=$(ssh "$HOST" "docker image inspect -f '{{.Id}}' '$image' 2>/dev/null" || true)
	if [ "$here" = "$there" ]; then
		echo "$image: already on $HOST"
	else
		echo "$image → $HOST ($(docker image inspect -f '{{.Size}}' "$image" | numfmt --to=iec))"
		docker save "$image" | gzip | ssh "$HOST" 'gunzip | docker load'
	fi
}
send "$IMAGE"
send "$CADDY_IMAGE"

say "migrate and start"
ssh "$HOST" "cd '$DIR' && if [ -f .env ]; then
	# migrate runs first (compose.yaml), then what has a new image is recreated
	docker compose up -d --wait &&
	if [ '${SEED:-}' = 1 ]; then docker compose run --rm migrate db:seed --force; fi &&
	# the loaded image replaces the old tag, leaving the old image dangling
	docker image prune -f >/dev/null &&
	docker compose ps
else
	echo 'No .env yet: cp .env.example .env, fill in DOMAIN, APP_KEY and DB_PASSWORD, then run ./push.sh again'
fi"
