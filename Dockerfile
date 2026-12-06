# Build everything once, then copy only what runs into a small image.
FROM node:24-slim AS build
WORKDIR /app

# Manifests first: the dependency layer is reused until a package.json changes
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/checks/package.json packages/checks/
COPY apps/api/package.json apps/api/
COPY apps/probe/package.json apps/probe/
COPY apps/web/package.json apps/web/
RUN npm ci

COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
ENV NODE_ENV=production \
    API_PORT=3000
WORKDIR /app

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/packages/checks/package.json packages/checks/
COPY --from=build /app/packages/checks/dist packages/checks/dist
COPY --from=build /app/apps/api/package.json apps/api/
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/api/drizzle apps/api/drizzle
COPY --from=build /app/apps/web/dist apps/web/dist
COPY --from=build /app/apps/probe/dist apps/probe/dist

# Only used when DATABASE_URL is not set (embedded PGlite)
RUN mkdir -p /app/apps/api/.data && chown node:node /app/apps/api/.data
WORKDIR /app/apps/api
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health > /dev/null || exit 1
CMD ["node", "--max-old-space-size=128", "--max-semi-space-size=2", "--enable-source-maps", "dist/main.js"]
