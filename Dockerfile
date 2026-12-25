# Tenshi Frontend image: multi-stage, Next.js standalone output, non-root user, health check.
#   docker build -t tenshi-frontend .
#   docker run -p 3001:3001 --env-file .env tenshi-frontend     (see .env.example; no secret lives in the image)

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build
# The legal texts and the words of the landing (content/) are read when a page is asked for; the folders may be empty
RUN mkdir -p content/legal content/landing

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3001 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/content ./content
# libvips (LGPL) is not used: images are not optimized (next.config.ts)
RUN rm -rf node_modules/@img node_modules/sharp
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]