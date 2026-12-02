# Caddy with our configuration inside: the image the server runs as `caddy`
# (server/compose.yaml). push.sh builds it as my-laravel-caddy:latest and sends
# it with the app image, so the server needs no Caddy files.
#
#   docker build -t my-laravel-caddy server/caddy
FROM caddy:2.11-alpine

COPY Caddyfile /etc/caddy/Caddyfile
# The page visitors see while the app restarts.
COPY errors/ /etc/caddy/errors/
# Starts Caddy and reloads it when the firewall's blocklist changes.
COPY --chmod=0755 run.sh /usr/local/bin/run-caddy

# A mistake in the Caddyfile fails the build here, not on the server. The
# blocklist checked is a sample like the one the app writes.
RUN mkdir -p /firewall \
    && printf '@firewall_blocked client_ip 203.0.113.7 2001:db8::1\nroute @firewall_blocked {\n\trespond "Forbidden" 403\n}\n' >/firewall/blocked.caddy \
    && DOMAIN=example.com caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile \
    && rm /firewall/blocked.caddy

CMD ["run-caddy"]
