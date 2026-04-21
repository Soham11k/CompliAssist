# Build frontend, then run Node API + static dist
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY backend ./backend
COPY shared ./shared
COPY --from=build /app/dist ./dist
EXPOSE 8787
CMD ["node", "backend/server.js"]
