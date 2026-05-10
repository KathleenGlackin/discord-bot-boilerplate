FROM node:22-bullseye-slim

WORKDIR /app

ENV NODE_ENV=production

# Install PostgreSQL client tools (for pg_restore / pg_dump), then install deps
COPY package*.json ./
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates postgresql-client \
  && rm -rf /var/lib/apt/lists/* \
  && npm ci --only=production

# Non-root user for security
RUN useradd --system --create-home --home-dir /home/appuser appuser \
  && chown -R appuser:appuser /app

COPY --chown=appuser:appuser . .

USER appuser

CMD ["npm", "start"]
