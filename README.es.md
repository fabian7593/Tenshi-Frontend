# Tenshi Web

La aplicación web de [Tenshi](https://github.com/fabian7593/Tenshi-Backend): un front end Next.js que habla con el
backend solo desde su propio servidor (backend-for-frontend), con cookies de sesión selladas y `httpOnly`, una
Content-Security-Policy estricta y ningún secreto en el navegador.

> **Estado: fase 1a (base).** Ya están entrar, el paso del código 2FA, salir, el shell (barra lateral, barra
> superior, estructura de teléfono, paleta de comandos), los temas claro y oscuro, inglés y español, y el inicio de
> cada área. Las pantallas de cuenta y plataforma llegan en la fase 1b. Las especificaciones de
> [`specs/`](specs/README.md) son la fuente de verdad.

## Requisitos

Node.js 22.13 o más nuevo (el CI corre 22, 24 y 26) y un backend de Tenshi en marcha (2.1 para la rotación del
refresh token y `GET /me/context`).

## Correrla en tu máquina junto a un backend local

1. Arranca el backend de Tenshi (escucha en el puerto 3000 por defecto) con su base de datos.
2. En esta carpeta:

   ```bash
   npm ci
   cp .env.example .env.local      # y edita los valores (ver abajo)
   npm run tw -- doctor            # solo nombres, nunca valores
   npm run dev                     # http://localhost:3001 (PORT=3301 npm run dev para cambiarlo)
   ```

3. `.env.local` necesita estas variables:

   | Variable                  | Qué poner                                                                 |
   | ------------------------- | ------------------------------------------------------------------------- |
   | `TENSHI_API_URL`          | Dirección del backend, por ejemplo `http://localhost:3000`                |
   | `TENSHI_API_KEY`          | La misma clave que el backend espera en `x-api-key` (su `SECRET_API_KEY`) |
   | `TENSHI_WEB_SESSION_KEYS` | `id:base64` con 32 bytes aleatorios (el comando está en `.env.example`)   |
   | `TENSHI_WEB_ORIGIN`       | `http://localhost:3001` (la dirección de esta web)                        |

   Las demás variables tienen valor por defecto. En producción el arranque se detiene con los nombres de los
   problemas.

4. Abre `http://localhost:3001/sign-in` y entra con un usuario de tu backend.

En PowerShell hay que poner el doble guion entre comillas: `npm run tw '--' doctor`.

Todo junto (backend, MariaDB y web): `cp .env.example .env`, completa los valores obligatorios y
`docker compose up --build` (la imagen del backend se construye desde `../tenshi` o `TENSHI_BACKEND_IMAGE`).

## Configuración

Las variables son las del [README en inglés](README.md#configuration), incluidas `TENSHI_WEB_TRUSTED_PROXY_HOPS` y `TENSHI_WEB_OAUTH_PROVIDERS` (botones de acceso social: `google`, `github`, `linkedin`; el backend debe redirigir a `<origen>/oauth/callback`)
(proxies inversos delante de la web, por defecto 1: la IP del visitante es la entrada de `X-Forwarded-For` que está
esa cantidad de lugares desde la derecha; nunca la de más a la izquierda). En producción el arranque se detiene, con
los nombres de las variables (nunca sus valores), si alguna falta, es corta, es de desarrollo o está repetida.

## Despliegue con varias instancias

La renovación de la sesión es de un solo vuelo dentro de un proceso. Entre instancias, dos pueden renovar el mismo
refresh token casi a la vez y, con la rotación de Tenshi 2.1, eso parece un token robado. Configura
`JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS` en el backend (Tenshi 2.1): una renovación del mismo token dentro de esa
ventana se responde otra vez en lugar de revocar la sesión. En la web no hay nada que cambiar.

## Comandos

Ver la tabla de [README.md](README.md#commands): `typecheck`, `lint`, `test:coverage`, `e2e`, `messages`,
`licenses`, `secret-scan` y `npm run tw -- doctor | contract sync | check`. Los e2e usan los navegadores ya
instalados (`PLAYWRIGHT_BROWSERS_PATH`) y el backend falso de `e2e/mock-backend`.

## Seguridad y contribuciones

Ver [`specs/020-security.md`](specs/020-security.md). Primero la especificación, después el código. Firma cada commit
(`git commit -s`, DCO). Licencia: Apache-2.0 ([`LICENSE`](LICENSE), [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)).
