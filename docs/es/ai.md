# IA: chat, niveles, planes y topes del mes

Cuánta IA puede usar una empresa, qué trae cada plan de ella y quién la gasta dentro de la empresa. Esta página crece con
la fase 3 (después vienen las fuentes, los agentes y el uso). Todo esto es **opcional**: una app sin el módulo
`ai` no muestra nada de esto, sin menú vacío ni dirección muerta.

| Interruptor (backend)                    | Qué enciende                                                                    | Menú y pantallas                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| módulo `ai` apagado                      | nada de la IA                                                                   | sin pestaña **IA**, `/org/ai` da 404, sin sección de IA en planes |
| módulo `ai` encendido, `credits` apagado | la IA sin créditos (modelos gratis, sin topes)                                  | la sección de IA del editor de planes sin créditos ni revisión    |
| módulos `ai` y `credits` encendidos      | créditos por plan, topes del mes, la revisión «¿Este plan puede perder plata?»  | pestaña **IA** (área Empresa) y la sección de IA completa         |
| `CREDITS.CAPS.ENABLED` = `false`         | sin topes del mes: la empresa gasta sus créditos libremente                     | la pestaña **IA** dice que los topes están apagados               |
| `AI.PLAN_FEATURES` (lista)               | las piezas de la IA que se venden por plan (`agents`, `complete`, `share`, ...) | un interruptor por pieza en el editor de planes                   |
| `AI.FREE_PLAN_PAID_MODELS` = `packs`     | un plan gratis usa los modelos de pago solo con créditos comprados              | —                                                                 |
| `AI.FREE_PLAN_PAID_MODELS` = `never`     | un plan gratis usa solo los modelos que no cuestan nada                         | —                                                                 |
| `AI.MARGIN.PLAN_MAX_PERCENT` (35)        | lo máximo del precio de un plan que puede costar su IA en el peor caso          | el tope de la revisión en el editor de planes                     |
| `AI.FEATURES.CHAT` = `false`             | sin chat                                                                        | sin **Chat** en el menú, `/ai/chat` da 404                        |
| `AI.FEATURES.FEEDBACK` = `false`         | sin votos en las respuestas                                                     | sin **Útil / No útil** en el chat                                 |

La web no lee esto de su propia configuración: pregunta `GET /ai/features`, `GET /ai/tiers` y `GET /me/context`, y manda
el backend. La pestaña **IA** necesita empresas (`TENANCY.MODE=multi`).

> **¿Es estándar?** Sí. Créditos incluidos por plan, con lo que sobra guardado y extra pagado, es como OpenAI, Anthropic,
> GitHub Copilot y Cursor venden IA a equipos; un tope por espacio de trabajo y por miembro está en ChatGPT Enterprise,
> Notion AI y Slack AI; un modelo estándar y uno avanzado según el plan es la división de siempre.

## El chat: `/ai/chat`

Menú **Chat** (área Espacio de trabajo), para quien puede usar la IA (`ai.create`). Con empresas es el chat de la empresa
en la que entraste: las conversaciones son tuyas, dentro de esa empresa.

| Pieza                   | Qué hace                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conversaciones          | **Nueva conversación**, las de **Hoy** y las de **Antes**. Cada una se renombra o se borra para siempre desde su menú (⋯). En el teléfono se abren desde **Conversaciones**.                                                                                                                                                                                                              |
| Respuesta en vivo       | La respuesta se escribe mientras llega, a un ritmo parejo (unas palabras a la vez, nunca lejos de lo que llegó), y la página sigue su final; subir a leer lo detiene, y **Ir al final** (↓) vuelve. **Detener** la corta: lo escrito se queda, marcado **Detenida**, y solo eso se cobra.                                                                                                 |
| Costo de cada respuesta | Debajo de cada respuesta, los créditos que gastó («4 créditos») y **Por qué costó esto** (i): los tokens que el modelo leyó (la pregunta, lo anterior de la conversación y las instrucciones) y escribió, con un enlace a **Cómo cobra la IA** en `/credits`. Debajo de la caja, los créditos que quedan; la ficha de la barra de arriba los vuelve a leer cuando se cobra una respuesta. |
| Otra respuesta          | Solo en la última respuesta: la misma pregunta otra vez, y la respuesta nueva toma el lugar de la vieja. Se cobran las dos; la vieja ya no se muestra.                                                                                                                                                                                                                                    |
| Copiar                  | Copia la respuesta tal como se escribió (Markdown).                                                                                                                                                                                                                                                                                                                                       |
| Útil / No útil          | **No útil** pregunta por qué (los motivos de `AI.FEEDBACK.REASONS`) y un comentario opcional. Si vuelves a tocar el voto, lo quitas.                                                                                                                                                                                                                                                      |
| Citas                   | Cuando la respuesta usó las fuentes de la empresa: numeritos (`[1]`) en el texto y, debajo, la lista de fuentes.                                                                                                                                                                                                                                                                          |
| Nivel de IA             | **IA estándar**, o una opción con **IA avanzada** cuando el plan la trae.                                                                                                                                                                                                                                                                                                                 |

Cómo funciona: el navegador le pide a la web (`POST /ai/chat/stream`); la web le pide al backend con el token de la
sesión y pasa la respuesta tal como llega (Server-Sent Events), así el token nunca llega al navegador. Una conversación
nueva toma su dirección (`/ai/chat/<id>`) con las primeras palabras de la respuesta, así una recarga la conserva. Una
conversación compartida contigo es de solo lectura (llega con compartir, paso 5).

El ritmo parejo es `revealStep` en `chat-rules.ts` (al menos 2 caracteres por cuadro, todo lo que llegó en más o menos un
tercio de segundo, cortando al final de una palabra); con «reducir movimiento» en el sistema el texto se muestra tal como
llega. Seguir el final es `useStickToBottom`: la que se desplaza es la página, no una caja dentro de ella, así que el final
de la página es donde la caja de la pregunta queda debajo de la última respuesta. Los tokens de cada respuesta vienen del
backend (`usage` de cada mensaje, backend 3.1.16).

### Cuando la IA se niega

| Qué pasó                                                         | Qué ve la persona                                                                                                                                                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Se acabó el tope de la empresa (`402 credit_cap`, `cap: wallet`) | La hoja «Llegaste al tope de IA de este mes»: lo usado y el tope, una barra y el día en que vuelve a empezar. Quien maneja la facturación ve **Cambiar los topes** (`/org/ai`); los demás, a quién pedírselo. |
| Se acabó su propio tope (rol o excepción, `cap: person`)         | La misma hoja, sobre su propio tope del mes, y a quién pedírselo: nadie se sube su propio tope, ni siquiera quien maneja la facturación.                                                                      |
| La billetera no tiene créditos (`402 insufficient_credits`)      | La hoja de los créditos, con **Comprar créditos** para quien paga.                                                                                                                                            |
| Cualquier otra cosa (demasiadas preguntas, la IA no disponible)  | Un mensaje arriba de la caja.                                                                                                                                                                                 |

En todos los casos la pregunta vuelve a la caja, así no se pierde nada de lo escrito. Con el tope de la empresa, el
backend además le avisa a quien maneja la facturación. Comprar créditos nunca sube un tope: por eso quien maneja la
facturación ve **Cambiar los topes** y no **Comprar créditos** cuando la razón es un tope.

### ¿Cuál elijo? (preguntar otra vez)

| Quieres                                          | Usa                               | Ejemplo                                |
| ------------------------------------------------ | --------------------------------- | -------------------------------------- |
| Otra versión de la última respuesta              | **Otra respuesta**                | la misma pregunta, mejor redactada     |
| Otra cosa sobre el mismo tema                    | una pregunta nueva                | «¿Y para restaurantes?»                |
| Cortar una respuesta larga que va por mal camino | **Detener**, y una pregunta nueva | una lista de 40 cosas cuando querías 5 |

> **¿Es estándar?** Sí. Respuesta en vivo con Detener, generar de nuevo la última respuesta, pulgar arriba y abajo con un
> motivo, y conversaciones por día que se renombran y se borran es como funcionan ChatGPT, Claude y Gemini.

## La IA de una empresa: `/org/ai`

Pestaña **IA** del área Empresa, para quien tiene `organization.billing` (el dueño, por defecto). Los demás no la ven.

1. **Tope de toda la empresa.** Lo máximo en créditos que puede gastar la empresa este mes, lo usado, una barra
   (amarilla desde el 80 %, roja en el tope) y el día en que vuelve a empezar (el primer día del mes siguiente, UTC).
   Vacío: sin tope.
2. **Tope de cada persona, por rol.** Una fila por cada rol **por debajo del tuyo** (nunca ves tu nivel ni los de
   arriba). Créditos por persona al mes: `0` es «Sin IA», vacío es sin tope.
3. **Excepciones.** Una persona con su propio tope en vez del de su rol, con lo que usó. **Agregar excepción** muestra
   solo los miembros de un rol por debajo del tuyo; **Quitar** le devuelve el tope de su rol.
4. **Cuando se acaban los créditos.** Un resumen del pago automático: un paquete que se compra solo («Cuando quedan 200,
   se compra solo un paquete de 1.000, como máximo 3 al mes»), el extra que se paga con la próxima factura, o nada. Se
   cambia en [Créditos](credits.md#3-cuando-se-acaban-los-créditos), como el «uso extra» de Claude.
5. **Nivel de IA.** Estándar siempre; avanzada cuando el plan la tiene. Si no la tiene, el porqué, y **Cambiar de plan**
   cuando la razón es el plan.

Cada fila se guarda sola y la pantalla muestra lo que responde el backend. El backend rechaza un rol o una persona de tu
nivel o de arriba (403) y cualquier tope mientras los topes están apagados (409).

### ¿Cuál tope uso?

| Quieres                                           | Usa                        | Ejemplo               |
| ------------------------------------------------- | -------------------------- | --------------------- |
| Que la empresa nunca gaste más que su presupuesto | el tope de toda la empresa | 20.000 al mes         |
| Que todos los de un equipo tengan lo mismo        | el tope del rol            | Ventas: 300 cada uno  |
| Que un rol no use IA                              | el tope del rol en `0`     | Cliente: 0 («Sin IA») |
| Que una persona tenga más (o menos) que su equipo | una excepción              | Ana (Ventas): 800     |

Una excepción reemplaza el tope del rol; el tope de la empresa cuenta para todos. Una persona se detiene en el primer
tope que alcanza.

## La IA de un plan (editor de planes)

Con el módulo `ai`, el editor de planes (`/platform/plans/new` y `/platform/plans/{id}`) tiene una sección **Inteligencia
artificial**. Edita partes que el plan ya tiene; las listas generales del editor (límites, funciones, créditos) no
vuelven a mostrar estas claves y conservan todas las demás.

| Campo                                                 | Qué guarda en el plan                                        |
| ----------------------------------------------------- | ------------------------------------------------------------ |
| **IA avanzada** (interruptor)                         | función `ai_advanced`                                        |
| **Créditos de IA al mes**                             | créditos del tipo `ai` (vacío: el plan no da)                |
| **Lo que sobra se guarda, hasta**                     | lo guardado de `ai` (vacío o 0: se pierden al final del mes) |
| **Extra a fin de mes, hasta**                         | el extra de `ai` (vacío o 0: apagado)                        |
| **Archivos de fuentes** / **Espacio de fuentes (MB)** | límites `rag.documents` / `rag.storage_mb` (módulo `rag`)    |
| un interruptor por pieza de `AI.PLAN_FEATURES`        | funciones `ai_<pieza>` (por ejemplo `ai_agents`)             |

### ¿Cuál elijo: guardar, extra o paquetes?

- **Guardar lo que sobra**: quien paga un mes y no lo usa no lo pierde. Justo y sencillo; `1×` el mes es el tope usual.
  Ejemplo: 5.000 al mes, se guardan hasta 5.000.
- **Extra a fin de mes**: la IA nunca se detiene a mitad del trabajo y lo extra se cobra al final del mes. Para equipos
  que no pueden esperar; necesita una tarjeta que la plataforma pueda cobrar. Ejemplo: hasta 2.000 de extra.
- **Paquetes**: no se debe nada; cuando se acaban los créditos la empresa compra un paquete (o se compra solo). Lo más
  seguro para ti, y lo único para un plan gratis.

### ¿Este plan puede perder plata?

Debajo de los campos, un panel toma el peor caso: todos los créditos de IA de un mes gastados en el modelo más caro que
el plan puede usar, contra el precio de un mes en dólares. **Bien** por debajo del tope (`AI.MARGIN.PLAN_MAX_PERCENT`,
35 % por defecto); **Muy alto** por encima, y el backend no deja guardar el plan. Un plan gratis usa solo los modelos
que no cuestan nada; un plan que se paga una vez (de por vida) debería vender su IA en paquetes. El panel necesita el
módulo `credits` y el super admin (`GET /ai/margins`).

## Qué te deja apagar la plantilla

- Toda la IA: módulo `ai` apagado.
- Los topes: `CREDITS.CAPS.ENABLED=false` (la pestaña lo dice).
- Las piezas que se venden por plan: con `AI.PLAN_FEATURES` vacío no salen sus interruptores.
- El chat (`AI.FEATURES.CHAT=false`) o solo sus votos (`AI.FEATURES.FEEDBACK=false`).

## Dónde mirar en el código

- `src/features/ai/`: la pestaña **IA** (`ai-page.tsx`), sus llamadas (`dal/caps.ts`, `dal/ai.ts`), la acción de los
  topes (`actions/caps.ts`) y sus reglas (`rules.ts`).
- `src/features/ai/chat-page.tsx`: el chat. Sus llamadas (`dal/chat.ts`), la ruta que pasa la respuesta en vivo
  (`chat-stream.ts`, `src/app/(shell)/ai/chat/stream/route.ts`), los hooks de la respuesta en vivo y de una conversación
  (`components/use-chat-stream.ts`, `components/use-chat-thread.ts`), sus acciones (`actions/chat.ts`) y sus reglas puras
  (`chat-rules.ts`, `answer-blocks.ts`: el Markdown de una respuesta dibujado con React, nunca como HTML).
- `src/features/billing/plan-ai.ts` y `components/plan-ai.tsx`: la sección de IA del editor de planes y el peor caso.
- Spec: `specs/120-phase-3-ai.md`.
