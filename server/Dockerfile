FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
# T008: the API uses one runtime package (ts-fsrs). Production dependencies only, no install scripts.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY src/data.js src/learning-worlds.js src/engine.js src/curriculum.js src/placement.js ./src/
COPY src/english-content.js ./src/
COPY src/ai-content.js ./src/
COPY src/coding-content.js ./src/
COPY src/thinking-content.js ./src/
COPY src/narratives.js ./src/
COPY src/age-challenges.js src/platform-engines.js src/grades.js src/presentation.js ./src/
COPY shared/data/skills.json shared/data/design_tokens.json ./shared/data/
COPY shared/data/engine_registry.json ./shared/data/
COPY shared/data/activity_catalog.md shared/data/constitution.json ./shared/data/
COPY server ./server
COPY scripts/record-generator-runs.mjs ./scripts/
RUN mkdir /data && chown node:node /data
USER node
ENV PORT=3001 DB_FILE=/data/kids.db NODE_ENV=production
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s CMD wget -q -O /dev/null http://127.0.0.1:3001/api/health || exit 1
CMD ["node","server/app.mjs"]
