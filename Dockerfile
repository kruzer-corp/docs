FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY collections.yml ./
COPY apps apps
COPY packages packages
COPY content content
COPY logo logo
COPY oms oms
COPY plataforma-kruzer plataforma-kruzer
RUN npm run build


FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4400

COPY --from=builder /app/package.json /app/collections.yml ./
COPY --from=builder /app/node_modules node_modules
COPY --from=builder /app/apps apps
COPY --from=builder /app/packages packages
COPY --from=builder /app/.dist .dist

USER 1000

EXPOSE 4400

CMD ["node", "apps/api/server.mjs"]
