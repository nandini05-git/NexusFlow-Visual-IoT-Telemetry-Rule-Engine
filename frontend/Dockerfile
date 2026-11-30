# ==============================================================================
# NexusFlow Frontend Dockerfile (Multi-Stage: Vite Build -> Nginx Unprivileged)
# ==============================================================================

# --- Stage 1: Build Static Assets ---
FROM node:20-alpine AS builder

WORKDIR /app

# Copy dependency specifications
COPY package*.json ./

# Install dependencies (including devDependencies required for Vite build)
RUN npm ci

# Copy frontend source files
COPY . .

# Optional build-time argument to override API URL (default is empty string to use Nginx reverse proxy)
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL

# Build production bundle to /app/dist
RUN npm run build

# --- Stage 2: Serve via Hardened Nginx ---
FROM nginx:alpine AS runner

# Create and configure unprivileged runtime directory permissions for non-root user
RUN touch /var/run/nginx.pid && \
    chown -R nginx:nginx /var/run/nginx.pid /usr/share/nginx/html /var/cache/nginx /var/log/nginx /etc/nginx/conf.d

# Copy custom Nginx configuration proxying /api and /ws to backend container
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy compiled static assets from builder stage
COPY --from=builder --chown=nginx:nginx /app/dist /usr/share/nginx/html

# Switch to standard non-root nginx user (UID 101)
USER nginx

# Expose Nginx unprivileged HTTP port
EXPOSE 8080

# Container healthcheck
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8080/ || exit 1

# Start Nginx in foreground
CMD ["nginx", "-g", "daemon off;"]
