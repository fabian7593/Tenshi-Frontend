# Idiomas

> English: [Languages](../en/languages.md) · Las palabras que se usan: [Glosario de traducción](i18n-glossary.md)

La web viene en cinco idiomas, y cada persona la ve en el suyo. Las direcciones no cambian (`/org/members` es la misma página para
todos) y nadie tiene que elegir nada para empezar.

| Código  | Nombre en el selector | Para quién es                                                           |
| ------- | --------------------- | ----------------------------------------------------------------------- |
| `en`    | English               | El idioma por defecto                                                   |
| `es`    | Español               | Español latino neutro                                                   |
| `pt-BR` | Português (Brasil)    | Portugués de Brasil; un navegador en `pt` o `pt-PT` también lo recibe   |
| `zh-CN` | 简体中文              | Chino simplificado; un navegador en `zh`, `zh-Hans` o `zh-SG` lo recibe |
| `ja`    | 日本語                | Japonés                                                                 |

Los códigos son los estándar (BCP 47) y los mismos del backend, así que una cuenta tiene **un** idioma: el de la web, el de sus
correos y el de sus recibos.

## Cómo recibe cada persona su idioma

Gana el primero de estos que exista:

1. **El idioma de la cuenta.** Llega al iniciar sesión, en cualquier dispositivo.
2. **El idioma elegido en este navegador** (el selector de las páginas públicas). Una cookie lo recuerda un año.
3. **El idioma del navegador** (`Accept-Language`).
4. **El idioma por defecto** (`I18N.DEFAULT_LOCALE`).

**Ejemplo.** Una persona en Tokio abre tu SaaS. Su navegador pide japonés, así que la página de precios y el registro están en japonés. Crea la
cuenta: la web le dice `ja` al backend, y el correo que la confirma también llega en japonés. Meses después trabaja desde la
computadora de un hotel, en inglés: la página de entrada está en inglés y, en cuanto entra, todo está en japonés.

La persona lo cambia en **Mi cuenta → Preferencias**, en el menú de idiomas del encabezado o en su perfil. La página cambia al momento,
sin perder lo que estaba abierto, y el backend lo guarda para la próxima entrada y para los correos.

**Con Google o GitHub**, una cuenta nueva nace en el idioma del navegador, no en el elegido en el menú: el proveedor devuelve a la
persona al backend, que solo ve el navegador. Cambiarlo en Preferencias lo deja resuelto.

**El chino tradicional no se adivina.** Un navegador en `zh-TW` o `zh-HK` recibe el idioma por defecto, no el chino simplificado: son
dos escrituras y, para mucha gente, un tema delicado. Quien quiera el simplificado lo elige en el menú.

**Una empresa no tiene idioma.** El idioma es de la persona: en la misma empresa una lee en español y otra en japonés. Así lo hacen
Slack, Notion y Stripe. La invitación a alguien que no tiene cuenta va en el idioma de quien invita.

## El selector

Cada idioma muestra su nombre en su propio idioma: quien no lee inglés igual encuentra «日本語». El selector ofrece los idiomas de
`I18N.LOCALES` que el backend también tiene (`languages` de `GET /app/capabilities`): no tiene sentido elegir un idioma en el que no
pueden llegar los correos. Si el backend no responde, ofrece los de `I18N.LOCALES`. Con un solo idioma no hay selector en ninguna
parte: ni en el encabezado, ni en las páginas públicas, ni en Preferencias.

El idioma está en el menú de la cuenta, o en la barra superior con `LAYOUT.TOPBAR.LANGUAGE: true`. `LAYOUT.LANGUAGE_SWITCHER: false` quita el menú de ambos lugares y de las páginas públicas, y deja la elección en Preferencias.

## Qué se traduce y qué no

| Texto                                                                                 | ¿Se traduce? | Dónde vive                                                                                                                                               |
| ------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Todo lo que dice la web: pantallas, botones, errores, estados vacíos, títulos         | Sí           | `src/messages/<idioma>.json` y `src/features/<feature>/messages/<idioma>.json`                                                                           |
| Fechas, números, porcentajes y montos                                                 | Sí           | Los escribe el estándar de la web (`Intl`): `Dec 29, 2026`, `29 dic 2026`, `2026/12/29`; nada a mano                                                     |
| Correos, recibos, los avisos de la campana, los nombres de los permisos               | Sí           | Los escribe el **backend** en el idioma de la cuenta                                                                                                     |
| Las notificaciones que escribe tu plataforma                                          | Lo haces tú  | Una versión por idioma, en el editor: ver [Notificaciones](notifications.md)                                                                             |
| Un rechazo del backend                                                                | Sí           | El backend manda un código y la web tiene su texto en los cinco idiomas                                                                                  |
| Los nombres y descripciones de tus planes, paquetes de créditos y acciones con precio | Lo haces tú  | Una pestaña por idioma en su editor: ver [Planes y precios](plans-and-prices.md#los-textos-en-otros-idiomas). Donde no hay traducción, se ve el original |
| Los avisos que la plataforma manda sola («Tu plan está activo»)                       | Sí           | Los escribe el backend; puedes poner tu propio texto en cada idioma: ver [Notificaciones](notifications.md#los-avisos-que-la-plataforma-manda-sola)      |
| Los roles que vienen con la app (Dueño, Administrador, Cliente)                       | Sí           | El **backend** los nombra en el idioma de la página. Un rol que crees o renombres se ve como lo escribiste                                               |
| Los nombres de empresas y cupones, lo que escribe la gente                            | No           | Son tus datos: se ven como los escribiste                                                                                                                |
| El nombre de tu marca                                                                 | No           | `BRAND` de la configuración                                                                                                                              |
| Los términos y la política de privacidad                                              | No           | Los escribes tú: `content/legal/terms.<idioma>.md`. Si falta uno, la página muestra el tuyo en el idioma por defecto                                     |
| Las plantillas legales de ejemplo                                                     | en y es      | Solo están para reemplazarlas                                                                                                                            |
| La documentación                                                                      | en y es      | `docs/`                                                                                                                                                  |

**El idioma cambia cómo se escribe un monto, nunca el monto.** Un plan de 19 dólares es `$19` en inglés, `19 US$` en español,
`US$ 19` en portugués y `US$19` en chino. La web nunca convierte monedas.

## ¿Cuál elijo: un idioma o varios?

| Tu caso                                                          | Qué poner                                                |
| ---------------------------------------------------------------- | -------------------------------------------------------- |
| Tus clientes están en un país, o tu soporte habla un solo idioma | **Uno.** Deja solo ese: sin selector, nada que preguntar |
| Vendes en Latinoamérica                                          | `es`, `pt-BR` y, si también vendes afuera, `en`          |
| Vendes a todo el mundo                                           | Los cinco. Es lo que viene por defecto                   |
| No tienes a nadie que pueda responder en japonés                 | Quita `ja` hasta que lo tengas                           |

**Ejemplo.** Una app de citas para salones de belleza en Costa Rica: `LOCALES: ["es"]`, `DEFAULT_LOCALE: "es"`. Un idioma activo es una
promesa: esa persona le va a escribir a tu soporte en él. Activar uno después cuesta una línea, así que empieza con los que puedes
atender.

### Dejar solo uno, o unos pocos

En `tenshi-frontend-config.json`:

```json
{ "I18N": { "DEFAULT_LOCALE": "es", "LOCALES": ["es"] } }
```

Haz lo mismo en el backend (`PREFERENCES.LANGUAGES` y `SERVER.DEFAULT_LANGUAGE`), para que los correos coincidan con la web.
`npm run tf -- config check --backend` avisa cuando la web ofrece un idioma que el backend no tiene. Los archivos de mensajes que no
usas pueden quedarse donde están: no llegan al navegador, y ni `npm run messages` ni las pruebas los miran. Una cuenta en un idioma que quitaste ve el
idioma por defecto.

## Agregar un idioma

Por ejemplo francés (`fr`):

1. **Actívalo primero en el backend**, para que pueda escribir sus correos (su guía «Idiomas (i18n)»).
2. Una línea en `LANGUAGE_NAMES` (`src/lib/i18n/languages.ts`): `fr: "Français"`. El nombre va en su propio idioma.
3. Copia los archivos en inglés: `src/messages/en.json` a `fr.json`, y lo mismo en cada `src/features/*/messages/`.
4. Regístralos en `src/lib/i18n/messages.ts` y `src/messages/features.ts`, y agrega las tres frases de
   `src/app/global-error-texts.json`. `npm run typecheck` señala lo que falta.
5. Tradúcelos. Antes agrega una columna con tus palabras al [glosario](i18n-glossary.md): mantiene una palabra para cada cosa.
   - No toques lo que está entre llaves: `{name}` sigue siendo `{name}`.
   - Los plurales llevan las formas del idioma: `{count, plural, one {# membre} other {# membres}}`. El chino y el japonés solo tienen
     `other`.
   - Las etiquetas como `<link>…</link>` se quedan; solo cambian las palabras de adentro.
6. Agrega `"fr"` a `I18N.LOCALES`, y corre `npm run tf -- config schema` y `npm run messages`: falla con la lista de lo que falta.
7. Mira las pantallas en ese idioma, también en un teléfono. El alemán y el portugués son más largos que el inglés; un botón que cabe en
   uno puede no caber en el otro.

Las frases del [generador](generator.md#textos-en-cada-idioma) empiezan en inglés para un idioma nuevo hasta que las agregues en
`scripts/cli/generate-texts.ts`.

**Un idioma que se escribe de derecha a izquierda** (árabe, hebreo) necesita trabajo en el diseño: la plantilla no lo hace hoy.

### Las letras

El chino y el japonés usan las fuentes del dispositivo (PingFang e Hiragino en una Mac, Microsoft YaHei y Yu Gothic UI en Windows, Noto
en Android y Linux). No se descarga nada: una fuente china pesa varios megabytes. Las letras latinas y los números conservan la fuente
de tu marca en medio de una frase en chino, y tu logo siempre conserva la suya. En esos idiomas ninguna línea empieza con un signo de
cierre, y no hay espacio extra entre las letras. Un teclado japonés puede escribir cifras de ancho completo (`１９`): los campos de
números y montos las leen como `19`.

## Antes de lanzarte en un idioma

Los textos en `pt-BR`, `zh-CN` y `ja` se escribieron con ayuda de una IA y siguen el glosario. **Haz que una persona nativa los lea antes
de producción**: primero el registro, el pago y la cancelación. La corrección es un texto en un
archivo JSON, sin tocar código.

## Reglas para quien escribe pantallas

- Ningún texto en el código: una clave en los mensajes del feature, **en los cinco idiomas, en el mismo cambio**. Una fase no está
  terminada con un idioma en inglés.
- `npm run messages` falla cuando a un idioma le falta una clave, cuando falta una variable (`{name}`), cuando un texto está vacío o
  cuando un archivo no está registrado. El CI lo corre.
- Nunca unas dos pedazos de una frase en el código: el orden de las palabras cambia con el idioma. Una frase entera por clave.
- Fechas, números y montos con los formateadores de `next-intl`; una lista de nombres con `format.list`.
