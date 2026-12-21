# Tareas en segundo plano: «Mis tareas» y las tareas de la plataforma

Algunos trabajos tardan más que un clic: importar 5.000 filas, enviar un correo a cada miembro, llamar a un webhook. La app los hace en
**segundo plano**, así la persona puede seguir trabajando o cerrar la página. Dos páginas muestran ese trabajo, en palabras:

- **Mis tareas** (`/tasks`), para todos: lo que **yo** le pedí a la app, y cómo salió.
- **Tareas en segundo plano** (`/platform/jobs`), para el super admin: cada tarea de la plataforma, con **Reintentar** y **Cancelar**.

> **¿Así lo hacen los demás?** Sí. Shopify muestra las importaciones y exportaciones en curso con su resultado, Notion y Google Takeout
> avisan cuando una exportación grande está lista, y Stripe o GitHub muestran los envíos de un webhook con un botón para reintentar los
> que fallaron. Aquí la persona ve solo sus propias tareas, en palabras sencillas; lo técnico es para el super admin, plegado.

## Los cuatro estados

Cada tarea está en uno de estos estados, con las mismas palabras y colores en todas partes:

| Estado        | Qué significa para la persona                                                                                                          |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **En espera** | En fila. Empieza sola en un momento. Si falló una vez, dice «Falló y lo intentará otra vez por sí sola en un momento.»                 |
| **En curso**  | Corriendo ahora. La página se actualiza sola cada pocos segundos                                                                       |
| **Lista**     | Terminó. Una importación dice qué dio: «120 agregadas, 3 con errores.», con **Descargar las filas con errores**                        |
| **Falló**     | No pudo terminar, con un motivo sobre el que la persona puede actuar: «El archivo no tiene filas. Revisa que sea el archivo correcto.» |

Una tarea que el super admin canceló muestra **Cancelada**. Una importación que falla por completo (no pudo leer el archivo, por
ejemplo) cuenta como **Falló**, no como **Lista**, aunque la cola terminó su trabajo.

## Quién ve qué

| Quién                                         | Mis tareas                                                    | Tareas en segundo plano                       |
| --------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------- |
| **Un miembro de una empresa**                 | Solo las tareas que él inició, en la empresa donde está ahora | No                                            |
| **El admin de una empresa (o el dueño)**      | Lo mismo: sus propias tareas, en esta empresa                 | **Nunca**: la plataforma no es suya           |
| **Una persona en una app sin empresas (B2C)** | Sus propias tareas                                            | No                                            |
| **El super admin**                            | Sus propias tareas                                            | Cada tarea de cada empresa y de la plataforma |

> **¿Por qué el admin de una empresa no ve las tareas de la plataforma?** Esas tareas mezclan a todas las empresas: correos, webhooks e
> importaciones de otros. El admin de una empresa ve lo que su propia gente inició en las pantallas de su empresa (una importación
> muestra su resultado donde se inició); la cola de toda la plataforma es de quien maneja la plataforma. Es la misma división que en
> Slack o Shopify: el admin de un espacio de trabajo o de una tienda nunca ve los servidores de la plataforma.

## Mis tareas

En el menú de la app, **Mis tareas**, cuando el módulo **queue** está encendido. Lista las más nuevas primero, 20 por página:

- Cada línea: qué es («Importación: customers.csv»), su estado, su resultado o su motivo, y cuándo.
- Los botones de arriba filtran por estado: **Todas**, **En espera**, **En curso**, **Listas**, **Fallidas**.
- Sin nada todavía, la página dice para qué es («Cuando importes un archivo, aparece aquí mientras trabaja y cuando termina.») con un
  botón para volver al inicio.
- Aquí solo aparecen tareas que inició una persona, como una importación. El trabajo que la plataforma hace sola (enviar un correo,
  llamar a un webhook) nunca aparece: no es algo que la persona pidió.

## Tareas en segundo plano (super admin)

**Plataforma** → **Operaciones** → **Tareas en segundo plano**, con el permiso `job.get_all`:

- Cada tarea de la plataforma, las más nuevas primero, con el mismo filtro por estado.
- **Iniciada por** dice quién y dónde: «Iniciada por [persona] en [empresa]», o «Iniciada por la plataforma» para el trabajo del sistema.
  Una tarea del sistema no tiene título: su tipo se escribe en palabras («Webhook deliver»).
- **Reintentar** (con `job.update`): en una tarea que falló. Vuelve a **En espera** y corre otra vez.
- **Cancelar** (con `job.update`): en una tarea que no ha empezado. Pregunta primero («¿Cancelar esta tarea? No va a correr. Esto no se
  puede deshacer.»).
- **Detalles técnicos**, plegados bajo cada tarea: su tipo, su cola, los intentos («3 de 5») y el último error. Ahí viven las palabras
  técnicas; la línea en sí queda en palabras sencillas.

## Cómo se enciende

El módulo **queue** del backend corre las tareas (`docs/es/modules/queue-and-jobs.md` del backend). Con él apagado, ninguna de las dos
páginas existe: no hay entrada en el menú, y `/tasks` y `/platform/jobs` responden «no encontrado». Una importación además necesita el
módulo **uploads** (ver [archivos e importaciones](files-and-imports.md)).

> **¿Cuál elijo?** Deja **queue** encendido en casi todo SaaS: las importaciones, los correos y los webhooks lo necesitan. Apágalo solo
> en una app muy pequeña que no envía nada ni importa nada.

## Para desarrolladores

| Parte                 | Dónde                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------- |
| Las dos páginas       | `src/features/jobs/pages.tsx` (`MyTasksPage`, `BackgroundTasksPage`)                   |
| Una línea de tarea    | `src/features/jobs/components/task-line.tsx`; la línea del admin agrega `job-line.tsx` |
| Estados, filtros      | `src/features/jobs/rules.ts`                                                           |
| Reintentar y cancelar | `src/features/jobs/actions/jobs.ts`                                                    |

Endpoints del backend: `GET /me/jobs?state=&page=&size=` (las tareas de la persona, en palabras), `GET /jobs?state=` (cada tarea, el
super admin), `POST /jobs/{id}/retry`, `POST /jobs/{id}/cancel`. Un nuevo tipo de tarea aparece en **Mis tareas** cuando el backend lo
pone en la cola con quién lo inició (`startedBy`) y un título; ver el doc del backend.
