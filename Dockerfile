# The CRM as one image: its code, its packages and a finished `next build`.
# scripts/deploy.ps1 builds it on the PC and sends it to the server, which has
# too little memory to build it; deploy/compose.yaml runs it there.
FROM node:22-bookworm-slim

ENV NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0

# pnpm, the version package.json names. The app runs as the user node and
# keeps attached files in /data/files, a volume in compose.yaml.
RUN corepack enable \
    && mkdir -p /app /data/files \
    && chown node:node /app /data/files

WORKDIR /app
USER node

# The packages first, so a change to the code alone neither fetches them again
# nor sends them to the server again. What pnpm downloaded for this is removed
# in the same step: the running app does not use it, and it would be sent too.
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile \
    && rm -rf /home/node/.cache/pnpm /home/node/.local/share/pnpm

COPY --chown=node:node . .

# The build only needs settings of the right shape. These are placeholders,
# not secrets: the real ones come from the server's .env when the app starts.
# Its cache (over 90 MB) helps only a next build in the same folder.
RUN DATABASE_URL=postgres://build:build@127.0.0.1:5432/build \
    BETTER_AUTH_SECRET=placeholder-for-the-build-only-not-a-secret \
    BETTER_AUTH_URL=https://build.invalid \
    pnpm exec next build \
    && rm -rf .next/cache

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
