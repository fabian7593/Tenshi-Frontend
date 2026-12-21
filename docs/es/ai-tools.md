# Herramientas de IA: `/platform/ai-tools`

La dirección contraria de [Conecta tu IA](connect-your-ai.md): aquí los **agentes de tu aplicación** usan las herramientas
de **otros sistemas**, a través de sus servidores MCP. Por ejemplo, el servidor de los documentos de la empresa: los agentes
pueden buscar en ellos, y deben pedirle a una persona antes de escribir una página.

Solo lo ve el **super admin** (permiso `mcp.manage`), en Plataforma → Integraciones, y solo con el módulo **mcp** encendido.
Los servidores son de toda la plataforma, no de una empresa. El lado del backend: `docs/es/modules/mcp.md` del backend
(parte B).

> **¿Así lo hacen los demás?** Sí. Los admins de ChatGPT Enterprise, Claude for Work y Microsoft Copilot eligen qué
> conectores pueden usar los asistentes de la organización. La diferencia aquí: se elige por herramienta, y una herramienta
> que cambia algo afuera puede pedir a una persona antes de cada llamada.

## Un ejemplo pequeño

El super admin quiere que los agentes busquen en los documentos de la empresa.

1. **Herramientas de IA** → **Conectar un sistema**.
2. **Nombre**: «Nuestros docs» (se guarda como `nuestros_docs`). **Dirección**: la que da la documentación de ese sistema,
   por ejemplo `https://docs.example.com/mcp`. **Para qué sirve**: «Los documentos de la empresa».
3. **Llave**: la que dio el sistema. Vacía si no pide ninguna.
4. **Agregar y revisar sus herramientas**. La aplicación le pregunta al servidor qué ofrece, y se abre la elección.
5. **search** encendida, con **Pedir primero a una persona** apagado (solo lee). **create_page** encendida, con **Pedir
   primero a una persona** encendido (cambia algo afuera). **Guardar**.
6. La tarjeta dice «2 herramientas llegan a los agentes de 2 ofrecidas». Un agente que busca lo hace solo; uno que escribe
   una página se detiene y espera a una persona.

## La pantalla

Sin sistemas, la página dice para qué sirve, con un ejemplo, y un botón: **Conectar un sistema**. Cada servidor es una
tarjeta con su nombre, **Encendido** o **Apagado**, para qué sirve, cuántas herramientas llegan a los agentes y cuándo se
revisó por última vez.

| Campo                                                  | La (i) dice                                                                                                                                                     |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nombre**                                             | Un nombre corto. Los agentes ven sus herramientas con él adelante (`nuestros_docs__search`), y no se puede cambiar después                                      |
| **Dirección**                                          | La da ese sistema: en su documentación se llama «servidor MCP» o «dirección MCP»                                                                                |
| **Para qué sirve**                                     | Unas palabras sobre lo que hace el servidor. Los agentes las leen para saber cuándo usarlo                                                                      |
| **Llave**                                              | Se guarda cifrada y nunca se vuelve a mostrar. Al cambiar un sistema, vacía quiere decir «conservar la que hay»; **Quitar la llave guardada** la borra          |
| **Cómo se envía la llave** (en **Opciones avanzadas**) | **De la forma habitual** (`Authorization: Bearer`) para casi todos los sistemas; **Con un nombre propio** cuando su documentación da el nombre de un encabezado |

- **Elegir herramientas** lista cada herramienta que ofreció el servidor. Una nueva empieza con **Pedir primero a una
  persona** encendido: el comienzo seguro. Una herramienta cuya descripción intenta darle órdenes a la IA está
  **Bloqueada** y no se puede elegir; su razón está en **Detalles técnicos**. Una herramienta elegida antes que el servidor
  ya no ofrece dice **Ya no se ofrece**.
- **Revisar de nuevo** le pregunta otra vez al servidor sus herramientas. Solo las herramientas elegidas que vio la última
  revisión llegan a los agentes: si el servidor cambia una herramienta, nada cambia para los agentes hasta una nueva revisión.
- **El interruptor** de cada tarjeta apaga el servidor para los agentes sin perder nada.
- **Quitar** pregunta antes: los agentes dejan de usar sus herramientas al instante y se borra su llave.
- **Detalles técnicos**, plegado: la dirección, cómo ven los agentes una herramienta, dónde va la llave y cuánto espera una
  respuesta.
- Un servidor que no responde se dice con palabras («El servidor no respondió. Revisa su dirección y su llave»). Se guarda,
  y **Revisar de nuevo** lo intenta después.

## Para quien desarrolla

- **Rutas:** `GET/POST /mcp/servers`, `PUT/DELETE /mcp/servers/:id`, `POST /mcp/servers/:id/sync`. Un servidor se puede
  agregar sin herramientas; cada respuesta trae `offered`, las herramientas de la última revisión con `allowed` y `refused`.
- **Quién puede usar las herramientas en una ejecución:** el permiso `mcp.use_tools` (admin por defecto), mira el doc del
  backend.
- **Código:** `src/features/mcp` (`components/ai-tools.tsx`, `rules.ts`). **Pruebas:** `e2e/mcp.spec.ts` con
  `POST /__mcp { "on": true }` (`serverDown: true` hace fallar las revisiones).
