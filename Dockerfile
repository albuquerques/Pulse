# One image serves both halves: the API process also serves the built web app,
# so the interface and /api/* share an origin with no proxy in between.
FROM node:26-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
# node:26 images ship without corepack, so pnpm is installed explicitly. Keep
# this version equal to "packageManager" in the root package.json.
RUN npm install -g pnpm@12.6.0
WORKDIR /app

# ---- dependencies -----------------------------------------------------------
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# The lockfile is authoritative: a drift fails the build instead of resolving
# something new. minimumReleaseAge is not re-checked for a frozen install.
RUN pnpm install --frozen-lockfile

# ---- build ------------------------------------------------------------------
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/core packages/core
COPY apps/api apps/api
COPY apps/web apps/web
RUN pnpm --filter @pulse/core build \
 && pnpm --filter @pulse/api build \
 && pnpm --filter @pulse/web build

# ---- production dependencies ------------------------------------------------
# Built FROM build, not FROM deps: pnpm deploy copies @pulse/core by its "files"
# field, which is dist/ — so core has to be compiled before this runs.
FROM build AS prod-deps
RUN pnpm --filter @pulse/api --prod deploy /prod/api

# ---- runtime ----------------------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production
# Where index.ts looks for the built web app.
ENV WEB_DIST=/app/web
ENV PORT=8080

COPY --from=prod-deps /prod/api/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/migrations ./migrations
COPY --from=build /app/apps/web/dist ./web

USER node
EXPOSE 8080
CMD ["node", "dist/index.js"]
