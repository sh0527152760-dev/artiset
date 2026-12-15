# Production image: docker build -t artiset . && docker run --env-file .env -p 3000:3000 artiset
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app ./
EXPOSE 3000
# apply migrations, then start
CMD ["sh", "-c", "npx drizzle-kit migrate && npx next start -p 3000"]
