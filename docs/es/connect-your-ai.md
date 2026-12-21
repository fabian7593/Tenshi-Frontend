# Conecta tu IA: `/account/connect-ai`

**MCP (Model Context Protocol)** es el idioma común que usan los asistentes de IA como Claude, ChatGPT y Cursor para
trabajar con otras aplicaciones: con él, el propio asistente de una persona puede leer y hacer cosas en tu SaaS por ella.

«¿Qué queda pendiente esta semana?» preguntado en Claude, respondido desde tu aplicación. «Crea una tarea para mañana»
escrito en Cursor, hecho en tu aplicación. Cada persona crea una **llave** para su asistente, la copia una vez, la pega, y
puede revocarla cuando quiera.

Las pantallas existen solo donde el módulo **mcp** del backend está encendido (viene apagado). El lado del backend, con
cada ruta y regla: `docs/es/modules/mcp.md` del backend.

> **¿Así lo hacen los demás?** Sí. GitHub, Notion y Linear le dan a cada persona "tokens de acceso personal" para sus
> herramientas, y Slack deja que el admin de un espacio de trabajo bloquee aplicaciones de afuera. La diferencia aquí: la
> llave de una persona nunca hace más de lo que esa persona puede, y solo en la empresa donde se creó.

## Quién es quién

| Rol                                                      | Dónde                                               | Qué hace                                                                                                                 |
| -------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Cualquier persona** (miembro, admin, dueño, o cliente) | Cuenta → **Conecta tu IA**                          | Crea una llave, la copia una vez, la pega en su asistente, ve dónde se usó, la revoca                                    |
| **Dueño o admin de una empresa** (SaaS B2B)              | Empresa → **Conecta tu IA** (en sus Integraciones)  | Decide si la gente de esa empresa puede conectar su propia IA                                                            |
| **Super admin** (quien opera el SaaS)                    | Plataforma → Integraciones → **Herramientas de IA** | La dirección contraria: qué herramientas de afuera pueden usar los agentes de la app ([Herramientas de IA](ai-tools.md)) |

Esto es "el cliente de tu cliente": le vendes el SaaS a una empresa, la empresa deja que su gente lo use, y cada persona
trae su propio asistente. Nadie recibe más que su rol.

### Quién decide, desde arriba

1. **Quien instala el SaaS** enciende el módulo: `MODULES.mcp: true` en `tenshi-config.json`. Apagado, aquí no aparece nada.
2. **El super admin** pone los límites para todos: cuántos días puede vivir una llave (`MCP.SERVER.TOKEN_DAYS`, 90) y
   cuántas llaves puede tener una persona (`MCP.SERVER.MAX_TOKENS_PER_USER`, 10). También dice qué roles tienen `mcp.connect`.
3. **El dueño o un admin de una empresa** lo enciende o lo apaga para toda la empresa (`mcp.organization`).
4. **Cada persona** crea y revoca sus propias llaves.

**¿B2B o B2C?** En un SaaS con empresas (B2B, por ejemplo un CRM que se vende a agencias), una llave pertenece a la
empresa en la que la persona trabaja cuando la crea, y la empresa tiene su interruptor. En un SaaS sin empresas (B2C, por
ejemplo una aplicación de presupuesto personal), las llaves son solo de la persona y no hay interruptor.

## Un ejemplo pequeño

Una persona de ventas de una empresa quiere que Claude le diga a qué clientes llamó esta semana.

1. Cuenta → **Conecta tu IA** → **Conectar una IA**.
2. **Nombre**: «Claude en mi portátil». **Deja de funcionar el**: viene con un mes desde hoy; una fecha más corta es más
   segura.
3. **Crear la llave**. La ventana muestra **Tu llave** con **Copiar**, y debajo una pestaña para cada asistente.
4. En la pestaña **Claude Desktop**, **Copiar el bloque**, y seguir los tres pasos de la pestaña.
5. **Ya la copié, listo**. La lista muestra la llave como **Funciona**, «Termina el …» y «Todavía sin usar».
6. En Claude: «¿A qué clientes llamé esta semana?». Claude le pregunta a la aplicación, y la lista ahora dice «Usada por
   última vez hace 1 minuto en Claude».

## La pantalla

Sin llaves, la página dice para qué sirve, con un ejemplo, y un botón: **Conectar una IA**.

| Campo                    | La (i) dice                                                                        |
| ------------------------ | ---------------------------------------------------------------------------------- |
| **Nombre**               | Solo para ti, para saber dónde se usa esta llave. Ejemplo: «Claude en mi portátil» |
| **Deja de funcionar el** | Después de este día la llave se detiene sola. Como máximo 90 días desde hoy        |

- **La llave se muestra una sola vez.** La ventana solo se cierra con **Ya la copié, listo**, así un clic afuera no la
  pierde. La aplicación guarda solo una huella de ella: nadie puede mostrarla de nuevo, ni siquiera el super admin. ¿La
  perdiste? Revócala y crea otra.
- **La lista** muestra de cada llave: su nombre, **Funciona**, **Terminó** o **Revocada**, el día en que termina, y dónde
  se usó por última vez (el asistente que se conectó: Claude, Cursor, ChatGPT…). La llave misma nunca vuelve a aparecer.
- **«3 de 10 llaves en uso»** cuenta las llaves que funcionan, en todas las empresas de la persona. En el límite, el botón
  se apaga y la página dice que primero revoques una.
- **Detalles técnicos**, plegado al final: la dirección de la aplicación para los asistentes, con **Copiar**.

## Paso a paso para cada asistente

La ventana da cada bloque con la llave y la dirección ya adentro: copiar, pegar, guardar.

| Asistente          | Pasos                                                                                                                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Claude Desktop** | Configuración → Desarrollador → **Editar configuración**. Pega el bloque (si el archivo ya tiene `mcpServers`, agrega solo la parte de adentro). Guarda y abre Claude de nuevo. Inicia un pequeño ayudante (`mcp-remote`), así que la computadora necesita Node.js |
| **Cursor**         | Configuración → MCP → **Agregar un servidor MCP global**. Pega el bloque en el archivo que se abre y guarda. Un punto verde quiere decir conectado                                                                                                                 |
| **ChatGPT**        | La aplicación de ChatGPT solo se conecta a aplicaciones que ofrecen un inicio de sesión con OAuth, que todavía no se ofrece: la pestaña lo dice y sugiere Claude Desktop o Cursor. Quien desarrolla con la API de OpenAI recibe un bloque para su herramienta MCP  |

El bloque de Claude Desktop se ve así (`acme` es el nombre corto de la aplicación, sacado de su dirección):

```json
{
  "mcpServers": {
    "acme": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://api.acme.com/mcp",
        "--header",
        "Authorization:${AUTH_HEADER}"
      ],
      "env": { "AUTH_HEADER": "Bearer tmcp_…" }
    }
  }
}
```

## Qué puede y qué no puede hacer la IA

- **Puede** hacer lo que la persona puede hacer, con las herramientas que ofrecen los módulos de la aplicación (preguntarle
  a la IA de la aplicación, leer las conversaciones de esa persona, buscar en los documentos que puede ver, correr un
  reporte…). Cada llamada se revisa de nuevo, como si la persona lo hiciera en la pantalla.
- **No puede** hacer más que la persona: el asistente de un miembro nunca ve la auditoría ni la facturación, porque el
  miembro no las ve. Nunca ve la contraseña. Nunca trabaja en otra empresa: una llave creada en la empresa A no lee ni
  cambia nada de la empresa B (el backend tiene una prueba para eso).
- **Todo queda registrado** en la auditoría: qué herramienta, cuándo y con qué llave (nunca los valores enviados).

## Cómo se detiene una llave

| Qué pasa                                              | Cuándo se detiene | ¿Vuelve?                        |
| ----------------------------------------------------- | ----------------- | ------------------------------- |
| La persona pulsa **Revocar** (pregunta antes)         | Al instante       | No: crea otra                   |
| Pasa su fecha de fin                                  | En ese momento    | No: crea otra                   |
| La empresa apaga **Conecta tu IA**                    | Al instante       | Sí, cuando se vuelve a encender |
| La persona sale de la empresa, o pierde `mcp.connect` | Al instante       | Solo si le vuelven a dar acceso |
| La persona cierra sesión en todos sus dispositivos    | Al instante       | No: crea otra                   |

## El interruptor de una empresa

Empresa → **Conecta tu IA** (solo el dueño y los admins lo ven, en las Integraciones de la empresa):

- **Dejar que la gente conecte su propia IA** (encendido por defecto). La (i) dice: «Apagado: nadie de la empresa puede
  crear llaves nuevas, y las llaves ya creadas se detienen al instante. Al encenderlo de nuevo, vuelven a funcionar.»
- Apagarlo pregunta antes: «¿Detener toda la IA de la empresa?». Encenderlo no pregunta.
- Apagado, cada persona ve en su página «_La empresa_ apagó esto: tus llaves de ahí no funcionan ahora», y el botón para crear
  una llave desaparece. Su asistente recibe la misma frase.

## Para quien desarrolla

- **La dirección** que usan los bloques sale de `MCP.SERVER.PUBLIC_URL` del backend (por ejemplo
  `https://api.example.com/mcp`). Vacía, la web usa su propio `TENSHI_API_URL` + `/mcp`, que sirve en desarrollo pero en
  producción puede ser una dirección interna: ponla ahí.
- **Rutas:** `GET /mcp/connect`, `GET/POST /mcp/tokens` (`expires_at`), `DELETE /mcp/tokens/:id`, `GET/PUT /mcp/organization`.
- **Código:** `src/features/mcp` (reglas en `rules.ts`, las llamadas en `dal/mcp.ts`). Las páginas de la cuenta y de la
  empresa son pestañas (`parent: "account.home"` y `"org.home"`).
- **Pruebas:** `src/features/mcp/rules.test.ts`; `e2e/mcp.spec.ts` con el control del mock `POST /__mcp { "on": true }`
  (`used` y `client` dicen que una llave se usó).
