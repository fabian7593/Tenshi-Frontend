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

| Estado                      | Cuándo ocurre                                                             | Qué dice y ofrece la pantalla                                                              |
| --------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Plan gratis**             | No hay suscripción: la cuenta tiene el plan por defecto.                  | «Estás en el plan gratis». Botón **Elegir un plan**.                                       |
| **Prueba gratis**           | La prueba está corriendo.                                                 | Cuándo termina y qué pasa entonces (ver «La prueba gratis»). **Cancelar suscripción**.     |
| **Activa**                  | El plan está pagado y corriendo.                                          | Cuánto, hasta cuándo y el próximo cobro. **Cambiar de plan**, **Cancelar suscripción**.    |
| **Pago atrasado**           | El último cobro falló, o el pago de un plan manual se atrasó.             | Hasta cuándo conserva el acceso y (solo si se cobra sola) el día del próximo intento.      |
| **Termina pronto**          | Se canceló para el final del período.                                     | «Tu suscripción termina el… Conservas el acceso hasta entonces». **Reanudar suscripción**. |
| **Cancelada** / **Vencida** | Ya terminó.                                                               | La cuenta vuelve al plan por defecto. **Elegir un plan**.                                  |
| **Un regalo**               | La plataforma dio el plan ([cómo](#regalar-un-plan-el-plan-de-cortesía)). | «Tienes el plan Pro gratis» y hasta cuándo. **Ver planes**.                                |

### El próximo cobro, solo o a mano

Una frase dice cuánto, cuándo y quién lo paga. La pantalla nunca mezcla las dos maneras:

| Quién cobra                                            | Qué dice la pantalla                                                                                   | ¿Hay botón de pagar?                         |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| **Se cobra solo**: el proveedor, o la tarjeta guardada | «Se cobra solo: $35 el 9 de enero con Visa •••• 4242»                                                  | No: no hay nada que hacer                    |
| Solo, y su día pasó hace unas horas                    | «El cobro de $35 está en camino»                                                                       | No                                           |
| Por el proveedor (Stripe, PayPal), y falló             | «$35. El cobro se intenta de nuevo solo», con el día del próximo intento                               | No: se cobraría dos veces                    |
| Con la tarjeta que guarda Tenshi, y falló              | «No se pudo cobrar tu tarjeta guardada. Puedes pagar ahora de otra forma», y cuándo se prueba otra vez | **Pagar ahora**                              |
| **A mano**: el cliente paga cada periodo               | «$35. Lo pagas tú antes del 9 de enero. Te avisamos el 2 de enero»                                     | **Pagar ahora**, al llegar el aviso          |
| A mano, y atrasado                                     | «$35. Te falta pagarlo», y hasta cuándo conserva el acceso                                             | **Pagar ahora**                              |
| El cupón o el saldo lo cubre todo                      | «Se renueva solo el 9 de enero y no pagas nada»                                                        | No: no hay nada que pagar ni se pide tarjeta |

**La tarjeta guardada falló. ¿Qué hace la dueña?** Pulsa **Pagar ahora** y paga con otra tarjeta o de otra forma. Su plan deja de estar atrasado y la
tarjeta vieja no se prueba más para ese periodo. Los próximos periodos siguen la forma con que pagó: una tarjeta que su proveedor guarda se cobra sola; cualquier otra forma se paga a mano. Si no hace nada, la tarjeta guardada se prueba otra vez el día que dice la página. La transferencia no se
ofrece mientras quede un intento: tarda días y se cobrarían las dos.

La tarjeta aparece solo cuando el proveedor de pagos la informó: la web nunca inventa una. Si algo se descuenta del precio, las partes van
debajo de la frase: «Precio $40 · cupón −$4 · saldo a favor −$1».

¿Cuál elijo? (para quien construye la app): el cobro solo es lo que los clientes esperan y pierde menos gente por
olvido; a mano sirve para facturas, transferencias o mercados donde casi no hay tarjetas. Ambas son estándar de la
industria. No se elige por pantalla: sigue el método de pago de la suscripción.

**Las fechas son las de tu facturación.** Todas las fechas de la web se escriben en la zona horaria del backend (`billing.timezone`), la
misma de sus correos y recibos: un periodo nunca termina el 8 en la pantalla y el 9 en el correo.

### El saldo a favor

Una empresa puede tener dinero a favor: el tiempo de un plan que pagó y no usó. **Suscripción** lo dice cuando lo hay: «Tienes $5 a favor. Se
descuenta solo de tu próximo pago del plan». Paga planes, no paquetes de créditos, y nadie tiene que hacer nada: es una línea del pedido y
del próximo cobro. Cada moneda tiene su propio saldo.

Ejemplo: la dueña pagó $49 por Agency y pasó a un plan menor que se paga por adelantado. Los $12 que no usó son su saldo, y el próximo pago
dice «Saldo a favor − $12».

## Subir y bajar (la regla)

La regla es la habitual y la aplica el backend; la web muestra lo que hará antes de confirmar:

- **Subir** (un precio que cuesta más al mes) se aplica **ya**. El plan nuevo empieza hoy con un período nuevo, y pagas
  solo la diferencia: el precio del plan nuevo menos el crédito por el tiempo que no usaste del anterior.
- **Bajar** se aplica **al final del período que ya pagaste**. Hasta entonces conservas el plan actual, porque lo pagaste.
  No se cobra ni se devuelve nada.
- **Durante la prueba gratis** todo cambio se aplica ya y no se cobra nada.

Un ejemplo con números. Pro cuesta $19 al mes y Agency $49 al mes. El período actual va del 27 de noviembre al 27 de
diciembre (30 días) y hoy es 7 de diciembre: se usaron 10 días y quedan 20.

| Haces                 | Cuándo se aplica    | Qué pagas ahora                                        | Qué pasa después                                            |
| --------------------- | ------------------- | ------------------------------------------------------ | ----------------------------------------------------------- |
| Subir de Pro a Agency | 7 de diciembre (ya) | $49.00 − crédito de $12.67 (20/30 de $19) = **$36.33** | Período nuevo del 7 de diciembre al 6 de enero, a $49.      |
| Bajar de Agency a Pro | 27 de diciembre     | Nada                                                   | Conservas Agency hasta el 27 de diciembre; luego Pro a $19. |

La cotización muestra exactamente estas líneas (**Se cobra ahora**, **Crédito por el tiempo que no usaste**, **Se
aplica**, **Periodo nuevo**) antes del botón de confirmar, para que nadie se lleve una sorpresa con un monto.

¿Cuál elijo? Bajar al final o ya: la pantalla ofrece el final del período, porque el cliente ya lo pagó y le saca todo el
provecho; es el estándar de la industria (Stripe, Paddle y casi todos los SaaS hacen lo mismo). Bajar ya con reembolso
es una decisión de negocio que esta versión no ofrece.

Subir: se muestra la cotización con lo que cobra ahora y el diálogo lleva al checkout (**Pagar**), donde solo se paga la
diferencia y el cambio se aplica cuando el backend dice que el pago salió bien. Donde no hay forma de pagar, el diálogo lo
dice y solo tiene **Cerrar**; nunca cambia nada sin pagar.

### Un plan por adelantado, o pagado una vez para siempre

Solo un precio que se renueva se cambia por otro que se renueva. Las otras dos formas se **compran**: la tarjeta dice **Elegir Agency**, se
abre el [checkout](checkout.md#lo-que-dice-el-pedido-antes-de-pagar) y el plan comprado reemplaza al que había.

| Qué tiene la dueña            | Qué compra       | Qué dice el pedido                                                                        |
| ----------------------------- | ---------------- | ----------------------------------------------------------------------------------------- |
| Pro por mes, o por adelantado | Pro para siempre | «Empieza hoy y reemplaza tu plan actual. Lo que no usaste de él queda como saldo a favor» |
| Basic para siempre            | Pro              | «Empieza hoy y reemplaza el plan que tienes para siempre. Ese pago no se devuelve»        |
| Pro para siempre              | Pro              | Nada que comprar: toda tarjeta de Pro dice **Plan actual**                                |

Un plan para siempre muestra **Pagado hasta: Sin fecha de fin**, y uno por adelantado el día en que termina todo lo pagado. A ninguno se le
vuelve a cobrar, así que el checkout no dice quién lo renueva (tampoco en un [paquete de créditos](credits.md)).

### Deshacer una baja

Una baja espera, así que se puede deshacer. Mientras espera, la pestaña Plan muestra «Cambia a Pro el 27 de diciembre de
2026» con el botón **Deshacer el cambio**. Pasado el día en que se aplicó, ya es un cambio normal.

El mismo plan a otro precio (Pro por mes a Pro por año) cambia el periodo de pago, no el plan: el diálogo se llama
**Cambiar el periodo de pago de Pro** y dice «El periodo de pago nuevo empieza cuando termine el que ya pagaste. Hasta
entonces no cambia nada.», y mientras espera la pestaña Plan dice «Desde el 21 de enero de 2027 pagas 70 US$ por Pro.»

### Bajar solo si cabe

Un plan de pago más chico solo se puede elegir cuando lo que la empresa tiene hoy cabe en él. Antes de mostrar las
tarjetas, `/billing/plans` le pregunta al backend si cada plan más chico alcanza (`GET /me/subscription/fit`). Cuando uno
no alcanza, su tarjeta deja el botón **desactivado** y muestra un aviso con una frase por cada límite que sobra, y un
enlace a la página donde se arregla:

> **Pro no alcanza para lo que tienes ahora**
> Tienes 9 personas (contando 2 invitaciones pendientes) y Pro permite 8. Quita 1 o elige otro plan.
> [Ir a Miembros] [Ir a Invitaciones]

> Tienes 3 espacios de cliente activos y Pro permite 1. Pausa o entrega 2 o elige otro plan. [Ir a Clientes]

Las invitaciones pendientes cuentan como personas, porque cada una ocupa un asiento en cuanto se acepta. Cuando quitaste
lo que sobra, vuelve a los planes: el botón funciona otra vez.

Si algo crece entre abrir el diálogo y confirmar (alguien acepta una invitación mientras tanto), el backend rechaza el
cambio con `409 plan_over_limit` y el diálogo muestra el mismo aviso en lugar del botón de confirmar.

¿Cuál elijo? Bloquear un plan más chico hasta que quepa, o dejarlo pasar y pausar lo que sobra: para un plan de pago esta
pantalla bloquea, porque la persona está eligiendo y puede ajustar antes; nada desaparece por sorpresa. Es el estándar de
la industria (Slack, Atlassian y Vercel te piden quitar asientos o proyectos antes de un plan de pago más chico). Volver
al plan gratis es la única excepción, abajo.

## Los asientos

Solo en un plan que se [paga por persona](plans-and-prices.md#cobro-por-asiento-por-persona). **Un asiento es el lugar de una
persona**: cada miembro y cada invitación pendiente usa uno. La pestaña **Plan** tiene una línea, «Asientos: 4 de 5 en uso», y
el botón **Cambiar asientos**. Abre un diálogo con un control − / + y una frase que dice lo que se paga, con los números del
backend.

**Más asientos** están al momento. Se pagan solo los nuevos, por el tiempo que queda, y la fecha de cobro no se mueve.

> Hoy pagas $7 por 2 asientos más, hasta el 24 de diciembre de 2026. Después, $35 al mes. Tu fecha de cobro no cambia.
> [Continuar al pago]

**Menos asientos** esperan al fin del período, porque los de hoy ya están pagados.

> Desde el 24 de diciembre de 2026 tendrás 4 asientos y pagarás $28 al mes. Hoy no cambia nada. [Confirmar]

Hasta ese día la pestaña Plan lo dice con un botón **Deshacer**.

| Ejemplo: Team, $7 por persona al mes, 3 asientos desde el día 1 | Qué se paga                                        |
| --------------------------------------------------------------- | -------------------------------------------------- |
| El día 16 pasa a 5 asientos                                     | 2 asientos × $7, por medio mes: **$7** hoy         |
| El último día del mes agrega uno más                            | **Sin cobro hoy**: unos centavos no se cobran      |
| Durante la prueba gratis pasa a 8                               | **Sin cobro hoy**: paga 8 cuando termine la prueba |
| Baja a 4                                                        | Nada hoy; **$28** desde la próxima fecha de cobro  |

**El control no baja de las personas que hay ahora**, y dice por qué. Si alguien entró mientras el diálogo estaba abierto, el
backend lo rechaza y el diálogo dice cuántas personas sobran, con un enlace a Miembros. Nadie pierde su lugar por sorpresa.

**Invitar cuando todos los asientos están ocupados.** Miembros e Invitaciones muestran «Los 3 asientos están ocupados» con el
precio de uno más y el botón **Comprar 1 asiento más** (o **Comprar varios**): la persona paga y vuelve a la invitación. Quien
no puede pagar lee a quién pedírselo. En un plan por empresa ese mismo lugar ofrece **Cambiar de plan**, como siempre.

**¿Cuál elijo? Subir los asientos o cambiar de plan.** Más asientos cuando el producto va bien y el equipo creció; otro plan
cuando falta un límite o una función. Agregar ya por el tiempo que queda, con la misma fecha de cobro, y bajar al final del
período es estándar de la industria: Slack, GitHub, Linear y Notion hacen lo mismo.

Un plan **pagado por adelantado** no cambia sus asientos a mitad de camino: se eligen de nuevo al comprar el próximo, y la
línea lo dice.

## Volver a Free

Mientras corre una suscripción, la tarjeta del plan gratis (el plan marcado por defecto) dice **Volver a Free** en vez de
esconderse. Volver es cancelar al final del período, así que **nunca se bloquea**: el cliente siempre debe poder dejar
de pagar. El diálogo dice cuándo y qué pasa:

> **¿Volver a Free?**
> Mantienes Pro hasta el 27 de diciembre de 2026, el fin del período que ya pagaste. Ese día tu cuenta pasa a Free y no
> se cobra nada más.
> Se pausarán 2 personas. Se cancela 1 invitación pendiente. Puedes enviarlas de nuevo después.
> No se borra nada; vuelven solos si subes de plan.
> [Elegir quién sigue activo] [Elegir qué clientes siguen activos]
>
> [Mantener Pro] [Volver a Free]

Al confirmar, el aviso dice «Listo. Tu cuenta pasa a Free el 27 de diciembre de 2026.», la tarjeta dice «Tu cuenta vuelve
a Free el 27 de diciembre de 2026.» y la pestaña Plan ofrece **Reanudar suscripción** hasta ese día. **Cancelar
suscripción** en `/billing` muestra la misma vista previa de lo que se pausará.

### Qué se pausa ese día, y en qué orden

Cuando termina el período, el backend hace que la empresa quepa en el plan gratis, en este orden:

1. Las **invitaciones pendientes**, de la más nueva a la más vieja, se cancelan.
2. Los **miembros** que entraron de últimos quedan en pausa (nunca el dueño). En Miembros dicen «En pausa por el plan»,
   con una (i) que lo explica. No ocupan asiento y conservan todo lo que tenían.
3. Los **espacios de cliente** de una agencia, del más nuevo al más viejo, quedan en pausa. Nadie entra; no se borra nada
   de adentro.

Las personas afectadas reciben un aviso: el dueño lee qué no cupo (abre `/billing/plans`) y cada miembro en pausa lee que
su acceso está en pausa por el plan (abre **Mi cuenta > Empresas**).

Todo vuelve solo cuando la empresa pasa a un plan con espacio. Para traer antes a una persona, abre el menú de su fila en
Miembros y elige **Reactivar**: ocupa un asiento libre, y si no hay, el diálogo lo dice y la hoja de planes de la app
ofrece **Cambiar de plan**.

¿Cuál elijo? Dejar que elija el backend, o elegir tú: si importa quién se queda, quita o pausa tú antes de ese día (los
enlaces del diálogo llevan directo); si no, deja que el backend pause a los más nuevos. Pausar en vez de borrar, y a los
más nuevos primero, es el estándar de la industria al bajar a gratis (Slack conserva el historial, Atlassian y Vercel te
piden elegir o pausar lo que sobra).

## Cancelar y reanudar

**Cancelar suscripción** pide confirmación y, si la persona quiere, un motivo (muy caro, le falta algo, no la usa, se
pasa a otra cosa, otro) y un comentario de hasta 500 caracteres. Ambos son opcionales y ayudan al dueño de la app a
entender por qué se van. Estándar de la industria: preguntar es común, obligar a responder no, por eso el motivo siempre
se puede omitir.

Cancelar nunca corta el acceso: la suscripción **termina al final del período**. La pantalla lo dice: «Suscripción
cancelada. Conservas el acceso hasta el 27 de diciembre de 2026». Hasta entonces el estado es **Termina pronto** y el
botón es **Reanudar suscripción**. Reanudar borra la cancelación y el plan se renueva como siempre; reanudar no cobra
nada. Si el proveedor ya la había terminado y no puede volver a cobrar, la página lo dice: «Tu plan sigue, pero ya no se cobra solo»,
con **Pagar ahora**. Si el proveedor no contesta, nada cambia y la página dice que lo intentes de nuevo. La suscripción de una empresa que está por cerrarse no se puede reanudar (la empresa debe cancelar antes el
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

- **El plan no permite más** (el backend responde 402): existe un plan mejor, así que ofrece **Cambiar de plan**. Cuando lo
  que falta es un asiento de un plan que se paga por persona, ofrece **Comprar 1 asiento más** con su precio.
- **Un conteo que vuelve a empezar** (429 por una cuota): ningún plan lo arregla ahora, así que solo dice cuándo vuelve a
  empezar el conteo. El «demasiadas solicitudes» común no es una cuota y conserva su propio texto.

## La plataforma: `/platform/subscriptions`

Para quien tiene los permisos de las suscripciones (leer: `subscription.get_all`; regalar: `subscription.create`;
cambiar: `subscription.update`). La lista muestra la empresa (o el usuario, en una app de una sola empresa), su dueño, el
plan, el estado, el fin del período y cómo se renueva; un plan que se paga por persona muestra también sus asientos. La
búsqueda y los filtros (estado, plan) los hace el backend.

El menú de cada fila, y la tarjeta **Plan** de la página de una empresa, ofrecen:

- **Regalar un plan.** Un **plan de cortesía**: la empresa lo usa y no paga nada. Está en la sección siguiente.
- **Cambiar de plan.** Solo para una cortesía: la mueve a otro plan, o cambia cuántas personas caben, sin pago. Quien paga
  cambia su plan y sus asientos desde su propia cuenta (`409 paid_subscription`), porque eso cobra dinero.
- **Alargar el final.** Fija el último día del período. Debe ser un día posterior a hoy. Una cortesía sin fecha de fin no lo
  ofrece: no hay día que mover.
- **Cancelar al final del período.** Pide confirmación; la empresa conserva el plan hasta entonces.
- **Terminar ya.** Cancela de inmediato y no se devuelve nada. Pide escribir antes el nombre de la empresa (o el correo
  del usuario), porque no se puede deshacer.

¿Cuál elijo? Para detener a un cliente: cancela al final si se va en buenos términos (conserva lo que pagó); termina ya
solo por abuso o por error. Ambas son estándar en las consolas de cobro; escribir el nombre antes de lo destructivo es
una protección común.

Todo vuelve a preguntar en el servidor, y un error siempre muestra un texto escrito por la web para su código, nunca el
mensaje del backend.

### Regalar un plan: el plan de cortesía

Úsalo cuando alguien deba tener un plan sin pagar: tu propia empresa, un aliado, un cliente al que quieres compensar, alguien
que prueba. El diálogo pide tres cosas: **a quién**, **qué plan** y **cuánto dura**. Una línea dice el resto: «No se cobra nada.
Si la empresa compra un plan, la cortesía termina». La lista de planes tiene todos los que están a la venta, públicos o
privados; un plan archivado nunca aparece, aunque haya muchos.

**¿Cuál elijo?** Las tres formas son las que usan los productos de cobro (Chargebee la llama suscripción de cortesía; Stripe la
hace con un cupón del 100 %), así que es estándar de la industria:

| Elige…               | Qué pasa                                                                | Sirve para                                                 |
| -------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------- |
| **Sin fecha de fin** | Se renueva solo, gratis, hasta que lo termines. Es la que viene elegida | Tu propia empresa, un socio, un aliado                     |
| **Hasta una fecha**  | Termina el día que elijas                                               | Un piloto de tres meses, un premio, un gesto tras un fallo |
| **Un periodo**       | Dura un periodo del plan, por ejemplo un mes                            | Probar una vez un plan más grande                          |

**Personas** es opcional: cuántas caben con el regalo, en cualquier plan. Con 10 entran diez personas; vacío, vale el límite del
plan. Sale solo donde la app cuenta las personas de una empresa.

Si dudas entre una fecha y sin fin: elige una fecha. Después la puedes mover con **Alargar el final**, y nadie olvida un plan
gratis que dura años.

**Lo que ves tú.** La lista y la página de la empresa muestran la etiqueta **Cortesía** junto al plan, su final (o «Sin fecha de
fin») y «Sin cobro». En las [métricas del negocio](business-metrics.md) cuenta en «Cortesías activas», nunca en los ingresos.

**Lo que ve quien lo recibió.** Su página de facturación dice «Tienes el plan Pro gratis, regalo de la plataforma» y hasta
cuándo, con un botón a los planes. No hay próximo pago, ni tarjeta, ni nada que cancelar o reanudar, porque no hay nada que
pagar. Ningún banner le pide nada. Recibe todo lo que tiene el plan, también sus créditos de cada período.

**Cuando compra un plan**, ocupa el lugar del regalo de inmediato: la pantalla y el pedido lo dicen antes de pagar. Es una
compra nueva, no un cambio de plan, así que no hay nada que acreditar y no se ofrece la prueba gratis.

**Para quitarlo:** **Terminar ya** o, si no tiene fecha de fin, **Cancelar al final del período**, que es más amable. Una cortesía
con fecha termina sola ese día. En cualquier caso la empresa vuelve al plan gratis, con las mismas reglas de cualquier otra ([qué se pausa ese día](#qué-se-pausa-ese-día-y-en-qué-orden)).

## Cuando una empresa se suspende o se cierra

Cuando la plataforma suspende o cierra una empresa, quienes estaban dentro pierden la sesión en la siguiente petición.
Llegan a la página de inicio de sesión con un aviso: «La empresa en la que estabas fue suspendida. Se cerró tu sesión» (o
«cerrada»). El aviso sale una vez, e iniciar sesión de nuevo sirve para sus otras empresas. Si la campana o la billetera se enteran
primero (consultan al backend solas), la sesión termina ahí y la siguiente página de inicio de sesión igual dice por qué:
la web guarda el motivo cinco minutos en una cookie pequeña (`tenshi_ended`, httpOnly, solo la palabra).

Lo mismo pasa dentro de un espacio de cliente que su agencia pausó: la siguiente página lleva al inicio de sesión con «Su
agencia pausó el espacio de cliente en el que estabas, así que por ahora nadie puede entrar». Quien intenta cambiarse a un espacio en pausa desde una página
vieja llega a **Mi cuenta > Empresas** con un aviso. Ahí un espacio en pausa sale en gris, con «En pausa» y una (i) que
dice quién lo reanuda, y no se puede entrar.

## Errores que puedes ver

| Situación                                    | Qué dice la pantalla                                                                          |
| -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Reanudar algo que no está por terminar       | No hay nada que reanudar: la suscripción no está marcada para terminar.                       |
| Deshacer un cambio que ya no está programado | No hay ningún cambio de plan en espera.                                                       |
| Un plan que ya no se vende                   | Ese plan o precio no se puede elegir ahora. Elige otro.                                       |
| Cancelar lo que ya terminó                   | Esa suscripción ya terminó.                                                                   |
| Un cambio que cobraría, sin forma de pagar   | «Este cambio cobra dinero y todavía no hay cómo pagar aquí. No se cambió nada.»               |
| Un límite del plan                           | El aviso de límites, con o sin **Cambiar de plan**.                                           |
| Un plan más chico que no alcanza             | El aviso «Pro no alcanza para lo que tienes ahora», una frase por límite.                     |
| Reactivar a un miembro sin asiento libre     | «Tu plan no tiene asientos libres (5 de 5 en uso).» y **Cambiar de plan**.                    |
| Menos asientos que personas                  | «No hay un asiento para todos», cuántas personas sobran y un enlace a Miembros.               |
| Cambiar o cancelar un plan de regalo         | Tu plan es gratis, así que no se renueva ni se cambia. Otro se compra en la página de planes. |

Cada cambio que se envía lleva una clave de idempotencia, así que pulsar dos veces, o reintentar tras una falla de red,
nunca lo hace dos veces.
