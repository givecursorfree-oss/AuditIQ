# ── Stage 1: Build ──
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY . .
# Regenerate after full copy so schema changes never stick to a stale cached client
RUN npx prisma generate
RUN NODE_OPTIONS=--max-old-space-size=4096 npm run build

# ── Stage 2: Production ──
FROM node:24-alpine
WORKDIR /app

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

# Playwright's bundled Chromium does not run on Alpine (musl); use the distro build for portal automation.
RUN apk add --no-cache chromium nss freetype harfbuzz ttf-freefont \
  && ln -s "$(command -v chromium-browser || command -v chromium)" /usr/local/bin/portal-chromium
ENV PORTAL_CHROMIUM_PATH=/usr/local/bin/portal-chromium

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/dist ./dist
COPY prisma ./prisma
COPY scripts ./scripts
COPY seed-data ./seed-data

# Git checkouts created with umask 077 can produce root-only runtime files.
RUN chgrp -R appgroup prisma scripts seed-data dist && chmod -R g+rX prisma scripts seed-data dist

RUN mkdir -p uploads logs storage && chown -R appuser:appgroup uploads logs storage

COPY docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod +x /app/docker-entrypoint.sh

USER appuser

EXPOSE 3001
ENTRYPOINT ["/app/docker-entrypoint.sh"]
