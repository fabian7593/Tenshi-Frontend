# Pruebas

| Comando                                    | Qué corre                                                                                                                                                                                                                                                   |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test` / `npm run test:coverage`       | Vitest: unidades, componentes, Server Actions, la CLI, las plantillas y su contraste                                                                                                                                                                        |
| `npm run typecheck`                        | TypeScript, estricto                                                                                                                                                                                                                                        |
| `npm run lint` / `npm run format:check`    | ESLint (con las reglas de capas y jsx-a11y) y Prettier                                                                                                                                                                                                      |
| `npm run messages`                         | Falla si a un idioma activo le falta un mensaje o una variable, o si una llamada `t("clave")` deja fuera los valores que pide su texto (`{name}`). Lista los textos de un módulo nuevo que siguen en inglés ([por qué](generator.md#textos-en-cada-idioma)) |
| `npm run licenses`                         | Revisa la licencia de cada dependencia                                                                                                                                                                                                                      |
| `npm run tf -- contract sync --check`      | Falla si `contract/` está más viejo que el backend                                                                                                                                                                                                          |
| `npm run tf -- config schema --check`      | Falla si el JSON Schema está más viejo que el esquema zod                                                                                                                                                                                                   |
| `npm run tf -- docs screenshots --check`   | Falla si la galería está más vieja que las plantillas (un hash, rápido, no escribe)                                                                                                                                                                         |
| `npm run tf -- docs screenshots --compare` | Saca las capturas en una carpeta temporal y las compara con la galería, con tolerancia al ruido del render; nunca toca las PNG del repositorio                                                                                                              |
| `npm run secret-scan`                      | Compila con valores canario y busca en la salida                                                                                                                                                                                                            |
| `npm run e2e`                              | Compila y corre Playwright en Chromium contra el backend falso                                                                                                                                                                                              |
| `npm run e2e:all`                          | Lo mismo en Chromium, Firefox y WebKit (lo hace el CI)                                                                                                                                                                                                      |
| `npm run e2e:real`                         | Compila y corre los caminos principales en Chromium contra el backend REAL (abajo)                                                                                                                                                                          |
| `npm run tf -- check`                      | Todo lo que corre el CI, en el mismo orden                                                                                                                                                                                                                  |

## La prueba de contraste

`src/lib/design/templates.test.ts` corre los pares WCAG AA (texto sobre cada superficie, sobre el acento, sobre peligro,
la barra lateral) para las tres plantillas en los dos temas, y para varios acentos elegidos por quien crea la marca.
`config check` hace lo mismo con tu configuración.

## Pruebas de extremo a extremo

Este proyecto nunca descarga los navegadores: pon `PLAYWRIGHT_BROWSERS_PATH` en una carpeta que los tenga (el CI los
instala en su runner con `npx playwright install`). El backend falso vive en `e2e/mock-backend` y usa usuarios
inventados y valores solo de prueba; responde `GET /app/capabilities` y `GET /me/context` como la versión de `contract/VERSION`.

**¿Tu proyecto habla menos idiomas, tiene otro idioma principal o su propia portada?** Las pruebas lo leen: `e2e/project.ts` mira
`tenshi-frontend-config.json` (con las mismas variables `TENSHI_FRONTEND__*` que la compilación) y `content/landing`. La prueba de
un idioma que no tienes se salta y lo dice, y con `LANDING.ENABLED` las pruebas de la portada corren sobre la tuya. Le hablan a la
app en inglés, así que deja `en` en `I18N.LOCALES` para correrlas, aunque no sea tu idioma principal.

**¿Dices las noticias con tus propias palabras?** «News and offers» no le sirve a todo el mundo: donde la gente busca empleo, una
oferta es un trabajo. Cambia la frase en `src/features/legal/messages` y `src/features/account/messages`; las pruebas la leen de
ahí (`phrase`). Para otra frase tuya, haz lo mismo en su prueba: `phrase("legal", "legal.news.label")`.

Si un `next dev` está corriendo en la misma carpeta, compila en otro lugar para no romperlo:
`TENSHI_FRONTEND_DIST_DIR=.next-e2e npm run e2e` (sirve cualquier carpeta `.next-<nombre>`).

Las pruebas de [el dominio de una empresa](security.md#el-dominio-de-una-empresa) (`e2e/custom-domain*.spec.ts`) abren la
app en nombres inventados como `app.acme-agency.test`. No se escribe nada en el archivo hosts: al navegador se le dice que
esos nombres son esta misma máquina (`e2e/domains.ts`), y eso solo lo sabe hacer Chromium. Necesitan el Chromium completo,
no solo su versión recortada sin ventana; `npx playwright install chromium` trae los dos.

### Las dos suites de extremo a extremo

| Suite                     | Dónde                | Contra                    | Navegadores                            | Cuándo corre                                        |
| ------------------------- | -------------------- | ------------------------- | -------------------------------------- | --------------------------------------------------- |
| Falsa (`npm run e2e`)     | `e2e/*.spec.ts`      | `e2e/mock-backend`        | Chromium (CI: también Firefox, WebKit) | En cada cambio, sin servicios                       |
| Real (`npm run e2e:real`) | `e2e/real/*.spec.ts` | El backend real y MariaDB | Chromium                               | Antes de una versión, y en el job `e2e-real` del CI |

En el CI la suite falsa corre en 15 jobs a la vez: cada navegador partido en 5 partes (`--shard=1/5` a `5/5`), cada
parte con su propio build y su backend falso. Una parte tarda cerca de un cuarto de hora; la suite entera en un solo job
tardaría más de dos horas, porque las pruebas corren de una en una. Para correr una parte en tu máquina:
`npx playwright test --project=chromium --shard=2/5` (después de `npx next build`).

La suite falsa revisa rápido cada pantalla y cada estado, incluso los que el backend real no puede producir a pedido. La
suite real comprueba que los caminos principales funcionan con lo de verdad: base de datos real, correos reales (se leen
de la bandeja de salida), el proveedor de pago de prueba, las reglas reales. Es más lenta, así que cubre los caminos que
ganan o pierden dinero y no repite lo que ya cubre la falsa. **Cada fase futura agrega su camino principal a
`e2e/real`.**

### Correr la suite real, paso a paso

1. Ten una carpeta del backend en la versión de `contract/VERSION`, con sus dependencias instaladas, y una MariaDB que el
   backend pueda usar (la suite corre `npm run setup -- --yes` del backend, que se puede repetir sin riesgo, y luego
   `npm run dev`).
2. Escribe un archivo de ajustes (líneas `CLAVE=valor`) fuera del repositorio. Necesita el puerto del backend
   (`TENSHI_PORT`), su clave de API (`TENSHI_SECRET_API_KEY`), las claves de sesión de la web
   (`TENSHI_FRONTEND_SESSION_KEYS`), el super admin (`TENSHI_SUPER_ADMIN_EMAIL`, `TENSHI_SUPER_ADMIN_PASSWORD`), la
   carpeta de correos (`TENSHI__EMAIL__OUTBOX_DIR`, con `TENSHI__EMAIL__PROVIDER=outbox`), la base de datos y los JWT del
   backend, multi-empresa con puestos, y `TENSHI__COMPANY__FRONT_END_HOST` (la dirección de la web, por defecto
   `http://localhost:3102`).
3. Señala las dos cosas y corre:

```
TENSHI_BACKEND_DIR=/ruta/al/backend TENSHI_E2E_REAL_ENV=/ruta/e2e-real.env npm run e2e:real
```

| Variable              | Significado                                                      |
| --------------------- | ---------------------------------------------------------------- |
| `TENSHI_BACKEND_DIR`  | Carpeta del backend. Sin ella la suite se salta y dice qué falta |
| `TENSHI_E2E_REAL_ENV` | El archivo de ajustes del paso 2. Sin él la suite se salta       |

El comando compila la web en su propia carpeta (`.next-e2e-real`, para que los precios en caché de la suite falsa no se
cuelen), arranca el backend en su puerto y la web con `next start` en el 3102 (y una segunda copia de la web en el 3103, para la prueba de varias copias), y corre una prueba a la vez. Las
direcciones de retorno y cancelación del pago las pone el código; el límite de peticiones del backend se sube para la
corrida porque la web le llama desde una sola dirección. Si otro programa ocupa un puerto, la corrida se detiene con el
número del puerto: la suite nunca detiene un proceso. Una corrida completa tarda unos cuatro minutos.

**Caminos del dinero (2c.1).** `e2e/real/billing-money.spec.ts` paga por la página alojada del proveedor de prueba (`Pagar una vez`, y luego el siguiente periodo por el monto `subscription.next_charge.total`), por 3-D Secure (`fake_tok_3ds`, la página del banco que sirve el backend), con un cupón que crea el super admin, por transferencia con comprobante (aprobada por el super admin), y lee el recibo y su PDF. Las páginas alojadas necesitan `COMPANY.BACKEND_HOST` en los ajustes del backend (el job del CI lo pone en `http://localhost:4020`). La suite con mock tiene `e2e/payments.spec.ts` para los mismos caminos, más el doble clic, 390 px, accesibilidad en claro y oscuro y el teclado.

**Pagos de la plataforma (2c.2).** `e2e/real/platform-payments.spec.ts`: el super admin aprueba una transferencia desde `/platform/payments` y el plan empieza, devuelve una parte de un pago con tarjeta (los montos que se muestran son los del backend) y crea un cupón que un cliente usa en el checkout y que luego se archiva. La suite con mock tiene `e2e/platform-payments.spec.ts` (aprobar, rechazar con motivo, reembolsos total y parcial, un reembolso que queda abierto y su resolución, cupones, quién no puede entrar, 390 px, claro y oscuro, teclado). Para probar los proveedores reales a mano: [guía del sandbox](payments-sandbox.md).

**Idiomas (2j).** `e2e/languages.spec.ts` contra el mock: un navegador en japonés ve japonés; un registro desde un navegador en chino manda `zh-CN`; uno en chino tradicional ve el idioma por defecto; el portugués elegido en Preferencias sigue ahí al volver a entrar; una invitación va en el idioma de quien invita; con un solo idioma no hay selector. `test/messages.test.ts` escribe cada texto en los cinco idiomas, con uno y con varios. El mock recibe los idiomas del backend en `languages` de su `/__config`.

**IP del visitante y varias copias (2f).** `e2e/real/visitor-ip.spec.ts`: la web reenvía al visitante, el backend lo registra en la sesión (`ip_address` de `GET /me/sessions`) y una llamada sin la llave no puede inventar una; necesita `TENSHI_TRUSTED_PROXY_KEY` en el archivo de ajustes (y `TENSHI__SERVER__TRUSTED_CLIENT_IP__ENABLED=true`), y se salta si falta. El job del CI escribe una llave nueva en cada corrida (`openssl rand -hex 32`, oculta en el log). `e2e/real/web-copies.spec.ts`: dos copias de la web (3102 y 3103) renuevan a la vez la misma sesión vencida.

### Qué camino se prueba dónde

Cada camino del dinero y de las personas tiene una prueba contra el backend real (`e2e/real`) y, donde aporta algo, una más rápida contra el mock (`e2e`).

| Camino                                                                                                    | Backend real (`e2e/real`)                                                            | Mock (`e2e`)                                             |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Registro, confirmación por correo, inicio                                                                 | `plan-and-purchase.spec.ts`, `aa-smoke.spec.ts`                                      | `journeys.spec.ts`, `screens.spec.ts`                    |
| Términos y consentimientos                                                                                | `consents.spec.ts`                                                                   | `consents.spec.ts`                                       |
| Empresa (crear, cambiar, clientes)                                                                        | `agency.spec.ts`                                                                     | `companies.spec.ts`, `platform-companies.spec.ts`        |
| Equipo (invitación, unirse, miembro de lectura)                                                           | `team.spec.ts`                                                                       | `members.spec.ts`, `roles.spec.ts`                       |
| Planes y precios (plataforma), página de precios                                                          | `plan-and-purchase.spec.ts`                                                          | `platform-plans.spec.ts`, `pricing.spec.ts`              |
| Suscripción (prueba, cambio, cancelar, retomar)                                                           | `payments.spec.ts`, `subscription-changes.spec.ts`, `platform-subscriptions.spec.ts` | `subscription.spec.ts`, `platform-subscriptions.spec.ts` |
| Asientos por persona (comprar, agregar, bajar, deshacer, invitar sin lugar)                               | `seats.spec.ts`                                                                      | `seats.spec.ts`, `platform-plans.spec.ts`                |
| Textos por idioma (planes, créditos, avisos del sistema)                                                  | los prueba el backend                                                                | `translations.spec.ts`, `system-notices.spec.ts`         |
| Checkout, página alojada del proveedor                                                                    | `billing-money.spec.ts`                                                              | `checkout.spec.ts`, `payments.spec.ts`                   |
| Checkout, 3-D Secure y tarjeta rechazada                                                                  | `billing-money.spec.ts`, `payments.spec.ts`                                          | `payments.spec.ts`                                       |
| Transferencia con comprobante, aprobación                                                                 | `billing-money.spec.ts`, `platform-payments.spec.ts`                                 | `payments.spec.ts`, `platform-payments.spec.ts`          |
| Cupones                                                                                                   | `billing-money.spec.ts`, `platform-payments.spec.ts`                                 | `payments.spec.ts`, `platform-payments.spec.ts`          |
| Lo que se cobra, antes de pagar (cotización, saldo a favor, próximo cobro, total 0, un intento rechazado) | `billing-money.spec.ts` (el cupón en el total)                                       | `what-is-charged.spec.ts`                                |
| Dos pestañas, cada una con su empresa                                                                     | pruebas unitarias de `src/lib/drawn-for` y `src/lib/proxy`                           | `other-tab.spec.ts`                                      |
| Reembolso                                                                                                 | `platform-payments.spec.ts`                                                          | `platform-payments.spec.ts`                              |
| Créditos (paquetes, billetera, 402)                                                                       | `credits.spec.ts`                                                                    | `credits.spec.ts`                                        |
| Avisos (termina la prueba, termina la suscripción)                                                        | `payments.spec.ts`, `subscription-changes.spec.ts`                                   | `notices.spec.ts`                                        |
| Panel del negocio (métricas, motivos de cancelación)                                                      | `metrics.spec.ts`                                                                    | `platform-metrics.spec.ts`                               |
| Marca (marca blanca, logo)                                                                                | `brand.spec.ts`                                                                      | `branding.spec.ts`                                       |
| IP del visitante                                                                                          | `visitor-ip.spec.ts`                                                                 | pruebas unitarias de `src/lib/tenshi`                    |
| Varias copias de la web                                                                                   | `web-copies.spec.ts`                                                                 | pruebas unitarias de `src/lib/session`                   |

Los recordatorios que dependen del reloj (el correo que avisa a un cliente que pague a mano unos días antes de que termine
el periodo) no se pueden producir a demanda en el backend real: la suite con mock cubre cómo los muestra la web.

**Datos.** No se borra nada ni se vacía ninguna base. Cada corrida crea sus propias cuentas
(`e2e-<corrida>-<n>@example.com`) y sus propios planes; al final se archivan (nunca se borran) los planes cuyo código
empieza con `e2e-`. El super admin del archivo de ajustes es la única cuenta existente que se usa.

**Correos.** El backend escribe cada correo como un archivo en la carpeta de salida. `e2e/real/outbox.ts` encuentra ahí,
por destinatario, el enlace de confirmación y el de invitación, y la prueba lo abre en el navegador.

**Qué más se comprueba.** Un guardia hace fallar cualquier prueba si la web responde 5xx, si una respuesta no es JSON, o
si la clave de API o la dirección del backend aparecen en lo que recibe el navegador. Las llamadas directas al backend se
validan contra `contract/openapi.json` con un validador pequeño (`e2e/real/schema.ts`): un campo distinto del contrato
hace fallar la prueba. La suite no guarda trazas ni capturas, porque el super admin escribe una contraseña real.

**Si falla.** Lee el primer error, no el último. Un tiempo agotado al arrancar los servidores significa que el backend no
pudo arrancar: corre a mano `npm run setup -- --yes` en su carpeta y lee su mensaje. Un error de puerto en uso significa
que otro programa escucha ahí. Un error de contrato nombra la ruta y el campo. Una prueba sola se repite con
`npm run e2e:real -- e2e/real/<archivo>.spec.ts`; las demás no dependen de ella, salvo las dos de `plan-and-purchase` y
las tres de `subscription-changes`, que corren en orden.
