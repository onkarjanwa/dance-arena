# syntax=docker/dockerfile:1.7
# One Dockerfile for everything (decision D-021):
#   dev      source is bind-mounted; used by `docker compose up` for web and api
#   build    checks and builds the site and the API
#   runtime  small production image: Node + built API + built site, non-root
#   qa       adds Chromium to drive the real page in a browser
# Behind a TLS-inspecting proxy, pass its CA as a build secret:
#   docker build --secret id=extra_ca,src=/path/to/ca.crt .
ARG NODE_IMAGE=node:24-bookworm-slim

FROM ${NODE_IMAGE} AS base
WORKDIR /app
ENV npm_config_update_notifier=false npm_config_fund=false npm_config_audit=false

FROM base AS deps
COPY package.json package-lock.json .npmrc ./
COPY packages/core/package.json packages/core/
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
RUN --mount=type=cache,target=/root/.npm --mount=type=secret,id=extra_ca,required=false \
  sh -c '[ -f /run/secrets/extra_ca ] && export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; npm ci'

FROM deps AS dev
COPY . .
EXPOSE 5173 8787

FROM deps AS build
COPY . .
RUN npm run typecheck && npm test && npm run build && npm run size

FROM base AS prod-deps
COPY package.json package-lock.json .npmrc ./
COPY packages/core/package.json packages/core/
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
RUN --mount=type=cache,target=/root/.npm --mount=type=secret,id=extra_ca,required=false \
  sh -c '[ -f /run/secrets/extra_ca ] && export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; npm ci --omit=dev'

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production PORT=8787 STATIC_DIR=/app/public
WORKDIR /app/apps/api
COPY --from=prod-deps --chown=node:node /app/node_modules /app/node_modules
COPY --from=build --chown=node:node /app/apps/api/dist ./dist
COPY --from=build --chown=node:node /app/apps/api/migrations ./migrations
COPY --from=build --chown=node:node /app/apps/api/package.json ./package.json
COPY --from=build --chown=node:node /app/apps/web/dist /app/public
USER node
EXPOSE 8787
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8787/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "dist/main.js"]

FROM deps AS qa
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-noto-color-emoji \
  && rm -rf /var/lib/apt/lists/*
ENV CHROME_PATH=/usr/bin/chromium
COPY . .
CMD ["npm", "run", "qa"]
