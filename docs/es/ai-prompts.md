# Los prompts de la IA y la búsqueda por significado

Un **prompt** es lo que se le pide a la IA: "responde en dos frases", "usa solo los archivos", "di cuando no sepas". Cada parte de la
IA tiene el suyo. Desde aquí los cambias **sin tocar el código**, en versiones: escribes, la pruebas con unas pocas personas, miras los
números, y la publicas o vuelves atrás.

La segunda pantalla es la **búsqueda por significado**, lo que permite que la IA encuentre la parte correcta de un archivo aunque la pregunta use otras palabras.

| Pantalla                     | Para qué sirve                                                                        | Dónde                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| **Prompts de la IA**         | la lista: qué versión responde, cuál está a prueba, qué cambió                        | Plataforma, **IA de la plataforma**, pestaña **Prompts**  |
| **Un prompt**                | sus versiones, qué cambia en cada una, cómo les va, publicar, volver                  | el nombre del prompt en esa lista                         |
| **Búsqueda por significado** | el modelo que prepara los textos, cuántos pedazos están listos, reconstruir el índice | Plataforma, **IA de la plataforma**, pestaña **Búsqueda** |

Son solo para el super admin: un prompt es de toda la app, nunca de una empresa. Cada pantalla existe solo donde su módulo
(`prompts` y `embeddings` del backend) está encendido.

> **¿Así lo hacen los demás?** Sí. Las versiones numeradas, la comparación línea por línea y los números de cada versión son como en
> Langfuse. Dar una versión a un porcentaje de las personas, pararla y volver atrás en un paso, con una pregunta que dice a quién
> afecta, son como en LaunchDarkly. La prueba con dos versiones a la vez se llama **prueba A/B** en todas partes.

## Un ejemplo pequeño

Lucía Mora maneja la plataforma. Sus clientes dicen que las respuestas del chat son muy largas.

1. **Prompts** → **Chat básico**. Arriba dice: "v4 responde a todos."
2. **Versión nueva desde v4**. Cambia "cinco líneas" por "dos líneas" y escribe qué cambió: "Respuestas más cortas". **Guardar el
   borrador**: es la v5, y todavía nadie la recibe.
3. En **Cambios** ve la línea que se fue (−) y la que llegó (+). En **Vista previa** llena una pregunta y ve el texto que recibiría
   la IA.
4. **Probarla** → 20 %. De cada 100 personas, 20 reciben la v5. El resto sigue con la v4.
5. Una semana después, la v5 tiene 91 % de respuestas útiles y gasta 2 créditos por respuesta; la v4 tiene 82 % y gasta 3. Presiona
   **Publicar v5 para todos**.
6. Si alguien se queja, **Volver a v4** y queda como antes.

## Qué es cada versión

| Estado              | Qué significa                                             | ¿Puede cambiar?                               |
| ------------------- | --------------------------------------------------------- | --------------------------------------------- |
| **Borrador**        | Se está escribiendo. Nadie la recibe                      | Sí, las veces que quieras                     |
| **A prueba**        | Una parte de las personas la recibe                       | No: los resultados deben ser de un solo texto |
| **Activa**          | Responde a todos, o a todos los que no están en la prueba | No: escribe una versión nueva desde ella      |
| **En el historial** | Se publicó antes. Puedes publicarla de nuevo              | No                                            |

En el historial, cada versión dice quién la publicó y cuándo ("La publicó Sofía Núñez, 12 dic"), y un borrador dice quién lo escribió.
Las que vinieron con la app no tienen nombre.

## ¿Cuál elijo?

| Quieres                                  | Usa                           | Quién lo nota                                                |
| ---------------------------------------- | ----------------------------- | ------------------------------------------------------------ |
| Ver cómo queda un texto, sin riesgo      | **Vista previa**              | Nadie. No le pregunta a ningún modelo y no gasta nada        |
| Saber si una versión es mejor            | **Probarla**, con 10 % o 20 % | Solo esa parte. Cada persona recibe siempre la misma versión |
| Corregir un error que todos están viendo | **Publicar para todos**       | Todos, en ese momento                                        |
| Deshacer lo que acabas de publicar       | **Volver a** la de antes      | Todos, en ese momento. La otra se queda en el historial      |
| Terminar una prueba que no salió bien    | **Parar la prueba**           | Solo las personas que la tenían: vuelven a la activa         |

Si dudas, prueba primero. Las últimas tres siempre preguntan, y la pregunta dice a quién afecta.

## Cómo leer los resultados

Son de los últimos 30 días, de la versión que responde y de la que está a prueba. Debajo de cada versión dice qué parte de las
personas tiene y cuántas respuestas dio.

| Columna                    | Qué dice                                                                                         | Ejemplo           |
| -------------------------- | ------------------------------------------------------------------------------------------------ | ----------------- |
| **Útil**                   | De las personas que votaron con los pulgares del chat, cuántas dijeron que la respuesta fue útil | 82 % de 140 votos |
| **Créditos por respuesta** | Lo que gasta una respuesta en promedio. Solo donde la app tiene créditos                         | 3                 |
| **Tiempo**                 | Lo que tarda una respuesta en promedio, sin contar las que fallaron. "—" cuando todavía no hay   | 1 segundo         |

Con menos de 30 votos en una versión, la pantalla dice que todavía es pronto: con pocos votos la diferencia puede ser suerte.

## Lo que escribes

- **Lo que va entre dos llaves lo llena la app.** En "La pregunta: {{question}}", cada vez la app pone ahí la pregunta de la
  persona. La pantalla dice cuáles encontró.
- **Si agregas uno nuevo, el desarrollador debe conectarlo primero.** Sin eso la IA deja de responder, así que la pantalla te avisa
  antes de que la pruebes o la publiques.
- **Creatividad** va de 0 a 2. Con 0 responde casi igual cada vez (para sacar una fecha de un texto); con más, varía
  (para escribir un anuncio). Vacía usa la normal.
- **Nada de lo que escribes se pierde.** Se queda en la pestaña del navegador hasta que lo guardes: si falla al guardar, si recargas o
  si cierras el editor, ahí está cuando vuelves.
- Si otra persona cambió qué versión responde mientras decidías, no se hace nada y la pantalla te lo dice.

## La búsqueda por significado

Cuando alguien agrega un archivo, la app lo corta en **pedazos** de unos párrafos, y un modelo pequeño anota qué significa cada uno. Así
"¿cuántos días libres tengo?" encuentra el párrafo que dice "vacaciones anuales".

| Tarjeta                                    | Qué dice                                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| **Modelo que prepara los textos**          | Su nombre, y si corre en tu servidor, gratis, o es de un proveedor que cobra y recibe los textos |
| **Pedazos listos** (de toda la plataforma) | Cuántos se encuentran por su significado                                                         |
| **Pendientes**                             | Cuántos esperan su turno. Mientras tanto se encuentran por sus palabras exactas                  |

Los archivos nuevos entran solos. **Reconstruir el índice** solo cuando el desarrollador cambie el modelo, o cuando la IA no encuentre
algo que sí está en un archivo. Recorre todos los pedazos y prepara los que falten; no borra ningún archivo, y todos pueden seguir
buscando. Sigue en segundo plano aunque cierres la página, y la barra dice cuánto lleva y más o menos cuántos minutos faltan.

## Para quien desarrolla

- Un prompt de tu proyecto: créalo aquí o deja su archivo en `src/prompts/` del backend, y pídelo por su identificador
  ("support.reply"). En la lista se lee como "Support reply" con la descripción que escribiste. Los que vienen con Tenshi tienen
  su nombre en cada idioma (`known` en `messages/*.json`, con la lista en `rules.ts`).
- Los permisos: `ai_prompt.get_all` y `ai_prompt.get_by_id` para leer, `ai_prompt.create` y `ai_prompt.update` para escribir,
  `prompts.publish` para decidir cuál responde; `embeddings.read` y `embeddings.reindex` para la búsqueda. El servidor los revisa
  otra vez en cada acción.
- La función es `src/features/ai-prompts/`: las reglas puras (`rules.ts`, `text-rules.ts`, `diff.ts`, `results-rules.ts`,
  `search-rules.ts`), las llamadas (`dal/`), las acciones (`actions/`) y las pantallas (`components/`).
- Una versión nueva conserva el modelo y la forma de la respuesta de la versión de la que sale: eso se cambia en el código.
- En las pruebas, `/__prompts` con `{ "on": true }` enciende los dos módulos en el backend simulado (`e2e/mock-backend/ai-prompts.ts`).
- Cómo funciona el registro por dentro: `docs/es/modules/prompts-and-evals.md` del backend. El índice: `docs/es/modules/embeddings-and-rag.md`.
- Lo que gasta la IA y lo que deja: [El uso y el costo de la IA](ai-usage.md).
