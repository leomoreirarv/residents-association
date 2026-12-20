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

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /code/dist /usr/share/nginx/html

EXPOSE 80
