# Despliegue

## Compilar y correr

```bash
npm ci
npm run build
npm run start            # node .next/standalone/server.js
```

Entrega las variables de entorno de [configuration.md](configuration.md) en el entorno del proceso. En producción el
arranque se detiene, con los nombres de las variables (nunca sus valores), si alguna falta, es corta, es de desarrollo
o está repetida. `tenshi-frontend-config.json` viaja con el código; usa `tenshi-frontend-config.<entorno>.json` más
`TENSHI_FRONTEND_ENV` para un archivo por entorno. La configuración también se lee al compilar: compila con el mismo
archivo con el que vas a correr.

## Docker

```bash
docker build -t tenshi-frontend .
docker run -p 3001:3001 --env-file .env tenshi-frontend      # ningún secreto vive en la imagen
```

La imagen es multi-etapa, usa la salida standalone, corre con un usuario sin privilegios y tiene una revisión de salud
(`/api/health`).

## Docker Compose

`cp .env.example .env`, completa los valores obligatorios y corre `docker compose up --build`: backend, MariaDB y web.
La imagen del backend se construye desde `../tenshi` o `TENSHI_BACKEND_IMAGE`.

## Detrás de un proxy inverso

Pon la web detrás de un proxy que termine https, fije `X-Forwarded-Host` y agregue la dirección del visitante a
`X-Forwarded-For`. Configura `TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` con el número de proxies. El backend puede quedar en
una red privada; la web solo necesita `TENSHI_API_URL`.

## Varias instancias

La renovación de la sesión es de un solo vuelo dentro de un proceso. Entre instancias, dos pueden renovar el mismo
refresh token casi a la vez, y la rotación de Tenshi 2.1 lo lee como un token robado. Configura
`JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS` en el backend: una renovación del mismo token dentro de esa ventana se responde
otra vez en lugar de revocar la sesión. En la web no hay nada que cambiar.

## Antes de publicar

```bash
npm run tf -- doctor --production
npm run tf -- config check --backend
```

También antes de abrir al público:

- Escribe tus propios términos y política de privacidad en `content/legal/` (`terms.en.md`, `terms.es.md`,
  `privacy.en.md`, `privacy.es.md`), o apunta `LEGAL` a las páginas de tu sitio. Mientras tanto `/terms` y `/privacy`
  muestran un texto de ejemplo marcado como ejemplo. La imagen de Docker copia la carpeta `content/` del proyecto; con una
  imagen de solo lectura puedes montarla (`content/legal` junto a `server.js`).
- En el backend pon `PAYMENTS.RETURN_URL` en `<origen de la web>/billing/return` y `PAYMENTS.CANCEL_URL` en
  `<origen de la web>/billing/plans?canceled=1` (ver [Pagar](checkout.md)).
