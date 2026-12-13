FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
COPY packages/shared-domain/package.json packages/shared-domain/
RUN npm ci
COPY frontend frontend
COPY backend backend
COPY packages/shared-domain packages/shared-domain
RUN npm run build && npm run build:backend && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 FRONTEND_DIST=/app/frontend/dist
COPY --chown=node:node --from=build /app/node_modules node_modules
COPY --chown=node:node --from=build /app/backend/package.json backend/package.json
COPY --chown=node:node --from=build /app/backend/dist backend/dist
COPY --chown=node:node --from=build /app/frontend/dist frontend/dist
COPY --chown=node:node --from=build /app/packages/shared-domain/package.json packages/shared-domain/package.json
COPY --chown=node:node --from=build /app/packages/shared-domain/dist packages/shared-domain/dist
USER node
EXPOSE 3000
CMD ["node", "backend/dist/main.js"]
