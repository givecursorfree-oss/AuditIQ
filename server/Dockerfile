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
RUN npm run build

# ── Stage 2: Production ──
FROM node:24-alpine
WORKDIR /app

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/dist ./dist
COPY prisma ./prisma
COPY scripts ./scripts
COPY seed-data ./seed-data

# Git checkouts created with umask 077 can produce root-only runtime files.
RUN chgrp -R appgroup prisma scripts seed-data dist && chmod -R g+rX prisma scripts seed-data dist

RUN mkdir -p uploads logs && chown -R appuser:appgroup uploads logs

COPY docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod +x /app/docker-entrypoint.sh

USER appuser

EXPOSE 3001
ENTRYPOINT ["/app/docker-entrypoint.sh"]
