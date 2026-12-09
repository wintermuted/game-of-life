FROM node:22.22.2-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY src ./src
COPY cloudflare/src ./cloudflare/src
COPY migrations ./migrations
USER node
CMD ["npm", "start"]
