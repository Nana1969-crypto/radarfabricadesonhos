FROM node:22-bookworm-slim AS montagem
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
ENV NODE_ENV=production PASTA_DADOS=/dados PORT=3000 HOST=0.0.0.0 TZ=America/Sao_Paulo
WORKDIR /app
COPY --from=montagem --chown=node:node /app/node_modules ./node_modules
COPY --from=montagem --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node servidor ./servidor
RUN mkdir /dados && chown node:node /dados
USER node
VOLUME /dados
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/api/saude').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "servidor/index.ts"]
