# syntax=docker/dockerfile:1

#
# The app image. Build context is the repository root:
#   docker build -f server/Dockerfile -t my-laravel .
# (push.sh does this for you). Only what server/Dockerfile.dockerignore lets
# through is sent to the build.
#
# The image holds the binary (migrations built in), public/ with the Vite
# build, resources/views/, and the server-side rendering bundle (bootstrap/ssr)
# with the node binary that runs it. No source code, no node_modules, no Rust
# toolchain.

# --- 1. Frontend: Vite (React + Tailwind) → public/build, bootstrap/ssr --------
FROM node:24-trixie-slim AS assets
WORKDIR /build
COPY package.json package-lock.json ./
# npm's download cache kept between builds: a changed lock file fetches only
# what's new.
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY vite.config.ts tsconfig.json ./
COPY resources ./resources
COPY public ./public
# The SSR bundle holds its packages (vite.config.ts: ssr.noExternal), so it
# runs with node alone.
RUN npm run build:ssr

# --- 2. The binary --------------------------------------------------------------
FROM rust:1.100.0-slim-trixie AS build
WORKDIR /build
COPY Cargo.toml Cargo.lock build.rs ./
COPY src ./src
# migrations! and schema! read these at compile time.
COPY database ./database
# Cargo's target folder is a BuildKit cache kept between builds, so only what
# changed is rebuilt. The binary is copied out (the cache isn't in the image).
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,id=my-laravel-target,target=/build/target \
    cargo build --release --locked --bin my_laravel \
    && cp target/release/my_laravel /my_laravel

# --- 3. Runtime -----------------------------------------------------------------
FROM debian:trixie-slim AS runtime
# ca-certificates: HTTPS to outside services (mail, S3 …); curl: the health check.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
RUN useradd --system --uid 10001 --no-create-home app
# storage/ is a volume in compose.yaml; a new volume takes this folder's owner.
RUN mkdir -p /app/storage/app /app/storage/logs /app/storage/firewall /app/storage/caddy-logs \
    && chown -R app:app /app/storage
WORKDIR /app

COPY --from=build /my_laravel ./my_laravel
COPY --from=assets /build/public ./public
COPY --from=assets /build/bootstrap/ssr ./bootstrap/ssr
COPY --from=assets /usr/local/bin/node /usr/local/bin/node
COPY resources/views ./resources/views

USER app
ENV APP_ENV=production \
    APP_DEBUG=false \
    INERTIA_SSR=true \
    SERVER_HOST=0.0.0.0 \
    SERVER_PORT=8000 \
    LOG_CHANNEL=stderr
EXPOSE 8000
ENTRYPOINT ["/app/my_laravel"]
