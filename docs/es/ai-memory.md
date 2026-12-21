# Lo que la IA recuerda (memoria entre conversaciones)

La IA puede recordar algunos datos cortos de una persona de una conversación a otra: «prefiere respuestas cortas», «trabaja
en ventas», «escribe en español». La persona ve todo, puede cambiar o borrar cualquier cosa, y nadie más lo ve nunca.
Necesita el módulo `ai` del backend y `AI.MEMORY.MODE` distinto de `off`.

> **¿Es estándar?** Sí. ChatGPT tiene una memoria que la persona puede ver y borrar, y un chat temporal que no usa ninguna;
> Claude y Gemini tienen la misma idea. Tenshi lo deja sencillo: una lista corta por persona, con un interruptor.

## Funciona con cualquier modelo

La memoria es **texto que Tenshi guarda en su propia tabla** y agrega a las instrucciones de cada pregunta. El modelo no
guarda nada: Groq (o cualquier proveedor compatible con OpenAI), Ollama, Anthropic o Gemini leen las mismas pocas líneas.
Cambiar de modelo o de proveedor no pierde ni cambia la memoria.

## Dónde se ve

| Pantalla                               | Quién la ve                                                                             | Qué hace ahí                                                                                                           |
| -------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Cuenta › Lo que la IA recuerda**     | todos los que tienen `ai.memory` (miembros y dueños), solo lo suyo                      | encenderla o apagarla para sí, ver la lista, **Agregar**, **Cambiar**, **Borrar**, **Borrar todo** (pregunta antes)    |
| **Chat**, al lado de una pregunta      | la misma persona, mientras la memoria está encendida para ella                          | **Recordar esto**: una ventana con el texto de la pregunta, que se acorta al dato que vale la pena guardar             |
| **Chat**, debajo de una respuesta      | la misma persona                                                                        | «Recordado: …» con **Deshacer**; o por qué no se guardó («Parece un dato privado», «La memoria está llena»…)           |
| **Chat**, sobre la caja de la pregunta | la misma persona                                                                        | **No usar la memoria en este chat**: un chat privado, que no lee ni guarda nada (también antes de su primera pregunta) |
| **Empresa › IA**                       | quien decide qué puede usar la IA (`ai.knowledge`: el dueño, y los roles que lo tengan) | **Dejar que las personas usen la memoria**: un interruptor para toda la empresa                                        |

La pestaña de la cuenta abre en `/account/memory`. Cuando la memoria está apagada para la plataforma, nada de esto se ve (el
backend responde 404 y las páginas lo respetan).

## ¿Cuál elijo? (`AI.MEMORY.MODE`, en el backend)

| Modo                     | Qué guarda                                                                                                                      | Cuesta                           | Elígelo cuando                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------- |
| `off`                    | nada; ninguna pantalla se ve                                                                                                    | nada                             | el producto no tiene chat, o no quieres ninguna memoria              |
| `explicit` (por defecto) | solo lo que la persona pide: «Recuerda que prefiero respuestas cortas» (en 5 idiomas, sin llamar al modelo) o **Recordar esto** | nada                             | casi siempre: la persona tiene el control y nada la sorprende        |
| `automatic`              | además, después de una respuesta, hasta tres datos cortos que la IA notó; el chat dice cada uno con **Deshacer**                | una llamada pequeña, en créditos | un producto donde la gente chatea a diario y quiere que «ya lo sepa» |

Por ejemplo: un SaaS de soporte para tiendas pequeñas elige `explicit`; un asistente de escritura de uso diario puede elegir
`automatic`.

## Qué responde el chat

Un mensaje que solo pide recordar lo contesta el código, en el idioma del mensaje, sin el modelo y sin créditos:

- «Recuerda que compro pan los lunes» → «Listo, lo recordaré: compro pan los lunes.», con **Deshacer** debajo.
- Con una pregunta en el mismo mensaje, el dato se guarda y solo se contesta la pregunta, con «Recordado: …» debajo de la respuesta.
- Con la memoria de la persona apagada, el chat lo dice y trae ahí mismo el botón **Encender la memoria y recordarlo**. Cuando la apagó
  la empresa, el chat dice eso y no ofrece el botón: la persona no puede cambiarlo.

## Lo que nunca guarda

- Contraseñas, claves, números de tarjeta, de cuenta o de identidad, correos y teléfonos.
- Salud, religión, política y vida sexual.
- Un tema prohibido, una palabra bloqueada o un competidor de las reglas de la empresa.

El backend los rechaza (en la lista, en **Recordar esto** y en el chat) y la pantalla dice por qué. Un recuerdo nunca cambia
las reglas, las instrucciones de la empresa ni lo que dicen las fuentes: solo ayuda a cómo responder.

## Qué ve cada rol

| Rol                                         | Qué hace con la memoria                                                                          |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Super admin** (quien opera la plataforma) | decide si existe y cómo (`AI.MEMORY.MODE`); nunca ve la memoria de nadie                         |
| **Dueño** de una empresa                    | su propia memoria; la enciende o la apaga para toda la empresa; nunca ve la memoria de su equipo |
| **Admin** o **miembro** de una empresa      | su propia memoria; el interruptor de la empresa solo si su rol tiene `ai.knowledge`              |
| **Cliente** (el cliente de tu cliente)      | su propia memoria, igual; nadie de la empresa a la que le compra la ve                           |

Por ejemplo, en un SaaS B2B como un CRM: la dueña de una panadería enciende la memoria para la panadería; cada vendedor
guarda «Llevo las cuentas mayoristas»; la dueña nunca lo lee. Una app B2C como un ayudante de estudio no tiene empresas: cada
estudiante tiene una memoria.

Una persona que trabaja en dos empresas tiene **dos memorias separadas**: lo que guarda en una nunca llega a la otra. Sin
empresas (una sola organización), la memoria es de la cuenta.

### Los tres interruptores

1. **La plataforma** (`AI.MEMORY.MODE`): apagada, explícita o automática para todos. La decide el super admin.
2. **La empresa** (Empresa › IA): encendida por defecto. Apagada, la IA no lee ni guarda nada de nadie en la empresa; lo que
   cada persona guardó sigue siendo suyo hasta que lo borre.
3. **La persona** (Cuenta › Lo que la IA recuerda): **apagada por defecto**. La memoria de nadie empieza sin que la encienda.

Y uno más para un solo chat: **No usar la memoria en este chat**.

## Límites

`AI.MEMORY.MAX_ITEMS` (50 por persona y empresa), `MAX_CHARS_PER_ITEM` (300) y `MAX_CHARS_IN_PROMPT` (2.000 con cada
pregunta: primero los más usados, o los más relacionados cuando el módulo `embeddings` está encendido). La pantalla cuenta
«3 de 50» y rechaza un texto más largo que el límite antes de enviarlo.

## Dónde mirar en el código

- `src/features/ai-memory/memory-rules.ts`: las vistas, la `memory` de una respuesta del chat, el borrador de **Recordar
  esto**. Puro, con pruebas.
- `dal/memory.ts` y `actions.ts`: `/ai/memory` y sus rutas (`switch`, `company`, `chats/:id`, `answers/:id`, `:id`).
- `components/memory-manager.tsx` (la pestaña), `chat-memory.tsx` (el chat privado), `remember-this.tsx`,
  `remembered-line.tsx` (la línea debajo de una respuesta; en el modo automático pregunta `answers/:id` hasta que termina),
  `company-memory-card.tsx`.
- `pages.tsx`: la página, y lo que leen el chat y la página de la IA de la empresa.

Pruebas: `memory-rules.test.ts`, `components/*.test.tsx` y `e2e/ai-memory.spec.ts` (con el mock
`e2e/mock-backend/ai-memory.ts`, que se enciende con `POST /__memory`).
