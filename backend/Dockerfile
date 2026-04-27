FROM node:20-alpine AS builder

WORKDIR /app

# Install native dependencies required for some npm modules (e.g. bcrypt)
RUN apk add --no-cache make gcc g++ python3

# Copy package and lock files
COPY package*.json ./

# Install all dependencies (including dev for tsc)
RUN npm ci

# Copy source code and config files
COPY . .

# Generate Prisma Client
RUN npm run generate

# Build TypeScript code
RUN npm run build

# --- Production Image ---
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Copy only package files to install production dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy generated Prisma artifacts from builder
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/prisma ./prisma

# Copy built code from builder
COPY --from=builder /app/dist ./dist

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001
USER nodejs

# Expose API port
EXPOSE 5000

# Specify start command
CMD ["npm", "run", "start"]
