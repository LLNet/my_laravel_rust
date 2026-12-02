# Caddy with our configuration inside: the image the server runs as `caddy`
# (server/compose.yaml). push.sh builds it as my-laravel-caddy:latest and sends
# it with the app image, so the server needs no Caddy files.
#
#   docker build -t my-laravel-caddy server/caddy
FROM caddy:2.11-alpine

COPY Caddyfile /etc/caddy/Caddyfile
# The page visitors see while the app restarts.
COPY errors/ /etc/caddy/errors/

# A mistake in the Caddyfile fails the build here, not on the server.
RUN DOMAIN=example.com caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
