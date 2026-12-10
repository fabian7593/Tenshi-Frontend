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

## La IP del visitante

El backend limita peticiones, escribe la auditoría y lista tus sesiones por IP. Quien lo llama es la web, así que sin
ayuda vería la dirección de la web para todos. La web encuentra al visitante en `X-Forwarded-For` (la entrada que está
`TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` lugares desde la derecha: las de la izquierda las escribe el cliente y nunca se
confía en ellas) y se lo dice al backend de una de dos maneras:

| Manera                                 | Qué envía la web                   | Qué configuras                                                                                                                                                                                             |
| -------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Con una llave compartida (recomendada) | `x-client-ip` y `x-proxy-key`      | El mismo valor aleatorio (32 caracteres o más) en la web como `TENSHI_FRONTEND_TRUSTED_PROXY_KEY` y en el backend como `TENSHI_TRUSTED_PROXY_KEY`, y `SERVER.TRUSTED_CLIENT_IP.ENABLED=true` en el backend |
| Sin llave (por defecto)                | `X-Forwarded-For` con el visitante | `SERVER.TRUST_PROXY` en el backend, como con cualquier proxy                                                                                                                                               |

La llave se queda en el servidor: nunca llega al navegador, a los logs ni al archivo de configuración, y la web quita
cualquier `x-client-ip` o `x-proxy-key` que un visitante intente enviar. El backend cree en `x-client-ip` solo cuando la
llave coincide, así que una llamada que no pasa por la web no puede inventar una IP.

> **¿Cuál elijo?**
>
> - **El backend es privado** (solo la web llega a él, lo habitual y recomendado): sirven las dos. Usa la llave si
>   quieres que el backend ignore cualquier otra fuente de IP; usa `TRUST_PROXY` si prefieres no configurar nada más.
> - **El backend también es público** (una app móvil o un socio lo llama directo): usa la llave. Con `TRUST_PROXY`
>   cualquiera que llegue al backend podría escribir `X-Forwarded-For` y elegir la IP que el backend registra y limita;
>   con la llave solo la web puede decir quién es el visitante, y a los demás se les ve con su dirección real.
>
> Un secreto compartido entre un proxy y su servidor, comprobado en cada llamada, es la forma habitual de confiar en una
> dirección reenviada.

## Varias copias de la web

Puedes correr las copias de la web que necesites detrás de un balanceador: nada queda en la memoria de una copia que otra
necesite. La sesión vive en una cookie sellada, así que cualquier copia la abre, y todas tienen las mismas
`TENSHI_FRONTEND_SESSION_KEYS`.

El único momento en que dos copias pueden tocar lo mismo es la renovación de una sesión vencida: ambas pueden usar el
mismo refresh token casi a la vez. Dentro de una copia eso es una sola llamada (un solo vuelo). Entre copias responde el
backend: un refresh token usado otra vez dentro de `JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS` (10 segundos por defecto, 60 como
máximo) recibe el mismo sucesor en lugar de leerse como un token robado. Es la solución estándar (Auth0 la llama
intervalo de reutilización y Okta, periodo de gracia de la rotación de refresh tokens). **No necesitas Redis ni otro
almacén compartido**, y en la web no hay nada que cambiar. La suite real lo prueba: dos copias, en los puertos 3102 y
3103, renuevan a la vez la misma sesión vencida y las dos siguen con la sesión abierta (`e2e/real/web-copies.spec.ts`).

## Los valores por defecto de la web y el backend

De fábrica la web escucha en el puerto 3001 y el backend en el 3000. En la configuración del backend pon:

| Ajuste del backend            | Valor (desarrollo)                               | Para qué                                                                       |
| ----------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------ |
| `COMPANY.FRONT_END_HOST`      | `http://localhost:3001/`                         | Enlaces de los correos (confirmar, restablecer, invitación) y regreso de OAuth |
| `PAYMENTS.RETURN_URL`         | `http://localhost:3001/billing/return`           | A dónde envía el proveedor al cliente después de pagar                         |
| `PAYMENTS.CANCEL_URL`         | `http://localhost:3001/billing/plans?canceled=1` | A dónde envía al cliente que desiste (ver abajo)                               |
| `OAUTH.FRONTEND_REDIRECT_URL` | `http://localhost:3001/oauth/callback`           | Solo si usas inicio de sesión con Google, GitHub u otros                       |

En producción cambia `http://localhost:3001` por el origen público de la web (el mismo de `TENSHI_FRONTEND_ORIGIN`). **La
ruta de cancelación correcta es `/billing/plans?canceled=1`**: devuelve al cliente a la elección de planes con una nota
corta de que no se cobró nada. `/billing/return` es solo para un pago que se intentó, y lee su resultado del backend.

## Antes de publicar

```bash
npm run tf -- doctor --production
npm run tf -- config check --backend
```

También antes de abrir al público:

- Escribe tus propios términos y política de privacidad en `content/legal/` (`terms.es.md`, `privacy.es.md` y uno más de
  cada uno por idioma: `terms.pt-BR.md`), o apunta `LEGAL` a las páginas de tu sitio. Mientras tanto `/terms` y `/privacy`
  muestran un texto de ejemplo marcado como ejemplo. La imagen de Docker copia la carpeta `content/` del proyecto; con una
  imagen de solo lectura puedes montarla (`content/legal` junto a `server.js`).
- En el backend pon `PAYMENTS.RETURN_URL` en `<origen de la web>/billing/return` y `PAYMENTS.CANCEL_URL` en
  `<origen de la web>/billing/plans?canceled=1` (ver [Pagar](checkout.md)).
- Configura la llave de la IP del visitante en la web y en el backend, o `SERVER.TRUST_PROXY` (ver arriba).
