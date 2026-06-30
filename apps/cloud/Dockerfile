# ============================================
# Figma Pilot — Cloud Service Dockerfile
# Multi-stage build: builder → runner
# ============================================

# ---------- Builder stage ----------
FROM node:20-slim AS builder

WORKDIR /app

# 1) Copy lockfiles first (maximizes Docker layer cache)
COPY package.json package-lock.json turbo.json ./

# 2) Copy ALL workspace package.json files (npm ci needs full workspace graph)
COPY packages/shared/package.json packages/shared/
COPY packages/mcp-server/package.json packages/mcp-server/
COPY packages/relay/package.json packages/relay/
COPY packages/plugin/package.json packages/plugin/
COPY apps/cloud/package.json apps/cloud/
COPY apps/figma-plugin/package.json apps/figma-plugin/
COPY apps/local/package.json apps/local/

# 3) Install ALL dependencies (dev included — needed for tsc build)
RUN npm ci --legacy-peer-deps

# 4) Copy source code for cloud and its deps only
COPY packages/shared/ packages/shared/
COPY packages/mcp-server/ packages/mcp-server/
COPY apps/cloud/ apps/cloud/

# 5) Build dependency chain: shared → mcp-server → cloud
RUN npx turbo build --filter=@vibe-design/cloud-app

# ---------- Runner stage ----------
FROM node:20-slim AS runner

WORKDIR /app

# Non-root user for security
RUN addgroup --system appgroup && adduser --system --ingroup appgroup appuser

ENV NODE_ENV=production

# Copy workspace scaffolding
COPY --from=builder /app/package.json /app/package-lock.json /app/turbo.json ./

# Copy ALL workspace package.json stubs (npm ci needs the full workspace graph
# even if we only install deps for a subset of workspaces)
COPY --from=builder /app/packages/shared/package.json packages/shared/
COPY --from=builder /app/packages/mcp-server/package.json packages/mcp-server/
COPY --from=builder /app/packages/relay/package.json packages/relay/
COPY --from=builder /app/packages/plugin/package.json packages/plugin/
COPY --from=builder /app/apps/cloud/package.json apps/cloud/
COPY --from=builder /app/apps/figma-plugin/package.json apps/figma-plugin/
COPY --from=builder /app/apps/local/package.json apps/local/

# Copy built dist artifacts only (no source code in production)
COPY --from=builder /app/packages/shared/dist/ packages/shared/dist/
COPY --from=builder /app/packages/mcp-server/dist/ packages/mcp-server/dist/
COPY --from=builder /app/apps/cloud/dist/ apps/cloud/dist/

# Install production dependencies only
RUN npm ci --legacy-peer-deps --omit=dev \
      --workspace=apps/cloud \
      --workspace=packages/mcp-server \
      --workspace=packages/shared \
    && npm cache clean --force

# Switch to non-root user
USER appuser

# Railway injects PORT at runtime — default to 3000
EXPOSE ${PORT:-3000}

# Health check (uses PORT env var)
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "const p=process.env.PORT||3000;const http=require('http');http.get('http://localhost:'+p+'/health',r=>{process.exit(r.statusCode===200?0:1)}).on('error',()=>process.exit(1))"

CMD ["node", "apps/cloud/dist/main.js"]
