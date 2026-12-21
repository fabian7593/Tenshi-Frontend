# Reportes: `/reports`

Pregunta por los datos de la app con tus palabras, mira la respuesta como número, gráfico o tabla, guárdala en un reporte que está al
día cada vez que se abre y descárgala en Excel, PDF, PowerPoint o CSV. Las páginas existen solo donde el módulo **reports** está
encendido, y solo las ve un rol con el permiso `report.use`. Lo que lee cada persona lo decide el backend, fila por fila: mira
`docs/es/modules/reports.md` del backend para el catálogo y su seguridad.

> **¿Así lo hacen los demás?** Sí. Una lista cerrada de datos con nombres para personas (una _capa semántica_) es lo que hacen Looker,
> dbt y Cube, y «pregunta y se vuelve un gráfico guardado» es Power BI Copilot y Metabase. La IA nunca escribe SQL: elige nombres
> de esa lista y Tenshi escribe la consulta. Es la forma más segura, y los números nunca salen del modelo.

## Un ejemplo pequeño

1. **Reportes** → **Nuevo reporte**, con el título «Mi mes».
2. **Agregar gráfico** y escribe «cuánta gente entró cada mes». El gráfico aparece ya dibujado.
3. Escribe «ahora por rol»: cambia el mismo gráfico.
4. **Agregar al reporte**. Mañana muestra los números de mañana: un reporte guarda la pregunta, nunca los datos.

## Los reportes: `/reports`

Arriba, tres pasos dicen cómo funciona: elige uno o haz el tuyo, ejecútalo, guarda el resultado. Cada tarjeta tiene sus botones:

- **Ejecutar ahora** abre el reporte y lee los datos de ese momento. Uno sin gráficos ofrece **Agregar gráficos** en su lugar.
- **Programar** hace que se ejecute solo, con su archivo en el correo si la persona quiere; cada resultado queda en
  [Programados](schedules.md) (solo con el módulo `schedules` y el permiso `schedule.use`).

Quien no tiene ninguno suyo ve **Todavía no tienes reportes tuyos**, con **Nuevo reporte** y, debajo, los que ya vienen listos.

Tarjetas en grupos, y un grupo sin reportes no se muestra:

| Grupo                | Quién los hace                                                | Quién los ve                                             |
| -------------------- | ------------------------------------------------------------- | -------------------------------------------------------- |
| **Míos**             | Cualquier persona con `report.use`                            | Solo esa persona                                         |
| **De la empresa**    | Quien tiene `report.manage` (el dueño, los admins)            | Todo el equipo, o solo algunos roles                     |
| **De la agencia**    | La agencia, con «También lo ven las empresas de mis clientes» | Las empresas de sus clientes (solo una app con agencias) |
| **Listos para usar** | La app (`defineModule({ dashboards })`)                       | Todos los que pueden leer al menos uno de sus gráficos   |

Tenshi trae dos: **El equipo** y **Uso de la IA**. Uno de la app no se cambia: **Hacer una copia** te da el tuyo.

## Un reporte: `/reports/<id>`

- **Periodo.** «El de cada gráfico», o uno para todos. Vive en la dirección (`?period=last_45_days`), así que un enlace muestra
  lo mismo a quien lo abre. Recargar o volver atrás lo conserva.
  - **Los últimos…**: el número que escribe la persona, de días, semanas, meses o años. Se mueve con el calendario y cuenta también
    el actual: en diciembre, los últimos 3 meses son octubre, noviembre y lo que va de diciembre. Hasta 999 días, 260 semanas, 120 meses o 20 años.
  - **Entre dos días**: dos fechas cualesquiera, que se quedan quietas. Con solo una, desde ese día o hasta ese día.
  - Los más comunes («Últimos 7 días», «Este mes», «El año pasado»), con un clic.
- **Ejecutar ahora** lee los datos otra vez sin salir de la página, y al lado está la hora de lo que se ve en pantalla («Datos de las
  9:41:07 a. m.»). Abrir el reporte, recargar la página y elegir otro periodo también lo ejecutan.
- **Programar** abre la ventana de [Programados](schedules.md) con este reporte ya elegido, y con las fechas que se están viendo.
- **Cada gráfico** tiene un menú: cambiar, tamaño (pequeño, media fila, toda la fila), mover antes o después, descargar y quitar.
  Funciona con el ratón, el teclado y el dedo; no hay que aprender a arrastrar.
- **Uno que falla dice por qué y el resto se queda**: la persona no tiene permiso para esos datos, tardó demasiado, o lo que pide
  ya no existe.
- **Descargar**: el reporte completo en Excel (una hoja por gráfico), PDF o PowerPoint (una diapositiva por gráfico). Un solo gráfico
  también puede ser un CSV. El archivo lo hace el backend, en ese momento, con los permisos de quien lo pide. El PDF
  y el PowerPoint llevan la marca de la empresa (su logo o su letra, su color y su nombre).
- **Abrir un reporte, cambiarlo a mano y descargarlo no gasta créditos**: le preguntan a la base de datos, no a un modelo. Solo
  gasta pedir un gráfico en palabras.

## Un gráfico, con palabras o a mano

**¿Qué quieres ver?** recibe una pregunta y muestra ejemplos hechos con los datos que esa persona puede leer. Escribir otra vez cambia el
gráfico que está en pantalla («solo el último mes», «ahora por semana»). Cada pregunta usa unos pocos créditos de IA, y la ventana
lo dice.

Debajo, **Cambiarlo a mano** tiene cada parte de la consulta: los datos, qué contar, por qué dividirlo, las condiciones, el
periodo, la forma, el orden y cuántos. Está para corregir lo que la IA entendió, y es la única forma cuando la IA está
apagada. Cambiar algo a mano no cuesta nada.

| Dice…                                | Significa                                                                                     |
| ------------------------------------ | --------------------------------------------------------------------------------------------- |
| «Eso no está en los datos de la app» | Nada del catálogo lo responde (el clima, un competidor). No se inventa.                       |
| «No se entendió la pregunta»         | Escríbela de otra forma o elígelo a mano.                                                     |
| «Esto tardó demasiado»               | La consulta pasó su límite de tiempo (`REPORTS.TIMEOUT_MS`). Prueba con un periodo más corto. |
| «Solo lo tuyo» junto a las fechas    | Esa persona lee solo sus propias filas de esos datos.                                         |

## En el chat

Cuando el chat puede usar la app, «¿cuántos créditos usó cada persona este mes?» responde con palabras **y con el gráfico debajo de la
respuesta**, para descargarlo o **Guardar en un reporte**. La conversación guarda la consulta, no los números: abierta otro día, o por
una persona con menos permisos, se vuelve a preguntar y muestra solo lo que esa persona puede leer.

## Los dibujos

- La respuesta decide su forma: sin grupos es un **número** (con el del periodo anterior), por fecha una **línea**, por cualquier otra
  cosa **barras**, y una lista de filas una **tabla**. Se puede cambiar a mano.
- Un solo eje, siempre desde 0, con números redondos. Nunca dos escalas en un gráfico, y los montos en dos monedas nunca se suman.
- Hasta 12 barras y 5 líneas; el resto está en la tabla, y el gráfico dice cuántos son. Los cinco colores (`--chart-1` a
  `--chart-5` en `src/styles/tokens.css`) se eligieron para que los lea también quien no distingue algunos colores, en el tema
  claro y en el oscuro. Un gráfico con una sola línea usa el color de la marca.
- **Accesibles**: las flechas van de un valor al siguiente, cada uno con su nombre y su valor exacto, y **Ver como tabla** tiene los
  mismos números.

> **La elección de librería.** Ninguna: son SVG y CSS escritos en el repositorio, como en el [panel de negocio](business-metrics.md).
> Son cuatro formas sencillas, y las mismas decisiones dibujan el PDF y el PowerPoint en el backend, así que un archivo se ve como
> la página.

## ¿Cuál elijo?

- **¿Un reporte o el panel de negocio?** [`/platform/metrics`](business-metrics.md) es para quien maneja la app: MRR, bajas. Los reportes
  son para los clientes de la app, cada uno con sus datos. El super admin tiene los dos; el
  reporte «La plataforma» sale mientras no tiene una empresa abierta.
- **¿Mío o de la empresa?** Empieza con el tuyo. Cuando le sirva a otros, **Hacer una copia** y elige quién la ve: el tuyo sigue siendo
  privado, y el de la empresa lo cambia quien los administra.
- **¿El periodo de cada gráfico o uno para todos?** El de cada gráfico, para un panel con «este mes» junto a «los últimos 12 meses».
  Uno para todos, para mirar un mes en particular sin cambiar nada.
- **¿«Los últimos…» o «Entre dos días»?** Los últimos, para un gráfico que siempre está al día («los últimos 90 días»). Dos días, para algo
  que ya terminó: una campaña, un trimestre. Cómo se **parte** (por día, semana, mes o año) se elige aparte: 90 días por semana son 13 puntos.
- **¿Excel o CSV?** Excel, para abrirlo: los números son números y las fechas son fechas. CSV, para cargarlo en otro programa.
- **¿Con IA o sin IA?** Las dos. `AI.FEATURES.REPORTS` apaga solo las preguntas con palabras; los reportes se quedan.

## Qué te deja apagar la plantilla

| Apagas…                        | Qué desaparece                                                                |
| ------------------------------ | ----------------------------------------------------------------------------- |
| el módulo `reports`            | La entrada, las páginas, las descargas (404) y los gráficos del chat          |
| la pieza `AI.FEATURES.REPORTS` | La caja «¿Qué quieres ver?» y los gráficos del chat; a mano sigue funcionando |
| el permiso `report.use`        | Todo para ese rol                                                             |
| el permiso `report.manage`     | Hacer reportes para la empresa; cada persona conserva los suyos               |

## Dónde mirar en el código

`src/features/reports`: `rules.ts` (lo que comparten las páginas), `query-rules.ts` (una consulta a mano), `chart-rules.ts` (qué dibuja un
gráfico), `dal/` (las llamadas), `actions/` (lo que puede pedir el navegador), `download-handler.ts` (los archivos) y `components/`. Otra
feature usa solo `index.ts` (`ReportCard`, para el chat) o `server.ts` (las páginas). Pruebas: junto a cada archivo,
`e2e/reports.spec.ts`, y el backend de prueba en `e2e/mock-backend/reports.ts`, que responde cada consulta de verdad sobre unas pocas
filas.
