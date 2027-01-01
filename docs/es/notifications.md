# Notificaciones: la campana y los textos que escribes

Lo que la app le envía a una persona: una línea en la **campana** y, cuando la notificación lo pide, un **correo**. Esta guía
tiene dos partes: los avisos que llegan solos, y las notificaciones que escribe tu plataforma, con **una versión por
cada idioma**. Las pantallas existen solo donde el backend tiene encendido el módulo **notification**.

## La campana

La campana de la barra superior muestra los avisos más nuevos, y **Cuenta > Notificaciones** (`/account/notifications`) la lista completa. Cada
aviso tiene el ícono de su tipo y abre la página donde se resuelve: el backend manda la dirección con el aviso, así que la web
nunca adivina. Un aviso sin dirección solo se lee. Alguien puede estar en varias empresas, así que un aviso sobre una
de ellas (su plan, sus créditos, su dominio) abre primero **esa** empresa y después la página.

### Los avisos del plan

Llegan a la campana y por correo, en el idioma de cada persona, a quien puede hacer algo con ellos:

| Aviso                                     | Cuándo llega                                                                | Qué abre                      |
| ----------------------------------------- | --------------------------------------------------------------------------- | ----------------------------- |
| **Tu plan está activo**                   | Se compró un plan, o una prueba gratis pasó a plan pagado                   | Facturación                   |
| **Tu plan cambió**                        | Subió hoy, o se eligió un plan más chico para un día futuro                 | Facturación                   |
| **Tu plan termina el…**                   | Alguien lo canceló: dice hasta cuándo se conserva                           | Facturación, donde se deshace |
| **Tu plan sigue**                         | Se deshizo la cancelación                                                   | Facturación                   |
| **Tu plan terminó**                       | Llegó el día: la cuenta volvió al plan por defecto                          | Facturación                   |
| **Te devolvimos…**                        | La plataforma devolvió dinero                                               | Facturación                   |
| **Tu plan se renueva el…**                | Un plan de 6 meses o más se va a cobrar solo: el día, el monto y la tarjeta | Facturación, donde se cancela |
| **Tu plan termina el…, y no se renueva**  | Se pagó por adelantado y el tiempo se acaba                                 | Los planes                    |
| **Paga tu plan antes del…**               | Pagas cada período a mano, y el próximo está cerca                          | Facturación                   |
| **No pudimos cobrar tu plan**             | Un cobro falló: hasta cuándo funciona el plan                               | Facturación                   |
| **Recibimos tu transferencia**            | La plataforma la aprobó                                                     | Facturación                   |
| **No pudimos confirmar tu transferencia** | La plataforma la rechazó: el motivo y qué hacer                             | Facturación                   |
| **En pausa por el plan**                  | Algo no cupo en un plan más chico, o el acceso de una persona está en pausa | Los planes, o tus empresas    |

Un aviso por cada hecho: cancelar ya mismo manda solo «terminó», y un plan reemplazado por otro no manda nada del viejo.

**¿Cuál elijo? Los avisos de Tenshi o los de mi proveedor de pagos.** Vienen encendidos
(`NOTIFICATIONS.BILLING_UPDATES_ENABLED` en el backend). Déjalos así: avisar al cliente de cada cambio es estándar de la
industria y llegan en el idioma de cada persona. Apágalos solo si tu proveedor ya manda los suyos (Stripe puede hacerlo), para
que nadie reciba dos correos de lo mismo.

**¿Es lo mismo que el banner?** No. El [banner](notices.md) es lo que es cierto **ahora** y pide algo (un pago que falló). La
campana es la **historia** de lo que pasó. Un pago fallido sale en los dos, y está bien.

### Los avisos de tu acceso, de los créditos y de la plataforma

| Aviso                                       | Cuándo llega                                                     | A quién                                       | Qué abre                      |
| ------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------- | ----------------------------- |
| **Ya tienes acceso a…**                     | Alguien te agregó a una empresa sin invitación                   | a ti                                          | Tus empresas                  |
| **Tu acceso a… está en pausa**              | Alguien lo puso en pausa                                         | a ti                                          | Tus empresas                  |
| **Vuelves a tener acceso a…**               | Volvió                                                           | a ti                                          | Tus empresas                  |
| **Ya no tienes acceso a…**                  | Alguien te sacó de la empresa                                    | a ti                                          | Tus empresas                  |
| **Ahora eres el dueño de…**                 | La empresa pasó a tus manos                                      | al dueño nuevo                                | Tus empresas                  |
| **Ya no eres el dueño de…**                 | La empresa tiene otro dueño                                      | al anterior                                   | Tus empresas                  |
| **… se quedó sin créditos de IA**           | Una llamada no alcanzó. Una vez, hasta que entren más            | a los dueños y admins de la empresa           | Créditos                      |
| **… créditos de IA vencen el…**             | Los créditos comprados están por vencer                          | a quien paga                                  | Créditos                      |
| **… envió una transferencia de…: revísala** | Un cliente subió el comprobante                                  | a quien administra los pagos de la plataforma | El pago                       |
| **El pago… necesita que lo revises**        | Un monto equivocado, o una devolución que el proveedor no aceptó | a quien administra los pagos de la plataforma | El pago                       |
| **La IA de… no responde**                   | El proveedor rechaza la clave, o tu cuenta con él no tiene saldo | a los súper admins                            | nada: el texto dice qué hacer |

_Ejemplo._ A la empresa A le quedan 3 créditos y un miembro pide algo que necesita 12. El miembro ve la [hoja](credits.md) en ese momento. El dueño está en otra empresa suya: la campana le dice «La empresa A se quedó sin créditos de IA», y el botón lo lleva a los créditos de la empresa A.

**¿Y los de seguridad?** «Tu contraseña cambió», un correo nuevo, 2FA apagado o una cuenta bloqueada van **solo por correo**, nunca en la campana: si entró alguien más, la campana es lo primero que vería y limpiaría. Nadie puede apagarlos.

**¿Una persona puede elegir cuáles recibir?** Sí, en **Cuenta > Preferencias**, en la tarjeta **Qué recibir**; la página de la campana tiene un enlace. Hay una línea por tema (pagos, tu plan, créditos de IA, tus empresas, tareas programadas, lo que comparten contigo, mensajes) con dos interruptores: **Correo** y **En la app**. Cada persona ve solo los temas que le pueden llegar: quien no paga no tiene pagos, y los de la plataforma son para su gente.

Un **candado** dice lo que no se puede apagar: los correos de seguridad, y la línea en la campana de todo lo que es de dinero o de accesos. Así nadie se pierde un cobro que falló por un interruptor que tocó hace meses, y quien no quiere el correo lo apaga. GitHub y Vercel hacen lo mismo: temas, canales y unos pocos que siempre llegan.

Junto a cada **Siempre** hay una **(i)** que dice por qué, en palabras: seguridad, porque si alguien más entró, el correo es como te enteras; pagos, tu plan, créditos y empresas, porque perderlos puede costar dinero o accesos; los avisos de la plataforma, porque es lo que debe atender la gente que la maneja.

_Ejemplo._ La dueña de tres empresas recibe muchos correos. Apaga el correo de **Créditos de IA** y el de **Tu plan**, y deja el de **Pagos**. La campana le sigue avisando de todo.

La lista completa, con el ajuste de cada aviso, está en la guía «Notificaciones y correo» del backend, en «¿Qué avisos manda tu SaaS?».

## Las notificaciones de tu plataforma

Menú: **Notificaciones**, en **Operaciones** de la plataforma. Necesita `notification.get_all` para ver la lista, `notification.create` para crear,
`notification.update` para cambiar y `notification.delete` para eliminar. Quien solo puede ver abre una página para leer, sin
campos. La lista tiene **una fila por aviso**, en tu idioma: qué dice, sobre qué es, cómo llega (en la app, por correo) y si su
texto es el original o el tuyo; fíltrala por **Sobre qué** y **Texto**. Cada aviso tiene un nombre en el código (por ejemplo
`WELCOME`): tu app lo envía por ese nombre y cada persona recibe la versión de su idioma. La pantalla deja ese nombre doblado bajo
**Nombre en el código**, y nadie lo escribe: un aviso nuevo lo toma de su asunto.

### Una versión por cada idioma

Abre una notificación y verás una **pestaña por cada idioma activo** de la plataforma. Cada pestaña tiene los textos que lee la
persona: el asunto, el mensaje del correo, el mensaje en la app y el botón. La pestaña dice «sin traducir» cuando ese idioma
todavía no tiene versión. Abre en la pestaña de **tu** idioma; una fila de la lista que es una traducción abre en el suyo.

1. Abre la pestaña de un idioma. Si no está traducida, pulsa **Escribir esta versión**: empieza con los textos del idioma por
   defecto, así traduces encima en vez de empezar de cero.
2. Cambia los textos y pulsa **Guardar esta versión**. Solo cambia ese idioma.
3. Pulsa **Enviarme una de prueba** para recibir tú esa versión, en tu correo y en tu campana. La prueba envía lo que está
   guardado, así que el botón espera a que guardes.

**Una nueva se escribe en todos los idiomas a la vez:** una pestaña por cada uno, con el idioma por defecto obligatorio y los demás
opcionales, y **Crear** los guarda juntos. Cuando cambias varios idiomas de una que ya existe, **Guardar todo** hace lo mismo. Si tu
plataforma tiene la IA, [Completar con IA](ai-complete.md) los escribe todos a partir de una frase, y tú decides qué se queda.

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
cuenta que la gente recibe el texto original. La lista trae solo los avisos que tu app puede mandar: sin empresas, los de los
miembros no están, y aparecen cuando enciendes las empresas.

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

`src/features/notification` tiene las pantallas, escritas a mano: la lista (`components/notices-table.tsx`, una fila por aviso con
`notice-list.ts`), el aviso nuevo (`components/template-creator.tsx`) y el
editor de versiones está escrito a mano (`components/template-editor.tsx`, las reglas en `versions.ts`, sus Server Actions en
`template-actions.ts`). Un aviso que la plataforma manda sola lo dibuja `components/notice-panel.tsx`, con sus reglas en
`notice-rules.ts`. Los mocks son `e2e/mock-backend/notification-templates.ts` y `system-notices.ts`, y las pruebas de navegador
son `e2e/notification-templates.spec.ts`, `e2e/system-notices.spec.ts` y `e2e/notifications.spec.ts`.
