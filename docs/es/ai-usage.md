# El uso y el costo de la IA

Tres pantallas con las mismas tarjetas y gráficas: lo que usé **yo**, lo que usó **mi empresa** y, para la plataforma, lo que la IA
**trajo, costó y dejó**. Necesitan el módulo `ai` del backend; sin el módulo `credits` cuentan tokens en vez de créditos.

| Pantalla         | Quién la ve                                                                 | Dónde                                                         |
| ---------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Mi uso de IA** | todos los que pueden usar la IA, solo lo suyo                               | Cuenta, pestaña **Uso de IA**                                 |
| **Uso de IA**    | quien tiene `ai.usage_organization` (el dueño; en un proyecto con empresas) | Área de la empresa, **IA**, pestaña **Uso**                   |
| **Uso y margen** | el super admin                                                              | Plataforma, **IA de la plataforma**, pestaña **Uso y margen** |

> **¿Es estándar?** Sí. OpenAI, Anthropic y Cursor tienen una página de uso por día, persona y modelo; el margen de cada modelo es
> lo que mira un SaaS que revende IA (Stripe lo llama costo y margen del cobro por uso).

## Qué muestran las pantallas

| Parte                 | Qué dice                                                                                                                                   | Ejemplo                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| **Créditos usados**   | Lo que la IA tomó de los créditos, y el tope del mes cuando lo hay. Solo en **Este mes**: los topes son de un mes.                         | «1240, del límite de 2000 este mes» |
| **Tokens**            | Los pedacitos de palabras que la IA leyó y escribió.                                                                                       | 186 000                             |
| **Usos**              | Cuántas veces trabajó la IA, y cuántas no terminaron.                                                                                      | «26, 1 no terminó»                  |
| **Respuestas útiles** | De las respuestas que alguien calificó, las que tienen el pulgar arriba. «Nadie calificó una respuesta todavía» en vez de un 0 %.          | «88 %, 8 calificaciones»            |
| **Día por día**       | Una línea con todos los días del período, también los que no tienen uso.                                                                   |                                     |
| **Para qué se usó**   | Las partes de la app que una persona conoce: chat, agentes, tareas, fuentes, reportes, búsqueda, completar con IA.                         | Chat 520, Agentes 410               |
| **Con cuál IA**       | Los niveles, estándar y avanzada. Con `AI.USAGE.CUSTOMERS_SEE` = `models`, los modelos.                                                    |                                     |
| **Quién la usó**      | Solo en la empresa. Un nombre abre la misma pantalla de esa persona. «Por sí sola» es lo que no pidió nadie (una reindexación programada). |                                     |

El período es este mes, el mes pasado, los últimos 30 o 90 días, o dos días que eliges (un año como máximo). Vive en la dirección,
así que un enlace abre los mismos números. **Exportar CSV** descarga lo que está en pantalla, con el mismo permiso.

Una gráfica se puede cambiar (barras, línea, tabla) y leer como tabla, igual que en [Reportes](reports.md).

## La plataforma: ¿la IA se paga sola?

| Tarjeta                 | Cómo se calcula                                                                                                      | Ejemplo                            |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| **Cobrado en créditos** | Los créditos gastados × el precio del crédito **más barato** que vendes. Es el peor caso: lo que entró es eso o más. | 1830 créditos × US$0,01 = US$18,30 |
| **Costo real**          | Lo que te cobran las empresas de IA. Un modelo en tu propio servidor cuesta 0 aquí (su servidor es otra cuenta).     | US$6,10                            |
| **Margen**              | Lo que queda de cada dólar cobrado: (18,30 − 6,10) ÷ 18,30.                                                          | 67 %                               |

Debajo, **por empresa** (o por persona, en un proyecto sin empresas) y **por modelo**. Un modelo por debajo de `AI.MARGIN.MIN_PERCENT`
(30) se **detiene** solo hasta que alguien ajuste cuántos créditos gasta: el botón **Ajustar sus créditos** lleva ahí. "Revisa su
precio" quiere decir que su precio tiene más de `AI.MARGIN.PRICE_REVIEW_DAYS` (90) días.

Si todavía no se vende ningún crédito no hay un precio con qué comparar: el margen lo dice en vez de mostrar un número.

**La propia app** es el uso de la plataforma: los exámenes de los modelos y las tareas del sistema. Nadie lo paga, así que en vez
de sus créditos la tabla muestra **≈ 120**, lo que costaría en créditos con las tarifas de hoy, con una (i) que lo explica.

## ¿Cuál elijo? (lo que ven tus clientes)

| Quieres                                           | Configura en el backend                                              |
| ------------------------------------------------- | -------------------------------------------------------------------- |
| Que vean niveles, nunca los modelos (recomendado) | `AI.USAGE.CUSTOMERS_SEE` = `tiers`                                   |
| Que vean los modelos (y también los elijan)       | `AI.USAGE.CUSTOMERS_SEE` = `models`, con `AI.CHAT.PICKER` = `models` |
| Que un gerente también vea el uso de la empresa   | dale a su rol el permiso `ai.usage_organization`                     |

El costo real en dólares es solo para la plataforma, elijas lo que elijas.

## Dónde mirar en el código

- `src/features/ai-usage/rules.ts`: los períodos, las partes de la app (`areaOf`), el margen (`marginOf`). Puro, con pruebas.
- `src/features/ai-usage/load.ts` y `dal/usage.ts`: `GET /ai/usage/summary`, `/ai/feedback/summary` y `/ai/margins`.
- `pages.tsx` (empresa y lo mío), `platform-page.tsx`, `csv-handler.ts` (los archivos).
- Un propósito tuyo (`createAI().chat(..., { purpose: "product_description" })`) se cuenta en **Otros**: agrégalo a `areaOf` para darle un nombre.

Pruebas: `rules.test.ts` y `e2e/ai-usage.spec.ts`.
