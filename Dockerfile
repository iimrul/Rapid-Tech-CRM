# The CRM as one image: its code, its packages and a finished `next build`.
# deploy/compose.yaml builds and runs it; on the server, deploy/deploy.sh does.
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

# The packages first, so a change to the code alone does not fetch them again.
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY --chown=node:node . .

# The build only needs settings of the right shape. These are placeholders,
# not secrets: the real ones come from the server's .env when the app starts.
RUN DATABASE_URL=postgres://build:build@127.0.0.1:5432/build \
    BETTER_AUTH_SECRET=placeholder-for-the-build-only-not-a-secret \
    BETTER_AUTH_URL=https://build.invalid \
    pnpm exec next build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
