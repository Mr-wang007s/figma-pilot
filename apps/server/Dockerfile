# Builder stage
FROM node:20-slim AS builder

WORKDIR /app

# Copy workspace config
COPY package.json package-lock.json ./
COPY turbo.json ./

# Copy only packages/apps needed for server + website build
COPY packages/shared/package.json packages/shared/
COPY packages/shared/tsup.config.ts packages/shared/
COPY packages/mcp-server/package.json packages/mcp-server/
COPY packages/mcp-server/tsup.config.ts packages/mcp-server/
COPY apps/server/package.json apps/server/
COPY apps/website/package.json apps/website/

# Install build tools for native modules (better-sqlite3)
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && \
    rm -rf /var/lib/apt/lists/*

# Install all dependencies (including devDependencies for build)
# Use --legacy-peer-deps for compat; force install esbuild to ensure
# the correct platform-specific binary is available (package-lock.json
# generated on macOS may not include linux-x64 optional deps).
RUN npm ci --legacy-peer-deps && \
    npm install --no-save esbuild@0.27.3

# Copy source code
COPY packages/shared/src/ packages/shared/src/
COPY packages/shared/tsconfig.json packages/shared/
COPY packages/mcp-server/src/ packages/mcp-server/src/
COPY packages/mcp-server/tsconfig.json packages/mcp-server/
COPY apps/server/src/ apps/server/src/
COPY apps/server/tsconfig.json apps/server/
COPY apps/website/ apps/website/

# Build in dependency order: shared → mcp-server → server + website
# Use individual npm scripts to avoid turbo platform binary issues in slim containers
RUN npm run build --workspace=packages/shared && \
    npm run build --workspace=packages/mcp-server && \
    npm run build --workspace=apps/server && \
    npm run build --workspace=apps/website

# Runner stage
FROM node:20-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Copy workspace config for npm workspaces
COPY --from=builder /app/package.json /app/package-lock.json ./

# Copy built packages
COPY --from=builder /app/packages/shared/package.json packages/shared/
COPY --from=builder /app/packages/shared/dist/ packages/shared/dist/
COPY --from=builder /app/packages/mcp-server/package.json packages/mcp-server/
COPY --from=builder /app/packages/mcp-server/dist/ packages/mcp-server/dist/
COPY --from=builder /app/apps/server/package.json apps/server/
COPY --from=builder /app/apps/server/dist/ apps/server/dist/

# Copy website static output to server public directory
COPY --from=builder /app/apps/website/doc_build/ apps/server/public/

# Install production dependencies only
# better-sqlite3 requires node-gyp build tools for native binding
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && \
    npm ci --legacy-peer-deps --omit=dev --workspace=apps/server --workspace=packages/mcp-server --workspace=packages/shared && \
    apt-get purge -y python3 make g++ && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*

# Create persistent data directory for SQLite
RUN mkdir -p /app/data && chown -R node:node /app/data
ENV TOKEN_DB_PATH=/app/data/tokens.db

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "const http=require('http');const r=http.get('http://localhost:3000/health',s=>{process.exit(s.statusCode===200?0:1)});r.on('error',()=>process.exit(1))"

# Start
CMD ["node", "apps/server/dist/main.js"]
