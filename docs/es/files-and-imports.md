# Archivos e importaciones: la bandeja de subidas, el botón «Importar» y el almacenamiento

Las personas suben archivos todo el tiempo: un logo, un documento para la IA, una lista de clientes. Esta web **no tiene una página
«Archivos» para las personas**. En su lugar, una pequeña **bandeja en una esquina** muestra cada archivo mientras sube, y se cierra sola
cuando todo está arriba. Una lista que puede recibir muchas filas a la vez tiene un botón **Importar** que las agrega desde un archivo CSV
en cuatro pasos. El super admin tiene una página más, **Archivos**, con el espacio en uso y los límites.

> **¿Así lo hacen los demás?** Sí. Google Drive y Dropbox muestran el mismo tipo de bandeja en una esquina mientras suben archivos, con
> pausa y cancelar. HubSpot, Mailchimp y Shopify importan contactos, clientes o productos desde un CSV con los mismos pasos: elegir el
> archivo, emparejar las columnas, ver los errores, importar. Aquí no se guarda nada hasta el último paso, y las filas con errores
> vuelven como un archivo para corregir.

## Quién ve qué

| Quién                                    | Qué ve                                                                                                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cualquiera con sesión iniciada**       | La bandeja, mientras sube uno de sus archivos. El botón **Importar** en una lista que puede llenar, cuando la app tiene un importador para ella |
| **El admin de una empresa (o el dueño)** | Lo mismo. Sus importaciones y sus archivos son solo de su empresa: nunca ve los de otra empresa                                                 |
| **Un miembro de una empresa**            | Lo mismo que cualquiera: solo los archivos e importaciones que él inició                                                                        |
| **El super admin**                       | Además **Plataforma** → **Operaciones** → **Archivos**: el espacio de toda la plataforma, quién usa más y los límites                           |

Funciona igual en una app con empresas (B2B, como Slack o Notion) y en una sin empresas (B2C, como Canva para una persona): sin
empresas, cada archivo y cada importación es simplemente de la persona.

## Cuándo aparece, y cuándo no

Todo esto necesita el módulo **uploads** encendido (`docs/es/modules/uploads.md` del backend). El botón **Importar** además necesita el
módulo **queue** (la importación corre en segundo plano) y un **importador** para esa lista. Con el módulo apagado no aparece nada: ni
bandeja, ni botón, ni **Archivos** en el menú, y `/platform/files` responde «no encontrado».

> **¿Cuál elijo?** Enciende **uploads** cuando las personas suben algo más grande que una imagen: documentos para la IA, archivos de un
> proyecto, listas para importar. Déjalo apagado en una app donde nadie sube nada: no hay nada que mostrar.

## La bandeja

La bandeja se abre sola en la esquina de abajo cuando un archivo empieza a subir. Por cada archivo muestra su nombre, una barra con
cuánto lleva («2,1 MB de 8 MB») y lo que la persona puede hacer:

| Botón                 | Qué hace                                                                                                                                      |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Pausar**            | Detiene el archivo donde va. El servidor guarda lo que ya llegó                                                                               |
| **Reanudar**          | Sigue desde donde se quedó, no desde el inicio                                                                                                |
| **Cancelar**          | Pregunta primero («¿Cancelar esta subida?»). Luego se borra lo que ya llegó                                                                   |
| **Elegir el archivo** | Después de recargar: la página no puede volver a leer un archivo sola, así que la persona elige el mismo archivo y sigue desde donde se quedó |
| **Cerrar**            | Saca de la bandeja una subida que falló                                                                                                       |

- **Sobrevive a una recarga.** Una subida sin terminar sigue en la bandeja cuando la página carga otra vez, y dice «La página se
  recargó. Elige este archivo otra vez para seguir donde se quedó.» Si la persona elige otro archivo, la bandeja lo dice y espera el
  correcto.
- **Se cierra sola** unos segundos después de que todo subió. La flecha de arriba la oculta y la vuelve a mostrar.
- **Salir de la página mientras sube un archivo** pide al navegador que confirme, para que nadie pierda una subida por error.
- **Las otras subidas de la app también se reportan aquí.** El logo de la marca y los archivos de la IA aparecen en la bandeja mientras
  suben (esas no tienen pausa: son pequeñas y van en una sola pieza).
- **Los errores dicen qué hacer**: «Este archivo es más grande de lo que tu plan permite. Elige un archivo más pequeño.», «Esta subida
  venció. Sube el archivo otra vez.», «La subida se detuvo. Revisa tu conexión y sube el archivo otra vez.» Un archivo que llegó pero
  no se pudo usar (vacío, o que no es un PDF de verdad) nunca culpa a la conexión: «El archivo llegó, pero no se pudo usar. La página
  donde lo subiste dice por qué.» Importar rechaza un archivo vacío antes de enviarlo. Un archivo de la IA de hasta 20 MB sube entero.

Cómo viaja: el archivo sube en partes de 4 MB como máximo a través de la web (`PATCH /uploads/files/{id}`), nunca directo del navegador
al backend, así la llave de la sesión nunca llega al navegador. Si se cae la conexión, la subida queda en pausa en vez de fallar.

## Importar: cuatro pasos

Una lista con importador muestra **Importar** junto a su título. En esta plantilla, **Plataforma** → **Usuarios** tiene uno cuando el
backend tiene un importador llamado `users`. El botón abre una ventana lateral con cuatro pasos:

1. **Archivo.** La persona elige un archivo CSV o lo suelta ahí. Sube en la bandeja. Un archivo que no es CSV, o muy grande, lo dice.
   Quien todavía no tiene un archivo usa **Descargar una plantilla**: un archivo vacío con las columnas correctas, con los nombres de la pantalla.
   **¿Tu lista está en Excel o en Google Sheets?** dice cómo guardarla como CSV. El CSV de Excel en cualquier idioma sirve, con comas o con punto y coma.
2. **Columnas.** Cada campo del importador tiene una lista con las columnas del archivo. Las que tienen el mismo nombre (u otro nombre
   conocido: «Mail» para «Email») ya vienen elegidas. Un campo obligatorio sin columna dice «Elige una columna para este campo.» y el
   siguiente paso espera. Dos campos en la misma columna reciben un aviso. **No importar** deja fuera un campo opcional.
3. **Revisión.** Todavía no se guarda nada. Dice «120 filas están listas. 3 filas tienen errores.» y lista las filas con errores y por
   qué («Fila 4: El email no es válido.»). Con un archivo muy grande, revisa las primeras filas (1.000 por defecto) y lo dice.
4. **Importar.** Corre en segundo plano: la persona puede cerrar la ventana y seguirla en **Mis tareas**
   ([tareas en segundo plano](background-tasks.md)). Al final: «120 agregadas, 3 con errores.» y **Descargar las filas con errores**: un
   CSV con esas filas tal como estaban, y una columna más que dice qué está mal. La persona las corrige e importa ese archivo otra vez.

> **Ejemplo en un CRM (B2B).** El admin de una empresa trae 500 clientes desde una hoja de cálculo: elige el archivo, ve que «Mail» se fue
> solo a **Email**, revisa, importa 497, descarga las 3 con errores, las corrige y las importa otra vez. Un miembro de la misma empresa ve
> el botón de importar solo si su rol puede agregar clientes.

### Agregar un importador a otra lista

Un importador se registra en el backend, con sus campos, sus etiquetas y cuáles son obligatorios (ver `docs/es/modules/uploads.md` del
backend). En la web, la página de la lista pone el botón en su encabezado:

```tsx
import { ImportAction } from "@/features/imports/server";

<PageHeader title={t("title")} actions={<ImportAction importer="customers" />} />;
```

`ImportAction` no dibuja nada cuando los módulos están apagados o el backend no tiene un importador con ese nombre, así que es seguro
agregarlo.

## Archivos (super admin)

**Plataforma** → **Operaciones** → **Archivos** (`/platform/files`), con el permiso `upload.storage`:

- **Espacio en uso**, **Archivos guardados** y **Subidas en curso**, con dónde se guardan los archivos (este servidor o almacenamiento en
  la nube).
- **Quién usa más**: las empresas cuyos archivos ocupan más espacio (las personas, en una app sin empresas).
- **Límites**: el archivo más grande cuando el plan no dice nada, el tamaño de cada parte, desde qué tamaño los archivos van en partes,
  después de cuánto se borra una subida sin terminar, cuántas filas lee la revisión y cuántas filas con errores se guardan.
- **Archivo más grande por plan**: cada plan puede permitir un archivo más grande; un plan sin límite propio usa el general.

Los límites se definen en la configuración del backend (`UPLOADS.*` en `docs/es/CONFIGURATION.md`); esta página solo los muestra.

## Para desarrolladores

| Parte                             | Dónde                                                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| La bandeja, su almacén y su motor | `src/features/uploads` (`UploadTray`, `startUpload`, `trackUpload`, `trackFetch`)                                  |
| Los bytes de una parte            | `src/app/(shell)/uploads/files/[id]/route.ts` (`PATCH`)                                                            |
| Archivos del super admin          | `src/features/uploads/pages.tsx`, `/platform/files`                                                                |
| Los cuatro pasos                  | `src/features/imports` (`ImportAction`, `ImportSheet`)                                                             |
| Las filas con errores             | `src/app/(shell)/imports/[id]/errors/route.ts` (`GET`, una ruta de archivo: su enlace lleva la marca de la página) |

Otra pantalla que sube con `fetch` se reporta a la bandeja con `trackFetch(file, fetch(...))`; una que tiene su propio progreso usa
`trackUpload(file)` y llama `progress()` y `finish()`.

Endpoints del backend: `GET /uploads/settings`, `POST /uploads/files` y `PATCH /uploads/files/{id}` (tus), `POST
/uploads/{id}/pause|resume|cancel`, `GET /uploads/storage`, `GET /imports/importers/{name}`, `POST /imports/preview`, `POST /imports`,
`GET /imports/{id}`, `GET /imports/{id}/errors.csv`.
