# Builder stage
FROM node:20-slim AS builder

WORKDIR /app

# Copy workspace config
COPY package.json package-lock.json ./
COPY turbo.json ./

# Copy only packages needed for cloud build
COPY packages/shared/package.json packages/shared/
COPY packages/cloud/package.json packages/cloud/

# Install dependencies
RUN npm ci --legacy-peer-deps

# Copy source code
COPY packages/shared/ packages/shared/
COPY packages/cloud/ packages/cloud/

# Build shared first, then cloud
RUN npx turbo build --filter=@figma-pilot/cloud

# Runner stage
FROM node:20-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Copy built artifacts
COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/turbo.json ./
COPY --from=builder /app/packages/shared/package.json packages/shared/
COPY --from=builder /app/packages/shared/dist/ packages/shared/dist/
COPY --from=builder /app/packages/cloud/package.json packages/cloud/
COPY --from=builder /app/packages/cloud/dist/ packages/cloud/dist/

# Install production dependencies only
RUN npm ci --legacy-peer-deps --omit=dev --workspace=packages/cloud --workspace=packages/shared

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "const http=require('http');const r=http.get('http://localhost:3000/health',s=>{process.exit(s.statusCode===200?0:1)});r.on('error',()=>process.exit(1))"

# Start
CMD ["node", "packages/cloud/dist/main.js"]
