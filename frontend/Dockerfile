# Build: Vite puts the finished site into dist/.
FROM node:24-alpine AS builder
WORKDIR /app
COPY package*.json .npmrc ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# Run: Chainguard node (distroless, non-root). Only dist/ and a server without dependencies.
FROM cgr.dev/chainguard/node:latest AS runner
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/serve.mjs ./serve.mjs
ENV NODE_ENV=production
EXPOSE 3000
# Chainguard's entrypoint is /usr/bin/node, so CMD is just the script.
CMD ["/app/serve.mjs"]
