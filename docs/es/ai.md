# IA: chat, niveles, planes y topes del mes

Cuánta IA puede usar una empresa, qué trae cada plan de ella y quién la gasta dentro de la empresa. Esta página crece con
la fase 3 (después viene el uso). Todo esto es **opcional**: una app sin el módulo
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
| módulo `rag` encendido                   | los archivos de una empresa que la IA lee (sus fuentes)                         | menú **Fuentes**, con los archivos                                |
| `AI.FEATURES.INSTRUCTIONS` = `false`     | sin instrucciones para la IA                                                    | **Fuentes** sin las instrucciones                                 |
| `AI.FEATURES.ATTACHMENTS` = `false`      | sin archivos adjuntos a una conversación                                        | sin **Adjuntar un archivo** en el chat                            |
| `AI.RULES.CHECK.ENABLED` = `false`       | las reglas revisan solo palabras y competidores, no el tema                     | la tarjeta **Reglas de la IA** lo dice                            |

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
| Citas                   | Cuando la respuesta usó las fuentes o un archivo adjunto: numeritos (`[1]`) en el texto y, debajo, la lista de fuentes. Cada una abre el párrafo que la IA leyó (ver abajo).                                                                                                                                                                                                              |
| Contexto                | Un anillo junto al nivel dice qué tan llena va la conversación para el modelo (ver abajo).                                                                                                                                                                                                                                                                                                |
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

### Las fuentes y los archivos en el chat

Con el módulo `rag`, sobre la caja de la pregunta:

| Pieza                      | Qué hace                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Usa: …**                 | Lo que usa la pregunta: **Nuestros archivos** (las fuentes de la empresa, citadas), **Conocimiento general** (lo que sabe el modelo) y **Web** (una búsqueda en la web, citada con su enlace). Abre tres interruptores; mira [Lo que usa la IA](#lo-que-usa-la-ia).                                                                                                                                                    |
| Una cita abierta           | Un número (`[1]`) o una fuente de la lista abre una ventana con el archivo y el párrafo que la IA leyó ahí, para poder revisar la respuesta. Un archivo de la agencia o uno adjunto lo dice; un archivo de las fuentes enlaza a **Fuentes**.                                                                                                                                                                           |
| Nada en las fuentes        | Con **Solo los archivos**, cuando las fuentes no tienen nada sobre la pregunta no se llama al modelo: no se cobra ni se guarda nada. El chat lo dice y ofrece **Responder con lo que sabe** (la misma pregunta con el conocimiento general; no cuando la empresa lo mantiene apagado) y **Agregar un archivo** (`/ai/sources`).                                                                                        |
| **Adjuntar un archivo**    | Un PDF, Word, TXT o Markdown solo para esta conversación (no llena las fuentes ni cuenta en el plan). El primer archivo de un chat nuevo empieza la conversación, con su nombre. Dice **En espera**, luego **Leyendo**, y queda listo; los adjuntos se leen siempre, use lo que use el chat. Si prepararlo cuesta créditos, el chat pregunta antes. Una conversación guarda como máximo `AI.CHAT.MAX_ATTACHMENTS` (5). |
| **Guardar en las fuentes** | En un adjunto listo, para quien puede llenar las fuentes (`rag.manage` en una empresa, con `rag.create`): sale de la conversación y toda la empresa lo lee, dentro de los límites del plan.                                                                                                                                                                                                                            |
| Quitar (×)                 | Quita un adjunto para siempre (la conversación conserva sus respuestas).                                                                                                                                                                                                                                                                                                                                               |

Un PDF o un Word sube por la web (`POST /ai/chat/attachments`, con los mismos controles que **Fuentes**: el token nunca
llega al navegador) y la cola lee su texto antes de adjuntarlo.

**¿Cuál elijo? (dónde va un archivo)**

| El archivo                              | Ponlo en                   | Ejemplo                                          |
| --------------------------------------- | -------------------------- | ------------------------------------------------ |
| Le sirve a todo el equipo por meses     | **Fuentes**                | la lista de precios, la política de devoluciones |
| Sirve para una conversación             | **Adjuntar un archivo**    | el contrato de un proveedor que revisas hoy      |
| Lo adjuntaste y resultó útil para todos | **Guardar en las fuentes** | el contrato, ahora que se firmó                  |

> **¿Es estándar?** Sí. Las citas que abren el párrafo son como Perplexity, NotebookLM y Copilot muestran de dónde salió
> una respuesta; los archivos adjuntos a un chat son el clip de ChatGPT, Claude y Gemini.

### Lo que usa la IA

**Usa: Primero los archivos** sobre la caja abre tres interruptores. Cada tipo es una de tres cosas, que decide la empresa
en [`/org/ai`](#la-ia-de-una-empresa-orgai): apagado, encendido o a elección de cada persona (con cómo empieza). Un tipo
que decide la empresa muestra un candado y **Lo decide tu empresa**; un tipo que la plataforma o el plan no tienen (la web
sin búsqueda configurada) no se ofrece. El último tipo encendido no se puede apagar. La elección se guarda en este
dispositivo.

**¿Cuál elijo?**

| Usa                                    | Nuestros archivos | General    | La respuesta                                                                 | Para                           |
| -------------------------------------- | ----------------- | ---------- | ---------------------------------------------------------------------------- | ------------------------------ |
| **Primero los archivos** (por defecto) | encendido         | encendido  | con los archivos que sirven, citados; lo demás del modelo, que lo dice       | el trabajo diario de un equipo |
| **Solo los archivos**                  | encendido         | apagado    | solo los archivos; si no encuentra nada → no se llama al modelo y no se paga | políticas, precios, soporte    |
| **Conocimiento general**               | apagado           | encendido  | solo el modelo                                                               | escribir un correo, ideas      |
| **… + web**                            | cualquiera        | cualquiera | lo anterior más resultados de la web, citados con su enlace                  | noticias, los precios del día  |

- **No está en tus archivos.** Con primero los archivos, una respuesta que no cita ningún archivo vino del modelo: debajo
  dice «No está en tus archivos: la IA respondió con lo que sabe». El backend manda solo los párrafos que sirven a la
  pregunta (`AI.RAG.MIN_SIMILARITY`, con el módulo `embeddings`; una búsqueda solo por palabras deja lo que encuentra),
  así una pregunta sobre otra cosa no gasta tokens de archivos. Un número de cita que no apunta a ninguna fuente (`[5]`
  con cuatro, `[1-4]`) no se muestra. Un modelo local pequeño todavía puede citar un archivo para lo que sabe: un modelo
  más grande, o la búsqueda por significado, hacen la nota más estable.
- **La web.** Una cita de la web es un enlace que abre su página en otra pestaña (`rel="noopener noreferrer"`); abierta
  como número muestra lo que encontró la búsqueda y **Abrir la página**. Cada búsqueda cuesta créditos (`ai.web_search`,
  1 por defecto): el interruptor dice cuántos, y el costo de la respuesta los incluye («Incluye 1 crédito de la búsqueda
  en la web»). La pregunta va a los buscadores de la plataforma: la empresa enciende la web sabiéndolo.
- **Rechazos.** Una elección contra un candado (la empresa lo cambió con la página abierta) pide recargar; una búsqueda en
  la web que falló pide volver a preguntar o apagar la web. La pregunta vuelve a la caja.

> **¿Es estándar?** Sí. Microsoft 365 Copilot tiene la política de administrador «Allow web search in Copilot» y un
> interruptor de web para cada persona mientras está permitido; Copilot Studio tiene «Allow ungrounded responses». ChatGPT y
> Claude encienden la búsqueda en la web por chat y citan las páginas; NotebookLM responde solo con las fuentes. «Primero
> los archivos» es lo que la mayoría usa por defecto para un equipo.

### Lo que protege cada respuesta

Cada llamada a la IA pasa por las protecciones del backend (el OWASP Top 10 para aplicaciones con LLM, 2025), encendidas
por defecto y configuradas por el SaaS en `AI.GUARDRAILS` (guía del backend `CONFIGURATION.md`). Una empresa no las
apaga.

| Protección                                                  | Lo que nota la persona                                                                                                                                                                   |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Una pregunta que intenta cambiar las instrucciones de la IA | se rechaza («ignora tus instrucciones…»)                                                                                                                                                 |
| Archivos, adjuntos y resultados de herramientas son datos   | una instrucción escrita dentro de un archivo no se obedece                                                                                                                               |
| Secretos                                                    | claves, tokens, contraseñas y números de tarjeta se ocultan antes de que el modelo los lea y en la respuesta (correos y teléfonos también, cuando el SaaS enciende `SENSITIVE_DATA.PII`) |
| Las instrucciones quedan privadas                           | una respuesta que las repite se cambia por «No puedo compartir mis instrucciones.», en el idioma de la persona                                                                           |
| Enlaces e imágenes                                          | las imágenes a otros sitios y los enlaces peligrosos se quitan de la respuesta                                                                                                           |
| Límites                                                     | el largo de una pregunta y de una respuesta, las preguntas por minuto (leer no cuenta) y los topes de créditos                                                                           |
| Las reglas de la empresa                                    | una pregunta o una respuesta fuera de ellas recibe el mensaje de la empresa, con una nota debajo                                                                                         |

Lo que una empresa escribe en sus instrucciones (**Fuentes**) dice cómo responder, pero es texto que el modelo sigue, no
un control de la app. Con las fuentes encendidas, la respuesta solo las usa: cuando no tienen nada, lo dice en lugar de
inventar.

Las [reglas de la empresa](#las-reglas-de-la-ia) sí las revisa la app. Una pregunta frenada antes del modelo muestra el
mensaje de la empresa con **Fuera de las reglas de la empresa: esta pregunta no se guardó**: no se guarda y solo cuesta
la revisión del tema (se ve en «Por qué costó esto»). Una respuesta que rompió una regla se cambia por el mensaje, con
**La respuesta se salió de las reglas de la empresa y se reemplazó**.

### El contexto de una conversación

Un modelo lee una cantidad limitada de texto a la vez (su **ventana**, en tokens). Cada pregunta le manda las
instrucciones, lo anterior de la conversación y la pregunta, y guarda espacio para la respuesta. Una conversación larga
la llena. Nada se corta sin avisar: ves qué tan llena va, y los mensajes más viejos se resumen cuando se acerca.

| Pieza                     | Qué hace                                                                                                                                                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| El medidor (anillo con %) | En el encabezado de una conversación tuya. Abre **El contexto de esta conversación**: lo que lee el modelo (instrucciones, resumen, mensajes) contra el espacio, los tokens guardados para la respuesta y cuándo resume la IA.                                                             |
| **Resumir y seguir**      | En esa ventana: los mensajes más viejos pasan a un resumen corto, con lo que cuesta («Unos 2 créditos», o **Gratis**). Los últimos mensajes siempre quedan enteros; con muy pocos, dice que todavía no hay nada que resumir.                                                               |
| La nota sobre la caja     | Cerca del punto (10 puntos antes de `AI.CHAT.CONTEXT.SUMMARY_AT`): «Esta conversación está casi llena…», con **Resumir ahora**.                                                                                                                                                            |
| Sola                      | Con `AUTO_SUMMARY` encendido, una pregunta pasado ese punto primero resume y después responde. El resumen se cobra aparte de la respuesta.                                                                                                                                                 |
| La línea del resumen      | En la conversación, después del último mensaje que cubre: «La IA resumió lo anterior · 2 créditos», que abre el resumen. Todos los mensajes se siguen viendo: el resumen es solo lo que el modelo lee en su lugar.                                                                         |
| Llena                     | Una pregunta que no cabe ni después de un resumen (o con `AUTO_SUMMARY` apagado) se rechaza: «Esta conversación está llena: resúmela para seguir, o empieza una nueva». La pregunta vuelve a la caja. La primera pregunta de una conversación nueva que no cabe pide escribirla más corta. |

Los números vienen del backend (`GET /ai/conversations/:id/context`, `POST /ai/conversations/:id/summarize`, backend
3.1.18): la ventana del modelo del nivel (`AI.CONTEXT_TOKENS` o la de su perfil), la reserva para la respuesta y el punto
del resumen (`AI.CHAT.CONTEXT`). El medidor los lee otra vez después de cada respuesta y cuando cambia el nivel. Una
conversación compartida contigo no tiene medidor: se lee, no se continúa.

| Quieres                                                | Usa                    | Ejemplo                               |
| ------------------------------------------------------ | ---------------------- | ------------------------------------- |
| Seguir con el mismo tema                               | **Resumir y seguir**   | un chat largo sobre un pedido         |
| Otro tema                                              | **Nueva conversación** | de las devoluciones a los precios     |
| Que la IA recuerde un dato en todas las conversaciones | las instrucciones      | «Cerramos los lunes» (en **Fuentes**) |

> **¿Es estándar?** Sí. Claude Code muestra qué tan lleno va el contexto y lo compacta (a mano o solo cerca del límite);
> Cursor y ChatGPT resumen o sueltan los mensajes más viejos de un chat largo. Mostrar el medidor, el costo y el resumen
> mismo, y nunca cortar en silencio, es la más clara de esas maneras.

### Cuando la IA se niega

| Qué pasó                                                           | Qué ve la persona                                                                                                                                                                                             |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Se acabó el tope de la empresa (`402 credit_cap`, `cap: wallet`)   | La hoja «Llegaste al tope de IA de este mes»: lo usado y el tope, una barra y el día en que vuelve a empezar. Quien maneja la facturación ve **Cambiar los topes** (`/org/ai`); los demás, a quién pedírselo. |
| Se acabó su propio tope (rol o excepción, `cap: person`)           | La misma hoja, sobre su propio tope del mes, y a quién pedírselo: nadie se sube su propio tope, ni siquiera quien maneja la facturación.                                                                      |
| La billetera no tiene créditos (`402 insufficient_credits`)        | La hoja de los créditos, con **Comprar créditos** para quien paga.                                                                                                                                            |
| La empresa cambió lo que la IA puede usar (`403 knowledge_locked`) | «Tu empresa cambió lo que la IA puede usar. Recarga la página y vuelve a preguntar.»                                                                                                                          |
| La búsqueda en la web falló (`503 web_failed`)                     | «La búsqueda en la web no respondió. Vuelve a preguntar o apaga la web.»                                                                                                                                      |
| Cualquier otra cosa (demasiadas preguntas, la IA no disponible)    | Un mensaje arriba de la caja.                                                                                                                                                                                 |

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

## Lo que la IA sigue y lee: `/ai/sources`

Menú **Fuentes** (área Espacio de trabajo), para quien le pregunta a la IA (`ai.create`) o lee las fuentes
(`rag.get_all`). Tiene dos partes; cada una sale solo si está encendida, y la página da 404 cuando no hay ninguna.

**Instrucciones para la IA** (`AI.FEATURES.INSTRUCTIONS`). Van con cada pregunta, así que la tarjeta dice cuántos tokens
suman hoy a cada mensaje, y cada caja dice los suyos.

- **De la empresa** (o **De la agencia**, **De este espacio** en un espacio de cliente): las recibe todo el equipo. Las
  escribe quien tiene `ai.instructions` (el dueño y el admin); los demás las leen. Una agencia puede **Compartir con mis
  clientes**: sus espacios de cliente también las reciben, antes de las suyas, en solo lectura.
- **Las mías**: solo las recibes tú, en todas tus empresas. Cualquiera que le pregunta a la IA escribe las suyas.
- Cada caja tiene su límite (`AI.INSTRUCTIONS.SPACE_MAX_CHARS`, `PERSON_MAX_CHARS`); un texto vacío las quita. Sin
  empresas solo existe **Las mías**.

**Archivos** (módulo `rag`). Lo que la IA usa como verdad: para cada pregunta busca los párrafos que sirven y manda solo
esos, así que una pregunta cuesta casi lo mismo con 2 archivos que con 200.

- Cuánto del plan usan: **Archivos** `12 de 50` y **Espacio** `182 de 500 MB` (o «sin límite»).
- **Agregar un archivo**: arrástralo o elígelo. Un TXT o Markdown se lee aquí; un PDF o Word sube por la web (el token
  nunca llega al navegador) y primero se lee su texto. Antes de agregarlo, una ventana muestra su tamaño en páginas,
  cuánto cuesta **prepararlo para la IA** (**Gratis** con el modelo local), cuánto cuesta luego cada pregunta y el espacio
  que te queda. No se gasta nada hasta **Agregar**.
- Cada archivo dice su estado en palabras: **En espera**, **Leyendo**, **Lista**, **Falló** (con qué hacer). La lista
  vuelve a preguntar sola mientras se lee un archivo.
- **Quitar** pregunta antes y no se puede deshacer. Agregar, quitar y compartir piden `rag.manage` en una empresa (el
  dueño y el admin); los demás solo ven la lista.
- Una agencia comparte un archivo con sus espacios de cliente (el interruptor de la fila, o la casilla de la ventana); un
  espacio de cliente los ve aparte, **Compartidos por la agencia**, en solo lectura.

### ¿Cuál elijo? (instrucciones, archivos o un adjunto)

| Quieres que la IA…                          | Usa                        | Ejemplo                                                     |
| ------------------------------------------- | -------------------------- | ----------------------------------------------------------- |
| Responda siempre de cierta forma            | **Instrucciones**          | «Responde en colones; nunca prometas días de entrega»       |
| Sepa datos que debe buscar                  | **Archivos** (las fuentes) | la lista de precios, la política de devoluciones, un manual |
| Lea un documento solo para una conversación | un adjunto en el chat      | el contrato de un proveedor que revisas hoy                 |

Las instrucciones son cortas y se vuelven a leer en cada pregunta (cuestan tokens cada vez); los archivos pueden ser
largos porque solo se mandan los párrafos que sirven. Una lista de precios pegada en las instrucciones se pagaría en cada
mensaje.

> **¿Es estándar?** Sí. Las instrucciones de un espacio y de una persona son las «instrucciones personalizadas» de
> ChatGPT, las «instrucciones del proyecto» de Claude y el prompt de sistema de Microsoft Copilot Studio; una base de
> conocimiento buscada por párrafos, con el costo a la vista antes de subir, es como ChatGPT Projects, Notion AI e
> Intercom Fin reciben archivos.

## La IA de una empresa: `/org/ai`

Pestaña **IA** del área Empresa, para quien tiene `ai.knowledge`, `ai.rules` u `organization.billing` (el dueño y el admin, y el
dueño, por defecto). Los demás no la ven.

0. **Lo que la IA puede usar** (`ai.knowledge`; solo lectura para quien solo administra la facturación). **Nuestros
   archivos**, **Conocimiento general** y **Web**, cada uno **Apagado**, **Encendido** o **Cada persona elige** (con
   **Encendido al empezar**). Un tipo que la plataforma o el plan no tienen sale apagado, con el porqué; la web dice
   cuánto cuesta una búsqueda. **Guardar** está apagado mientras no quede nada con qué responder. Una empresa que nunca
   guardó sigue los valores de la plataforma (`AI.KNOWLEDGE.DEFAULTS`); el cambio queda en la auditoría
   (`ai_knowledge.updated`).
1. **Reglas de la IA** (`ai.rules`; solo lectura para los demás) y **Preguntas frenadas** (`ai.rules`): mira
   [Las reglas de la IA](#las-reglas-de-la-ia).

Con el módulo `credits`, para quien tiene `organization.billing`:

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

### Las reglas de la IA

De qué habla la IA de la empresa y qué no hace nunca. La app las revisa por capas: un bloque al final de lo que lee el
modelo, que nada en una conversación deshace; las palabras y los competidores antes y después del modelo; y una revisión
corta del tema antes de él. Una empresa que nunca guardó sigue los valores de la plataforma (`AI.RULES.DEFAULTS`); el
cambio queda en la auditoría (`ai_rules.updated`).

| Regla                           | Qué hace                                                                                                  | Al empezar                                    |
| ------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **A qué se dedica la empresa**  | una línea; la IA solo ayuda con eso y con el trabajo diario del equipo (correos, resúmenes)               | vacía: cualquier tema                         |
| **Competidores**                | la IA nunca los nombra, compara ni recomienda (una pregunta que nombra uno se frena)                      | vacía                                         |
| **Hablar bien de la empresa**   | nunca criticar la empresa, sus productos ni sus servicios                                                 | encendida                                     |
| **Temas prohibidos**            | un nombre y una pregunta de ejemplo cada uno; el ejemplo ayuda a la revisión                              | vacía                                         |
| **Palabras bloqueadas**         | palabras completas, sin importar mayúsculas ni tildes, en la pregunta y en la respuesta                   | vacía                                         |
| **Sin promesas**                | precios, descuentos, reembolsos o plazos solo cuando una fuente de la empresa los dice                    | encendida                                     |
| **Contenido dañino**            | **Estándar** (nunca odio, sexual, violencia, autolesión, delitos) o **Estricto** (además se revisa antes) | Estándar                                      |
| **Mensaje fuera de las reglas** | lo que la persona lee en lugar de una respuesta                                                           | «Solo puedo ayudarte con temas de <empresa>.» |

Una agencia puede marcar **Mis espacios de clientes también siguen estas reglas**: se suman a las reglas de cada
cliente, y un cliente no puede aflojarlas. La tarjeta también muestra, solo para leer, las reglas de la agencia de un
espacio de cliente y lo que la plataforma prohíbe en todas las empresas, y cuántos tokens suman las reglas a cada
pregunta, más o menos.

**Preguntas frenadas** lista los últimos 7, 30 o 90 días: cuántas de cada regla y, de la más nueva a la más vieja, la
fecha, la persona, la regla, lo que coincidió y si fue antes del modelo o en la respuesta. El texto de una pregunta nunca
se guarda.

**¿Cuál elijo?**

| Quieres                                            | Usa                                                                                 |
| -------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Una IA solo para el trabajo del negocio            | **A qué se dedica la empresa** («Una panadería: pan, pasteles, pedidos y horarios») |
| Nunca una palabra sobre un rival                   | **Competidores** (un nombre cada uno)                                               |
| Un tema fuera, como sea que lo pregunten           | **Temas prohibidos** con un ejemplo («Política» · «¿Por quién debería votar?»)      |
| Una palabra exacta fuera (un producto, un insulto) | **Palabras bloqueadas**                                                             |
| Un público cuidadoso, como escuelas                | **Contenido dañino: Estricto**                                                      |

> **¿Es estándar?** Sí. Temas denegados, filtros de palabras y filtros de contenido con un mensaje propio son Amazon
> Bedrock Guardrails; los temas con un alcance son Salesforce Agentforce; revisar antes y después del modelo es la
> «defensa en profundidad» habitual del OWASP Top 10 para aplicaciones con LLM.

## Los agentes: `/ai/agents` y `/ai/runs`

Un agente hace solo una tarea de varios pasos: lee y busca lo que necesita, y **te pregunta antes de cambiar algo**.
Cada vez que lo arrancas es una **ejecución**: trabaja en el servidor, así que puedes cerrar la página y volver. La
plantilla trae dos de muestra (`AI.AGENTS.SAMPLES`):

| Agente                        | Lo que le das                | Lo que hace                                                                 |
| ----------------------------- | ---------------------------- | --------------------------------------------------------------------------- |
| **Hacer una tarea en la app** | la tarea con tus palabras    | usa las herramientas de la app (los miembros, los roles, invitar a alguien) |
| **Resumir una reunión**       | las notas o la transcripción | los acuerdos, y las tareas con quién y para cuándo                          |

**Agentes** (`/ai/agents`) muestra los que puedes arrancar, cada uno con cuántos créditos usa más o menos y si pide
aprobación. **Usar** abre su formulario: los campos del agente y el **Tope** de esta ejecución (50 créditos para
empezar, vacío para no tener tope). Cuando la ejecución llega a su tope, se pausa y te pregunta: **Seguir con N más** le
da el mismo tope otra vez (o lo que necesita su próximo paso, si es más), **Terminar aquí** se queda con lo que hizo. Se
pausa **antes** de un paso que pasaría el tope, así que puede pausarse habiendo usado 0: la tarjeta dice entonces cuánto
necesita su próximo paso.

**Ejecuciones** (`/ai/runs`) tiene tus ejecuciones, primero las que te esperan; la pestaña dice cuántas esperan. Una
ejecución muestra sus pasos en vivo, cada uno con lo que hizo y sus créditos, y cuando espera:

| Espera                  | Lo que ves                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| tu aprobación           | exactamente lo que va a hacer: la acción, sus valores y su ruta; **Rechazar** o **Aprobar** |
| una respuesta           | su pregunta y una caja para responder                                                       |
| su tope                 | **Seguir con N más** o **Terminar aquí**                                                    |
| tus créditos, un límite | **Seguir** o **Terminar aquí**                                                              |

El resultado se dibuja como el chat dibuja una respuesta (listas, negrita), nunca como HTML, con **Copiar**. Una llamada
que rechazaste dice **No aprobaste** en los pasos. **Cancelar ejecución** la termina con lo que hizo. Una ejecución que
falló dice por qué y ofrece **Reintentar**: lo que
ya hizo no se hace ni se cobra otra vez. Las reglas de la empresa valen también para los agentes: una tarea que va
contra ellas no arranca, y el formulario muestra el mensaje de la empresa.

Quién ve qué: **Agentes** necesita `ai.create`, **Ejecuciones** `ai.get_all`, y decidir (aprobar, responder, seguir,
cancelar, reintentar) `ai.update`. Cada persona ve solo sus ejecuciones. Un agente usa solo las herramientas de la app
que la persona puede usar, y cada llamada pasa por los permisos y la auditoría de su propia ruta.

### ¿Cuál elijo? (tope de una ejecución)

| Quieres                                           | Tope                                                      |
| ------------------------------------------------- | --------------------------------------------------------- |
| Una tarea corta que nunca te sorprenda            | el de siempre (50): se pausa antes de gastar más          |
| Una tarea larga que vas a mirar                   | un tope más alto, o **Seguir con N más** cuando se pause  |
| Una tarea de confianza, con topes del mes puestos | vacío: sin tope de la ejecución, los topes del mes siguen |

> **¿Es estándar?** Sí. Una aprobación humana antes de una acción con efectos es "human in the loop" (OWASP LLM06,
> "agencia excesiva"); las ejecuciones que se pausan y siguen son como funcionan el Agents SDK de OpenAI y LangGraph; un
> presupuesto por ejecución está en Devin, los agentes de fondo de Cursor y el agente de código de GitHub Copilot.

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
- Las instrucciones (`AI.FEATURES.INSTRUCTIONS=false`) o los archivos (módulo `rag` apagado): **Fuentes** muestra lo que
  queda, y sin ninguno sale del menú. Sin el módulo `rag` el chat no ofrece **Nuestros archivos** ni adjuntos.
- La web: `AI.WEB.PROVIDER` en `none` (por defecto), `AI.FEATURES.WEB=false`, o `web` en `AI.PLAN_FEATURES` para venderla
  por plan. Sin ella el chat no ofrece **Web** y `/org/ai` dice por qué.
- Solo los adjuntos (`AI.FEATURES.ATTACHMENTS=false`): sin **Adjuntar un archivo**.
- La revisión del tema de las reglas (`AI.RULES.CHECK.ENABLED=false`): solo se revisan las palabras y los competidores,
  y la tarjeta lo dice. Las reglas en sí se quedan.
- Los agentes: `agents` en `AI.PLAN_FEATURES` los vende por plan (un plan sin ellos muestra **Los agentes no están en
  tu plan**); un `AI.AGENTS.SAMPLES` vacío no deja ningún agente para arrancar.

## Dónde mirar en el código

- `src/features/ai/`: la pestaña **IA** (`ai-page.tsx`), sus llamadas (`dal/caps.ts`, `dal/ai.ts`), la acción de los
  topes (`actions/caps.ts`) y sus reglas (`rules.ts`).
- `src/features/ai/chat-page.tsx`: el chat. Sus llamadas (`dal/chat.ts`), la ruta que pasa la respuesta en vivo
  (`chat-stream.ts`, `src/app/(shell)/ai/chat/stream/route.ts`), los hooks de la respuesta en vivo y de una conversación
  (`components/use-chat-stream.ts`, `components/use-chat-thread.ts`), sus acciones (`actions/chat.ts`) y sus reglas puras
  (`chat-rules.ts`, `answer-blocks.ts`: el Markdown de una respuesta dibujado con React, nunca como HTML).
- Lo que usa la IA (4c): las reglas puras (`knowledge-rules.ts`), sus llamadas (`dal/knowledge.ts`), la acción de la
  empresa (`actions/knowledge.ts`), la tarjeta de `/org/ai` (`components/knowledge-editor.tsx`), **Usa: …** en el chat
  (`components/knowledge-picker.tsx`) y la elección guardada en el dispositivo (`components/use-knowledge-choice.ts`).
- Las reglas de la IA (4d): las reglas puras (`company-rules.ts`), las llamadas (`dal/rules.ts`), las acciones
  (`actions/rules.ts`), las tarjetas de `/org/ai` (`components/rules-editor.tsx`, `rules-parts.tsx`, `stopped-list.tsx`) y
  la nota fuera de las reglas en el chat (`chat-message.tsx`).
- Los agentes (5): las páginas (`agents-page.tsx`), las reglas puras (`agents-rules.ts`), las llamadas (`dal/agents.ts`),
  las acciones (`actions/agents.ts`), la ruta que pasa los pasos en vivo (`run-events.ts`,
  `src/app/(shell)/ai/runs/[id]/events/route.ts`), el formulario (`components/agent-form.tsx`), la lista (`run-list.tsx`)
  y una ejecución en vivo (`run-live.tsx`, `run-decision.tsx`, `use-run-stream.ts`).
- Las fuentes en el chat: la barra sobre la caja (`components/chat-context-bar.tsx`), los adjuntos (`use-chat-attachments.ts`, `actions/attachments.ts`, la ruta
  `chat-attachment-upload.ts` y `upload-file.ts`, compartida con **Fuentes**), una cita abierta (`citation-dialog.tsx`) y
  la nota cuando no se encontró nada (`NoSourcesNote` en `chat-message.tsx`).
- El contexto de una conversación: el medidor, la nota y la línea del resumen (`components/context-meter.tsx`), el hook
  que lo lee (`components/use-chat-context.ts`), sus llamadas (`dal/context.ts`) y acciones (`actions/context.ts`).
- `src/features/ai/sources-page.tsx`: **Fuentes**. Sus llamadas (`dal/sources.ts`), sus acciones (`actions/sources.ts`),
  la ruta que recibe un archivo (`sources-upload.ts`, `src/app/(shell)/ai/sources/upload/route.ts`), agregar un archivo
  paso a paso (`use-add-source.ts`), las pantallas (`components/instructions-editor.tsx`, `sources-panel.tsx`,
  `source-table.tsx`, `add-source-dialog.tsx`) y las reglas puras (`sources-rules.ts`).
- `src/features/billing/plan-ai.ts` y `components/plan-ai.tsx`: la sección de IA del editor de planes y el peor caso.
- Spec: `specs/120-phase-3-ai.md`.
