#!/bin/sh
# Runs Caddy, and reloads it whenever the app rewrites the firewall's blocklist
# (/firewall/blocked.caddy, imported by the Caddyfile). The app writes that file
# from its blocked_ips table: every minute after scanning the access log, and
# at once when an admin blocks or unblocks an address.
#
# A reload is graceful: open connections finish, and a bad file keeps the
# config Caddy already runs (it's tried again on the next change check).
set -eu

CONFIG=/etc/caddy/Caddyfile
LIST=/firewall/blocked.caddy

mkdir -p /firewall /var/log/caddy
if [ ! -f "$LIST" ]; then
	echo "# No blocked addresses yet." >"$LIST"
	chmod 0666 "$LIST"
fi

# Production: the app runs as this user and must write the blocklist.
if [ -n "${FIREWALL_OWNER:-}" ]; then
	chown -R "$FIREWALL_OWNER" /firewall
fi

caddy run --config "$CONFIG" --adapter caddyfile &
caddy_pid=$!
trap 'kill -TERM "$caddy_pid" 2>/dev/null || true' TERM INT

loaded=$(cksum <"$LIST")
while kill -0 "$caddy_pid" 2>/dev/null; do
	sleep 5 &
	wait $! || true

	current=$(cksum <"$LIST" 2>/dev/null || echo missing)
	if [ "$current" != "$loaded" ] && caddy reload --config "$CONFIG" --adapter caddyfile; then
		loaded=$current
	fi
done

wait "$caddy_pid"
