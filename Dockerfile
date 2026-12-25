# Only place to bump Node: CI reads it, test/nodeVersion.test.ts ties @types/node to it
ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-alpine AS base
WORKDIR /app

FROM base AS deps
# better-sqlite3 is compiled from source when no prebuild fits
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json ./
# The panel workspace: npm ci installs its build tools too
COPY admin/package.json ./admin/
# The postinstall generates the Prisma client from them
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci

FROM deps AS build
COPY . .
RUN npm run build

# Reuses the native modules compiled in deps: no second install
FROM deps AS prod-deps
RUN npm prune --omit=dev

FROM base AS runner
ENV NODE_ENV=production
COPY --chown=node:node package.json ./
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
# Run as TypeScript (DOT-020), with the Prisma client generated in it
COPY --from=build --chown=node:node /app/src ./src
COPY --chown=node:node node.config.json ./
# The panel, served by the bot
COPY --from=build --chown=node:node /app/admin/dist ./admin/dist
# Read by `prisma migrate deploy` at start
COPY --chown=node:node prisma ./prisma
COPY --chown=node:node prisma.config.ts ./
# Rules quiz hand-signal images, sent as photos
COPY --chown=node:node assets ./assets
# The SQLite volume's mount point: a new named volume takes this owner
RUN mkdir /data && chown node:node /data
USER node
# Health server port
EXPOSE 3004
# Schema, then the quiz bank on a new database, then the bot: any failure stops the start
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && node --config-file src/seed.ts && exec node --config-file src/main.ts"]
