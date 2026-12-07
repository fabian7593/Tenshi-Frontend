# La suscripción

Cómo ve y maneja un cliente el plan que paga, y cómo maneja la plataforma el de todos. Existe solo cuando el backend
tiene el módulo **billing** (`billing` en `GET /app/capabilities`). Sin él no hay `/billing`, ni entrada
**Suscripción** en el menú, ni enlaces a ella: las direcciones responden 404. La tenencia `single` (una sola empresa) y
la `multi` (varias) se comportan igual; solo cambia de quién es la suscripción (del usuario o de la empresa).

> Todo lo que cobra dinero pasa por el checkout (ver [Pagar](checkout.md)): comprar un plan, un cambio que cobra, pagar un
> período a mano y la prueba con tarjeta al inicio. Donde el backend no tiene ningún proveedor de pago activo, esos botones
> no aparecen y las pantallas dicen que todavía no hay forma de pagar.

## Quién puede qué

| Persona                                                     | Ve la suscripción | La cambia |
| ----------------------------------------------------------- | ----------------- | --------- |
| Cualquiera de la empresa (o cualquier usuario, en una sola) | Sí                | No        |
| El dueño y quien tenga el permiso `organization.billing`    | Sí                | Sí        |
| En una app de una sola empresa, el propio usuario           | Sí                | Sí        |

Quien no puede cambiarla ve las mismas pantallas sin los botones y una línea que dice a quién pedírselo. Los botones son
comodidad: el backend vuelve a revisar el permiso en cada llamada. Que decidan quienes pagan (dueño y admins) es lo
habitual en SaaS (estándar de la industria).

## Lo que ve el cliente: `/billing`

La entrada **Suscripción** del menú abre `/billing`, con dos pestañas: **Plan** y **Uso** (la de pagos no forma parte de esta versión).

La pestaña **Plan** muestra el plan y su precio, el estado, las fechas y cómo se paga el próximo período, con las
acciones que corresponden al estado. El estado es una etiqueta:

| Estado                      | Cuándo ocurre                                                 | Qué dice y ofrece la pantalla                                                              |
| --------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Plan gratis**             | No hay suscripción: la cuenta tiene el plan por defecto.      | «Estás en el plan gratis». Botón **Elegir un plan**.                                       |
| **Prueba gratis**           | La prueba está corriendo.                                     | Cuándo termina y qué pasa entonces (ver «La prueba gratis»). **Cancelar suscripción**.     |
| **Activa**                  | El plan está pagado y corriendo.                              | Cuánto, hasta cuándo y cómo se renueva. **Cambiar de plan**, **Cancelar suscripción**.     |
| **Pago atrasado**           | El último cobro falló, o el pago de un plan manual se atrasó. | Hasta cuándo conserva el acceso y (solo si se cobra sola) el día del próximo intento.      |
| **Termina pronto**          | Se canceló para el final del período.                         | «Tu suscripción termina el… Conservas el acceso hasta entonces». **Reanudar suscripción**. |
| **Cancelada** / **Vencida** | Ya terminó.                                                   | La cuenta vuelve al plan por defecto. **Elegir un plan**.                                  |

### Renovación sola o a mano

Cada suscripción se renueva de una de dos maneras, y la pantalla nunca las mezcla:

- **Sola.** Hay un método de pago guardado y se cobra el día en que termina el período. El texto dice: «Se renueva sola
  el 27 de diciembre de 2026 con Visa •••• 4242». La tarjeta aparece solo cuando el proveedor de pagos la informó; si
  no se conoce el método, el texto dice solo «Se renueva sola el 27 de diciembre de 2026» (la web nunca inventa una
  tarjeta).
- **A mano.** No se cobra nada solo; el cliente paga cada período. El texto dice «Pagas cada período tú mismo. Te
  avisamos el 20 de diciembre de 2026». Cuando llega ese día la pantalla muestra «Es hora de pagar» y, si el pago se
  atrasa, «Tu pago está atrasado. Conservas el acceso hasta…», sin prometer un nuevo intento, porque no lo hay.

¿Cuál elijo? (para quien construye la app): la renovación sola es lo que los clientes esperan y pierde menos gente por
olvido; la manual sirve para facturas, transferencias o mercados donde casi no hay tarjetas. Ambas son estándar de la
industria. No se elige por pantalla: sigue el método de pago de la suscripción.

## Subir y bajar (la regla)

La regla es la habitual y la aplica el backend; la web muestra lo que hará antes de confirmar:

- **Subir** (un precio que cuesta más al mes) se aplica **ya**. El plan nuevo empieza hoy con un período nuevo, y pagas
  solo la diferencia: el precio del plan nuevo menos el crédito por el tiempo que no usaste del anterior.
- **Bajar** se aplica **al final del período que ya pagaste**. Hasta entonces conservas el plan actual, porque lo pagaste.
  No se cobra ni se devuelve nada.
- **Durante la prueba gratis** todo cambio se aplica ya y no se cobra nada.

Un ejemplo con números. Pro cuesta $19 al mes y Team $49 al mes. El período actual va del 27 de noviembre al 27 de
diciembre (30 días) y hoy es 7 de diciembre: se usaron 10 días y quedan 20.

| Haces               | Cuándo se aplica    | Qué pagas ahora                                        | Qué pasa después                                          |
| ------------------- | ------------------- | ------------------------------------------------------ | --------------------------------------------------------- |
| Subir de Pro a Team | 7 de diciembre (ya) | $49.00 − crédito de $12.67 (20/30 de $19) = **$36.33** | Período nuevo del 7 de diciembre al 6 de enero, a $49.    |
| Bajar de Team a Pro | 27 de diciembre     | Nada                                                   | Conservas Team hasta el 27 de diciembre; luego Pro a $19. |

La cotización muestra exactamente estas líneas (**Se cobra ahora**, **Crédito por el tiempo que no usaste**, **Se
aplica**, **Periodo nuevo**) antes del botón de confirmar, para que nadie se lleve una sorpresa con un monto.

¿Cuál elijo? Bajar al final o ya: la pantalla ofrece el final del período, porque el cliente ya lo pagó y le saca todo el
provecho; es el estándar de la industria (Stripe, Paddle y casi todos los SaaS hacen lo mismo). Bajar ya con reembolso
es una decisión de negocio que esta versión no ofrece.

Subir: se muestra la cotización con lo que cobra ahora y el diálogo lleva al checkout (**Pagar**), donde solo se paga la
diferencia y el cambio se aplica cuando el backend dice que el pago salió bien. Donde no hay forma de pagar, el diálogo lo
dice y solo tiene **Cerrar**; nunca cambia nada sin pagar.

### Deshacer una baja

Una baja espera, así que se puede deshacer. Mientras espera, la pestaña Plan muestra «Cambia a Pro el 27 de diciembre de
2026» con el botón **Deshacer el cambio**. Pasado el día en que se aplicó, ya es un cambio normal.

## Cancelar y reanudar

**Cancelar suscripción** pide confirmación y, si la persona quiere, un motivo (muy caro, le falta algo, no la usa, se
pasa a otra cosa, otro) y un comentario de hasta 500 caracteres. Ambos son opcionales y ayudan al dueño de la app a
entender por qué se van. Estándar de la industria: preguntar es común, obligar a responder no, por eso el motivo siempre
se puede omitir.

Cancelar nunca corta el acceso: la suscripción **termina al final del período**. La pantalla lo dice: «Suscripción
cancelada. Conservas el acceso hasta el 27 de diciembre de 2026». Hasta entonces el estado es **Termina pronto** y el
botón es **Reanudar suscripción**. Reanudar borra la cancelación y el plan se renueva como siempre; reanudar no cobra
nada. La suscripción de una empresa que está por cerrarse no se puede reanudar (la empresa debe cancelar antes el
cierre).

¿Cuál elijo? Cancelar al final del período (lo que hace esta pantalla) es el estándar de la industria porque el cliente
pagó el período completo. Terminar ahora mismo solo lo hace la plataforma, en `/platform/subscriptions`.

## La prueba gratis

`/billing/plans` es la pantalla que elige un plan; se abre desde **Elegir un plan** y **Cambiar de plan**, y es adonde la
página de precios manda a quien ya tiene sesión (y donde aterriza un cliente nuevo que se registró con un plan). Muestra
las mismas tarjetas de `/pricing`, señala el plan que el cliente eligió allí y marca el de la cuenta como **Plan
actual**.

La prueba sigue el ajuste `billing.trial_payment_method` de toda la app, y la pantalla lo lee del backend:

| Modo    | Cuándo se pide la tarjeta | Qué hace el cliente aquí                                                                                                    |
| ------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `end`   | Cuando termina la prueba. | **Empezar prueba gratis de 14 días** la inicia de inmediato, sin tarjeta. Antes de que termine, la pantalla dice qué hacer. |
| `start` | Ahora, antes de empezar.  | **Empezar 14 días gratis con tarjeta** abre el checkout: se guarda la tarjeta y hoy no se cobra nada.                       |

**Se usa una sola vez.** Después de que alguien tuvo una prueba de una cuenta, la tarjeta del plan dice «Ya usaste tu
prueba gratis» y no ofrece botón, aunque la suscripción haya terminado. Así evita pruebas repetidas todo servicio con
prueba (estándar de la industria); decide el backend, la pantalla solo lee `trial_available`.

¿Cuál elijo? (para quien construye la app): `end` convierte a menos gente pero empieza muchas más pruebas; `start`
empieza menos pruebas y convierte mejor. Ambos son comunes; `end` es más amable para un primer producto.

## Uso y límites: `/billing/usage`

Una barra por cada límite del plan: lo usado, lo que queda y el día en que el conteo vuelve a empezar. Una métrica sin
límite dice **Sin límite** y no tiene barra. La barra está tranquila hasta el 80 %, avisa desde el 80 % y se pone en
peligro al 100 %. Al 100 % un aviso nombra el límite y, a quien puede cambiar el plan, le ofrece **Cambiar de plan**; a
los demás les dice a quién pedírselo.

El mismo aviso sale donde una acción falla por un límite, y distingue dos casos:

- **El plan no permite más** (el backend responde 402): existe un plan mejor, así que ofrece **Cambiar de plan**.
- **Un conteo que vuelve a empezar** (429 por una cuota): ningún plan lo arregla ahora, así que solo dice cuándo vuelve a
  empezar el conteo. El «demasiadas solicitudes» común no es una cuota y conserva su propio texto.

## La plataforma: `/platform/subscriptions`

Para quien tiene los permisos de las suscripciones (leer: `subscription.get_all`; regalar: `subscription.create`;
cambiar: `subscription.update`). La lista muestra la empresa (o el usuario, en una app de una sola empresa), su dueño, el
plan, el estado, el fin del período y cómo se renueva. La búsqueda y los filtros (estado, plan) los hace el backend.

El menú de cada fila, y la tarjeta **Plan** de la página de una empresa, ofrecen:

- **Regalar un plan.** Busca la empresa (o el usuario), elige un plan y, si quieres, el último día. No hay pago: es un
  regalo. Sin último día, el plan decide cuánto dura.
- **Cambiar de plan.** Mueve la suscripción a otro plan, sin pago.
- **Extender el fin.** Fija el último día del período. Debe ser un día posterior a hoy.
- **Cancelar al final del período.** Pide confirmación; la empresa conserva el plan hasta entonces.
- **Terminar ya.** Cancela de inmediato y no se devuelve nada. Pide escribir antes el nombre de la empresa (o el correo
  del usuario), porque no se puede deshacer.

¿Cuál elijo? Para detener a un cliente: cancela al final si se va en buenos términos (conserva lo que pagó); termina ya
solo por abuso o por error. Ambas son estándar en las consolas de cobro; escribir el nombre antes de lo destructivo es
una protección común.

Todo vuelve a preguntar en el servidor, y un error siempre muestra un texto escrito por la web para su código, nunca el
mensaje del backend.

## Cuando una empresa se suspende o se cierra

Cuando la plataforma suspende o cierra una empresa, quienes estaban dentro pierden la sesión en la siguiente petición.
Llegan a la página de inicio de sesión con un aviso: «La empresa en la que estabas fue suspendida. Se cerró tu sesión» (o
«cerrada»). El aviso sale una vez, e iniciar sesión de nuevo sirve para sus otras empresas.

## Errores que puedes ver

| Situación                                    | Qué dice la pantalla                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| Reanudar algo que no está por terminar       | No hay nada que reanudar: la suscripción no está marcada para terminar.         |
| Deshacer un cambio que ya no está programado | No hay ningún cambio de plan en espera.                                         |
| Un plan que ya no se vende                   | Ese plan o precio no se puede elegir ahora. Elige otro.                         |
| Cancelar lo que ya terminó                   | Esa suscripción ya terminó.                                                     |
| Un cambio que cobraría, sin forma de pagar   | «Este cambio cobra dinero y todavía no hay cómo pagar aquí. No se cambió nada.» |
| Un límite del plan                           | El aviso de límites, con o sin **Cambiar de plan**.                             |

Cada cambio que se envía lleva una clave de idempotencia, así que pulsar dos veces, o reintentar tras una falla de red,
nunca lo hace dos veces.
