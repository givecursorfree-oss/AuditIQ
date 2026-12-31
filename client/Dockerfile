# ── Stage 1: Build ──
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
ARG VITE_OFFICE_ENABLED=false
RUN NODE_OPTIONS=--max-old-space-size=4096 npm run build

# ── Stage 2: Serve with Nginx ──
FROM nginx:1.27-alpine
RUN apk add --no-cache gettext

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx.https.template /etc/nginx/templates/https.conf.template
COPY nginx.api-http.template /etc/nginx/templates/api-http.conf.template
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

EXPOSE 80 443
ENTRYPOINT ["/docker-entrypoint.sh"]
