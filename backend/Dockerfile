# ==============================================================================
# NexusFlow Backend Dockerfile (Multi-Stage / Hardened Alpine)
# ==============================================================================

FROM node:20-alpine AS runner

WORKDIR /app

# Set production environment
ENV NODE_ENV=production

# Install curl / wget for container health checks
RUN apk add --no-cache curl wget

# Create non-root system user and group for hardened execution
RUN addgroup -S nexusgroup && adduser -S nexususer -G nexusgroup

# Copy dependency manifests
COPY package*.json ./

# Install only production dependencies
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source code with non-root ownership
COPY --chown=nexususer:nexusgroup . .

# Switch to unprivileged non-root user
USER nexususer

# Expose backend REST and WebSocket port
EXPOSE 5000

# Container healthcheck against /api/health
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:5000/api/health || exit 1

# Start production server
CMD ["node", "server.js"]
