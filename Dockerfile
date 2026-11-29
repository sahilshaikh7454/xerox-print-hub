# syntax=docker/dockerfile:1.7
FROM node:24.16.0-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*

FROM base AS build
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --include=dev
COPY . .
ENV NODE_OPTIONS=--max-old-space-size=1536
RUN npm run build

FROM base AS dependencies
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev && npm exec --offline prisma generate

FROM base AS runtime
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NODE_OPTIONS=--max-old-space-size=448 TZ=Asia/Kolkata HOME=/tmp
RUN apt-get update && apt-get install -y --no-install-recommends curl gnupg tzdata \
  && install -d /etc/apt/keyrings \
  && curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc -o /etc/apt/keyrings/postgresql.asc \
  && echo 'deb [signed-by=/etc/apt/keyrings/postgresql.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main' >/etc/apt/sources.list.d/postgresql.list \
  && apt-get update && apt-get install -y --no-install-recommends postgresql-client-16 libreoffice-writer libreoffice-calc libreoffice-impress fonts-noto-core fonts-liberation fonts-crosextra-carlito fonts-crosextra-caladea \
  && apt-get purge -y --auto-remove gnupg && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node prisma ./prisma
COPY --chown=node:node src ./src
COPY --chown=node:node worker ./worker
COPY --chown=node:node deploy ./deploy
COPY --chown=node:node tsconfig.json package.json ./
RUN mkdir -p /data/uploads /data/backups && chown -R node:node /data
USER node
EXPOSE 3000
ENTRYPOINT ["sh","/app/deploy/entrypoint.sh"]
CMD ["server"]
