# Generador y skills

Una pantalla nueva para un módulo del backend es un comando y una revisión. Los scripts hacen lo repetitivo; las personas y los agentes deciden.

Todos los comandos funcionan a mano. En PowerShell de Windows `npm run` se come algunas banderas, así que los ejemplos usan `npx tsx scripts/tf.ts` (lo mismo que `npm run tf --`).

## Conocer el backend

| Comando                                     | Hace                                                                                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run tf -- contract sync --from=<ruta>` | Copia `openapi.json` en `contract/` y genera tipos y esquemas zod                                                                       |
| `npm run tf -- map`                         | Escribe `.tenshi-frontend/map.md` y `map.json`: features, rutas, permisos, operaciones del backend, pruebas. `--check` solo lo verifica |
| `npm run tf -- roles`                       | Lee los roles del backend de desarrollo en `.tenshi-frontend/roles.json`                                                                |

`roles` entra como super admin de desarrollo con `TENSHI_DEV_ADMIN_EMAIL` y `TENSHI_DEV_ADMIN_PASSWORD` de `.env.local` (o del entorno), nunca por argumentos, y no imprime ningún valor. Una prueba falla si el mapa está viejo: corre `map` al añadir un feature, una ruta o una prueba.

## Generar un feature

```
npx tsx scripts/tf.ts generate feature <módulo> [--kind=read-only|detail|dashboard|crud|wizard]
  [--area=app|org|platform] [--spec=<archivo>] [--dry-run] [--defaults]
```

En una terminal pregunta antes: para qué es la pantalla, qué operaciones, el área y las columnas. Lista cada operación con su `x-permission` y, si existe `roles.json`, los roles que la tienen. Una pantalla de solo lectura usa solo las operaciones `GET`. Las respuestas quedan en `.tenshi-frontend/specs/<módulo>.json`; se regenera con `--spec=` sin preguntar. `--defaults` salta las preguntas.

Desde el contrato escribe:

- esquemas zod, la llamada DAL de la lista y (en `crud`) una por operación de escritura, y Server Actions que comprueban el permiso con `can`;
- la página de lista con el `DataTable` estándar, la ruta, `nav.ts` con los permisos, mensajes en inglés y español, y pruebas;
- el registro de las entradas del menú y de los mensajes.

Solo se reescriben los archivos `*.generated.*`; el resto se escribe solo si no existe. El resultado es determinista. Un módulo (tag) con varios recursos da una pantalla por recurso: el de su `get_all`.

### Qué añaden `crud` y `detail`

- **Formularios de crear y editar** (`components/<módulo>-form.generated.tsx`, rutas `/new` y `/[id]/edit`) hechos con el esquema `*Input` del contrato y los campos de `src/components/ui`, con el mismo estilo de los formularios de perfil y contraseña: texto, texto largo, número e interruptor; `required` y `maxLength` salen del contrato (también `allOf` con `required` extra). Los campos obligatorios vacíos se rechazan antes de llamar.
- **Rechazos del backend**: una respuesta 4xx con `data.field` muestra su `info` bajo ese campo; con `data.reason` el texto sale de `errors.reasons.<reason>` en los mensajes (agrega los tuyos); sin motivo conocido, el `info` del backend se muestra arriba.
- **Página de detalle** (`/[id]`) con la operación `GET .../get` por id: todos los campos de la fila, con Editar y Eliminar solo para quien puede.
- **Confirmación de borrado** (`components/<módulo>-delete.generated.tsx`): el `ConfirmDialog` existente, texto claro, botón destructivo, estado cargando y mensaje si falla.
- **Permisos**: cada Server Action comprueba `can(...)` y cada pieza (botón Nuevo, menú de la fila, Editar, Eliminar, cada ruta) se oculta si el usuario no tiene el permiso.
- Mensajes en `en` y `es` (`fields`, `form`, `delete`, `errors`, `new`) y pruebas unitarias de los esquemas de entrada.

`detail` genera solo la página de detalle; `crud` genera además los formularios cuando el contrato trae las operaciones de escritura (`POST .../add`, `PUT .../edit`, `DELETE .../delete`). El formulario de editar necesita la operación `get`. Los `messages/*.json` se escriben solo si no existen: para tener las claves nuevas en un feature generado antes, borra sus dos archivos de mensajes y genera de nuevo.

### Etiquetas

En inglés la etiqueta de un campo (columnas, formularios, detalle) es el `x-label` del contrato; si no hay, el `title`; si no, una `description` corta (60 caracteres como máximo); si no, el nombre humanizado. En español el generador escribe el nombre humanizado y **no traduce**: abre `src/features/<módulo>/messages/es.json` y cambia a mano los textos de `columns` y `fields` (y `errors.reasons`). Nunca se reescriben.

### Ayuda en cada campo

Un campo cuya propiedad del contrato trae `description` lleva un botón ⓘ junto a su etiqueta (formularios y detalle). Se abre con el mouse, el teclado y un toque, y muestra la ayuda y el `example` de la propiedad (un marcador como `"<code>"` se ignora). Los textos van a `help.<campo>` y `examples.<campo>` en los mensajes; en español el generador copia el texto en inglés e imprime las claves por traducir.

Mientras el backend no describa sus campos, lístalos en el archivo de spec y escribe los textos a mano en los dos archivos de mensajes:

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
- **`reasons`**: textos de los códigos `data.reason` que manda el backend (el contrato no los documenta). Van a `errors.reasons.<reason>` en los dos archivos de mensajes; el formulario los muestra bajo el campo y el diálogo de borrar también.
- **`detailActions`**: botones escritos a mano que se colocan en el detalle. `component` es el nombre exportado, `file` el archivo en `components/` y `permission` la operación que debe estar permitida (`update` es el permiso de editar).

### Campos obligatorios y errores

- Los campos obligatorios llevan `*` junto a la etiqueta (fuera del `<label>`, para que el nombre accesible quede limpio) y `aria-required`. El formulario muestra la nota `requiredNote` («Los campos con * son obligatorios»).
- Un guardado rechazado muestra arriba `errors.invalid` («No se guardó: completa o corrige los campos marcados») además del mensaje bajo cada campo.

### Booleanos en el cable

MySQL y MariaDB responden `TINYINT` como `0`/`1` aunque el contrato diga boolean. Los esquemas de fila generados usan `WIRE_BOOLEAN`, que acepta `true`/`false` y `0`/`1`, para que una lista no deje de cargar por eso.

### Límite conocido

Documentos no se puede generar: en el contrato `GET /Document/get_all` devuelve `data: {}` sin esquema de fila. El backend debe tiparlo; el generador lo avisa y no escribe nada.

## Una pantalla más

```
npx tsx scripts/tf.ts generate screen <módulo>/<nombre> --kind=list|detail|form|wizard|dashboard [--dry-run]
```

Crea la pantalla y su ruta dentro de un feature existente y añade su `title` y `description` a los dos archivos de mensajes.

## Skills para agentes de IA

En `.claude/skills/`: `tenshi-frontend-feature`, `tenshi-frontend-screen`, `tenshi-frontend-contract`, `tenshi-frontend-review` y `tenshi-frontend-ui-check`. Cada paso es uno de los comandos de arriba; la skill pregunta a la persona cuando la decisión es suya. `AGENTS.md` guarda el estándar en corto.

## Página de componentes (solo desarrollo)

`/dev/components` muestra cada componente con sus estados, agrupados en acciones, formularios, datos, feedback, navegación y capas, con un índice a la izquierda (un menú en el teléfono) y arriba botones para cambiar el tema y la plantilla. Responde 404 en producción salvo que se defina `TENSHI_FRONTEND_COMPONENTS_PAGE=1` (las pruebas end-to-end lo definen).
