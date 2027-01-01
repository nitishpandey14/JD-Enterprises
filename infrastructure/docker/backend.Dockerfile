FROM node:22-alpine AS base
WORKDIR /app

COPY package.json tsconfig.base.json turbo.json ./
COPY packages ./packages
COPY apps/backend ./apps/backend

RUN npm install --workspaces --include-workspace-root
RUN npm run build --workspace=@jd/shared \
    && npm run build --workspace=@jd/validators \
    && npm run build --workspace=@jd/database \
    && npm run build --workspace=@jd/backend

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=base /app/package.json ./
COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/packages ./packages
COPY --from=base /app/apps/backend ./apps/backend

EXPOSE 4000
CMD ["node", "apps/backend/dist/index.js"]
