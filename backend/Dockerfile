# Build: only the production packages. Tests run in the workflow, because the MongoDB used by them has no Alpine build.
FROM node:24-alpine AS builder
WORKDIR /app
COPY package*.json .npmrc ./
RUN npm ci --omit=dev --ignore-scripts

# Run: Chainguard node (distroless, non-root).
FROM cgr.dev/chainguard/node:latest AS runner
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
ENV NODE_ENV=production
EXPOSE 5000
# Chainguard's entrypoint is /usr/bin/node, so CMD is just the script.
CMD ["/app/src/index.js"]
