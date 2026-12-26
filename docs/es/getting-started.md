# Primeros pasos

Tenshi Frontend es la aplicación web del backend de Tenshi. Corre junto a tu backend y muestra lo que el backend
ofrece.

## Qué necesitas

- Node.js 22.13 o más nuevo.
- Un backend de Tenshi en marcha, 2.2 o más nuevo (tiene `GET /app/capabilities` y `GET /me/context`).
- La API key del backend: `TENSHI_SECRET_API_KEY`, en su `.env`. La creó el instalador del backend.

## Con Claude Code: una frase

¿Todavía no tienes nada? El plugin de Tenshi descarga el backend y esta web, los instala y los deja en marcha. En Claude
Code:

```
/plugin marketplace add fabian7593/Tenshi-Backend
/plugin install tenshi@tenshi
```

Después di lo que quieres: «quiero un SaaS para peluquerías». Para las pantallas de tus propias tablas instala también el
segundo plugin, `/plugin install tenshi-frontend@tenshi` ([generator.md](generator.md#skills-para-agentes-de-ia)).

## Cuatro pasos

La web es otro proyecto. Ponla **al lado** de la carpeta de tu backend:

```bash
git clone https://github.com/fabian7593/Tenshi-Frontend.git web     # 1. descárgala, al lado de `backend`
cd web
npm ci                                                              # 2. instala
npx tsx scripts/tf.ts init --backend-env=../backend/.env            # 3. responde las preguntas; toma la API key de ese archivo
npm run dev                                                         # 4. abre http://localhost:3001/sign-in
```

Entra con el correo y la contraseña del administrador que le diste al instalador del backend.

`npx tsx scripts/tf.ts` es lo mismo que `npm run tf --`. En PowerShell de Windows, el segundo necesita el doble guion entre comillas: `npm run tf '--' init`.

### Qué hace `init`

1. Pregunta el nombre del proyecto, una frase sobre él (sale junto al inicio de sesión) y la dirección del backend, y llama a `GET /app/capabilities` para mostrarte lo que
   el backend ofrece.
2. Pregunta la plantilla (`neon`, `halo`, `ink`) y, si quieres, un color de acento.
3. Pregunta la navegación en el teléfono (`tabs` o `drawer`), el rastro de la página, la paleta de comandos y los
   selectores de tema y de idioma.
4. Pregunta qué funciones ocultar aunque el backend las ofrezca, y si quieres una página pública, una
   [landing](landing.md) (un sistema interno no la necesita).
5. Escribe `tenshi-frontend-config.json` (solo lo que se aparta de los valores por defecto) y `.env.local` (la
   dirección, la llave de la API que escribes sin verla, una llave de sesión generada y el origen). Nunca pisa los
   nombres que `.env.local` ya tiene.
6. Corre `config check` y compara el resultado con el backend.

Sin preguntas (para un CI o un script):

```bash
echo "$TENSHI_API_KEY" | npm run tf -- init --yes --api-key-stdin \
  --backend=http://localhost:3000 --template=halo --mobile-navigation=drawer --hide=REGISTRATION
npm run tf -- init --yes --backend-env=../backend/.env     # toma solo la llave de la API de ese archivo, y nunca la muestra
npm run tf -- init --yes --answers=answers.json   # el archivo de respuestas nunca lleva un secreto
```

Todas las banderas: `--name`, `--tagline`, `--backend`, `--backend-env`, `--origin`, `--template`, `--accent`, `--mobile-navigation`, `--breadcrumb`,
`--command-palette`, `--theme-mode`, `--user-can-change-theme`, `--language-switcher`, `--hide` (lista de funciones
separada por comas), `--landing` (`none`, `self-service`, `demo`, `ai` o `waitlist`), `--locales`, `--default-locale`, `--force` (sobrescribe un `tenshi-frontend-config.json`
existente; el de ejemplo de un clon nuevo no necesita `--force`).

Otro puerto: `--origin=http://localhost:3101`. Desde entonces `npm run dev` arranca ahí.

## Probar un aspecto antes de elegir

```bash
npm run tf -- preview --template=ink --mobile-navigation=drawer      # http://localhost:3401
```

Arranca la app con esa combinación y no toca tu archivo de configuración. La galería de [templates.md](templates.md)
muestra todas las combinaciones.

## Dile al backend dónde está la web

El backend devuelve a las personas a la web en tres lugares: después de un pago, en los enlaces de sus correos y después
de un inicio de sesión social. Por defecto la web corre en el puerto 3001 y el backend en el 3000. Configura esto en el
backend (en producción usa la dirección pública de la web en lugar de `http://localhost:3001`):

| Ajuste del backend       | Valor                                            |
| ------------------------ | ------------------------------------------------ |
| `COMPANY.FRONT_END_HOST` | `http://localhost:3001/`                         |
| `PAYMENTS.RETURN_URL`    | `http://localhost:3001/billing/return`           |
| `PAYMENTS.CANCEL_URL`    | `http://localhost:3001/billing/plans?canceled=1` |

`/billing/plans?canceled=1` es la ruta correcta para el cliente que desiste en el proveedor: muestra otra vez los planes
con una nota de que no se cobró nada. Detalles, la IP del visitante y varias copias de la web:
[deployment.md](deployment.md).

## Revisar tu instalación

```bash
npm run tf -- doctor                   # el entorno: nombres y veredictos, nunca valores
npm run tf -- config check --backend   # la configuración, y lo que el backend no ofrece
```

## Todo junto con Docker

`cp .env.example .env`, completa los valores obligatorios y `docker compose up --build` arranca el backend, MariaDB y
la web. Ver [deployment.md](deployment.md).

## El nombre anterior

El proyecto se llamaba Tenshi Web. Las variables `TENSHI_WEB_*` ahora son `TENSHI_FRONTEND_*` (`doctor` te dice cuáles
renombrar) y `npm run tw` es un alias temporal de `npm run tf`.
