# ============================================================
# TELEGRAM PARSER - Cloud Run Dockerfile
# ============================================================
# 
# Build: docker build -t telegram-parser .
# Run:   docker run -p 8080:8080 -e TELEGRAM_BOT_TOKEN=xxx telegram-parser
#
# ============================================================

FROM node:20-slim

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy TypeScript config and source
COPY tsconfig.json ./
COPY src ./src

# Install dev dependencies for build, then remove
RUN npm install typescript @types/node @types/express && \
    npm run build && \
    npm prune --production

# Expose port (Cloud Run uses PORT env var)
EXPOSE 8080

# Run the compiled app
CMD ["node", "dist/index.js"]
