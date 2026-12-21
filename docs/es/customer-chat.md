# El chat para el cliente de tu cliente, `/org/customer-chat`

Tu SaaS tiene clientes: empresas. Esas empresas tienen sus propios clientes: las personas que visitan su sitio web. Este chat es
para ellas. Una empresa lo enciende, pega una línea en su sitio y aparece un botón en la esquina. Un visitante, sin cuenta,
pregunta «¿tienen platos sin gluten?» y la IA responde **solo con los archivos de esa empresa**. La empresa paga con sus
[créditos](credits.md).

La página existe solo donde el módulo **customer_chat** está encendido, y solo la ve un rol con el permiso `ai.customer_chat` (lo
tienen el dueño y los administradores de la empresa). Cómo responde el backend, cómo guarda las conversaciones y cómo cuenta el mes
está en `docs/es/modules/customer-chat.md` del backend.

> **¿Así lo hacen los demás?** Sí. Intercom Fin, el agente de IA de Zendesk y Lyro de Tidio funcionan así: una línea en el sitio,
> respuestas con los archivos del negocio y una forma de dejar el correo cuando la IA no sabe. La diferencia aquí: viene dentro de
> tu SaaS, así que cada empresa tuya tiene el suyo, y tú decides en qué planes.

## Quién es quién

| Quién                              | En un SaaS para restaurantes               | Qué puede hacer aquí                                                                                        | Qué debería hacer                                                                  |
| ---------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Tú, el super admin**             | Quien les vende el SaaS a los restaurantes | Encender el módulo, decidir qué planes lo incluyen y cuántas conversaciones al mes tiene cada plan          | Ponerlo en los planes que lo pagan, con un número al mes que los créditos aguanten |
| **El dueño de la empresa**         | El dueño del restaurante, que paga el plan | Todo en esta página: encenderlo, el primer mensaje, el color, los archivos, los sitios, el límite, la línea | Subir primero el menú y el horario, y después encenderlo                           |
| **Un administrador de la empresa** | El gerente                                 | Lo mismo que el dueño (el rol tiene `ai.customer_chat`)                                                     | Leer las conversaciones y contestar los correos                                    |
| **El resto del equipo**            | Un mesero                                  | Nada: la página no está en su menú. Un rol la puede tener con `ai.customer_chat`                            | Nada                                                                               |
| **El cliente de tu cliente**       | Una persona que quiere reservar una mesa   | Preguntar en el sitio o en la página del chat, y dejar un correo. Sin cuenta, sin contraseña                | Preguntar                                                                          |

**¿B2B o B2C?** Está hecho para un SaaS B2B (tus clientes son empresas), y también funciona sin empresas: en un SaaS donde cada
cuenta trabaja sola (una dentista, un coach, un freelancer), cada cuenta tiene la misma página en su área de trabajo,
`/customer-chat`, y el chat responde con los archivos de esa cuenta.

## Un ejemplo pequeño

El dueño de un restaurante quiere que su sitio responda preguntas de noche.

1. **Empresa** → **Chat para tus clientes**. Se abre la pestaña **Configurar**.
2. **Responder a los visitantes de mi sitio**: encendido.
3. **Primer mensaje**: «¡Hola! Pregúntame por el menú, el horario o cómo reservar una mesa.» La **Vista previa** del lado cambia
   mientras escribe.
4. **Qué puede leer** → **Solo los archivos que yo elija** → el menú y el horario (no los precios de los proveedores).
5. **Tus sitios web** → `https://www.restaurante.example` y Enter.
6. **Guardar**. La tarjeta **Ponlo en tu sitio web** marca los dos primeros pasos (encendido, y la dirección del sitio) y muestra
   la línea para pegar.
7. Copia la línea y la pega en el sitio, al final de cada página (lo puede hacer quien le hace el sitio). Abre el sitio, vuelve
   y toca **Comprobar ahora**: la tarjeta dice **Funciona en https://www.restaurante.example**.

Esa noche un visitante pregunta «¿tienen platos sin gluten?». El chat responde con lo que dice el menú. Otro pregunta «¿puedo
llevar a mi perro?»: los archivos no lo dicen, así que el chat ofrece dejar el correo. El dueño recibe un aviso (en la campana y
por correo) y la conversación está en la pestaña **Conversaciones**, con la etiqueta **Dejó su correo**.

## La página, parte por parte

La página tiene dos pestañas, para que nunca se llene de cosas.

**Configurar**

| Parte                                             | Para qué sirve                                                                                                                                                                                   |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Responder a los visitantes de mi sitio**        | Encendido o apagado. Apagado: el chat no se abre en ningún lado y no se gasta nada                                                                                                               |
| **Primer mensaje**                                | Lo que dice el chat antes de que el visitante escriba. Vacío: un saludo corto con el nombre de la empresa                                                                                        |
| **Color**                                         | El color del botón y de la parte de arriba del chat. El texto encima se pone negro o blanco, lo que se lea mejor                                                                                 |
| **Qué puede leer**                                | **Todos los archivos de la empresa**, o **Solo los archivos que yo elija**. Sin archivos todavía, lo dice, con un enlace a **Agregar archivos**                                                  |
| **Tus sitios web**                                | Dónde funciona la línea, hasta 10. Una página del sitio cuenta como el sitio. Lo que no es un sitio se dice en el campo antes de guardar                                                         |
| **Su propia página**                              | Una página con solo el chat, para compartir como enlace. Sirve sin sitio web, o para probarlo                                                                                                    |
| **Tu límite del mes**                             | Un límite más bajo que el del plan, si la empresa quiere uno. Vacío: el límite del plan                                                                                                          |
| **Ponlo en tu sitio web**                         | Tres pasos que se marcan cuando están listos: está encendido, el sitio está en la lista, y la línea está en el sitio. **Comprobar ahora** lo mira otra vez. Abajo, el enlace de su propia página |
| **Detalles técnicos** → **Hacer una línea nueva** | Si la línea se copió donde no debía. Pregunta antes: la línea y el enlace viejos dejan de funcionar de inmediato                                                                                 |
| **Este mes**                                      | Encendido o apagado, y «120 de 1000 conversaciones», con el día en que vuelve a empezar                                                                                                          |
| **Vista previa**                                  | El chat como lo ve un visitante, con el primer mensaje y el color que se están escribiendo                                                                                                       |

**Conversaciones**: las más nuevas primero, con cuándo, dónde (el sitio o su propia página), la primera pregunta, cuántas
preguntas y **Dejó su correo**. **Leer** la abre completa, con el correo como enlace para contestar. **Borrar** pregunta antes. Las
conversaciones se borran solas a los 90 días (`CUSTOMER_CHAT.KEEP_DAYS` del backend).

## Lo que ve el visitante

- Un botón redondo en la esquina del sitio, del color de la empresa. Abre el chat; en un teléfono el chat ocupa toda la pantalla.
- El chat habla el idioma del navegador del visitante (inglés, español, portugués, chino o japonés), y la IA responde en el idioma
  de la pregunta.
- Cuando la IA no sabe, no puede responder ahora o el mes se acabó: un cuadro para dejar el correo. Solo lo ve el equipo de la
  empresa.
- Después de cualquier respuesta, **¿Prefieres que te escriba una persona del equipo?** abre el mismo cuadro: el visitante nunca
  tiene que esperar a que la IA diga que no sabe.
- Si el visitante vuelve, la conversación sigue ahí (se guarda en ese navegador).
- Cada respuesta dice que la escribió una IA.

## Lo que nunca hace

- **Nunca hace nada en la app.** Ni herramientas, ni reportes, ni cambios: solo responde.
- **Nunca lee nada más.** Solo los archivos que eligió la empresa, nunca los de otra empresa, nunca el conocimiento general del
  modelo ni la web.
- **Nunca recuerda al visitante.** Sin memoria entre conversaciones, sin cuenta, nada de la persona más que el correo que deja.
- **Nunca recibe archivos** del visitante.
- **Nunca se abre en un sitio que no está anotado.** El navegador se niega a mostrarlo ahí.
- **Nunca gasta más allá del mes.** Cuando se acaba el límite o los créditos, los visitantes nuevos solo pueden dejar su correo.
- **Nunca muestra nada técnico** al visitante: ni códigos ni errores, solo palabras sencillas.

## Quién decide qué

| Nivel                       | Decide                                                                                                       | Dónde                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Quien instala el SaaS       | Si el módulo existe, el largo de un mensaje, cuánto se guardan las conversaciones, los límites por visitante | `MODULES.customer_chat` y `CUSTOMER_CHAT.*` del backend    |
| Tú, el super admin          | Qué planes lo incluyen y cuántas conversaciones al mes                                                       | Los planes: la función `customer_chat` y su límite mensual |
| El dueño o un administrador | Encendido o apagado, las palabras, el color, los archivos, los sitios, un límite mensual más bajo            | Esta página                                                |
| El cliente de tu cliente    | Solo qué preguntar, y si deja su correo                                                                      | El chat                                                    |

Donde el plan no lo incluye, la página explica qué es, y el dueño ve **Cambiar plan**. Donde el módulo está apagado, la página y la
entrada del menú no existen.

## Cuando no se abre

| Qué pasa                                     | Por qué, y qué hacer                                                                                                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| El botón no aparece en el sitio              | **Ponlo en tu sitio web** lo dice. Si la línea está en un sitio que no está en la lista (casi siempre el mismo nombre con o sin `www.`), la tarjeta lo nombra y **Agregar** lo pone en la lista y lo guarda |
| La tarjeta dice que el sitio no es seguro    | Su dirección empieza con `http://`. El chat solo se abre en `https://`: pídele a quien aloja el sitio que lo active                                                                                         |
| «Este chat no está disponible»               | Está apagado, el plan no lo incluye, se hizo una línea nueva, o su propia página está apagada                                                                                                               |
| Todas las respuestas ofrecen dejar el correo | El mes se acabó, la empresa no tiene créditos, o los archivos no hablan de eso                                                                                                                              |
| «Demasiados mensajes en poco tiempo»         | El mismo visitante escribió muchos mensajes en un minuto: protege los créditos de la empresa                                                                                                                |

## Cómo se mantiene seguro

- **La línea es pública, no un secreto.** Cualquiera la puede leer en el sitio. Lo que protege a la empresa es lo que la línea sola
  no puede hacer: abrirse en otro sitio, pasarse de los límites o leer algo que no sean los archivos elegidos.
- **Solo los sitios anotados lo pueden mostrar.** La página del chat responde con `frame-ancestors` nombrando esos sitios, así que
  un navegador se niega a mostrarla en cualquier otro. El script `/c/widget.js` es el único archivo que otros sitios pueden cargar.
- **El visitante nunca ve un cuadro roto.** El marco del chat está oculto hasta que el chat responde desde adentro. En un sitio
  que no está en la lista, o con el chat apagado, no se ve nada; la web le dice al backend dónde se abrió la línea
  (`POST /customer-chat/public/:key/opened`, solo con su clave de API), y la empresa lo lee en su tarjeta.
- **La página no puede mentir sobre dónde está.** Cuando el servidor dibuja la página decide el sitio y lo firma (un ticket con las
  llaves de la web, 12 horas); cada pregunta trae el ticket de vuelta.
- **Límites por visitante, por dirección y por mes**, en el backend. Un programa fuera de un navegador puede decir cualquier sitio,
  así que estos límites siempre están encendidos.

## ¿Cuál elijo?

- **¿Todos los archivos o solo los elegidos?** Solo los elegidos cuando la empresa guarda archivos internos (precios de
  proveedores, contratos). Todos cuando cada archivo es para el público.
- **¿El sitio o su propia página?** El sitio, para que el visitante no se vaya. Su propia página para compartirla en un correo, en
  redes sociales, o cuando todavía no hay sitio.
- **¿Qué límite al mes?** Empieza con el del plan. Bájalo si los créditos del mes tienen que alcanzar para otros trabajos de IA.

## Dónde mirar en el código

| Qué                                                   | Dónde                                                                        |
| ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| Las reglas: sitios, llaves, colores, la línea a pegar | `src/features/customer-chat/rules.ts`                                        |
| La página de la empresa y sus partes                  | `src/features/customer-chat/page.tsx` y `components/` de esa carpeta         |
| La página de un visitante, `/c/<key>`                 | `src/features/customer-chat/visitor-page.tsx`, `components/visitor-chat.tsx` |
| El script para los sitios, `/c/widget.js`             | `src/features/customer-chat/widget.ts`                                       |
| Quién puede enmarcar la página (`frame-ancestors`)    | `src/features/customer-chat/embed.ts`, usado por `src/proxy.ts`              |
| El ticket firmado                                     | `src/features/customer-chat/ticket.ts`                                       |
| Las pruebas en el navegador                           | `e2e/customer-chat.spec.ts`, con `e2e/mock-backend/customer-chat.ts`         |
