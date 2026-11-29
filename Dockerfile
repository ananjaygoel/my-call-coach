FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY src/features/my-call-coach ./src/features/my-call-coach
COPY round2-demo/demo ./round2-demo/demo
RUN npm run build

FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/round2-demo/demo/index.html ./round2-demo/demo/index.html
COPY --from=build /app/round2-demo/demo/clips ./round2-demo/demo/clips
USER node
EXPOSE 3000
CMD ["node", "dist/server.mjs"]
