# ========================================================
# CodesSeven Technologies CRM - Backend Dockerfile
# Production Multi-Stage Node.js Build
# ========================================================

# Stage 1: Build & Prisma Generate
FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache python3 make g++

# Copy package manifests
COPY package*.json ./
COPY tsconfig.json ./
COPY prisma ./prisma/

# Install all dependencies
RUN npm ci

# Generate Prisma Client
RUN npx prisma generate

# Copy application source code and local brand assets
COPY src ./src/
COPY brand-assets ./brand-assets/

# Build TypeScript to production JavaScript
RUN npm run build

# ========================================================
# Stage 2: Production Runner
# ========================================================
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5050

# Install runtime utilities
RUN apk add --no-cache bash curl openssl

# Copy package manifests and production dependencies
COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force

# Copy built artifacts and Prisma client from builder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

# Copy brand assets
COPY --from=builder /app/brand-assets ./brand-assets
COPY --from=builder /app/brand-assets ./dist/brand-assets

# Create upload and storage directories
RUN mkdir -p uploads private_storage storage/documents storage/invoices storage/proposals storage/quotations backups

# Expose API port
EXPOSE 5050

# Healthcheck
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:${PORT:-5050}/api/health || exit 1

# Start backend server
CMD ["node", "dist/server.js"]
