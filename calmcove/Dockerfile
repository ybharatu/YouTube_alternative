# syntax=docker/dockerfile:1
#
# CalmCove container image.
#
# Two notes on why this looks the way it does:
#
#  * It runs `next start` rather than Next's `output: "standalone"`. The entrypoint
#    applies Prisma migrations with the Prisma CLI, and that CLI pulls in a real
#    dependency tree (`@prisma/config` -> `effect`, `c12`, ...). A standalone image
#    traces only what the *app* imports, so the CLI fails with MODULE_NOT_FOUND at
#    boot. Shipping production dependencies keeps migrations reliable; the image is
#    larger, and that costs nothing meaningful on Fly (registry storage is free, and
#    a stopped machine is billed on rootfs at $0.15/GB/month).
#
#  * OpenSSL is installed in both stages because Prisma selects its engine build
#    from the OpenSSL version it finds on the host.

# ---------------------------------------------------------------- build stage
FROM node:22-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY . .
# `prisma generate` parses the schema and needs a URL, but never connects.
ENV DATABASE_URL="file:/tmp/build.db"
RUN npm run build

# -------------------------------------------------------------- runtime stage
FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd --system --gid 1001 nodejs \
 && useradd --system --uid 1001 --gid nodejs --create-home nextjs

# Production dependencies only. `prisma` is a runtime dependency here because the
# entrypoint runs migrations; its postinstall also generates the client.
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.ts ./
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

# The Fly volume mounts at /data, so the SQLite file must live under it.
RUN chmod +x /usr/local/bin/docker-entrypoint.sh \
 && mkdir -p /data \
 && chown -R nextjs:nodejs /app /data

USER nextjs
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["npm", "start"]
