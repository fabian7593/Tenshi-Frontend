# Notificaciones: la campana y los textos que escribes

Lo que la app le envía a una persona: una línea en la **campana** y, cuando la notificación lo pide, un **correo**. Esta guía
tiene dos partes: los avisos de dinero que llegan solos, y las notificaciones que escribe tu plataforma, con **una versión por
cada idioma**. Las pantallas existen solo donde el backend tiene encendido el módulo **notification**.

## La campana

La campana de la barra superior muestra los avisos más nuevos, y **Cuenta > Notificaciones** (`/account/notifications`) la lista completa. Cada
aviso tiene el ícono de su tipo y abre la página donde se resuelve: el backend manda la dirección con el aviso, así que la web
nunca adivina. Un aviso sin dirección solo se lee.

### Los avisos del plan

Llegan a la campana y por correo, en el idioma de cada persona, a quien puede hacer algo con ellos:

| Aviso                    | Cuándo llega                                                                | Qué abre                      |
| ------------------------ | --------------------------------------------------------------------------- | ----------------------------- |
| **Tu plan está activo**  | Se compró un plan, o una prueba gratis pasó a plan pagado                   | Facturación                   |
| **Tu plan cambió**       | Subió hoy, o se eligió un plan más chico para un día futuro                 | Facturación                   |
| **Tu plan termina el…**  | Alguien lo canceló: dice hasta cuándo se conserva                           | Facturación, donde se deshace |
| **Tu plan sigue**        | Se deshizo la cancelación                                                   | Facturación                   |
| **Tu plan terminó**      | Llegó el día: la cuenta volvió al plan por defecto                          | Facturación                   |
| **Te devolvimos…**       | La plataforma devolvió dinero                                               | Facturación                   |
| **En pausa por el plan** | Algo no cupo en un plan más chico, o el acceso de una persona está en pausa | Los planes, o tus empresas    |

Un aviso por cada hecho: cancelar ya mismo manda solo «terminó», y un plan reemplazado por otro no manda nada del viejo.

**¿Cuál elijo? Los avisos de Tenshi o los de mi proveedor de pagos.** Vienen encendidos
(`NOTIFICATIONS.BILLING_UPDATES_ENABLED` en el backend). Déjalos así: avisar al cliente de cada cambio es estándar de la
industria y llegan en el idioma de cada persona. Apágalos solo si tu proveedor ya manda los suyos (Stripe puede hacerlo), para
que nadie reciba dos correos de lo mismo.

**¿Es lo mismo que el banner?** No. El [banner](notices.md) es lo que es cierto **ahora** y pide algo (un pago que falló). La
campana es la **historia** de lo que pasó. Un pago fallido sale en los dos, y está bien.

## Las notificaciones de tu plataforma

Menú: **Notificaciones**, en la plataforma. Necesita `notification.get_all` para ver la lista, `notification.create` para crear,
`notification.update` para cambiar y `notification.delete` para eliminar. Quien solo puede ver abre una página para leer, sin
campos. Una notificación es un mensaje con un **código** (por ejemplo `WELCOME`): tu app la envía por ese código y cada persona
recibe la versión de su idioma.

### Una versión por cada idioma

Abre una notificación y verás una **pestaña por cada idioma activo** de la plataforma. Cada pestaña tiene los textos que lee la
persona: el asunto, el mensaje del correo, el mensaje en la app y el botón. La pestaña dice «sin traducir» cuando ese idioma
todavía no tiene versión. Abre en la pestaña de **tu** idioma; una fila de la lista que es una traducción abre en el suyo.

1. Abre la pestaña de un idioma. Si no está traducida, pulsa **Escribir esta versión**: empieza con los textos del idioma por
   defecto, así traduces encima en vez de empezar de cero.
2. Cambia los textos y pulsa **Guardar esta versión**. Solo cambia ese idioma.
3. Pulsa **Enviarme una de prueba** para recibir tú esa versión, en tu correo y en tu campana. La prueba envía lo que está
   guardado, así que el botón espera a que guardes.

**¿Qué recibe una persona si su idioma no tiene versión?** La del idioma por defecto; si no existe, la primera que se escribió.
Nadie se queda sin el mensaje, así que puedes empezar con un idioma y traducir después.

**Lo que es igual en todos los idiomas** tiene su propia tarjeta abajo: el tipo, el diseño del correo y si también se envía por
correo. Un cambio ahí se aplica a todas las versiones a la vez.

**Eliminar.** Elimina solo la versión de la pestaña abierta, y el diálogo dice qué idioma recibirá entonces esa gente. Cuando es la
última versión, el diálogo dice que se va toda la notificación. Las notificaciones del sistema (las que el backend necesita, como
la bienvenida) no pueden perder su última versión.

**Ejemplo.** Una app de citas para salones de belleza trabaja en español y en inglés. Escribe `BOOKING_REMINDER` en español, su
idioma por defecto, y ve la pestaña «English (sin traducir)». Los clientes en inglés reciben por ahora el texto en español. Una
semana después alguien abre esa pestaña, pulsa **Escribir esta versión**, traduce tres líneas y guarda. Desde ese momento cada
cliente la lee en su idioma, y el programador no cambió nada.

**¿Cuál elijo? Una versión por idioma, o una sola.**

| Tus clientes…                              | Haz esto                                                                             |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| Leen todos el mismo idioma                 | Deja un solo idioma activo: las pestañas no salen y el formulario es más simple      |
| Leen dos o más idiomas                     | Una versión por cada uno. Empieza por el idioma por defecto y traduce los más usados |
| Leen muchos, y no puedes traducirlos todos | Traduce primero los mensajes que piden algo (un pago, una fecha) y el resto después  |

Versiones por idioma con respaldo al idioma por defecto es estándar de la industria (Intercom, Customer.io y Courier funcionan
así). Los idiomas activos se eligen en [Idiomas](languages.md).

### Con un solo idioma activo

No hay pestañas: la notificación es un formulario normal, y una nueva se escribe en el idioma por defecto de la plataforma. Si
después activas otro idioma, las pestañas salen solas y lo que tenías es la versión del idioma por defecto.

### Los avisos que la plataforma manda sola

«Tu plan Pro está activo», «Tu plan termina el 24 de diciembre»: los manda el backend, ya escritos en los cinco idiomas. No
tienes que hacer nada. Si quieres decirlo a tu manera, abre el aviso en la misma lista: se llama por lo que dice, y una línea te
cuenta que la gente recibe el texto original.

1. Escribe el **asunto**, el **mensaje** y el **texto corto** de la campana, en la pestaña del idioma que quieres cambiar.
2. **Datos que puedes usar** tiene lo que cambia en cada aviso (`{plan}`, una fecha): toca uno y va donde estabas escribiendo. Al
   lado ves **cómo se lee, con datos de ejemplo**.
3. Guarda. El aviso dice **Texto cambiado por ti**, y solo cambió ese idioma.

**Volver al texto original** lo deshace, idioma por idioma. Un dato que el aviso no tiene (`{cliente}`) se rechaza junto a su
campo. El tipo, el diseño y si también se envía por correo los decide el código.

**¿Cuál elijo? Los textos originales con mi tono alrededor, o todo con mis palabras.**

| Lo que dice el aviso                               | Escribe                                                                                             |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Un monto, una fecha o qué pasa después             | Tu saludo y luego `{details}`: es el mensaje original, y siempre dice el monto y la fecha correctos |
| Algo general («Tu plan está activo. ¡Bienvenido!») | Tus propias palabras                                                                                |

_Ejemplo._ Asunto: `Te damos la bienvenida a {plan}`. Mensaje: `Gracias por confiar en nosotros. {details}`. El cliente lee
«Gracias por confiar en nosotros. Tu plan Pro está activo desde hoy…». Cambiar los textos de los avisos del sistema con datos
entre llaves es estándar de la industria (Stripe, Auth0 y Shopify funcionan así).

Un aviso cuyo texto escribe el código de tu proyecto lo dice y no tiene formulario: se cambia allí.

### Lo que puedes ver

| Situación                                          | Qué dice la pantalla                                                                |
| -------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Un código que ya existe en ese idioma              | Ya existe una notificación con este código en ese idioma.                           |
| Un idioma que se apagó mientras tanto              | Ese idioma no está activo en la plataforma. Recarga la página para ver los activos. |
| Dejas una pestaña con cambios                      | La pestaña dice «sin guardar», y tu texto sigue ahí cuando vuelves                  |
| Otra persona escribió esa versión un momento antes | El mismo aviso de «Ya existe»: recarga y edita la suya en vez de escribir encima    |

## Dónde mirar en el código

`src/features/notification` tiene las pantallas: la lista y el formulario se generan (ver el [generador](generator.md)) y el
editor de versiones está escrito a mano (`components/template-editor.tsx`, las reglas en `versions.ts`, sus Server Actions en
`template-actions.ts`). Un aviso que la plataforma manda sola lo dibuja `components/notice-panel.tsx`, con sus reglas en
`notice-rules.ts`. Los mocks son `e2e/mock-backend/notification-templates.ts` y `system-notices.ts`, y las pruebas de navegador
son `e2e/notification-templates.spec.ts`, `e2e/system-notices.spec.ts` y `e2e/notifications.spec.ts`.
