# ========================================================
# CodesSeven Technologies CRM - Frontend Dockerfile
# Production Vite + Nginx Multi-Stage Build
# ========================================================

# Stage 1: Build React SPA
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY tsconfig*.json ./
COPY tailwind.config.js ./
COPY postcss.config.js ./
COPY vite.config.ts ./
COPY index.html ./

# Install dependencies
RUN npm ci

# Copy source and static files
COPY src ./src/
COPY public ./public/

# Configure production environment variables for Vite
ENV VITE_API_URL=/api
ENV VITE_APP_NAME="CodesSeven CRM"

# Build production bundle
RUN npm run build

# ========================================================
# Stage 2: Production Nginx Server
# ========================================================
FROM nginx:alpine

# Remove default nginx html
RUN rm -rf /usr/share/nginx/html/*

# Copy built SPA files
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy custom Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose HTTP port
EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
