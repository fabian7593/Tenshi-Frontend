# Configuración

Hay dos lugares y la regla es simple: **el archivo guarda lo que se muestra; el entorno guarda lo que es secreto.**

| Dónde                               | Qué                                                                                    |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| `tenshi-frontend-config.json`       | Marca, aspecto, estructura, funciones, idiomas. Parte llega al navegador: sin secretos |
| Entorno (`.env.local`, el servidor) | Dirección del backend, llave de la API, llaves de sesión, origen, proxies, logs        |

## `tenshi-frontend-config.json`

Cada clave tiene valor por defecto, así que basta un archivo pequeño. El editor lo completa con
`tenshi-frontend-config.schema.json` (generado del mismo esquema que usa la app: `npm run tf -- config schema`).

Las capas, de la más débil: los valores por defecto, `tenshi-frontend-config.json`,
`tenshi-frontend-config.<entorno>.json` (el entorno es `TENSHI_FRONTEND_ENV`) y las variables
`TENSHI_FRONTEND__SECCION__CLAVE=valor` (dos guiones bajos entre niveles; se entienden `true`, `false` y listas JSON).
Ejemplo: `TENSHI_FRONTEND__LAYOUT__MOBILE_NAVIGATION=drawer`.

Una clave o un valor que parece un secreto (una llave de API, un token, una llave privada, un JWT) se rechaza; el mensaje
nombra la ruta y nunca el valor.

### `BRAND`

| Clave                                                                  | Valores                                                                     | Significado                                                                                     |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `NAME`                                                                 | texto de 1 a 60 caracteres (por defecto `Tenshi`)                           | Nombre en el título, el logo y la página de entrada                                             |
| `LOGO`                                                                 | `"diamond"` o una ruta dentro de `/public`                                  | La marca de Tenshi, o la tuya (tu nombre va al lado)                                            |
| `TAGLINE`                                                              | un texto de hasta 160 caracteres, o uno por idioma (`{ "en": …, "es": … }`) | La frase junto al inicio de sesión. Con otro `NAME` y sin frase, no se ve nada de Tenshi        |
| `TEMPLATE`                                                             | `neon` (por defecto), `halo`, `ink`, `custom`                               | Juego de tokens, ver [templates.md](templates.md)                                               |
| `COLORS.DARK`, `.LIGHT`                                                | objeto                                                                      | Reemplaza tokens sueltos de la plantilla en ese tema                                            |
| `COLORS.*.ACCENT`                                                      | color hexadecimal                                                           | El color de la marca (botones, enlaces, foco); los tonos de hover y presionado se derivan de él |
| `COLORS.*.ACCENT_2`                                                    | color hexadecimal                                                           | El segundo acento                                                                               |
| `COLORS.*.ON_ACCENT`                                                   | `"auto"` (por defecto) o un color hexadecimal                               | Texto sobre el acento: `auto` elige negro o blanco por contraste WCAG; un color lo fuerza       |
| `COLORS.*.BACKGROUND`, `SURFACE`, `TEXT`, `MUTED`, `BORDER`, `SIDEBAR` | color hexadecimal                                                           | Página, tarjetas, texto, texto secundario, líneas, barra lateral                                |
| `RADIUS`                                                               | `none`, `sm`, `md`, `lg`, `full`                                            | Redondez de controles y tarjetas; cada plantilla trae la suya                                   |
| `DENSITY`                                                              | `comfortable` (por defecto), `compact`                                      | Tamaño del texto y de los espacios                                                              |
| `FONTS.SANS`                                                           | `inter`                                                                     | Fuente del texto                                                                                |
| `FONTS.DISPLAY`                                                        | `unbounded` (por defecto), `inter`                                          | Fuente de los títulos                                                                           |

**Tu logo está en tres lugares**, porque los correos y los recibos los hace el backend:

| Dónde se ve                            | Ajuste                                                                   | Archivo                          |
| -------------------------------------- | ------------------------------------------------------------------------ | -------------------------------- |
| La app y la página de inicio de sesión | `BRAND.LOGO`                                                             | `tenshi-frontend-config.json`    |
| Los correos                            | `EMAIL.BRAND.LOGO_URL` (tus propias plantillas HTML usan `COMPANY.LOGO`) | `tenshi-config.json` del backend |
| Los recibos en PDF                     | `PAYMENTS.RECEIPTS.SELLER.LOGO_PATH`                                     | `tenshi-config.json` del backend |

### `THEME`

| Clave             | Valores                                 | Significado                                                                                                                                            |
| ----------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `MODE`            | `system` (por defecto), `light`, `dark` | `system` sigue al dispositivo. Es el tema de quien no ha elegido uno, y el que marcan los menús                                                        |
| `USER_CAN_CHANGE` | `true` (por defecto), `false`           | `true` muestra el selector de tema y guarda la elección de cada persona; `false` fija `MODE` para todos: sin selector y se ignora la elección guardada |

### `LAYOUT`

| Clave                     | Valores                        | Significado                                                                                                                                    |
| ------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `MOBILE_NAVIGATION`       | `tabs` (por defecto), `drawer` | Barra de pestañas abajo, o un botón de hamburguesa que abre un menú a la izquierda                                                             |
| `SIDEBAR.COLLAPSIBLE`     | `true` (por defecto), `false`  | Muestra el botón que colapsa la barra lateral a iconos                                                                                         |
| `SIDEBAR.START_COLLAPSED` | `true`, `false` (por defecto)  | Cómo empieza la barra para quien aún no eligió                                                                                                 |
| `BREADCRUMB`              | `true` (por defecto), `false`  | El rastro de la página                                                                                                                         |
| `COMMAND_PALETTE`         | `true` (por defecto), `false`  | El botón de búsqueda y `Ctrl+K`                                                                                                                |
| `LANGUAGE_SWITCHER`       | `true` (por defecto), `false`  | El menú de idioma                                                                                                                              |
| `TOPBAR.SEARCH`           | `true`, `false` (por defecto)  | El botón de búsqueda en la barra superior. `false`: queda arriba en el menú (barra lateral, menú lateral, «Más»), y `Ctrl+K` sigue funcionando |
| `TOPBAR.THEME`            | `true`, `false` (por defecto)  | El menú de tema en la barra superior. `false`: está en el menú de la cuenta, y en Preferencias                                                 |
| `TOPBAR.LANGUAGE`         | `true`, `false` (por defecto)  | El menú de idioma en la barra superior. `false`: está en el menú de la cuenta, y en Preferencias                                               |

**La barra superior.** Por defecto solo tiene la empresa, los créditos, las notificaciones y la cuenta, como Linear, Notion o
Vercel. `COMMAND_PALETTE`, `THEME.USER_CAN_CHANGE` y `LANGUAGE_SWITCHER` apagan una función en todas partes; `TOPBAR` solo dice
si va en la barra. Los créditos no son un interruptor: se muestran siempre que el SaaS usa créditos (el módulo `credits` está
encendido) y la persona puede ver la billetera, aunque estén en 0.

**¿Cuál elijo?** Pon un extra en la barra cuando la gente lo usa todos los días: la búsqueda en un producto con muchos registros
que encontrar (un CRM, una mesa de ayuda), el idioma en un equipo que lo cambia seguido (soporte en varios países). Si no, deja
la barra limpia:

```json
"LAYOUT": { "TOPBAR": { "SEARCH": true } }
```

### `FEATURES`

`"auto"` (por defecto) sigue al backend; `false` oculta la función aunque el backend la ofrezca; `true` nunca fuerza una
función que el backend no tiene (`config check` avisa). El backend decide qué existe (`GET /app/capabilities` antes de
entrar, `GET /me/context` después) y el archivo decide qué se muestra.

| Clave               | Dónde                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `REGISTRATION`      | El enlace "crear cuenta" y `/register`                                                                                                                                                      |
| `PASSWORD_RECOVERY` | El enlace "olvidé mi contraseña" y sus páginas                                                                                                                                              |
| `TWO_FACTOR`        | El panel de dos factores en Cuenta, Seguridad                                                                                                                                               |
| `SOCIAL_SIGN_IN`    | Los botones sociales en inicio de sesión, registro y la página de la invitación (los proveedores son los que lista el backend; `TENSHI_FRONTEND_OAUTH_PROVIDERS` solo puede acotarlos)      |
| `NEWS_PREFERENCES`  | El interruptor de los correos de novedades en Cuenta, Preferencias, y la pregunta y la casilla de [el boletín](email-and-announcements.md#el-boletín-novedades-solo-para-quien-dice-que-sí) |
| `SESSIONS_PAGE`     | Solo `true`/`false`: Cuenta, Sesiones                                                                                                                                                       |
| `PRIVACY_PAGE`      | Solo `true`/`false`: Cuenta, Privacidad                                                                                                                                                     |

### `SAAS`

| Clave   | Valores                                  | Significado                                                                                                                                                                                                                   |
| ------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SHAPE` | `auto` (por defecto), `personal`, `team` | El tipo de SaaS que sigue la web cuando el backend no lo dice (manda `saas.shape` de `GET /app/capabilities`). `personal`: una cuenta, sin empresas. `team`: empresas. `auto`: `team` en modo multiempresa, `personal` si no. |

El backend siempre decide lo que una persona puede hacer (crear una empresa, el límite de empresas, los puestos); esta clave solo cubre a un backend más viejo. `config check` avisa si no coincide con el backend.

### `LEGAL`

| Clave     | Valores                                                                           | Significado                                                                                                                                                                                                                       |
| --------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TERMS`   | `{ "SOURCE": "file" }` (por defecto) o `{ "SOURCE": "link", "URL": "https://…" }` | De dónde sale el texto de los términos de servicio (`/terms`): `content/legal/terms.<idioma>.md` del proyecto (una plantilla de ejemplo, marcada como tal, mientras no haya archivo) o una página de tu propio sitio (solo https) |
| `PRIVACY` | Lo mismo                                                                          | Lo mismo para la política de privacidad (`/privacy`)                                                                                                                                                                              |

Ver [Pagar](checkout.md#términos-y-privacidad). Los proveedores de pago piden las direcciones de ambas páginas.

### `PAYMENTS`

| Key                   | Values                         | Meaning                                                                                                                                                          |
| --------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `COUPONS`             | `true` (por defecto) o `false` | Muestra el campo de cupón en el checkout y la tarjeta de cupones en Mis pagos. El backend sigue decidiendo si un cupón vale                                      |
| `MANUAL_REVIEW_HOURS` | `0` a `720` (por defecto `48`) | Las horas que la pantalla promete para revisar el comprobante de una transferencia. `0` no promete tiempo. Es una promesa del proyecto, no una regla del backend |

Ver [Pagar](checkout.md#cupones) y [transferencia](checkout.md#pagar-por-transferencia).

### `LANDING`

| Clave                       | Valores                                               | Qué significa                                                            |
| --------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------ |
| `ENABLED`                   | `true` o `false` (de fábrica)                         | `/` muestra la página pública a quien no tiene sesión                    |
| `TYPE`                      | `self-service` (de fábrica), `demo`, `ai`, `waitlist` | Su tipo                                                                  |
| `HERO`, `SECTIONS`, `IMAGE` |                                                       | Cómo abre, sus secciones en orden y la imagen de los enlaces compartidos |

Los textos están en `content/landing/<idioma>.json`. Mira [La landing](landing.md).

### `I18N`

| Clave            | Valores                                                              | Significado                                                              |
| ---------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `DEFAULT_LOCALE` | `en` (por defecto), `es`, `pt-BR`, `zh-CN` o `ja`                    | Idioma cuando ni la cuenta, ni la persona, ni el navegador dicen uno     |
| `LOCALES`        | lista de `en`, `es`, `pt-BR`, `zh-CN`, `ja` (por defecto: los cinco) | Idiomas de la web; debe incluir el de por defecto. Con uno, sin selector |

Cómo recibe cada persona el suyo, cómo dejar solo uno y cómo agregar otro: [Idiomas](languages.md).

## Comandos

| Comando                                 | Qué hace                                                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run tf -- config check`            | Valida el archivo, la regla de secretos y el contraste de la plantilla en ambos temas; muestra el color de texto que elige sobre el acento |
| `npm run tf -- landing --type=<tipo>`   | Enciende la página pública, con los archivos de sus textos ([la landing](landing.md)); `--off` la apaga                                    |
| `npm run tf -- config check --backend`  | Lo mismo, y un aviso por lo que pides y el backend no ofrece                                                                               |
| `npm run tf -- config schema [--check]` | Escribe (o verifica) el JSON Schema                                                                                                        |

## Variables de entorno

| Variable                                   | Significado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TENSHI_API_URL`                           | Dirección del backend                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `TENSHI_API_KEY`                           | Llave de la web para el backend (`x-api-key`). En producción, al menos 32 caracteres aleatorios                                                                                                                                                                                                                                                                                                                                                                                                                |
| `TENSHI_FRONTEND_SESSION_KEYS`             | Llaves `id:base64` (32 bytes cada una) que sellan la sesión; la primera sella, todas abren                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `TENSHI_FRONTEND_ORIGIN`                   | Origen público de la web (https en producción, sin ruta)                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `TENSHI_API_TIMEOUT_MS`                    | Plazo de una llamada al backend (por defecto 10000)                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `TENSHI_API_PAYMENT_TIMEOUT_MS`            | Opcional. Plazo de una llamada que cobra (comprar, cambiar, renovar, confirmar un pago), entre 1000 y 180000 (por defecto 30000). Mantenlo mayor que la espera del backend al proveedor de pagos (`PAYMENTS.TIMEOUT_MS`, 15 segundos): si la web se rindiera antes diría «no recibimos respuesta» mientras el backend aún está cobrando. Sin respuesta se puede repetir el mismo intento con la misma clave y no se cobra dos veces                                                                            |
| `TENSHI_FRONTEND_TRUSTED_PROXY_HOPS`       | Proxies inversos delante de la web (por defecto 1); la IP del visitante es la entrada de `X-Forwarded-For` que está esa cantidad de lugares desde la derecha                                                                                                                                                                                                                                                                                                                                                   |
| `TENSHI_FRONTEND_TRUSTED_PROXY_KEY`        | Opcional. Secreto compartido con el backend (`TENSHI_TRUSTED_PROXY_KEY`, con `SERVER.TRUSTED_CLIENT_IP.ENABLED`). Con él la web envía la IP del visitante como `x-client-ip` más `x-proxy-key`; sin él, como `X-Forwarded-For`. En producción al menos 32 caracteres, nunca un valor de desarrollo y distinto de la clave de la API. Ver [Despliegue](deployment.md)                                                                                                                                           |
| `TENSHI_FRONTEND_OAUTH_PROVIDERS`          | Opcional. Sin ella, la web muestra todos los proveedores de `oauth_providers` en `GET /app/capabilities`, también los que registre tu proyecto (cualquier nombre de 2 a 30 caracteres: `a-z`, `0-9`, `_`, `-`; un proveedor sin texto propio muestra su nombre con mayúscula inicial y un ícono genérico de llave). Con ella, una lista separada por comas que solo acota lo que ofrece el backend. Activa el módulo `oauth` en el backend y pon su `OAUTH.FRONTEND_REDIRECT_URL` en `<origen>/oauth/callback` |
| `TENSHI_FRONTEND_LOG_LEVEL`                | `error`, `warn`, `info` o `debug`                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS` | Opcional. Cuánto tiempo la página pública de precios (`/pricing`) guarda la lista de planes antes de leerla otra vez, entre 1 y 3600 (por defecto 30). Un cambio hecho en las pantallas de planes de la plataforma se ve al instante; esto solo importa si el cambio se hizo por otro lado                                                                                                                                                                                                                     |
| `TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS`     | Opcional. Cuánto tiempo la página a la que el proveedor de pago devuelve al cliente (`/billing/return`) sigue preguntando al backend antes de decir «Seguimos confirmando tu pago», entre 3 y 600 (por defecto 60). Nunca muestra un éxito hasta que el backend dice `succeeded`                                                                                                                                                                                                                               |
| `TENSHI_FRONTEND_ENV`                      | Nombre del archivo de entorno `tenshi-frontend-config.<entorno>.json`                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `TENSHI_FRONTEND__SECCION__CLAVE`          | Sobrescribe una clave del archivo de configuración                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

En producción el arranque se detiene, con los nombres de las variables (nunca sus valores), si alguna falta, es corta,
es de desarrollo o está repetida.

### Solo con Docker Compose

Estas las lee `docker compose`, no la web. Las dos primeras son todo lo que escribes para abrir tu app en tu dirección con su
candado, y los dominios de tus empresas con el suyo: mira [El candado de tu dominio](deployment.md#el-candado-de-tu-dominio).

| Variable                                 | Significado                                                                                                      |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `APP_DOMAIN`                             | El nombre de tu app sin `https://` (`app.ejemplo.com`). Vacío: Compose corre la web sola, en el puerto 3001      |
| `ACME_EMAIL`                             | Tu correo, para la autoridad que da los certificados. Nadie lo ve                                                |
| `COMPOSE_FILE`, `COMPOSE_PATH_SEPARATOR` | Ya están escritas en `.env.example`: agregan `compose.https.yaml` cuando `APP_DOMAIN` tiene valor. No las toques |
| `TENSHI_BACKEND_CONTEXT`                 | Opcional. La carpeta del backend, para Docker Compose (por defecto `../backend`)                                 |
| `TENSHI_BACKEND_CONFIG`                  | Opcional. El archivo de configuración del backend (por defecto `../backend/tenshi-config.prod.json`)             |

Los dominios propios de las empresas no tienen variable en la web: el interruptor es `TENANCY.CUSTOM_DOMAINS` en el backend, y la web
lo sigue.
