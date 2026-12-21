# Preguntar y buscar con la IA en Ctrl+K

Ctrl+K (Cmd+K en una Mac) abre el buscador de la app. Con la IA encendida hace dos cosas más con lo que escribes: puede **preguntarle
a la IA** y encuentra lo que tienes de eso **en tus fuentes y en tus conversaciones**, aunque lo digan con otras palabras.

Necesita el módulo **ai** del backend y los permisos `ai.create` (para preguntar) y `ai.get_all` (para buscar). Sin ellos el
buscador es el de siempre: las pantallas.

> **¿Así lo hacen los demás?** Sí. Raycast ofrece «Ask AI» sobre los resultados de su lanzador, y Notion y Linear mezclan las páginas
> con lo que encuentran por significado. Como en ellos, los comandos responden de inmediato y lo demás llega después.

## Un ejemplo pequeño

La dueña de una panadería que usa tu SaaS se pregunta cuánto cobran por el envío. Alguien subió el archivo `shipping.pdf` hace semanas.

1. Pulsa **Ctrl+K** y escribe «cuánto cobramos por llevar el pan».
2. Ninguna pantalla se llama así, entonces la primera línea es **Preguntar a la IA: «cuánto cobramos por llevar el pan»**, y debajo
   dice «Con tus fuentes, cerca de 2 créditos».
3. Medio segundo después, debajo, **Por significado, en tus fuentes** muestra `shipping.pdf` con una línea de su texto. El archivo
   nunca dice «llevar»: apareció porque significa lo mismo.
4. Pulsa el archivo y lo lee ahí mismo. No costó nada.

Si el archivo fuera largo, pulsaría **Preguntar a la IA**: se abre el chat con su pregunta ya escrita, y ella la envía cuando
quiera.

## Lo que ves, de arriba hacia abajo

| Parte                                                      | Qué es                                                                                                 | Cuándo aparece                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| **Preguntar a la IA: «…»**                                 | Abre el chat con la pregunta escrita. Nada se envía ni se cobra hasta que la envíes allá               | Arriba, con tres letras o más                |
| Las pantallas                                              | Las de siempre, y las acciones (idioma, cerrar sesión)                                                 | De inmediato, con o sin conexión con la IA   |
| **Por significado, en tus fuentes** (o **En tus fuentes**) | Los archivos que puedes leer, hasta cinco, con una línea del texto. Al pulsar uno, se abre para leerlo | Tras una espera corta, con tres letras o más |
| **En tus conversaciones**                                  | Las tuyas y las que comparten contigo, hasta cinco, con la línea que habla de eso                      | Tras una espera corta, con tres letras o más |
| La línea de abajo                                          | «Buscando…», que no hay nada de eso, o que fueron muchas búsquedas en un minuto                        | Mientras busca, y cuando hay algo que decir  |

**Nada se mueve bajo tu dedo.** Lo que llega después va debajo de las pantallas, y la línea encendida sigue encendida. Enter abre la
primera pantalla que coincide, no **Preguntar a la IA**: escribir «miembros» y pulsar Enter abre **Miembros**, siempre, aunque la
búsqueda siga en camino. Cuando ninguna pantalla coincide, Enter le pregunta a la IA.

**En chino y en japonés** bastan dos caracteres para buscar: una palabra es más corta.

## Lo que cuesta

| Lo que haces                        | Créditos                                                                            |
| ----------------------------------- | ----------------------------------------------------------------------------------- |
| Buscar en fuentes y conversaciones  | Ninguno, siempre                                                                    |
| Abrir un archivo o una conversación | Ninguno                                                                             |
| Preguntar a la IA                   | La respuesta, como cualquier pregunta del chat. La línea dice «cerca de 2 créditos» |

Ese «unos 2» es lo que suelen costar tus últimas preguntas en el chat (la del medio, así una respuesta larguísima no lo
cambia). Quien todavía no ha preguntado nada lee «La respuesta usa créditos», sin número: la app no se lo inventa. En una app
sin créditos, la línea no habla de ellos.

## ¿Cuál elijo?

| Quieres                                                 | Usa                                                                     |
| ------------------------------------------------------- | ----------------------------------------------------------------------- |
| Ir a una pantalla                                       | Ctrl+K y su nombre                                                      |
| Encontrar el archivo o la conversación                  | Ctrl+K y de qué trata, con tus palabras                                 |
| La respuesta, ya escrita, con su fuente                 | **Preguntar a la IA** en Ctrl+K, o el [chat](ai.md)                     |
| Encontrar una fila de una tabla (un cliente, un pedido) | El buscador de esa tabla: Ctrl+K no busca dentro de los datos de la app |

**¿Y para tu SaaS: por significado o por palabras?**

| Eliges            | Qué pasa                                                                                             | Bueno para                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Por significado   | El backend necesita el módulo `embeddings` encendido. «entrega» encuentra «envío»                    | Cualquiera que suba documentos. Es lo normal              |
| Solo por palabras | El módulo `embeddings` apagado. Encuentra las palabras tal cual, y el título dice **En tus fuentes** | Empezar sin un modelo de embeddings, o textos muy exactos |

Combinar las dos, como hace el backend con `embeddings` encendido, es el estándar de la industria: se llama **búsqueda híbrida**.

## Qué te deja apagar la plantilla

| Quieres                                  | Cambia                                   | Lo que ve la persona                                             |
| ---------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------- |
| Sin búsqueda en fuentes y conversaciones | `AI.FEATURES.SEARCH: false`              | Solo las pantallas y **Preguntar a la IA**                       |
| Venderla con un plan                     | `search` en `AI.PLAN_FEATURES`           | Una línea que lo dice, solo cuando ninguna pantalla coincide     |
| Sin chat                                 | `AI.FEATURES.CHAT: false`                | Sin **Preguntar a la IA** y sin conversaciones: solo las fuentes |
| Sin archivos                             | El módulo `rag` apagado                  | Solo las conversaciones                                          |
| Sin buscador                             | `LAYOUT.COMMAND_PALETTE: false` (la web) | Sin Ctrl+K                                                       |

## Lo que te protege

- **Solo lo tuyo.** El backend decide qué puede encontrar cada persona: sus archivos, los de la empresa en la que está, sus
  conversaciones y las que comparten con ella. La web muestra lo que recibe y no agrega nada.
- **La pestaña de otra empresa no encuentra nada.** Si cambiaste de empresa en otra pestaña, la búsqueda de la vieja se rechaza:
  nunca mezcla los archivos de dos empresas.
- **Lo que escribes no queda en la dirección.** La búsqueda viaja en el cuerpo de la petición, así que no queda en el historial
  del navegador ni en los registros de un proxy.
- **Los textos encontrados se muestran como texto.** Un archivo que tenga código adentro no ejecuta nada.

## Dónde mirar en el código

| Qué                                                             | Dónde                                                                             |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Cuándo buscar, cuántas letras, cuánto cuesta la pregunta        | `src/features/ai-search/rules.ts`                                                 |
| La espera, detener la búsqueda vieja, las respuestas ya sabidas | `src/features/ai-search/use-ai-search.ts`                                         |
| Las filas del buscador                                          | `src/features/ai-search/components/ai-search.tsx`                                 |
| La llamada al backend (`GET /ai/search`) y su ruta              | `src/features/ai-search/dal/search.ts`, `src/app/(shell)/ai/search/route.ts`      |
| El buscador, y cómo cualquier función le agrega filas           | `src/components/ui/command-palette.tsx`, `src/components/shell/palette-search.ts` |
| La pregunta que llega escrita al chat                           | `src/features/ai/offered-question.ts`                                             |
| Las pruebas en el navegador                                     | `e2e/ai-search.spec.ts`, con `e2e/mock-backend/ai-search.ts`                      |

Para agregar tus propios resultados a Ctrl+K (los clientes de tu app, por ejemplo) envuelve el shell con `PaletteSearchProvider` y
dale `onQuery` (qué hacer con lo que se escribe) y `found` (las filas), como hace `<AiSearch>` en `src/app/(shell)/layout.tsx`.
