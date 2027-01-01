FROM node:22-alpine AS base
ARG APP_NAME=frontend
ARG PORT=3000

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json tsconfig.base.json turbo.json ./
COPY packages ./packages
COPY apps/${APP_NAME} ./apps/${APP_NAME}

RUN npm install --workspaces --include-workspace-root
RUN npm run build --workspace=@jd/shared \
    && npm run build --workspace=@jd/validators \
    && npm run build --workspace=@jd/ui \
    && npm run build --workspace=@jd/api-client \
    && npm run build --workspace=@jd/${APP_NAME}

EXPOSE ${PORT}
ENV PORT=${PORT}
CMD ["sh", "-c", "npm run start --workspace=@jd/${APP_NAME}"]
