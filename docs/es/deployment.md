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
La imagen del backend se construye desde `../backend` (otra carpeta: `TENSHI_BACKEND_CONTEXT`) o se toma de `TENSHI_BACKEND_IMAGE`. Necesita Docker Compose 2.24.4 o más nuevo (`docker compose version`). Tres cosas del backend que Compose no inventa:

- **Su archivo de configuración.** La imagen del backend no trae ninguno y no arranca sin él. Compose monta
  `../backend/tenshi-config.prod.json`, o el archivo que nombres en `TENSHI_BACKEND_CONFIG`.
- **Sus otros secretos**, en `../backend/.env.production` (otro archivo: `TENSHI_BACKEND_ENV_FILE`): las llaves de cifrado del
  segundo paso y de los webhooks, y las llaves de tu proveedor de pagos, tu servicio de correo y tu IA. En producción el backend
  no arranca sin las llaves de cifrado de los módulos que encendiste. Nunca subas ese archivo al repositorio.
- **Sus tablas, la primera vez.** Corre una vez `docker compose run --rm backend npm run setup:prod -- --yes`: crea las tablas y
  el primer administrador, con la contraseña que escribiste en `TENSHI_SUPER_ADMIN_PASSWORD`.

## El candado de tu dominio

En un servidor tuyo (un VPS, por ejemplo), el mismo Compose pone tu app en tu dirección con el candado del navegador (https), y
hace lo mismo con [el dominio de cada empresa](branding-and-agency.md#tu-propio-dominio). Nunca pides un certificado, ni lo
instalas, ni lo renuevas.

1. **Apunta tu nombre al servidor.** En el DNS de tu dominio, un registro `A`: `app.ejemplo.com` con la IP del servidor. Abre los
   puertos 80 y 443 en su cortafuegos.
2. **Escribe dos líneas en `.env`:**

   ```bash
   APP_DOMAIN=app.ejemplo.com
   ACME_EMAIL=tu@ejemplo.com
   ```

3. **Corre `docker compose up -d --build`**, el mismo comando de siempre. Abre `https://app.ejemplo.com`: la primera visita tarda
   unos segundos, las siguientes no.

Qué hacen esas dos líneas: agregan `compose.https.yaml` (de eso se encarga una línea de `.env.example` que no tocas), que pone
[Caddy](https://caddyserver.com) delante de la web. Caddy es un servidor web gratuito que consigue los certificados de Let's
Encrypt y los renueva. La web deja de contestar en el puerto 3001 por su cuenta, los enlaces de los correos usan tu dirección, y
el backend se entera de la IP de cada visitante. Tu proveedor de pagos, tu servicio de
correo y los asistentes de tus clientes también llegan al backend por tu dirección, solo a estos tres lugares:
`/payments/webhooks/`, `/email/webhooks/` y `/mcp`. Nada más del backend está abierto. Con el módulo `mcp`, escribe
`MCP.SERVER.PUBLIC_URL` como `https://app.example.com/mcp` en la configuración del backend.

### Los dominios de las empresas

No hay que instalar nada más. Enciéndelos en el archivo de configuración del backend:

```json
"TENANCY": { "MODE": "multi", "ORG_BRANDING": "white_label", "CUSTOM_DOMAINS": true }
```

y agrega la función `custom_domain` (junto a `white_label`) a los planes que lo incluyen. El nombre al que las empresas apuntan su
CNAME (`CUSTOM_DOMAIN_TARGET`) ya es `APP_DOMAIN`.

Cómo nace un candado: alguien abre `https://app.example.com` por primera vez; Caddy no tiene nada para ese nombre y le pregunta a la
web `GET /api/tls/allowed?domain=app.example.com`; la web le pregunta al backend, que solo dice que sí a un dominio comprobado y en
uso. Así **nadie puede hacer que tu servidor pida certificados de nombres que no son de un cliente**, que es la forma habitual de
agotar los límites de Let's Encrypt. La respuesta es la misma para un nombre que no existe y para uno que espera, y la web la
guarda unos segundos.

> La guía del backend trae un Caddyfile más largo, con una dirección interna que lleva la API key. Es para un frontend que no sabe
> contestar esa pregunta. Esta web sí sabe, así que no lo necesitas, y Caddy nunca ve una llave.

### ¿Cuál elijo?

|                | Caddy (las dos líneas de arriba)                          | Vercel                                                        | Cloudflare for SaaS                                                         |
| -------------- | --------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Elígelo cuando | tienes un servidor tuyo. **Lo más sencillo para empezar** | la web ya está en Vercel                                      | ya usas Cloudflare, o necesitas su protección y velocidad en muchos países  |
| Tu dirección   | `APP_DOMAIN`                                              | el dominio del proyecto                                       | tu zona en Cloudflare                                                       |
| Cada empresa   | nada que hacer                                            | tu backend agrega el dominio al proyecto con la API de Vercel | tu backend crea un «custom hostname» con la API de Cloudflare               |
| Costo          | gratis                                                    | en el plan, con un límite (mira su página)                    | una cantidad gratis y luego un precio por cada uno (mira su página)         |
| En la web      | nada                                                      | `TENSHI_FRONTEND_ORIGIN` con tu dirección                     | lo mismo, y la visita tiene que conservar el nombre de la empresa en `Host` |

Con Vercel y Cloudflare, el backend le avisa a tu código cuándo llamarlos con sus eventos `organization.domain_verified`
(agregarlo) y `organization.domain_failed` u `organization.updated` (quitarlo): mira la guía del backend, «Dominio propio». Pon en
`TENANCY.CUSTOM_DOMAIN_TARGET` el nombre que te den.

**¿Es estándar?** Sí. Un certificado a demanda con una pregunta antes es como lo hacen con Caddy los productos white label pequeños
y medianos; los grandes usan Cloudflare for SaaS o el alojamiento donde están.

### Si algo no funciona

| Lo que ves                                                            | Qué es                                                                                                                |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `set ACME_EMAIL in .env` al arrancar                                  | una de las dos líneas está vacía. Escribe las dos, o deja las dos vacías para correr sin Caddy                        |
| `unknown tag !reset` o algo parecido                                  | Docker Compose es anterior a 2.24.4: actualízalo                                                                      |
| Tu dirección no abre, o el navegador avisa                            | el nombre todavía no apunta al servidor, o los puertos 80 y 443 están cerrados. `docker compose logs caddy` dice cuál |
| El dominio de una empresa dice «Esta dirección todavía no está lista» | el nombre llega, pero el backend no lo tiene comprobado: mira **Empresa > Marca** de esa empresa                      |
| El dominio de una empresa ni siquiera conecta                         | el CNAME no apunta aquí, o el dominio todavía no está comprobado                                                      |

Conserva estos volúmenes, y nunca los borres con `docker compose down -v`:

| Volumen         | Qué tiene                                                          |
| --------------- | ------------------------------------------------------------------ |
| `db-data`       | La base de datos: todo                                             |
| `backend-files` | Los archivos que subió la gente                                    |
| `caddy-data`    | Los certificados. Sin él, cada reinicio los pediría todos otra vez |

Los dos primeros van en tus respaldos: [Respaldos](https://github.com/fabian7593/Tenshi-Backend/blob/main/docs/es/DEPLOYMENT.md#respaldos).

## Detrás de un proxy inverso

Si ya tienes un proxy (Nginx, un balanceador), deja `APP_DOMAIN` vacío y pon la web detrás de él. El proxy termina https y hace
dos cosas:

- envía el nombre que escribió el visitante, en `Host` o en `X-Forwarded-Host`. Es lo que distingue el dominio de una empresa de
  la dirección principal. El proxy tiene que **escribir** `X-Forwarded-Host`, nunca dejar pasar el del visitante;
- agrega la dirección del visitante a `X-Forwarded-For`, con `TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` igual al número de proxies.

El backend puede quedar en una red privada; la web solo necesita `TENSHI_API_URL`. **Los avisos de los proveedores de pago**
(Stripe, PayPal…) van al backend, no a la web: con el backend en una red privada dale un nombre propio en el proxy, con solo las
direcciones de los webhooks abiertas ([Pagar](checkout.md)).

Con los dominios de las empresas encendidos, un nombre que no es `TENSHI_FRONTEND_ORIGIN` ni un dominio comprobado recibe la página
«Esta dirección todavía no está lista». Así que abre la app en la dirección que escribiste en `TENSHI_FRONTEND_ORIGIN`, también en
tus pruebas (`localhost` y una IP siempre cuentan como la dirección principal).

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

Cada copia recuerda hasta 30 segundos de qué empresa es un dominio. Un dominio que una empresa quita se cierra al instante en la
copia que lo quitó, y en las demás cuando pasan esos segundos.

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

Las dos son direcciones del sitio principal. Quien paga desde el dominio de una empresa vuelve a ese dominio: la web se lo dice al
backend con `return_host`, y el backend lo acepta solo cuando es el dominio comprobado de la empresa que paga. No hay nada que
configurar.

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
- Configura la llave de la IP del visitante en la web y en el backend, o `SERVER.TRUST_PROXY` (ver arriba). Con `APP_DOMAIN` ya
  queda hecho.
- Si tus empresas usan su propio dominio, conecta primero uno tuyo (`app.` y un nombre que tengas) y sigue los tres pasos como lo
  haría un cliente, con el candado al final.
