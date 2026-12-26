# Generador y skills

Una pantalla nueva para un módulo del backend es un comando y una revisión. Los scripts hacen lo repetitivo; las personas y los agentes deciden.

Todos los comandos funcionan a mano. Los ejemplos usan `npx tsx scripts/tf.ts`, lo mismo que `npm run tf --`: funciona en cualquier terminal. En PowerShell de Windows, el segundo necesita el doble guion entre comillas, `npm run tf '--' map`.

## Conocer el backend

| Comando                                     | Hace                                                                                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run tf -- contract sync --from=<ruta>` | Copia `openapi.json` en `contract/` y genera tipos y esquemas zod                                                                       |
| `npm run tf -- map`                         | Escribe `.tenshi-frontend/map.md` y `map.json`: features, rutas, permisos, operaciones del backend, pruebas. `--check` solo lo verifica |
| `npm run tf -- roles`                       | Lee los roles del backend de desarrollo en `.tenshi-frontend/roles.json`                                                                |

`roles` entra como super admin de desarrollo con `TENSHI_DEV_ADMIN_EMAIL` y `TENSHI_DEV_ADMIN_PASSWORD` de `.env.local` (o del entorno), nunca por argumentos, y no imprime ningún valor. Una prueba falla si el mapa está viejo: corre `map` al añadir un feature, una ruta o una prueba.

`--from` es la **carpeta** del backend (`--from=../backend`), no el archivo.

## Generar un feature

```
npx tsx scripts/tf.ts generate feature <módulo> [--kind=read-only|detail|dashboard|crud|wizard]
  [--area=app|org|platform] [--icon=<nombre>] [--spec=<archivo>] [--dry-run] [--defaults]
```

En una terminal pregunta antes: para qué es la pantalla, qué operaciones, el área y las columnas. Lista cada operación con su `x-permission` y, si existe `roles.json`, los roles que la tienen. Una pantalla de solo lectura usa solo las operaciones `GET`. Las respuestas quedan en `.tenshi-frontend/specs/<módulo>.json`; se regenera con `--spec=` sin preguntar. `--defaults` salta las preguntas.

**¿Qué tipo elijo?**

| Tipo        | Cuándo                                                         | Ejemplo                            |
| ----------- | -------------------------------------------------------------- | ---------------------------------- |
| `crud`      | La gente escribe las filas en esta pantalla. **El de siempre** | Clientes, pedidos, citas           |
| `detail`    | Las escribe otra cosa; aquí solo se leen, una por una          | Pedidos que llegan de otro sistema |
| `read-only` | Basta con una lista                                            | Una lista de precios               |
| `dashboard` | Números y ninguna fila                                         | Las ventas del mes                 |
| `wizard`    | Un formulario largo, por pasos                                 | Una matrícula                      |

Sin `--kind` y sin preguntas (`--defaults`) solo te da la lista: escribe `--kind=crud` cuando la gente tiene que crear.

Desde el contrato escribe:

- esquemas zod, la llamada DAL de la lista y (en `crud`) una por operación de escritura, y Server Actions que comprueban el permiso con `can`;
- la página de lista con el `DataTable` estándar, la ruta, `nav.ts` con los permisos, mensajes en cada idioma activo (mira [Textos en cada idioma](#textos-en-cada-idioma)), y pruebas;
- el registro de las entradas del menú y de los mensajes.

Solo se reescriben los archivos `*.generated.*`; el resto se escribe solo si no existe. Pasan por el formateador del proyecto. El resultado es determinista.

### Dónde va la pantalla

| Área       | Quién la abre                | Para qué                                                |
| ---------- | ---------------------------- | ------------------------------------------------------- |
| `app`      | la gente que usa tu producto | su trabajo diario: pacientes, pedidos, notas            |
| `org`      | quien maneja una empresa     | los ajustes de la empresa, junto a sus miembros y roles |
| `platform` | tú, que manejas el SaaS      | lo que es igual para todos, y la operación              |

Sin `--area`, una tabla donde cada empresa o cada persona tiene sus propias filas (`x-rows` en el contrato) va a `app`, y las
demás a `platform`. Una entrada del menú solo la ve quien tiene el permiso de su lista.

### El ícono y la tarjeta del inicio

`--icon=` le da a la entrada su ícono en el menú y en el inicio; sin él, todas tus tablas tienen el mismo. Para las cosas de un
negocio están `box`, `calendar`, `camera`, `cart`, `health`, `heart`, `note`, `paw`, `phone`, `pin`, `school`, `star`, `truck` y
`wrench`, además de los que usa la app. Un nombre que no existe responde con la lista completa. Para agregar uno, una línea en
`src/components/shell/icons.tsx`.

La tarjeta del inicio dice la `description` de los mensajes de la pantalla: escribe ahí para qué sirve, en una frase.

### Un módulo con varias tablas

Da **una pantalla por tabla**. `generate feature bookings`, con las tablas `Appointment` y `BarberService`, escribe `/app/appointment` y `/app/barber-service`, cada una con su entrada del menú (en los ajustes de la empresa con `--area=org`); las dos se ocultan cuando el módulo `bookings` está apagado. Para una sola, nombra la tabla: `generate feature barber-service`. Con un nombre que no existe se detiene y muestra los del contrato.

### En qué se convierte cada campo

| En el backend                                           | En la pantalla                                                                                                                                                                                                                    |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ManyToOne` a otra tabla (`x-relation` en el contrato) | Una lista para **elegir por nombre**, con búsqueda. La lista y el detalle muestran el nombre, nunca el id. Pide los permisos de listar esa tabla (`get_all`) y de leer una fila (`get_by_id`): quien no los tiene no ve el nombre |
| `date`                                                  | Un calendario sin hora: el mismo día en todos los países                                                                                                                                                                          |
| `datetime`                                              | Un calendario con la hora, con el reloj del proyecto (`PLANS.TIMEZONE` del backend)                                                                                                                                               |
| `text` (`x-multiline`)                                  | Un cuadro de varias líneas. No es una columna de la lista hasta que la agregas a `columns`                                                                                                                                        |
| `options` (`enum` en el contrato)                       | Una lista con sus valores en palabras (`values.<campo>.<valor>` en los mensajes). Solo cambian con una versión nueva de la app                                                                                                    |
| `list` (`x-list` en el contrato)                        | Una lista con las opciones que quien opera el SaaS edita en **Plataforma › Listas**. La pantalla siempre muestra el nombre, también el de una opción que se quitó. Ver [las listas de opciones](lists.md)                         |
| `user_id`, `tenant_id`                                  | Nada: los escribe el backend                                                                                                                                                                                                      |

¿Dudas entre `options`, `list` y otra tabla? Pregunta quién cambia las opciones: [¿Cuál elijo?](lists.md#cuál-elijo).

La lista de la pantalla también filtra por los campos `options` y `list` que el backend acepta como parámetros de consulta.

El nombre de la otra tabla es su `name`, `title` o `label`, o si no su primer texto. Para usar otro, escríbelo en el archivo de especificación: `{ "relationLabels": { "service_id": "code" } }`.

### Qué añaden `crud` y `detail`

- **Formularios de crear y editar** (`components/<módulo>-form.generated.tsx`, rutas `/new` y `/[id]/edit`) hechos con el esquema `*Input` del contrato y los campos de `src/components/ui`, con el mismo estilo de los formularios de perfil y contraseña: texto, texto largo, número, fecha, lista e interruptor; `required` y `maxLength` salen del contrato (también `allOf` con `required` extra). Los campos obligatorios vacíos se rechazan antes de llamar.
- **Rechazos del backend**: una respuesta 4xx con `data.field` muestra su `info` bajo ese campo; con `data.reason` el texto sale de `errors.reasons.<reason>` en los mensajes (agrega los tuyos); sin motivo conocido, el `info` del backend se muestra arriba.
- **Página de detalle** (`/[id]`) con la operación `GET .../get` por id: todos los campos de la fila, con Editar y Eliminar solo para quien puede.
- **Confirmación de borrado** (`components/<módulo>-delete.generated.tsx`): el `ConfirmDialog` existente, texto claro, botón destructivo, estado cargando y mensaje si falla.
- **Permisos**: cada Server Action comprueba `can(...)` y cada pieza (botón Nuevo, menú de la fila, Editar, Eliminar, cada ruta) se oculta si el usuario no tiene el permiso.
- Mensajes (`fields`, `form`, `delete`, `errors`, `new`) en cada idioma activo y pruebas unitarias de los esquemas de entrada.

`detail` genera solo la página de detalle; `crud` genera además los formularios cuando el contrato trae las operaciones de escritura (`POST .../add`, `PUT .../edit`, `DELETE .../delete`). El formulario de editar necesita la operación `get`. Los `messages/*.json` se escriben solo si no existen: para tener las claves nuevas en un feature generado antes, borra sus archivos de mensajes y genera de nuevo.

### Textos en cada idioma

El generador escribe un archivo de mensajes por idioma activo (`I18N.LOCALES`), más `en`, del que parten los demás:

| Texto                                                                                                                                                                                   | Qué recibes                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Las frases que comparten todas las pantallas («Guardar cambios», «¿Eliminar este registro?», «No se guardó: completa o…»)                                                               | Ya traducidas en en, es, pt-BR, zh-CN y ja, con las palabras del glosario |
| Las palabras de **tu** módulo (título, etiquetas, ayuda, ejemplos, motivos sin traducción). Los `labels` que le diste al generador del backend nombran sus permisos, no estas pantallas | En inglés en todos los archivos, y anotadas como pendientes de traducir   |

La lista vive en `.tenshi-frontend/untranslated.json` (súbela al repositorio). `npm run messages` imprime lo que falta, como un aviso que no falla:

```
WARNING  Texts still in English (listed in .tenshi-frontend/untranslated.json); translate them by hand:
 - src/features/invoice/messages/ja.json: title, columns.number, fields.number, help.number
```

Abre el archivo de ese idioma, escribe el texto, y sale solo del aviso: un texto que ya no es igual al inglés cuenta como traducido. Si la palabra de verdad es la misma en los dos idiomas («Total», «Plan»), quita su clave de `untranslated.json`.

Los mensajes nunca se reescriben: tus traducciones están a salvo. **¿Activaste un idioma después?** Corre otra vez el mismo `generate feature`: crea solo el archivo que falta y lo registra.

### Etiquetas

En inglés el nombre de la pantalla (título, menú) es el `x-title-plural` del esquema de la fila en el contrato («Credit packs»); si no hay, su `title`; si no, el nombre técnico del módulo.

En inglés la etiqueta de un campo (columnas, formularios, detalle) es el `x-label` del contrato; si no hay, el `title`; si no, una `description` corta (60 caracteres como máximo); si no, el nombre humanizado. Los demás idiomas parten de ese mismo texto.

### Ayuda en cada campo

Un campo cuya propiedad del contrato trae `description` lleva un botón ⓘ junto a su etiqueta (formularios y detalle). Se abre con el mouse, el teclado y un toque, y muestra la ayuda y el `example` de la propiedad (un marcador como `"<code>"` se ignora). Los textos van a `help.<campo>` y `examples.<campo>` en los mensajes.

Mientras el backend no describa sus campos, lístalos en el archivo de spec y escribe los textos a mano en los archivos de mensajes:

```json
{ "helpFields": ["code", "type"], "helpNoExample": ["type"] }
```

Un campo que está en la entrada de crear y no en la de editar (por ejemplo un código que no puede cambiar) se muestra como texto de solo lectura en el formulario de editar.

### Más opciones de la spec

Todas viven en `.tenshi-frontend/specs/<módulo>.json`. Ejemplo (`notification.json`):

```json
{
  "module": "notification",
  "kind": "crud",
  "area": "platform",
  "fieldOptions": {
    "email_template": "capabilities:notifications.email_templates",
    "language": "capabilities:notifications.languages"
  },
  "protectedWhen": "is_system",
  "reasons": {
    "code_immutable": {
      "en": "The code cannot be changed after it is created.",
      "es": "El código no se puede cambiar después de crearlo."
    }
  },
  "detailActions": [
    { "component": "SendTestButton", "file": "send-test-button", "permission": "update" }
  ]
}
```

- **`fieldOptions`**: `"<campo>": "capabilities:<ruta>"` convierte un campo de texto en un select cuyas opciones salen de `/app/capabilities` (la ruta lleva puntos, por ejemplo `notifications.languages`). Un campo opcional lleva una opción vacía; un valor guardado que ya no se ofrece se conserva.
- **`protectedWhen`**: nombre de un campo booleano de la fila (por ejemplo `is_system`). Esas filas muestran la insignia «Sistema» en la tabla y el detalle, y no tienen Eliminar.
- **`reasons`**: textos de los códigos `data.reason` que manda el backend (el contrato no los documenta). Pon un texto por idioma; solo `en` es obligatorio, y un idioma sin su texto empieza en inglés y queda anotado como pendiente. Van a `errors.reasons.<reason>` en los archivos de mensajes; el formulario los muestra bajo el campo y el diálogo de borrar también.
- **`detailActions`**: botones escritos a mano que se colocan en el detalle. `component` es el nombre exportado, `file` el archivo en `components/` y `permission` la operación que debe estar permitida (`update` es el permiso de editar).

### Campos obligatorios y errores

- Los campos obligatorios llevan `*` junto a la etiqueta (fuera del `<label>`, para que el nombre accesible quede limpio) y `aria-required`. El formulario muestra la nota `requiredNote` («Los campos con * son obligatorios»).
- Un guardado rechazado muestra arriba `errors.invalid` («No se guardó: completa o corrige los campos marcados») además del mensaje bajo cada campo.

### Booleanos en el cable

MySQL y MariaDB responden `TINYINT` como `0`/`1` aunque el contrato diga boolean. Los esquemas de fila generados usan `WIRE_BOOLEAN`, que acepta `true`/`false` y `0`/`1`, para que una lista no deje de cargar por eso.

### Límite conocido

Documentos no se puede generar: en el contrato `GET /Document/get_all` devuelve `data: {}` sin esquema de fila. El backend debe tiparlo; el generador lo avisa y no escribe nada.

## La tabla cambió en el backend

Agregaste una columna, u otra tabla al módulo. Trae el contrato y genera otra vez con las mismas respuestas:

```bash
npx tsx scripts/tf.ts contract sync --from=../backend
npx tsx scripts/tf.ts generate feature customer --spec=.tenshi-frontend/specs/customer.json
```

La lista, el formulario y el detalle reciben el campo nuevo. Los mensajes nunca se reescriben, así que agrega su nombre a mano en `columns` y `fields` de `src/features/customer/messages/`, en cada idioma. La parte del backend: [Agregar una columna](https://github.com/fabian7593/Tenshi-Backend/blob/main/docs/es/core/modules-and-generator.md#agregar-una-columna-a-una-tabla-que-ya-tienes).

## Una pantalla más

```
npx tsx scripts/tf.ts generate screen <módulo>/<nombre> --kind=list|detail|form|wizard|dashboard [--dry-run]
```

Por ejemplo, `generate screen orders/today --kind=list` hace una página para los pedidos de hoy dentro del feature `orders`. Es un comienzo vacío con el estilo de la app: tú escribes qué muestra.

Crea la pantalla y su ruta dentro de un feature existente y añade su `title` y `description` a los archivos de mensajes de cada idioma activo. El título empieza en inglés y queda anotado como pendiente de traducir.

## Skills para agentes de IA

En `.claude/skills/`, y en cualquier proyecto con el plugin (`/plugin marketplace add fabian7593/Tenshi-Backend`, y después `/plugin install tenshi-frontend@tenshi`): `tenshi-frontend-feature`, `tenshi-frontend-screen`, `tenshi-frontend-contract`, `tenshi-frontend-landing`, `tenshi-frontend-review` y `tenshi-frontend-ui-check`. Cada paso es uno de los comandos de arriba; la skill pregunta a la persona cuando la decisión es suya. `AGENTS.md` guarda el estándar en corto.

## Página de componentes (solo desarrollo)

`/dev/components` muestra cada componente con sus estados, agrupados en acciones, formularios, datos, feedback, navegación y capas, con un índice a la izquierda (un menú en el teléfono) y arriba botones para cambiar el tema y la plantilla. Responde 404 en producción salvo que se defina `TENSHI_FRONTEND_COMPONENTS_PAGE=1` (las pruebas end-to-end lo definen).
