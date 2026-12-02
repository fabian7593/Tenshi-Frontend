# Pruebas

| Comando                                  | Qué corre                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| `npm test` / `npm run test:coverage`     | Vitest: unidades, componentes, Server Actions, la CLI, las plantillas y su contraste |
| `npm run typecheck`                      | TypeScript, estricto                                                                 |
| `npm run lint` / `npm run format:check`  | ESLint (con las reglas de capas y jsx-a11y) y Prettier                               |
| `npm run messages`                       | Falla si a un idioma le falta un mensaje                                             |
| `npm run licenses`                       | Revisa la licencia de cada dependencia                                               |
| `npm run tf -- contract sync --check`    | Falla si `contract/` está más viejo que el backend                                   |
| `npm run tf -- config schema --check`    | Falla si el JSON Schema está más viejo que el esquema zod                            |
| `npm run tf -- docs screenshots --check` | Falla si la galería está más vieja que las plantillas                                |
| `npm run secret-scan`                    | Compila con valores canario y busca en la salida                                     |
| `npm run e2e`                            | Compila y corre Playwright en Chromium contra el backend falso                       |
| `npm run e2e:all`                        | Lo mismo en Chromium, Firefox y WebKit (lo hace el CI)                               |
| `npm run tf -- check`                    | Todo lo que corre el CI, en el mismo orden                                           |

## La prueba de contraste

`src/lib/design/templates.test.ts` corre los pares WCAG AA (texto sobre cada superficie, sobre el acento, sobre peligro,
la barra lateral) para las tres plantillas en los dos temas, y para varios acentos elegidos por quien crea la marca.
`config check` hace lo mismo con tu configuración.

## Pruebas de extremo a extremo

Este proyecto nunca descarga los navegadores: pon `PLAYWRIGHT_BROWSERS_PATH` en una carpeta que los tenga (el CI los
instala en su runner con `npx playwright install`). El backend falso vive en `e2e/mock-backend` y usa usuarios
inventados y valores solo de prueba; responde `GET /app/capabilities` y `GET /me/context` como Tenshi 2.1.

Si un `next dev` está corriendo en la misma carpeta, compila en otro lugar para no romperlo:
`TENSHI_FRONTEND_DIST_DIR=.next-e2e npm run e2e` (sirve cualquier carpeta `.next-<nombre>`).
