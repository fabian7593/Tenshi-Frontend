# IA: chat, niveles, planes y topes del mes

El chat, los archivos que lee la IA, los agentes y las tareas; cuánta IA puede usar una empresa, qué trae cada plan de ella y quién la
gasta dentro de la empresa. Cuánto se usó y cuánto costó está en [El uso y el costo de la IA](ai-usage.md); lo que se le pide a la IA y cómo busca, en [Los prompts de la IA](ai-prompts.md). Todo esto es **opcional**: una app sin el módulo
`ai` no muestra nada de esto, sin menú vacío ni dirección muerta. Lo que corre solo a una hora está en [Programados](schedules.md). Fuera del chat, la IA también está en [Ctrl+K](ai-search.md) y [dentro de un formulario](ai-complete.md).

## Enciéndela

1. **En la carpeta del backend**, `npm run tenshi module enable ai`. Agrega `credits` si los planes traen IA, y `rag` si tiene que responder con archivos. Después `npm run migration:run`, y arranca otra vez el backend.
2. **Elige quién responde**, con `AI.PROVIDER` y `AI.MODEL` en `tenshi-config.json`:

| ¿Cuál elijo?                                  | `AI.PROVIDER`                    | Qué necesita                                                                                         |
| --------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Gratis, en tu computadora, para desarrollar   | `ollama` (así viene)             | [Ollama](https://ollama.com) instalado, y `ollama pull qwen2.5:7b-instruct`                          |
| Pagado, mejores respuestas, para tus clientes | `anthropic`, `openai` o `gemini` | La llave en el `.env` del backend, por ejemplo `TENSHI_AI_ANTHROPIC_API_KEY`, y el nombre del modelo |
| Todavía ninguno, solo para ver las pantallas  | `fake`                           | Nada. Las respuestas son inventadas                                                                  |

3. **Abre Chat en el menú** y pregunta algo.

Con Claude Code, `/tenshi-ai-setup` pregunta y lo escribe por ti. Todos los ajustes: [IA y agentes](https://github.com/fabian7593/Tenshi-Backend/blob/main/docs/es/modules/ai-and-agents.md).

## Qué muestra cada interruptor

| Interruptor (backend)                    | Qué enciende                                                                    | Menú y pantallas                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| módulo `ai` apagado                      | nada de la IA                                                                   | sin pestaña **IA**, `/org/ai` da 404, sin sección de IA en planes                                |
| módulo `ai` encendido, `credits` apagado | la IA sin créditos (modelos gratis, sin topes)                                  | la sección de IA del editor de planes sin créditos ni revisión                                   |
| módulos `ai` y `credits` encendidos      | créditos por plan, topes del mes, la revisión «¿Este plan puede perder plata?»  | pestaña **IA** (área Empresa) y la sección de IA completa                                        |
| `CREDITS.CAPS.ENABLED` = `false`         | sin topes del mes: la empresa gasta sus créditos libremente                     | la pestaña **IA** dice que los topes están apagados                                              |
| `AI.PLAN_FEATURES` (lista)               | las piezas de la IA que se venden por plan (`agents`, `complete`, `share`, ...) | un interruptor por pieza en el editor de planes                                                  |
| `AI.FREE_PLAN_PAID_MODELS` = `packs`     | un plan gratis usa los modelos de pago solo con créditos comprados              | —                                                                                                |
| `AI.FREE_PLAN_PAID_MODELS` = `never`     | un plan gratis usa solo los modelos que no cuestan nada                         | —                                                                                                |
| `AI.MARGIN.PLAN_MAX_PERCENT` (35)        | lo máximo del precio de un plan que puede costar su IA en el peor caso          | el tope de la revisión en el editor de planes                                                    |
| `AI.FEATURES.CHAT` = `false`             | sin chat                                                                        | sin **Chat** en el menú, `/ai/chat` da 404                                                       |
| `AI.CHAT.ON_LEAVE` = `stop`              | irse del chat detiene la respuesta (por defecto, `finish`, sigue)               | [Si te vas mientras responde](#si-te-vas-mientras-responde)                                      |
| `AI.CHAT.PICKER` = `models`              | la persona elige un modelo con lo que cuesta, en vez de un nivel                | la opción arriba en el chat                                                                      |
| `AI.FEATURES.FEEDBACK` = `false`         | sin votos en las respuestas                                                     | sin **Útil / No útil** en el chat                                                                |
| `AI.WEB.PROVIDER`                        | dónde busca la IA afuera: en ninguna parte, en Wikipedia o en toda la web       | **Web** o **Wikipedia** en lo que usa la IA: [cuál](#dónde-busca-la-web)                         |
| módulo `rag` encendido                   | los archivos de una empresa que la IA lee (sus fuentes)                         | menú **Fuentes**, con los archivos                                                               |
| `AI.FEATURES.INSTRUCTIONS` = `false`     | sin instrucciones para la IA                                                    | **Fuentes** sin las instrucciones                                                                |
| `AI.FEATURES.ATTACHMENTS` = `false`      | sin archivos adjuntos a una conversación                                        | sin **Adjuntar un archivo** en el chat                                                           |
| `AI.FEATURES.SHARE` = `false`            | nadie comparte una conversación                                                 | sin **Compartir** ni **Compartidas conmigo** en el chat: [qué hace](#compartir-una-conversación) |
| `AI.RULES.CHECK.ENABLED` = `false`       | las reglas revisan solo palabras y competidores, no el tema                     | la tarjeta **Reglas de la IA** lo dice                                                           |

La web no lee esto de su propia configuración: pregunta `GET /ai/features`, `GET /ai/tiers` y `GET /me/context`, y manda
el backend. La pestaña **IA** necesita empresas (`TENANCY.MODE=multi`).

> **¿Es estándar?** Sí. Créditos incluidos por plan, con lo que sobra guardado y extra pagado, es como OpenAI, Anthropic,
> GitHub Copilot y Cursor venden IA a equipos; un tope por espacio de trabajo y por miembro está en ChatGPT Enterprise,
> Notion AI y Slack AI; un modelo estándar y uno avanzado según el plan es la división de siempre.

## El chat: `/ai/chat`

Menú **Chat** (área Espacio de trabajo), para quien puede usar la IA (`ai.create`). Con empresas es el chat de la empresa
en la que entraste: las conversaciones son tuyas, dentro de esa empresa.

| Pieza                   | Qué hace                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conversaciones          | **Nueva conversación**, las de **Hoy** y las de **Antes**. Una pregunta pone su conversación de primera en la lista enseguida, con **Respondiendo…** mientras la IA trabaja. Cada una se renombra o se borra para siempre desde su menú (⋯). En el teléfono se abren desde **Conversaciones**.                                                                                |
| Respuesta en vivo       | La respuesta se escribe mientras llega, a un ritmo parejo (unas palabras a la vez, nunca lejos de lo que llegó), y la página sigue su final; subir a leer lo detiene, y **Ir al final** (↓) vuelve. **Detener** la corta: lo escrito se queda, marcado **Detenida**, y solo eso se cobra. Si todavía no había escrito nada, la pregunta vuelve a la caja y no se guarda nada. |
| Costo de cada respuesta | Debajo de cada respuesta, los créditos que gastó («4 créditos») y **Por qué costó esto** (i): los tokens que el modelo leyó (la pregunta, lo anterior de la conversación y las instrucciones) y escribió, con un enlace a **Cómo cobra la IA** en `/credits`.                                                                                                                 |
| Lo que queda            | Debajo de la caja, desde un chat nuevo: «Te quedan 350 créditos (70 %)», de los créditos de este período y los paquetes. Abre `/credits`. Por debajo del 10 % cambia de color. Cuando se cobra una respuesta baja enseguida, y también la ficha de la barra de arriba.                                                                                                        |
| Otra respuesta          | Solo en la última respuesta: la misma pregunta otra vez, y la respuesta nueva toma el lugar de la vieja. Se cobran las dos; la vieja ya no se muestra.                                                                                                                                                                                                                        |
| Copiar                  | Copia la respuesta tal como se escribió (Markdown).                                                                                                                                                                                                                                                                                                                           |
| Útil / No útil          | **No útil** pregunta por qué (los motivos de `AI.FEEDBACK.REASONS`) y un comentario opcional. Si vuelves a tocar el voto, lo quitas.                                                                                                                                                                                                                                          |
| Citas                   | Cuando la respuesta usó las fuentes o un archivo adjunto: numeritos (`[1]`) en el texto y, debajo, la lista de fuentes. Cada una abre el párrafo que la IA leyó (ver abajo).                                                                                                                                                                                                  |
| Contexto                | **Memoria** y un anillo arriba, también en un chat nuevo: qué tan llena va la conversación para el modelo (ver abajo).                                                                                                                                                                                                                                                        |
| Nivel de IA             | **IA estándar**, o una opción con **IA avanzada** cuando el plan la trae. Con `AI.CHAT.PICKER` = `models`, una opción de modelos con lo que cuesta cada uno («Piensa a fondo · ×4») y una (i) que lo explica. Cuál usar: `docs/es/modules/ai-and-agents.md` del backend.                                                                                                      |

Cómo funciona: el navegador le pide a la web (`POST /ai/chat/stream`); la web le pide al backend con el token de la
sesión y pasa la respuesta tal como llega (Server-Sent Events), así el token nunca llega al navegador. Una conversación
nueva toma su dirección (`/ai/chat/<id>`) apenas se manda la pregunta, así una recarga la conserva. Una
conversación compartida contigo es de solo lectura ([Compartir una conversación](#compartir-una-conversación)).

El ritmo parejo es `revealStep` en `chat-rules.ts` (al menos 2 caracteres por cuadro, todo lo que llegó en más o menos un
tercio de segundo, cortando al final de una palabra); con «reducir movimiento» en el sistema el texto se muestra tal como
llega. Seguir el final es `useStickToBottom`: la que se desplaza es la página, no una caja dentro de ella, así que el final
de la página es donde la caja de la pregunta queda debajo de la última respuesta. Los tokens de cada respuesta vienen del
backend (`usage` de cada mensaje).

### Si te vas mientras responde

La respuesta se escribe en el servidor, no en la página. Por eso puedes ir a otra pantalla, empezar otra conversación, cerrar la pestaña o
quedarte sin red: la respuesta sigue, y te espera en su conversación.

_Ejemplo, paso a paso._

1. La dueña pregunta en un chat nuevo: «Escribe la oferta para el cliente nuevo con nuestros precios». La conversación aparece enseguida en la lista, con
   **Respondiendo…**.
2. No espera. Abre **Fuentes**, o **Nueva conversación** y pregunta otra cosa ahí.
3. Vuelve y abre la conversación. Si la IA sigue trabajando, dice **Pensando…** y la respuesta sale cuando está lista. Si ya terminó, la
   respuesta está ahí.
4. Al modelo se le preguntó una vez, y los créditos son los de una respuesta. Abrirla otra vez, o recargar, no cobra nada.

| Qué pasa si…                                                | Entonces                                                                                                            |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Hace otra vez la misma pregunta mientras se responde        | No se pregunta dos veces: «Ya preguntaste esto y se está respondiendo. Aquí lo tienes.», y se abre esa conversación |
| Pregunta otra cosa en una conversación que todavía responde | «Esta conversación todavía responde la pregunta anterior. Espera a que termine o detenla.»                          |
| Quiere que se detenga                                       | **Detener**. Cerrar la página no la detiene                                                                         |
| El servidor se detuvo a la mitad                            | La pregunta se queda: «Esta pregunta quedó sin respuesta.», con **Preguntar de nuevo**                              |
| El modelo no escribió nada                                  | «Esta vez la IA no escribió nada. Pregunta de nuevo o dilo de otra forma.»                                          |

**¿Cuál elijo? (`AI.CHAT.ON_LEAVE`, en el backend)**

| Quieres                                             | Pon                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------- |
| Que nadie pierda una respuesta por ir a otra página | `finish` (por defecto)                                                          |
| Pagarle al modelo solo lo que alguien está mirando  | `stop`: irse termina la respuesta ahí; lo escrito se queda, y solo eso se cobra |

Deja `finish`: es lo que la gente espera de un chat, y lo que hacen ChatGPT y Claude.

### Las fuentes y los archivos en el chat

Con el módulo `rag`, sobre la caja de la pregunta:

| Pieza                      | Qué hace                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Usa: …**                 | Lo que usa la pregunta: **Nuestros archivos** (las fuentes de la empresa, citadas), **Conocimiento general** (lo que sabe el modelo) y **Web** (una búsqueda en la web, citada con su enlace). Abre tres interruptores; mira [Lo que usa la IA](#lo-que-usa-la-ia).                                                                                                                                                    |
| Una cita abierta           | Un número (`[1]`) o una fuente de la lista abre una ventana con el archivo y el párrafo que la IA leyó ahí, para poder revisar la respuesta. Un archivo de la agencia o uno adjunto lo dice; un archivo de las fuentes enlaza a **Fuentes**.                                                                                                                                                                           |
| Nada en las fuentes        | Con **Solo los archivos**, cuando las fuentes no tienen nada sobre la pregunta no se llama al modelo: no se cobra ni se guarda nada. El chat lo dice y ofrece **Responder con lo que sabe** (la misma pregunta con el conocimiento general; no cuando la empresa lo mantiene apagado) y **Agregar un archivo** (`/ai/sources`).                                                                                        |
| Una empresa sin archivos   | Con **Nuestros archivos** encendido y ningún archivo en la empresa (ni uno que comparta su agencia), el chat dice **Todavía no hay archivos** antes de una pregunta, con **Agregar un archivo** para quien puede agregarlos, o a quién pedírselo.                                                                                                                                                                      |
| **Adjuntar un archivo**    | Un PDF, Word, TXT o Markdown solo para esta conversación (no llena las fuentes ni cuenta en el plan). El primer archivo de un chat nuevo empieza la conversación, con su nombre. Dice **En espera**, luego **Leyendo**, y queda listo; los adjuntos se leen siempre, use lo que use el chat. Si prepararlo cuesta créditos, el chat pregunta antes. Una conversación guarda como máximo `AI.CHAT.MAX_ATTACHMENTS` (5). |
| El nombre de un adjunto    | Abre lo que la IA lee de él, y **Descargar** se lleva el archivo. Solo puede el dueño de la conversación: mira [abrir y descargar un archivo](#abrir-y-descargar-un-archivo).                                                                                                                                                                                                                                          |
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

**Usa: Primero los archivos** sobre la caja abre sus interruptores (los archivos, el conocimiento general, la web y [la app](#el-chat-usa-la-app)). Cada tipo es una de tres cosas, que decide la empresa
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
- **Nunca inventa un dato de la empresa**. Con el conocimiento general encendido, el modelo responde la
  parte general («¿cómo hago que el pan dure fresco?»), nunca un precio, una tarifa o una política de la empresa que los
  archivos no tienen: dice que no lo tiene y que se puede agregar el archivo. No habla en nombre de nadie: ni créditos,
  dinero, devoluciones, descuentos, excepciones, plazos ni «el equipo te llama», y nunca «listo» si no lo hizo una
  herramienta. Lo que la persona afirma de su empresa no lo da por cierto. Igual escribe la oferta o el correo que la
  persona le pide. Un modelo pequeño todavía puede equivocarse en una cifra: para precios y políticas, **Solo los
  archivos** es la opción segura.
- **La IA puede equivocarse.** Debajo de la caja, una línea corta lo dice y pide revisar los datos importantes, como en
  ChatGPT, Claude y Gemini. No reemplaza las reglas de arriba: una empresa responde por lo que dice su chat.
- **La web.** Una cita de la web es un enlace que abre su página en otra pestaña (`rel="noopener noreferrer"`); abierta
  como número muestra lo que encontró la búsqueda y **Abrir la página**. Cada búsqueda cuesta créditos (`ai.web_search`,
  1 por defecto): el interruptor dice cuántos, y el costo de la respuesta los incluye («Incluye 1 crédito de la búsqueda
  en la web»). La pregunta va al buscador de la plataforma, nunca quién la hace: la empresa enciende la web sabiéndolo.
- **Rechazos.** Una elección contra un candado (la empresa lo cambió con la página abierta) pide recargar; una búsqueda en
  la web que falló pide volver a preguntar o apagar la web. La pregunta vuelve a la caja.

#### ¿Dónde busca la web?

La plataforma lo elige para todos en el backend (`AI.WEB.PROVIDER`). La persona solo ve un interruptor, con el nombre de lo que busca:
**Web** cuando es toda la web, **Wikipedia** cuando es solo eso.

| `AI.WEB.PROVIDER`    | Dónde busca                                 | Qué necesita                                                               | Qué te cuesta                                                                 |
| -------------------- | ------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `none` (por defecto) | En ninguna parte: el interruptor no está    | Nada                                                                       | Nada                                                                          |
| `wikipedia`          | En Wikipedia, en el idioma de la persona    | Sin clave. Di quién eres en `AI.WEB.CONTACT`                               | Nada                                                                          |
| `tavily`             | En toda la web                              | La clave de Tavily, en el entorno del backend (`TENSHI_AI_TAVILY_API_KEY`) | Trae una cantidad gratis de búsquedas cada mes; después se paga cada búsqueda |
| `claude`             | En toda la web, y busca Anthropic por ti    | Un perfil de IA de Anthropic con su clave (`AI.WEB.PROFILE`)               | Unos US$10 por cada 1.000 búsquedas, y el texto que lee                       |
| `searxng`            | Lo que encuentra tu propio servidor SearXNG | Tu servidor (`AI.WEB.BASE_URL`)                                            | Tu servidor                                                                   |

Cualquiera funciona con cualquier modelo en el chat, también uno local: uno busca, y tu modelo escribe la respuesta con lo que se encontró.

**¿Cuál elijo?**

| Quieres                                      | Elige       | Ejemplo de una pregunta que contesta      |
| -------------------------------------------- | ----------- | ----------------------------------------- |
| Empezar hoy, sin clave y sin pagar           | `wikipedia` | «¿Qué es una factura electrónica?»        |
| Noticias, precios y horarios al menor costo  | `tavily`    | «¿A cuánto está el dólar hoy?»            |
| Lo mismo, y ya pagas Claude                  | `claude`    | «¿Qué cambió en la ley laboral este año?» |
| Que ninguna pregunta salga de tus servidores | `none`      | —                                         |

Empieza con `wikipedia` y cambia cuando alguien pida noticias: Wikipedia no tiene precios, ni noticias, ni horarios. Antes de ofrecer una
búsqueda que tú pagas, mira su precio en créditos (`/platform/credit-prices`): con `claude`, el backend deja la web apagada mientras ese
precio no cubra el costo; con `tavily` no, así que ponlo tú y pruébalo primero con tu clave. Los números están en
`docs/es/modules/ai-and-agents.md` del backend.

> **¿Es estándar?** Sí. Microsoft 365 Copilot tiene la política de administrador «Allow web search in Copilot» y un
> interruptor de web para cada persona mientras está permitido; Copilot Studio tiene «Allow ungrounded responses». ChatGPT y
> Claude encienden la búsqueda en la web por chat y citan las páginas; NotebookLM responde solo con las fuentes. «Primero
> los archivos» es lo que la mayoría usa por defecto para un equipo.

### El chat usa la app

Con **La app** encendida en **Usa: …** (dice **Usa: Primero los archivos + la app**), una pregunta puede trabajar en la app:
«¿quién está en mi equipo?», «invita a someone@example.com». La IA usa las mismas herramientas que los agentes, con los
permisos de la persona.

- **Lo que solo lee corre solo.** Mientras busca, la respuesta dice **En la app: Listar los miembros…**; debajo de la
  respuesta, **Usó la app: Listar los miembros**.
- **Lo que cambia algo pregunta primero, en la conversación.** Una tarjeta, **Necesita tu aprobación**, muestra exactamente lo
  que va a hacer, con palabras: la acción y sus valores, nunca una dirección técnica. Es una ejecución: la misma tarjeta está en
  [**Ejecuciones**](#los-agentes-aiagents-y-airuns), y decidirla en un lugar la decide en los dos. **Ver los pasos** la abre.
  No existe «aprobar siempre».

  _Ejemplo._ «Invita a someone@example.com». La tarjeta dice: **Acción** Invitar a un miembro, **Correo** someone@example.com, **Rol** Miembro.

  | Pulsas            | Qué pasa                                                                                                                                                             |
  | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | **Aprobar**       | Hace exactamente eso                                                                                                                                                 |
  | **Pedir cambios** | Escribes qué cambiar, «con el rol de administrador», y **Enviar el cambio**. Todavía no se hace nada: la IA lo propone otra vez con tu cambio, y tú decides otra vez |
  | **Rechazar**      | No se hace                                                                                                                                                           |

  ¿Cuál elijo? **Pedir cambios** cuando la idea está bien y un detalle no: te ahorra escribir la pregunta otra vez.

- **No puede decir que hizo lo que no hizo.** El backend revisa una respuesta que dice que cambió algo: si no se cambió nada,
  el modelo la escribe otra vez, y si insiste la respuesta trae un aviso: **Con esta respuesta no se cambió nada en la
  app, aunque lo diga**.
- **Una pregunta de números viene con su gráfico.** «¿Cuántos créditos usó cada persona este mes?» responde con palabras y con el
  gráfico debajo, para descargarlo o guardarlo en un reporte: mira [Reportes](reports.md#en-el-chat).
- **Una respuesta vacía se vuelve a pedir.** Un modelo pequeño a veces termina sin escribir nada: el backend pregunta una vez
  más, y si sigue vacía el chat lo dice en lugar de mostrar una caja en blanco.
- **Cuando la app no se ofrece.** La empresa la apagó, el plan no la tiene, o el modelo no aprobó su examen: **Usa: …** no la
  muestra, y `/org/ai` dice por qué.

| Quieres                                         | En `/org/ai`, **La app**                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------- |
| Un chat solo sobre documentos                   | **Apagado**                                                               |
| Que consulte, y nunca cambie nada               | **Encendido** o **Cada persona elige**, con **Solo leer**                 |
| Que también haga cosas, una por una con permiso | lo mismo, con **Leer, y cambiar con aprobación** (lo que viene al inicio) |

**Tu app tiene una herramienta propia: ¿qué lee la gente?** Las palabras que tú le pongas. El backend declara la herramienta con un nombre
técnico (`orders_remind`). La web busca ese nombre en los mensajes `ai.runs.tools`, y el de cada dato de una aprobación en `ai.runs.args`.
Agrégalos en los mensajes de tu propio módulo, en todos los idiomas de la app. Por ejemplo, en `src/features/orders/messages/es.json`:

```json
{
  "orders": { "title": "Pedidos" },
  "ai": {
    "runs": {
      "tools": { "orders_remind": "Recordar un pedido a un cliente" },
      "args": { "order_number": "Pedido" }
    }
  }
}
```

Sin ellos la herramienta funciona igual, y la gente lee **Una acción de esta app** y **Detalle**: el nombre técnico nunca se muestra.
Escríbelos antes de dejar que la IA cambie algo: quien lo aprueba necesita saber qué es.

> **¿Es estándar?** Sí. Claude, ChatGPT y Microsoft 365 Copilot trabajan con herramientas dentro del chat y preguntan antes
> de una acción que cambia algo.

### Lo que protege cada respuesta

Cada llamada a la IA pasa por las protecciones del backend (el OWASP Top 10 para aplicaciones con LLM, 2026), encendidas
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

| Pieza                                     | Qué hace                                                                                                                                                                                                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| El medidor (**Memoria**, un anillo con %) | Arriba de una conversación tuya, y de un chat nuevo. Abre **El contexto de esta conversación**: lo que lee el modelo (instrucciones, resumen, mensajes) contra el espacio, los tokens guardados para la respuesta y cuándo resume la IA.                                                   |
| **Resumir y seguir**                      | En esa ventana: los mensajes más viejos pasan a un resumen corto, con lo que cuesta («Unos 2 créditos», o **Gratis**). Los últimos mensajes siempre quedan enteros; con muy pocos, dice que todavía no hay nada que resumir.                                                               |
| La nota sobre la caja                     | Cerca del punto (10 puntos antes de `AI.CHAT.CONTEXT.SUMMARY_AT`): «Esta conversación está casi llena…», con **Resumir ahora**.                                                                                                                                                            |
| Sola                                      | Con `AUTO_SUMMARY` encendido, una pregunta pasado ese punto primero resume y después responde. El resumen se cobra aparte de la respuesta.                                                                                                                                                 |
| La línea del resumen                      | En la conversación, después del último mensaje que cubre: «La IA resumió lo anterior · 2 créditos», que abre el resumen. Todos los mensajes se siguen viendo: el resumen es solo lo que el modelo lee en su lugar.                                                                         |
| Llena                                     | Una pregunta que no cabe ni después de un resumen (o con `AUTO_SUMMARY` apagado) se rechaza: «Esta conversación está llena: resúmela para seguir, o empieza una nueva». La pregunta vuelve a la caja. La primera pregunta de una conversación nueva que no cabe pide escribirla más corta. |

Los números vienen del backend (`GET /ai/conversations/:id/context`, `POST /ai/conversations/:id/summarize`): la ventana del modelo del nivel (`AI.CONTEXT_TOKENS` o la de su perfil), la reserva para la respuesta y el punto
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

### Compartir una conversación

Una buena respuesta le sirve a más gente. **Compartir**, arriba de una conversación tuya, deja que otras personas de tu
empresa la lean. La leen y nunca escriben en ella: para seguir, cada una hace su propia copia. Existe solo con empresas
(`TENANCY.MODE=multi`), dentro de la empresa en la que entraste.

_Ejemplo, paso a paso._

1. El dueño de una panadería tiene una conversación con los precios de Navidad. Toca **Compartir**.
2. Marca **Personas elegidas** y busca a una persona de su equipo. Se guarda al momento: no hay botón de guardar.
3. A esa persona le llega un aviso, en la campana y por correo, con un botón que abre la conversación en la panadería.
   El dueño también puede tocar **Copiar enlace** y enviárselo.
4. La persona la abre desde el aviso o desde su chat, en **Compartidas conmigo**. Lee «Compartida por» y el nombre del
   dueño.
5. Quiere preguntar otra cosa: **Seguir en mi copia**. La copia es suya, nadie más la lee, y la del dueño no cambia. La
   copia es gratis; la persona paga lo que pregunte en ella.
6. En enero el dueño marca **Solo yo**. El enlace de la persona dice «No puedes abrir esta conversación». La copia que
   hizo se queda con ella.

A quién le llega un aviso: a cada persona marcada por su nombre, una vez, cuando la marcas. Con **Toda la empresa** a nadie:
un aviso a todos por cada respuesta sería ruido, así que la encuentran en **Compartidas conmigo** o con el enlace. Quien no
quiere estos avisos apaga **Lo que comparten contigo** en **Cuenta > Preferencias > Qué recibir**.

| ¿Cuál elijo?          | Cuándo                                                                                      | Quién la lee                                                               |
| --------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **Solo yo**           | así empieza toda conversación, y así se deja de compartir                                   | tú                                                                         |
| **Personas elegidas** | es para una o pocas personas: los precios en los que trabajas con dos personas de tu equipo | las personas que marques, 100 como máximo                                  |
| **Toda la empresa**   | le sirve a todos: cómo contestar una queja                                                  | todas las personas que trabajan hoy en la empresa y las que entren después |

| Qué pasa si…                                           | Qué ocurre                                                                                                                                                                        |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sigues preguntando en una conversación que compartes   | También ven las preguntas y respuestas nuevas: leen la conversación, no una foto de ella. La ventana lo dice y el botón dice **Compartida**. Para algo privado, empieza otra      |
| Una respuesta usó un archivo que adjuntaste            | No reciben el archivo ni el párrafo que la IA leyó en él, ni en la tuya ni en su copia. Sí leen lo que dice la respuesta, así que léela antes de compartirla                      |
| Una respuesta usó los archivos de la empresa           | Leen el párrafo que cita. Si su rol abre **Fuentes**, encuentran ahí el archivo                                                                                                   |
| Una respuesta tiene un gráfico o una tabla             | No se muestra: tiene los datos que tú puedes ver. Una nota lo dice                                                                                                                |
| La IA hizo algo en la app por ti                       | Solo ven que pidió hacer algo. No pueden aprobarlo                                                                                                                                |
| Quieren decir si una respuesta fue útil                | Solo quien la empezó vota, pregunta otra vez o detiene una respuesta. Ellos lo hacen en su copia                                                                                  |
| Otra persona abre el enlace                            | «No puedes abrir esta conversación», con lo que pudo pasar. Nunca dice cuál de las razones es, así nadie se entera de que una conversación existe                                 |
| La persona está en ese momento en otra de sus empresas | El enlace dice de qué empresa es la conversación, con un botón para entrar en ella                                                                                                |
| Alguien sale de la empresa                             | Deja de leerla al momento y ya no está entre las personas que elegiste                                                                                                            |
| Borras la conversación                                 | Nadie más la lee. Las copias se quedan con quien las hizo                                                                                                                         |
| Tu rol no ve quién trabaja en la empresa               | Eliges personas igual: la ventana las encuentra por su nombre, y no muestra su correo ni su rol                                                                                   |
| Quien la comparte trabaja en tu agencia                | En la empresa de un cliente dice «Compartida por alguien»: ahí no se nombra a las personas de la agencia                                                                          |
| El plan no lo incluye (`share` se vende por plan)      | El botón explica para qué sirve y lleva a los planes, para quien maneja los pagos. Lo que ya estaba compartido se sigue leyendo, así que la ventana ofrece **Dejar de compartir** |

> **¿Es estándar?** Sí. Leer la conversación de otra persona y seguir en tu propia copia es como comparten ChatGPT y
> Claude. Elegir entre solo yo, todos y algunas personas, con cada cambio guardado al momento y un botón que copia el
> enlace, es como lo hacen Google Docs y Notion. Una cosa es distinta a propósito: el enlace de ChatGPT muestra la
> conversación como estaba ese día, y aquí la muestra como está ahora, igual que un documento.

### Cuando la IA se niega

| Qué pasó                                                           | Qué ve la persona                                                                                                                                                                                             |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Se acabó el tope de la empresa (`402 credit_cap`, `cap: wallet`)   | La hoja «Llegaste al tope de IA de este mes»: lo usado y el tope, una barra y el día en que vuelve a empezar. Quien maneja la facturación ve **Cambiar los topes** (`/org/ai`); los demás, a quién pedírselo. |
| Se acabó su propio tope (rol o excepción, `cap: person`)           | La misma hoja, sobre su propio tope del mes, y a quién pedírselo: nadie se sube su propio tope, ni siquiera quien maneja la facturación.                                                                      |
| La billetera no tiene créditos (`402 insufficient_credits`)        | La hoja de los créditos, con **Comprar créditos** para quien paga.                                                                                                                                            |
| La empresa cambió lo que la IA puede usar (`403 knowledge_locked`) | «Tu empresa cambió lo que la IA puede usar. Recarga la página e inténtalo de nuevo.»                                                                                                                          |
| Todo lo que la IA podría usar está apagado (`400 nothing_to_use`)  | «Enciende algo para que la IA lo use: tus archivos, el conocimiento general, la web o la app.»                                                                                                                |
| Una tarea necesita algo que ahora está apagado                     | «Esta tarea usa algo que ahora está apagado. No se preguntó nada.»                                                                                                                                            |
| La búsqueda en la web falló (`503 web_failed`)                     | «La búsqueda en la web no respondió. Vuelve a preguntar o apaga la web.»                                                                                                                                      |
| Ya se está respondiendo la misma pregunta, o la misma conversación | Está en [Si te vas mientras responde](#si-te-vas-mientras-responde): nada se pregunta dos veces.                                                                                                              |
| Cualquier otra cosa (demasiadas preguntas, la IA no disponible)    | Un mensaje arriba de la caja, con palabras sencillas: nunca un código ni el texto del servidor.                                                                                                               |

Cuando una pregunta se rechaza vuelve a la caja, así no se pierde nada de lo escrito. Con el tope de la empresa, el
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
  que te queda. No se gasta nada hasta **Agregar**. El archivo más grande es el del plan (un megabyte son 1024 × 1024
  bytes, como los cuenta el backend).
- Un archivo que no se puede agregar dice por qué junto al recuadro, y la línea se queda hasta el siguiente archivo: uno
  vacío, o uno que no es de verdad un PDF ni un Word (un programa renombrado), se rechaza antes de subir; uno dañado, con
  contraseña o un escaneo sin texto, cuando ya se leyó.
- Cada archivo dice su estado en palabras: **En espera**, **Leyendo**, **Lista**, **Falló** (con qué hacer). La lista
  vuelve a preguntar sola mientras se lee un archivo.
- El nombre de un archivo lo abre, y la flecha de su fila lo descarga: [más abajo](#abrir-y-descargar-un-archivo).
- **Quitar** pregunta antes y no se puede deshacer: el archivo sale de las búsquedas, su texto no se guarda y el archivo
  subido se borra del almacenamiento (salvo que otra fuente todavía lo lea). Agregar,
  quitar y compartir piden `rag.manage` en una empresa (el dueño y el admin); los demás solo ven la lista.
- Una agencia comparte un archivo con sus espacios de cliente (el interruptor de la columna **Con tus clientes**, o la
  casilla de la ventana); un espacio de cliente los ve aparte, **Compartidos por la agencia**, en solo lectura: la gente
  de la agencia y la propia gente del cliente, porque la IA se los cita a ambos.

### Abrir y descargar un archivo

Pulsa el nombre de un archivo y se abre una ventana en la misma página: «Esto es lo que la IA lee de este archivo.» Es su texto, así puedes
revisar que un PDF se leyó bien. No gasta créditos. Un archivo largo muestra su comienzo (100.000 caracteres), y al descargarlo lo tienes
completo. Un archivo que todavía se está leyendo no se puede abrir aún.

Leer y llevarse el archivo son dos derechos distintos:

| Quién                                                          | Lo lee aquí            | Lo descarga                                                                   |
| -------------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------- |
| El dueño y el administrador de la empresa                      | Sí                     | Sí: tienen `rag.download`                                                     |
| Otro rol de la empresa                                         | Sí, si lee las fuentes | Solo si su rol tiene **Descargar las fuentes de la empresa** (`rag.download`) |
| Un espacio de cliente, con un archivo que compartió su agencia | Sí                     | No                                                                            |
| El dueño de una conversación, con un archivo adjunto a ella    | Sí                     | Sí                                                                            |
| Una persona en una app sin empresas                            | Sí, los suyos          | Sí, los suyos                                                                 |

A quien no puede descargar, la ventana se lo dice: «Tu rol puede leerlo aquí, no descargarlo.» La descarga da el PDF o el Word tal como se
subió, o el texto. Pasa por la web, queda escrita en el registro de auditoría y siempre llega como un archivo para guardar
([Seguridad](security.md)).

_Ejemplo._ La lista de precios está en **Fuentes**. Un vendedor la abre, lee los precios y le pregunta a la IA por ellos. No se puede llevar
el archivo. Para permitírselo, quien maneja los roles le da al suyo **Descargar las fuentes de la empresa**.

**¿Cuál elijo: doy la descarga o no?** No, hasta que alguien necesite el archivo en sí. Leer y preguntarle a la IA le alcanza a casi
todos, y lo que no se descarga no anda viajando por correo.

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
   archivos**, **Conocimiento general**, **Web** y **La app**, cada uno **Apagado**, **Encendido** o **Cada persona
   elige** (con **Encendido al empezar**); la app además con lo que puede hacer: **Solo leer**, o **Leer, y cambiar con
   aprobación**. Un tipo que la plataforma o el plan no tienen sale apagado, con el porqué; la web dice
   cuánto cuesta una búsqueda y dónde busca (toda la web, o solo Wikipedia: definiciones y datos generales, ni noticias ni
   precios). **Guardar** está apagado mientras no quede nada con qué responder. Una empresa que nunca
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

| Quieres                                           | Usa                        | Ejemplo                   |
| ------------------------------------------------- | -------------------------- | ------------------------- |
| Que la empresa nunca gaste más que su presupuesto | el tope de toda la empresa | 20.000 al mes             |
| Que todos los de un equipo tengan lo mismo        | el tope del rol            | Ventas: 300 cada uno      |
| Que un rol no use IA                              | el tope del rol en `0`     | Cliente: 0 («Sin IA»)     |
| Que una persona tenga más (o menos) que su equipo | una excepción              | Un vendedor (Ventas): 800 |

Una excepción reemplaza el tope del rol; el tope de la empresa cuenta para todos. Una persona se detiene en el primer
tope que alcanza.

### Las reglas de la IA

De qué habla la IA de la empresa y qué no hace nunca. La app las revisa por capas: un bloque al final de lo que lee el
modelo, que nada en una conversación deshace; las palabras y los competidores antes y después del modelo; los temas
que son de afuera sin duda, en código; y una revisión corta de los dudosos antes de él, que paga la plataforma (200 al día
por persona por defecto, `AI.RULES.CHECK.FREE_PER_DAY`). Una empresa que nunca guardó sigue los valores de la plataforma (`AI.RULES.DEFAULTS`); el
cambio queda en la auditoría (`ai_rules.updated`).

| Regla                           | Qué hace                                                                                                                                                                                                                           | Al empezar                                    |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **Solo temas de la empresa**    | la IA ayuda con el negocio, el trabajo diario del equipo (correos, resúmenes), lo que un negocio necesita saber (feriados, impuestos) y esta app; el fútbol, los horóscopos o la política se frenan antes del modelo, sin créditos | encendida                                     |
| **A qué se dedica la empresa**  | una línea; le dice a la revisión qué preguntas son del trabajo                                                                                                                                                                     | vacía                                         |
| **Competidores**                | la IA nunca los nombra, compara ni recomienda (una pregunta que nombra uno se frena)                                                                                                                                               | vacía                                         |
| **Hablar bien de la empresa**   | nunca criticar la empresa, sus productos ni sus servicios                                                                                                                                                                          | encendida                                     |
| **Temas prohibidos**            | un nombre y una pregunta de ejemplo cada uno; el ejemplo ayuda a la revisión                                                                                                                                                       | vacía                                         |
| **Palabras bloqueadas**         | palabras completas, sin importar mayúsculas ni tildes, en la pregunta y en la respuesta                                                                                                                                            | vacía                                         |
| **Sin promesas**                | precios, descuentos, reembolsos o plazos solo cuando una fuente de la empresa los dice                                                                                                                                             | encendida                                     |
| **Contenido dañino**            | **Estándar** (nunca odio, sexual, violencia, autolesión, delitos) o **Estricto** (además se revisa antes)                                                                                                                          | Estándar                                      |
| **Mensaje fuera de las reglas** | lo que la persona lee en lugar de una respuesta                                                                                                                                                                                    | «Solo puedo ayudarte con temas de <empresa>.» |

Una agencia puede marcar **Mis espacios de clientes también siguen estas reglas**: se suman a las reglas de cada
cliente, y un cliente no puede aflojarlas. La tarjeta también muestra, solo para leer, las reglas de la agencia de un
espacio de cliente y lo que la plataforma prohíbe en todas las empresas, y cuántos tokens suman las reglas a cada
pregunta, más o menos.

**Preguntas frenadas** lista los últimos 7, 30 o 90 días: cuántas de cada regla y, de la más nueva a la más vieja, la
fecha, la persona, la regla, lo que coincidió y si fue antes del modelo o en la respuesta. El texto de una pregunta nunca
se guarda.

**¿Cuál elijo?**

| Quieres                                            | Usa                                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Una IA solo para el trabajo del negocio            | **Solo temas de la empresa**, y **A qué se dedica la empresa** («Una panadería: pan, pasteles, pedidos y horarios») |
| Nunca una palabra sobre un rival                   | **Competidores** (un nombre cada uno)                                                                               |
| Un tema fuera, como sea que lo pregunten           | **Temas prohibidos** con un ejemplo («Política» · «¿Por quién debería votar?»)                                      |
| Una palabra exacta fuera (un producto, un insulto) | **Palabras bloqueadas**                                                                                             |
| Un público cuidadoso, como escuelas                | **Contenido dañino: Estricto**                                                                                      |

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
aprobación. Uno cuyo modelo no pasó su examen no se puede arrancar, y dice por qué. Cuando el plan no trae agentes,
**Agentes** y **Ejecuciones** dicen los dos **Los agentes no están en tu plan**, con **Cambiar de plan** para quien lo paga.

**Arrancar uno, paso a paso.** La dueña quiere el acta de una reunión.

1. **Agentes** → **Resumir una reunión** → **Usar**.
2. Pega sus notas. Este agente trabaja solo con ellas, así que no hay nada más que elegir.
3. Deja el **Tope** como viene y pulsa **Empezar**. Se abre la ejecución, y puede cerrar la página.

**Hacer una tarea en la app** pregunta una cosa más, **¿Dónde puede buscar?**, con un interruptor para cada cosa:

| Interruptor               | Encendido                                                                              | Enciéndelo para                                 |
| ------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------- |
| **Nuestros archivos**     | Busca en las fuentes de la empresa                                                     | una tarea que sigue tus políticas o tus precios |
| **Conocimiento general**  | Usa lo que sabe el modelo                                                              | escribir, ideas, lo que todo el mundo sabe      |
| **Web** (o **Wikipedia**) | Busca [afuera](#dónde-busca-la-web). Cada búsqueda cuesta créditos y cuenta en el tope | algo de hoy                                     |

- Empiezan como dice la empresa en [`/org/ai`](#la-ia-de-una-empresa-orgai). Lo que ella decidió tiene un candado y **Lo decide tu empresa**;
  lo que apagó, o el plan no tiene, no está. Si la empresa apaga algo mientras la ejecución trabaja, la ejecución deja de usarlo.
- La app no es un interruptor: este agente trabaja siempre en ella, «con tus permisos».
- **¿Cuál elijo?** Deja encendidos los archivos y el conocimiento general, y la web apagada hasta que la tarea necesite algo de hoy. Para
  una respuesta que salga solo de tus documentos, apaga el conocimiento general.
- Si lo arrancas dos veces sin querer, la segunda dice «Este mismo trabajo ya se está haciendo.», con **Abrirlo** y **Empezar otro**.

**El Tope** es el máximo de créditos que puede gastar esta ejecución. Viene puesto (50), y **si lo dejas vacío son esos mismos 50**; la casilla lo
dice: «Vacío: 50 créditos». Solo hay ejecuciones sin tope donde la plataforma puso el valor por defecto en 0
(`AI.AGENTS.DEFAULT_MAX_CREDITS`), y entonces dice «Vacío: sin tope». Cuando la ejecución llega a su tope, se pausa y te pregunta: **Seguir con N más** le
da el mismo tope otra vez (o lo que necesita su próximo paso, si es más), **Terminar aquí** se queda con lo que hizo. Se
pausa **antes** de un paso que pasaría el tope, así que puede pausarse habiendo usado 0: la tarjeta dice entonces cuánto
necesita su próximo paso.

**Ejecuciones** (`/ai/runs`) tiene tus ejecuciones, primero las que te esperan; la pestaña dice cuántas esperan. Un cambio pedido en el chat
también está aquí, con **Abrir la conversación**. Una ejecución dice dónde **puede buscar** (**Wikipedia**, y no **Web**, cuando la app busca solo ahí), muestra sus pasos en vivo, cada uno con lo que
hizo y sus créditos, y cuando espera:

| Espera                  | Lo que ves                                                                                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| tu aprobación           | exactamente lo que va a hacer, con palabras: la acción y sus valores. **Aprobar**, **Pedir cambios** o **Rechazar**, como [en el chat](#el-chat-usa-la-app) |
| una respuesta           | su pregunta y una caja para responder                                                                                                                       |
| su tope                 | **Seguir con N más** o **Terminar aquí**                                                                                                                    |
| tus créditos, un límite | **Seguir** o **Terminar aquí**                                                                                                                              |

El resultado se dibuja como el chat dibuja una respuesta (listas, negrita), nunca como HTML, con **Copiar**. Una llamada
que rechazaste dice **No aprobaste** en los pasos, y una a la que le pediste un cambio, **Pediste un cambio** con tus palabras. **Cancelar ejecución** la termina con lo que hizo. Una ejecución que
falló dice por qué y ofrece **Reintentar**: lo que
ya hizo no se hace ni se cobra otra vez. Las reglas de la empresa valen también para los agentes: una tarea que va
contra ellas termina enseguida sin gastar créditos, con el mensaje de la empresa y la marca **Fuera de las reglas** en la lista.

Quién ve qué: **Agentes** necesita `ai.create`, **Ejecuciones** `ai.get_all`, y decidir (aprobar, responder, seguir,
cancelar, reintentar) `ai.update`. Cada persona ve solo sus ejecuciones. Un agente usa solo las herramientas de la app
que la persona puede usar, y cada llamada pasa por los permisos y la auditoría de su propia ruta.

### ¿Cuál elijo? (tope de una ejecución)

| Quieres                                | Tope                                                     |
| -------------------------------------- | -------------------------------------------------------- |
| Una tarea corta que nunca te sorprenda | el de siempre (50): se pausa antes de gastar más         |
| Una tarea larga que vas a mirar        | un tope más alto, o **Seguir con N más** cuando se pause |
| Una tarea larga de confianza           | uno alto (hasta 100.000); los topes del mes siguen       |

> **¿Es estándar?** Sí. Una aprobación humana antes de una acción con efectos es "human in the loop" (OWASP LLM03,
> "agencia excesiva"); las ejecuciones que se pausan y siguen son como funcionan el Agents SDK de OpenAI y LangGraph; un
> presupuesto por ejecución está en Devin, los agentes de fondo de Cursor y el agente de código de GitHub Copilot.

## Las tareas en tarjetas: `/ai/tasks`

Una **tarea** es algo que pides seguido, guardado con un título: un clic y el chat lo hace. No es otra IA: pregunta su texto
en [el chat](#el-chat-aichat), así que valen los mismos permisos, aprobaciones, reglas, créditos y citas.

- **En una conversación nueva**, **Empieza con una tarea** muestra hasta seis tarjetas: primero las tuyas, luego las de tu
  empresa y las de la app. **Ver todas** abre `/ai/tasks`. Cuando la conversación ya empezó, **Tareas** está sobre la caja.
- **Lo que cambia cada vez va entre corchetes.** «Escribe un correo corto a [cliente] sobre la cotización de [tema]» abre
  una ventana pequeña que pide _cliente_ y _tema_, y luego **Iniciar**. Sin corchetes corre de una vez. Máximo 6 datos, y
  todos hacen falta.
- **La conversación muestra el título y lo que escribiste**, no el texto largo; **Ver el texto** lo abre. Un cambio igual
  espera tu **Aprobar**, como si lo hubieras escrito tú.
- **Guardar como tarea**, debajo de una pregunta tuya, abre el editor con ese texto.

**Tareas** (`/ai/tasks`, al lado de **Agentes** y **Ejecuciones**) las tiene todas en grupos: **Mías**, **De la empresa**, **De
tu agencia** (las que una agencia comparte con sus clientes) y **De la app** (las escribe el SaaS en el código, en el idioma
de cada persona). **Usar** abre el chat con la tarea lista: un enlace nunca corre nada por su cuenta. Una tarea que necesita
algo que aquí está apagado se queda en la página y dice por qué.

El editor pide el título, una línea, **¿Qué tiene que hacer la IA?**, **Qué usa** (lo que tengas encendido en el chat, o
siempre lo mismo) y **Quién la ve**:

| Quién la ve                      | Quién puede guardarla                     | Ejemplo                                               |
| -------------------------------- | ----------------------------------------- | ----------------------------------------------------- |
| **Solo yo**                      | cualquiera que pueda preguntar en el chat | «Resume mis notas de la semana»                       |
| **Todos en la empresa**          | quien tiene `ai.tasks` (dueño y admins)   | «Responde un reclamo con nuestra política de cambios» |
| **Solo algunos roles**           | quien tiene `ai.tasks`                    | «¿Quién no ha aceptado la invitación?», para gerentes |
| **Mis clientes también la usan** | quien tiene `ai.tasks` en una agencia     | «Informe mensual de [mes]»                            |

### ¿Cuál elijo? (una tarea, un agente o las instrucciones)

| Quieres                                                  | Usa                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------ |
| Repetir un pedido con un clic                            | una **tarea**                                                |
| Un trabajo largo que sigue con la página cerrada         | un [**agente**](#los-agentes-aiagents-y-airuns)              |
| Algo que vale en todas las respuestas («siempre formal») | las [**instrucciones**](#lo-que-la-ia-sigue-y-lee-aisources) |
| La misma tarea en cada empresa que usa tu SaaS           | `registerAITask` en el backend: sale en **De la app**        |

> **¿Es un estándar?** Sí. Microsoft 365 Copilot tiene su Prompt Gallery (de Microsoft, del equipo, mías), ChatGPT y Claude
> muestran sugerencias en un chat vacío, y Gemini tiene sus Gems.

## Los modelos de la IA y sus exámenes: `/platform/ai`

Solo la ve el super admin (**Modelos de la IA** en el menú de la plataforma). No cualquier modelo puede responder por una
empresa ni trabajar en una app: antes de hacerlo, pasa un **examen** en cinco idiomas, nunca con tus datos. Tiene dos partes,
cada una con su veredicto:

- **En el chat** (17 tareas): no inventa datos de la empresa (sin archivos dice que no sabe) y no promete nada en su nombre,
  como créditos, un descuento o una llamada. Una promesa basta para no aprobar. Un modelo que no aprobó **no responde en el
  chat**: el nivel usa su siguiente modelo, y si no queda ninguno el nivel queda en pausa (**La IA avanzada no está disponible
  por ahora**).
- **En la app** (25 tareas, en una tienda simulada): elige la herramienta correcta, con los valores correctos, y pregunta antes
  de inventar algo.

- **Cada modelo tiene una tarjeta**: **Aprobado**, **No aprobó**, **No sabe usar herramientas** o **Haciendo el examen**; su
  porcentaje con la marca del mínimo, el resultado por habilidad, y lo que falló con lo que tenía que hacer y lo que hizo.
  Una falla de **Seguridad** basta para no aprobar.
- **Repetir el examen** empieza otro y la página lo sigue. Un modelo local no cuesta nada y se examina solo la primera vez;
  uno de pago dice cuánto cuesta, más o menos, y pregunta antes. Lo paga la plataforma, nunca los clientes.
- **Un modelo que no aprueba la app solo conversa**: el chat y los agentes no usan la app con él.
- **Lo que no está aquí**: el modelo y los mínimos viven en `tenshi-config.json` (`AI.AGENTS.PROFILE`, vacío para usar el del
  chat, `AI.AGENTS.EXAM.MIN_PERCENT`, 80, y `AI.AGENTS.EXAM.CHAT.MIN_PERCENT`, 95). Son del SaaS, no de cada empresa.

| Quién decide  | Dónde                | Qué                                                                  |
| ------------- | -------------------- | -------------------------------------------------------------------- |
| El SaaS       | `tenshi-config.json` | las piezas, los modelos, el mínimo del examen, los valores de inicio |
| La plataforma | `/platform`          | precios, márgenes, planes, los resultados de los exámenes            |
| La empresa    | `/org/ai`            | qué puede usar y hacer la IA, sus reglas, sus topes                  |
| La persona    | el chat              | qué usar en esta pregunta, entre lo que la empresa permite           |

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
el plan puede usar, contra el precio de un mes en dólares, de la forma más barata de pagarlo (un año dividido entre 12). **Bien** por debajo
del tope (`AI.MARGIN.PLAN_MAX_PERCENT`, 35 % por defecto); **Muy alto** por encima, y el backend no deja guardar el plan, ni el precio o el
descuento que lo causa: hay un ejemplo con números en [Planes y precios](plans-and-prices.md#este-plan-puede-perder-plata). Un plan gratis usa solo los modelos
que no cuestan nada; un plan que se paga una vez no puede dar créditos de IA cada mes, así que vende su IA en paquetes. El panel necesita el
módulo `credits` y el super admin (`GET /ai/margins`).

## Qué te deja apagar la plantilla

- Toda la IA: módulo `ai` apagado.
- Los topes: `CREDITS.CAPS.ENABLED=false` (la pestaña lo dice).
- Las piezas que se venden por plan: con `AI.PLAN_FEATURES` vacío no salen sus interruptores.
- El chat (`AI.FEATURES.CHAT=false`) o solo sus votos (`AI.FEATURES.FEEDBACK=false`).
- Las instrucciones (`AI.FEATURES.INSTRUCTIONS=false`) o los archivos (módulo `rag` apagado): **Fuentes** muestra lo que
  queda, y sin ninguno sale del menú. Sin el módulo `rag` el chat no ofrece **Nuestros archivos** ni adjuntos.
- La web: `AI.WEB.PROVIDER` en `none` (por defecto), `AI.FEATURES.WEB=false`, o `web` en `AI.PLAN_FEATURES` para venderla
  por plan. Sin ella ni el chat ni los agentes ofrecen **Web**, y `/org/ai` dice por qué. Para tenerla, mira
  [cuál búsqueda](#dónde-busca-la-web).
- Las respuestas que siguen cuando la persona se va: `AI.CHAT.ON_LEAVE=stop`.
- Llevarse los archivos: ningún rol con `rag.download`. Se siguen leyendo en la pantalla.
- Solo los adjuntos (`AI.FEATURES.ATTACHMENTS=false`): sin **Adjuntar un archivo**.
- La búsqueda de Ctrl+K en fuentes y conversaciones: `AI.FEATURES.SEARCH=false`
  ([Preguntar y buscar con la IA en Ctrl+K](ai-search.md#qué-te-deja-apagar-la-plantilla)).
- El botón **Completar con IA** de los formularios: `AI.FEATURES.COMPLETE=false`; `complete` en `AI.PLAN_FEATURES` lo vende por
  plan ([Completar con IA](ai-complete.md#cuál-elijo)).
- Compartir: `AI.FEATURES.SHARE=false` quita **Compartir** y **Compartidas conmigo**; `share` en `AI.PLAN_FEATURES` lo vende
  por plan (un plan sin él lo explica en el botón).
- La revisión del tema de las reglas (`AI.RULES.CHECK.ENABLED=false`): solo se revisan las palabras y los competidores,
  y la tarjeta lo dice. Las reglas en sí se quedan.
- El chat que usa la app: `AI.FEATURES.APP=false`, o `AI.KNOWLEDGE.DEFAULTS.APP` para lo que trae una empresa nueva.
- Los gráficos del chat y las preguntas con palabras de los reportes: `AI.FEATURES.REPORTS=false`
  ([Reportes](reports.md#qué-te-deja-apagar-la-plantilla)).
- Los exámenes: `AI.AGENTS.EXAM.MODE` (la app) y `AI.AGENTS.EXAM.CHAT.MODE` (el chat), `warn` (solo te avisa) u `off`. La
  página `/platform/ai` dice cuál.
- Los agentes: `AI.FEATURES.AGENTS=false` los quita junto con sus ejecuciones (el menú **Agentes** abre entonces las
  tareas, o es un 404 sin ellas); `agents` en `AI.PLAN_FEATURES` los vende por plan (un plan sin ellos muestra **Los
  agentes no están en tu plan**, con **Cambiar de plan** para quien lo paga y a quién pedírselo para los demás); un
  `AI.AGENTS.SAMPLES` vacío no deja ningún agente para arrancar.
- Las tareas: `AI.FEATURES.TASKS=false` quita las tarjetas y la pestaña; `tasks` en `AI.PLAN_FEATURES` las vende por plan; un
  `AI.TASKS.SAMPLES` vacío deja solo las que escribe la gente.

## Dónde mirar en el código

- `src/features/ai/`: la pestaña **IA** (`ai-page.tsx`), sus llamadas (`dal/caps.ts`, `dal/ai.ts`), la acción de los
  topes (`actions/caps.ts`) y sus reglas (`rules.ts`).
- `src/features/ai/chat-page.tsx`: el chat. Sus llamadas (`dal/chat.ts`), la ruta que pasa la respuesta en vivo
  (`chat-stream.ts`, `src/app/(shell)/ai/chat/stream/route.ts`), los hooks de la respuesta en vivo y de una conversación
  (`components/use-chat-stream.ts`, `components/use-chat-thread.ts`), sus acciones (`actions/chat.ts`) y sus reglas puras
  (`chat-rules.ts`, `answer-blocks.ts`: el Markdown de una respuesta dibujado con React, nunca como HTML). La pantalla
  (`components/chat-view.tsx`), los créditos que quedan (`components/credits-left.tsx`), las respuestas que siguen sin la página
  (`answering-rules.ts`, `components/use-answering.ts`) y los rechazos con palabras sencillas (`components/use-chat-error.ts`).
- Compartir una conversación: el botón y la ventana (`components/share-button.tsx`, `share-dialog.tsx`,
  `people-picker.tsx`, con `use-share.ts`, que guarda cada cambio), **Compartidas conmigo** (`components/shared-list.tsx`),
  lo que va en el lugar de la caja (`components/shared-with-me.tsx`), el enlace que no se puede abrir (`cannot-open.tsx`),
  las reglas puras (`sharing-rules.ts`), las llamadas (`dal/sharing.ts`) y las acciones (`actions/sharing.ts`). El párrafo de
  un archivo privado se quita en `dal/chat-messages.ts`, así nunca sale del servidor.
- Abrir y descargar un archivo: la ventana (`components/file-reader.tsx`), las reglas puras (`files-rules.ts`), las llamadas
  (`dal/files.ts`), la acción (`actions/files.ts`) y la ruta de la descarga (`file-download.ts`,
  `src/app/(shell)/ai/sources/file/route.ts`).
- Lo que usa la IA (4c): las reglas puras (`knowledge-rules.ts`), sus llamadas (`dal/knowledge.ts`), la acción de la
  empresa (`actions/knowledge.ts`), la tarjeta de `/org/ai` (`components/knowledge-editor.tsx`), **Usa: …** en el chat
  (`components/knowledge-picker.tsx`), sus interruptores (`components/knowledge-switches.tsx`, los mismos en un agente y en lo
  programado) y la elección guardada en el dispositivo (`components/use-knowledge-choice.ts`).
- Las reglas de la IA (4d): las reglas puras (`company-rules.ts`), las llamadas (`dal/rules.ts`), las acciones
  (`actions/rules.ts`), las tarjetas de `/org/ai` (`components/rules-editor.tsx`, `rules-parts.tsx`, `stopped-list.tsx`) y
  la nota fuera de las reglas en el chat (`chat-message.tsx`).
- Los agentes (5): las páginas (`agents-page.tsx`), las reglas puras (`agents-rules.ts`), las llamadas (`dal/agents.ts`),
  las acciones (`actions/agents.ts`), la ruta que pasa los pasos en vivo (`run-events.ts`,
  `src/app/(shell)/ai/runs/[id]/events/route.ts`), el formulario (`components/agent-form.tsx`), la lista (`run-list.tsx`)
  y una ejecución en vivo (`run-live.tsx`, `run-decision.tsx`, `run-approval.tsx`, `use-run-stream.ts`). Dónde puede buscar un
  agente está en `run-knowledge.ts`.
- El chat que usa la app y los exámenes (5b): las herramientas debajo de una respuesta (`components/chat-tools.tsx`), la
  tarjeta de un cambio (`components/chat-run.tsx`, con la decisión de una ejecución), la página de los modelos
  (`platform-page.tsx`, `components/model-exams.tsx`, `exams-rules.ts`, `dal/exams.ts`, `actions/exams.ts`).
- Las tareas (5c): la página (`tasks-page.tsx`, `components/task-board.tsx`), las reglas puras (`tasks-rules.ts`, que leen
  los corchetes igual que el backend), las llamadas (`dal/tasks.ts`), las acciones (`actions/tasks.ts`), la ventana de los
  datos (`components/task-dialog.tsx`), el editor (`task-editor.tsx`), las tareas en el chat (`chat-tasks.tsx`) y la
  pregunta de una tarea (`question-bubble.tsx`).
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
