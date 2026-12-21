# Programados: tareas y reportes que corren solos, `/schedules`

«Todos los días a las 6 p. m., resume lo pendiente.» «Los lunes, el reporte del equipo en Excel.» La persona lo escribe ahí mismo con sus
palabras, o elige una [tarea](ai.md) o un [reporte](reports.md) que ya tiene. A la hora que ella elige, queda hecho.

La página existe solo donde el módulo **schedules** está encendido, y solo la ve un rol con el permiso `schedule.use`. El trabajo lo hace
el servidor, así que corre con la computadora de la persona apagada y sin nadie con la sesión abierta: mira
`docs/es/modules/schedules.md` del backend.

> **¿Así lo hacen los demás?** Sí. ChatGPT y Gemini tienen tareas programadas, y Power BI, Looker y Metabase mandan un reporte
> a su hora. La diferencia aquí: lo que **cambia** datos nunca pasa solo, espera a la persona.

## Un ejemplo pequeño

La dueña quiere saber todos los lunes quién entró al equipo.

1. **Programados** → **Programar algo**. La ventana se abre lista para escribir.
2. En **¿Qué quieres que haga?** escribe: «Dime quién entró al equipo esta semana y qué está pendiente.»
3. **Cada cuánto** → **Algunos días de la semana** → lunes. **A qué hora** → 8:00.
4. La última línea lo repite: «Cada lunes · 8:00 a. m. · hora de Costa Rica (GMT-6). Se ejecuta solo, aunque tengas la app cerrada.»
5. **Programar y ejecutar ahora**. Se guarda y corre una vez en ese momento, así ve el resultado sin esperar al lunes: la tarjeta dice
   **En cola**, después **En curso** y después **Listo**, con **Abrir la conversación**.

Desde entonces, cada lunes a las 8:00 hay una conversación con la respuesta y un aviso con su enlace.

## La primera vez: tres pasos

Sin nada programado, la página se explica sola en una tarjeta, y ahí mismo está el botón **Programar algo**:

| Paso                   | Qué dice                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1. **Di qué**          | Escríbelo con tus palabras, o elige una tarea o un reporte                                                            |
| 2. **Elige cuándo**    | Todos los días, algunos días o una vez al mes, a la hora que quieras                                                  |
| 3. **Se ejecuta solo** | El servidor lo hace a esa hora, aunque nadie tenga la app abierta. El resultado queda aquí y se le avisa a la persona |

Debajo, **Prueba con uno de estos** tiene hasta tres botones, con tareas y reportes que la persona ya tiene: un clic abre la ventana con
ese ya elegido. Una tarea con espacios por llenar no se ofrece ahí. Cuando ya hay algo programado, los mismos tres pasos están en la
**(i)** junto a «3 de 20».

## La ventana, campo por campo

| Campo                                              | Para qué es                                                                                                                                                                                    |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Escribo lo que quiero**                          | Así se abre. Una caja para la pregunta, y **¿Qué puede usar?** con los mismos interruptores del [chat](ai.md#lo-que-usa-la-ia): los archivos, el conocimiento general, la web, la app          |
| **Una tarea o un reporte que ya tengo**            | Una lista con buscador. Una tarea pide sus espacios; un reporte pide sus **Fechas**                                                                                                            |
| **Cada cuánto**, **A qué hora**                    | Todos los días, algunos días de la semana o una vez al mes. El 31 de un mes de 30 días corre el 30                                                                                             |
| **Avisarme también por correo**                    | Encendido cuando la app manda correos. El aviso en la app llega siempre. Un reporte puede traer un **Archivo en el correo**: solo el enlace, Excel, PDF o PowerPoint                           |
| **Más opciones** → **Con la hora de**              | Una ciudad. Empieza con la del navegador. Si allí cambia la hora en verano, las 6 p. m. siguen siendo las 6 p. m.                                                                              |
| **Más opciones** → **Máximo de créditos cada vez** | Solo para lo que usa IA. Empieza en 50 (`AI.AGENTS.DEFAULT_MAX_CREDITS`) y cada vez se detiene ahí. Si se deja vacío, se guarda con esos mismos 50, y la casilla lo dice: «Vacío: 50 créditos» |

- **Lo que escribes queda guardado como una tarea tuya** (**Tareas** → **Mías**), con su primera línea como título. Para cambiar el texto
  después, la ventana tiene **Cambiarla en Tareas**. Necesita el permiso `ai.create`; sin él solo está la lista de la segunda opción.
- **Sin [corchetes]** en lo que escribes: a esa hora no hay nadie para llenarlos.
- **Los interruptores muestran lo que decidió la empresa.** Lo que bloqueó tiene un candado y «Lo decide tu empresa»; lo que apagó no está.
- La ventana no pregunta entre escribir y elegir cuando se abrió desde el reloj de una tarea o desde **Programar** en un
  reporte: ese ya viene elegido. Un reporte trae además las fechas con las que se está viendo.

## ¿Cómo corre si nadie tiene la sesión abierta?

El servidor no guarda la sesión ni la contraseña de nadie. Esto es lo que pasa, con el lunes a las 8:00:

1. Cada minuto, un trabajo del servidor busca lo que ya toca. A las 8:00 encuentra lo de la dueña y lo pone en una cola.
2. Vuelve a leer a la dueña: ¿sigue en la empresa, con qué rol, con qué permisos **ahora**? No se guarda nada del día en que lo programó. Si
   ya no puede hacerlo, no corre y la tarjeta dice por qué.
3. Hace la pregunta (o consulta el reporte) como ella, dentro de su empresa, con sus créditos y nunca más allá del tope.
4. Deja la conversación o el aviso. Si ella pidió un correo, sale.

| Qué pasa si…                                              | Entonces                                                                            |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| La IA quiere **cambiar** algo, como invitar a una persona | Se detiene y espera: **Revisar y aprobar**. Nada cambia sin ella                    |
| El servidor estaba detenido a las 8:00                    | Corre una vez cuando vuelve. Después de 12 horas se salta (`SCHEDULES.LATE_HOURS`)  |
| La vez anterior todavía la espera                         | Esta **Se saltó**: no se juntan dos                                                 |
| Falla tres veces seguidas                                 | Se apaga, con un aviso (`SCHEDULES.MAX_FAILURES`). Lo que se corre a mano no cuenta |

## Qué hace cada tipo

|                             | Una tarea de la IA                                      | Un reporte                                         |
| --------------------------- | ------------------------------------------------------- | -------------------------------------------------- |
| A su hora                   | Lo mismo que abrir la tarjeta: la pregunta va al chat   | Se consulta otra vez, con los datos de ese momento |
| Dónde queda el resultado    | En una conversación del chat                            | Un aviso con su enlace, y un archivo si se quiere  |
| Qué gasta                   | Créditos, nunca más que **Máximo de créditos cada vez** | Nada: no usa IA                                    |
| Cuando quiere un **cambio** | Se detiene y espera: **Revisar y aprobar**              | Nunca cambia nada                                  |

- **Solo lo mío.** Cada persona programa para sí misma, y nadie más lo ve, ni el dueño de la empresa.
- **Con los permisos de ese día.** Si la persona perdió un permiso, lo programado también. No se guarda nada del día en que se
  escribió.

## La página

- **Cada tarjeta** dice qué corre, cuándo, su próxima hora con su ciudad, y cómo salió la última con lo que gastó. Tiene un interruptor y el
  botón **Ejecutar ahora**. Su menú (⋮): **Editar**, **Historial** y **Eliminar**.
- **Ejecutar ahora** lo corre una vez en ese momento, también cuando está apagado. Su próxima hora queda igual, y la tarjeta lo sigue hasta
  que termina. El historial lo marca **Ejecutado a mano**.
- **El interruptor** lo apaga sin perderlo. Al encenderlo otra vez, sigue desde su próxima hora.
- **Programar algo** abre la ventana. Con el máximo de cada persona («20 de 20») el botón no está: elimina uno para agregar otro.
- **Historial** tiene las últimas 30 veces, cada una a la hora de tu propio reloj (la próxima vez lleva la de su ciudad, que nombra). Se guardan 90 días (`SCHEDULES.HISTORY_DAYS`).
- **Eliminar** pregunta antes. Lo que se pierde es su historial; la tarea, el reporte y las conversaciones que dejó se quedan.

| La última vez dice…              | Significa                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------- |
| **En cola**, **En curso**        | Se está haciendo ahora. La página lo sigue sola                                 |
| **Listo**                        | El resultado está a un clic                                                     |
| **Espera tu aprobación**         | Quiere cambiar algo en la app: ábrelo y aprueba o rechaza                       |
| **No se pudo ejecutar**          | La razón está al lado: sin créditos, el tope de cada vez, las reglas de la IA…  |
| **Se saltó**                     | No empezó: la anterior todavía espera, o el servidor estaba detenido a esa hora |
| **Falló varias veces, se apagó** | Tres seguidas lo apagan con un aviso. Arréglalo y enciéndelo otra vez           |

## Los enlaces de los correos: `/open`

Una persona puede estar en varias empresas, y un enlace es de una sola. `/open?company=<id>&to=<página>` lo resuelve:

- Ya está en esa empresa: la página se abre de una vez.
- Está en otra: dice de quién es, y un botón cambia de empresa y lo abre. **Un enlace nunca cambia la empresa por sí solo**, porque
  cambiarían con ella las otras pestañas.
- Sin sesión: primero entra, y después va a la misma página.
- `to` solo abre páginas de esta web (`RETURN_TO_PREFIXES` en `src/lib/security/return-to.ts`). Una dirección de otro sitio va al inicio.

Una página tuya a la que enlaza un correo necesita su primera parte en esa lista.

## Qué elige cada SaaS

| Quieres…                                 | Pones (en el backend)                          | Bueno para…                                       |
| ---------------------------------------- | ---------------------------------------------- | ------------------------------------------------- |
| Los dos                                  | `MODULES.schedules: true`                      | Una app con IA y reportes                         |
| Solo reportes, sin IA                    | `MODULES.schedules: true`, `MODULES.ai: false` | Un producto que todavía no vende IA               |
| Que los datos nunca salgan en un archivo | `SCHEDULES.EMAIL_FILES: false`                 | Clínicas, bancos: el correo solo trae el enlace   |
| Un límite para cada persona              | `SCHEDULES.MAX_PERSON` (20 si no pones nada)   | Cualquiera: la página dice «3 de 20»              |
| Nada por sí solo                         | `MODULES.schedules: false`                     | No están ni el menú, ni los relojes, ni la página |

## ¿Cuál elijo?

- **¿Una tarea o un reporte?** Un reporte, cuando quieres números: es gratis y siempre exacto. Una tarea, cuando quieres palabras: un resumen, un
  borrador, algo por decidir.
- **¿La escribo o elijo una que tengo?** Escríbela, la primera vez: es lo más rápido. Elige una cuando ya la usas a mano y te gusta lo
  que responde.
- **¿Programar o Programar y ejecutar ahora?** **Programar y ejecutar ahora**, la primera vez: ves el resultado hoy y lo corriges antes de que
  se repita. Gasta los créditos de una vez. **Programar**, cuando se trata de un momento que no ha llegado, como el cierre del mes.
- **¿Qué tope de créditos?** Córrela una vez con **Ejecutar ahora** y mira en el historial cuánto usó. Un poco más que eso es un buen tope.
- **¿Un archivo o solo el enlace?** El enlace siempre está al día y pide la sesión. Un archivo es para quien tiene que reenviarlo, y es
  una foto de ese momento.
- **¿Qué periodo para un reporte de todos los lunes?** «La semana pasada». «Últimos 7 días» es para uno que llega cualquier día.

## Dónde mirar en el código

| Qué                                                           | Dónde                                                                                                                   |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Las reglas: el borrador, lo que falta, cómo se dicen los días | `src/features/schedules/rules.ts`                                                                                       |
| La ventana, y lo que pregunta                                 | `schedule-dialog.tsx`, `what-fields.tsx`, `when-fields.tsx`, `more-options.tsx` de `src/features/schedules/components/` |
| Los tres pasos y la **(i)**                                   | `src/features/schedules/components/how-it-works.tsx`                                                                    |
| Las tarjetas y el historial                                   | `schedule-card.tsx`, `run-line.tsx`, `runs-dialog.tsx` de la misma carpeta                                              |
| La puerta de los enlaces                                      | `src/features/organizations/open-page.tsx`                                                                              |
| Las pruebas en el navegador                                   | `e2e/schedules.spec.ts`, con `e2e/mock-backend/schedules.ts`                                                            |
