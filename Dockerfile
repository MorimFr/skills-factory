# A tela é igual em qualquer processador: só a imagem final muda de arquitetura.
FROM --platform=$BUILDPLATFORM node:24-alpine AS tela
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY src src
COPY server server
RUN npm run build:server

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/dados DROP_ROOT=1
COPY package.json ./
COPY server/app.ts server/main.ts server/
COPY --from=tela /app/dist dist
EXPOSE 8080
VOLUME /dados
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=1s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server/main.ts"]
