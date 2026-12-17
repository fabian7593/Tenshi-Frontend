# Arquitectura

Tenshi Frontend es una aplicación Next.js (App Router) que hace de **backend-for-frontend** del backend de Tenshi. El
navegador habla solo con este servidor; este servidor habla con el backend. El diseño completo está en
[`specs/010-architecture.md`](../../specs/010-architecture.md).

```
Navegador  ──►  Servidor Next.js (este proyecto)  ──►  Backend de Tenshi
  cookies        Server Components, Server Actions        x-api-key + tokens Bearer
  (selladas)     el único lugar con secretos              (el navegador nunca los ve)
```

## Piezas

| Pieza                     | Qué hace                                                                                                              |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `src/app`                 | Solo rutas, unas 30 líneas cada una. `(public)` antes de entrar, `(shell)` después                                    |
| `src/features/<módulo>`   | Una carpeta por módulo del backend: componentes, Server Actions, acceso a datos (`dal`), esquemas, mensajes, `nav.ts` |
| `src/components/ui`       | El sistema de diseño: el único lugar que importa la librería de UI                                                    |
| `src/components/shell`    | Barra lateral, barra superior, barra del teléfono, barra de pestañas, drawer, paleta de comandos                      |
| `src/lib/tenshi`          | El cliente del backend, solo servidor: plazo, id de petición, `Result`, tipos de error                                |
| `src/lib/session`         | Cookie de sesión sellada, renovación, el contexto de `GET /me/context`, las entradas del menú                         |
| `src/lib/capabilities`    | `GET /app/capabilities` frente a `FEATURES`: qué se muestra                                                           |
| `src/lib/frontend-config` | El esquema de `tenshi-frontend-config.json`, las capas, la regla de secretos                                          |
| `src/lib/design`          | Plantillas, tonos derivados, revisiones de contraste, el CSS de una plantilla                                         |
| `contract/`               | `openapi.json` del backend, los tipos generados y su `VERSION`                                                        |
| `scripts/`                | La línea de comandos `tf`: init, config, preview, docs, doctor, contract, check                                       |
| `e2e/`                    | Pruebas de Playwright y el backend falso                                                                              |

## Cómo llega la configuración a las pantallas

1. `next.config.ts` lee `tenshi-frontend-config.json` y sus capas al compilar y al arrancar, las valida (un archivo
   inválido detiene el proceso con las rutas de los problemas) y le entrega el resultado a la app.
2. `tenshi-web.config.ts` lo expone al código (`frontendConfig`, `publicConfig`).
3. El layout raíz pinta las variables CSS de la plantilla elegida con el nonce de la CSP y fija el tema.
4. El shell lee `LAYOUT` y `THEME`; las páginas y los menús leen las funciones, que unen `FEATURES` con las
   capacidades del backend en el servidor.

Como la configuración se lee al compilar y al arrancar, **reinicia el servidor** después de editar el archivo.

## Los enlaces no precargan

Todos los enlaces de la app son el `Link` de `src/components/ui/link.tsx`; ESLint rechaza `next/link` en cualquier otro
sitio. El de Next le pide al servidor cada página que tiene un enlace en pantalla, por si alguien la abre. En un sitio de
páginas fijas eso es gratis, pero aquí cada página se escribe para la persona que la pide: una pantalla costaba unas 80
llamadas al backend (el menú, las pestañas y una por cada conversación de la lista), así que con abrir cuatro pantallas en
un minuto se llegaba al límite del backend (`SERVER.RATE_LIMIT`) y la siguiente decía «No pudimos cargar esta página».
Ahora solo se pide lo que se toca.

> **¿Cuándo lo enciendo?** Con `<Link prefetch href="…">`, para un enlace que sigue casi todo el mundo (el siguiente paso de
> un formulario, por ejemplo). No en un menú ni en una lista.

## Reglas que lo mantienen simple

- Capas: ruta → feature → `dal` → cliente. ESLint hace cumplir los imports.
- Los componentes usan tokens, nunca un color suelto.
- Una página nunca llama al backend desde el navegador; lo hacen las Server Actions y los Server Components.
- Los textos viven en `messages/<idioma>.json` (en, es, pt-BR, zh-CN, ja); `npm run messages` falla si a un idioma le falta
  uno. El idioma nunca va en la dirección: sale de la cuenta, la cookie o el navegador. Ver [Idiomas](languages.md).
- **Los errores son códigos, las palabras son nuestras.** El `info` del backend es texto en inglés para
  desarrolladores: la web lee `data.reason` y `data.errors[{ field, code, params? }]` y muestra su propio texto, de
  sus mensajes, debajo del campo cuando lo hay. Nunca muestra `info` ni el nombre de un campo o de una
  columna. Un código desconocido recibe el error genérico con una forma de intentar otra vez. Ver
  [Tipos de SaaS, empresas y roles](saas-and-roles.md#los-errores-que-lee-una-persona).
  _Pendiente conocido, se cierra en la fase 2a:_ algunas pantallas de la fase 1 todavía leen `info` (los formularios
  de la cuenta, el paso de 2FA, el registro y la recuperación); pasan a los códigos.
