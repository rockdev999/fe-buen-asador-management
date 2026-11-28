# ---------- Etapa 1: compilar (Vite) ----------
# Vite 8 requiere Node >= 20.19 / 22.12; se usa Node 22 LTS.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV VITE_API_URL=/api VITE_ASSETS_URL=
RUN npm run build

# ---------- Etapa 2: Nginx ----------
# La configuración de Nginx (proxy /api, SSE, /uploads, fallback del SPA) la
# monta el instalador; esta imagen solo contiene los archivos estáticos.
FROM nginx:1.27-alpine
ENV TZ=America/La_Paz
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
