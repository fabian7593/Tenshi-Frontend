# Tenshi Frontend

[English](README.md) · **Español**

**Sitio web:** todas las guías del front end y del backend, y el curso, en español y en inglés, con buscador: [fabian7593.github.io/Tenshi-Website](https://fabian7593.github.io/Tenshi-Website/es/)

El front end de [Tenshi](https://github.com/fabian7593/Tenshi-Backend), el framework de backend en Node.js. Es un
proyecto paralelo de Tenshi Backend y **se adapta a él**: le pregunta al backend qué ofrece (`GET /app/capabilities`,
`GET /me/context`) y muestra solo eso. Next.js habla con el backend únicamente desde su propio servidor
(backend-for-frontend), con cookies de sesión selladas y `httpOnly`, una Content-Security-Policy estricta y ningún
secreto en el navegador.

> **Estado: 2.5.0.** Va con Tenshi Backend 2.5.0. Las fases 1 a 4 están terminadas: la base (cuenta, usuarios, roles, plantillas y el generador), SaaS (empresas, planes, pagos y créditos), IA (chat, agentes, documentos y prompts) y las operaciones de la plataforma (webhooks, tareas, archivos, notificaciones, interruptores, registros y correo). Las especificaciones de [`specs/`](specs/README.md) son la fuente de verdad.

## Inicio rápido con Claude Code

¿Todavía no tienes nada? El plugin de Tenshi descarga el backend y esta web, los instala y los deja en marcha:

```
/plugin marketplace add fabian7593/Tenshi-Backend
/plugin install tenshi@tenshi
/plugin install tenshi-frontend@tenshi
```

Después di qué quieres vender: «quiero un SaaS para peluquerías». El primer plugin crea el proyecto; el segundo hace las
pantallas de tus propias tablas. A mano, o con otra herramienta:

## Inicio rápido (4 pasos)

Necesitas Node.js 22.13 o más nuevo y un backend de Tenshi en marcha (2.2 o más nuevo).

La web es otro proyecto. Ponla **al lado** de la carpeta de tu backend:

```bash
git clone https://github.com/fabian7593/Tenshi-Frontend.git web     # 1. descárgala, al lado de `backend`
cd web
npm ci                                                              # 2. instala
npx tsx scripts/tf.ts init --backend-env=../backend/.env            # 3. responde las preguntas; toma la API key de ese archivo
npm run dev                                                         # 4. abre http://localhost:3001/sign-in
```

`init` pregunta el nombre, la dirección del backend, la plantilla, la navegación en el teléfono y qué funciones
ocultar. Lee lo que ofrece tu backend, escribe `tenshi-frontend-config.json` y `.env.local` (genera la llave de
sesión y toma la llave de la API sin mostrarla) y termina revisando el resultado. En PowerShell hay que poner el doble
guion entre comillas: `npm run tf '--' init`.

Probar otro aspecto sin tocar tus archivos: `npm run tf -- preview --template=halo --mobile-navigation=drawer`.

## Documentación

Las mismas guías están en el [sitio web](https://fabian7593.github.io/Tenshi-Website/es/), con buscador.

| Español                                                      | English                                               |
| ------------------------------------------------------------ | ----------------------------------------------------- |
| [Primeros pasos](docs/es/getting-started.md)                 | [Getting started](docs/en/getting-started.md)         |
| [Configuración (todas las claves)](docs/es/configuration.md) | [Configuration (every key)](docs/en/configuration.md) |
| [Plantillas y galería](docs/es/templates.md)                 | [Templates and gallery](docs/en/templates.md)         |
| [Arquitectura](docs/es/architecture.md)                      | [Architecture](docs/en/architecture.md)               |
| [Seguridad](docs/es/security.md)                             | [Security](docs/en/security.md)                       |
| [Despliegue](docs/es/deployment.md)                          | [Deployment](docs/en/deployment.md)                   |
| [Pruebas](docs/es/testing.md)                                | [Testing](docs/en/testing.md)                         |
| [Generador y skills](docs/es/generator.md)                   | [Generator and skills](docs/en/generator.md)          |
| [Mapa de todas las pantallas](docs/es/screens.md)            | [Map of all the screens](docs/en/screens.md)          |
| [Idiomas](docs/es/languages.md)                              | [Languages](docs/en/languages.md)                     |
| [Glosario de traducción](docs/es/i18n-glossary.md)           | [Translation glossary](docs/en/i18n-glossary.md)      |

## Comandos

| Comando                                        | Qué hace                                                                    |
| ---------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run dev` / `build` / `start`              | Desarrollar (puerto de `PORT`, 3001 por defecto), compilar, correr el build |
| `npm run tf -- init`                           | El instalador: preguntas, `tenshi-frontend-config.json`, `.env.local`       |
| `npm run tf -- config check [--backend]`       | Valida la configuración (y la compara con lo que ofrece el backend)         |
| `npm run tf -- preview --template=…`           | Arranca la app con una plantilla y una navegación, sin tocar el archivo     |
| `npm run tf -- docs screenshots`               | Toma la galería de plantillas                                               |
| `npm run tf -- doctor`                         | Revisa el entorno (solo nombres, nunca valores)                             |
| `npm run tf -- contract sync --from=<backend>` | Copia `openapi.json` y genera los tipos                                     |
| `npm run tf -- map` / `roles`                  | El mapa de la web; los roles del backend de desarrollo                      |
| `npx tsx scripts/tf.ts generate feature <m>`   | Las pantallas de un módulo del backend, desde el contrato (pregunta antes)  |
| `npm run tf -- check`                          | Todo lo que corre el CI                                                     |
| `npm run e2e`                                  | Compila y corre Playwright contra un backend falso                          |

`npm run tw` sigue funcionando por ahora como alias temporal de `npm run tf`.

## Los repositorios de Tenshi

| Repositorio                                                      | Qué es                                                                                                                                               |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Tenshi-Backend](https://github.com/fabian7593/Tenshi-Backend)   | La API: Express, TypeORM y MariaDB, MySQL, PostgreSQL o SQL Server, los módulos, el generador y las skills                                           |
| [Tenshi-Frontend](https://github.com/fabian7593/Tenshi-Frontend) | Este repositorio: la app, todas las pantallas, en cinco idiomas                                                                                      |
| [Tenshi-Website](https://github.com/fabian7593/Tenshi-Website)   | El sitio web: los docs de los dos repositorios y el curso, en [fabian7593.github.io/Tenshi-Website](https://fabian7593.github.io/Tenshi-Website/es/) |

## Seguridad y contribuciones

Ver [`specs/020-security.md`](specs/020-security.md) y [docs/es/security.md](docs/es/security.md). Primero la
especificación, después el código. Firma cada commit (`git commit -s`, DCO). Licencia: Apache-2.0
([`LICENSE`](LICENSE), [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)).
