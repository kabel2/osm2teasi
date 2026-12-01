# The pages are built in the first stage (npm run build) and served by
# nginx in the second.
FROM node:24-alpine AS build
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
RUN apk add --no-cache iproute2-tc
COPY --chmod=755 shape.sh /docker-entrypoint.d/05-shape.sh
COPY --chmod=755 reload.sh /docker-entrypoint.d/90-reload.sh
COPY --from=build /web/dist /usr/share/nginx/html
