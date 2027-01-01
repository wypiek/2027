# syntax=docker/dockerfile:1
# Builds the site and its API into one small image. Caddy is not in here: it runs on the host (see Caddyfile).
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# What the server itself needs, without the things that only built the site.
FROM node:22-slim AS modules
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:22-slim
ENV NODE_ENV=production PORT=2027 DATA_DIR=/data
WORKDIR /app
COPY --from=modules /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/dist ./dist
COPY --from=build /app/server/migrations ./server/migrations
COPY --from=build /app/server/demo/photos ./server/demo/photos
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 2027
HEALTHCHECK --interval=15s --timeout=4s --start-period=25s --start-interval=1s CMD ["node", "-e", "fetch('http://127.0.0.1:2027/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/server/index.js"]
