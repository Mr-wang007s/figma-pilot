# Builder stage
FROM node:20-slim AS builder

WORKDIR /app

# Copy workspace config
COPY package.json package-lock.json ./
COPY turbo.json ./

# Copy only packages/apps needed for cloud build
COPY packages/shared/package.json packages/shared/
COPY packages/shared/tsup.config.ts packages/shared/
COPY packages/mcp-server/package.json packages/mcp-server/
COPY packages/mcp-server/tsup.config.ts packages/mcp-server/
COPY apps/cloud/package.json apps/cloud/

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
COPY apps/cloud/src/ apps/cloud/src/
COPY apps/cloud/tsconfig.json apps/cloud/

# Build in dependency order: shared → mcp-server → cloud
# Use individual npm scripts to avoid turbo platform binary issues in slim containers
RUN npm run build --workspace=packages/shared && \
    npm run build --workspace=packages/mcp-server && \
    npm run build --workspace=apps/cloud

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
COPY --from=builder /app/apps/cloud/package.json apps/cloud/
COPY --from=builder /app/apps/cloud/dist/ apps/cloud/dist/

# Install production dependencies only
RUN npm ci --legacy-peer-deps --omit=dev --workspace=apps/cloud --workspace=packages/mcp-server --workspace=packages/shared

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "const http=require('http');const r=http.get('http://localhost:3000/health',s=>{process.exit(s.statusCode===200?0:1)});r.on('error',()=>process.exit(1))"

# Start
CMD ["node", "apps/cloud/dist/main.js"]
