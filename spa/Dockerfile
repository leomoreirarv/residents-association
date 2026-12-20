# Stage 1: build the static files with Node.
FROM node:22-alpine AS build

WORKDIR /code

# Install packages first, so Docker can cache this layer.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: serve the files with nginx. Node is not in the final image.
FROM nginx:1.27-alpine

# The nginx image fills in ${API_UPSTREAM} in this template when the container starts.
ENV API_UPSTREAM=http://api:8000
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

# This script sets up DNS and the password before nginx starts.
COPY docker-entrypoint.d/15-auth-and-dns.sh /docker-entrypoint.d/15-auth-and-dns.sh
RUN chmod 755 /docker-entrypoint.d/15-auth-and-dns.sh

COPY --from=build /code/dist /usr/share/nginx/html

EXPOSE 80
