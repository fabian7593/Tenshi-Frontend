# Pagar: el checkout, la página de regreso y los términos

Cómo paga un cliente en la web, paso a paso, y qué tienes que configurar para que funcione. Existe solo donde el backend
tiene los módulos **billing** y **payments** con al menos un proveedor activo. Sin ellos no hay `/billing/checkout`: la
dirección responde 404 y ninguna pantalla enlaza a ella. Las apps de una empresa (`single`) y de varias (`multi`) se
comportan igual; solo cambia quién paga (el usuario, o el dueño o un admin de la empresa).

> Toda forma que el backend puede pedir está abierta: la página alojada (`redirect`), 3-D Secure (`authenticate`), un formulario
> del proveedor dentro de la página (`embedded`) y la transferencia (`manual_instructions`). Cualquier otra que el backend invente
> dice «Esta forma de pagar no está disponible aquí» y nunca se muestra como pagada.

## La pantalla única: `/billing/checkout`

Cinco cosas terminan en la misma pantalla, así el cliente la aprende una sola vez:

| Lo que hace el cliente                                     | Dirección                                              | Lo que muestra el resumen (todas las cifras vienen del backend)                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Compra un plan                                             | `/billing/checkout?kind=buy&plan=pro&price=2`          | El plan, el periodo, lo que descuentan el cupón y el saldo a favor, y el total                                                               |
| Compra un plan que se paga por persona                     | `/billing/checkout?kind=buy&plan=team&price=5&seats=5` | Los asientos y lo que cuesta cada uno: «5 asientos × $7», y el total                                                                         |
| Agrega [asientos](subscriptions.md#los-asientos) a su plan | `/billing/checkout?kind=seats&seats=5`                 | Cuántos agrega y hasta cuándo quedan pagados, lo que se cobra hoy y lo que pagará después                                                    |
| Cambia a un plan más caro (paga la diferencia)             | `/billing/checkout?kind=change&price=3`                | El precio, el crédito del tiempo no usado y lo que se cobra hoy                                                                              |
| Paga el próximo período a mano, o uno atrasado             | `/billing/checkout?kind=renew`                         | Lo que cuesta el próximo periodo (`subscription.next_charge`), nunca el primer precio del plan: una suscripción anual muestra y cobra el año |
| Empieza una prueba gratis con tarjeta al inicio            | `/billing/checkout?kind=trial&plan=pro&price=1`        | «Se cobra hoy: $0», el día del primer cobro y cuánto será                                                                                    |

Nunca escribes estas direcciones: los botones **Elegir {plan}**, **Cambiar a {plan}**, **Pagar ahora** y **Elegir cómo pagar**
llevan allí. **La web no calcula nada: cada cifra se le pide al backend antes de que alguien pague**, y es la que se va a cobrar. La
primera compra también se cotiza (`GET /me/subscription/quote`), con sus asientos, su cupón, el saldo a favor y sus fechas, y un [paquete de
créditos](credits.md#2-los-paquetes) igual (`GET /me/credits/packs/:id/quote`).

### Lo que dice el pedido antes de pagar

| Línea                  | Cuándo aparece                                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Precio**             | Solo cuando algo se descuenta                                                                              |
| **Cupón SAVE10** − $10 | Aplica un cupón: uno que la cuenta [canjeó antes](#cupones), o el que se escribe aquí                      |
| **Saldo a favor** − $5 | La empresa tiene [dinero a favor](subscriptions.md#el-saldo-a-favor). Se descuenta solo                    |
| **Periodo**            | Desde cuándo y hasta cuándo queda pagado el plan; «Un solo pago, sin vencimiento» en un precio de por vida |
| **Se cobra el…**       | Solo en una prueba gratis: el día del primer cobro y su monto, ya con el cupón y el saldo descontados      |
| **Total de hoy**       | Lo que se cobra al presionar el botón. El botón dice la misma cifra                                        |

Cuando la compra reemplaza un plan que la cuenta ya tiene, una frase bajo el total dice qué pasa con ese plan
([cuál, y cuándo](subscriptions.md#un-plan-por-adelantado-o-pagado-una-vez-para-siempre)).

**Si el total es 0, no se pide tarjeta.** El saldo o un cupón lo cubre todo (o la prueba no necesita tarjeta): la página dice «Hoy no pagas
nada, así que no te pedimos cómo pagar», y el botón dice **Activar mi plan** o **Empezar la prueba gratis**. Si el
monto cambió mientras tanto, el backend lo rechaza y la página dice «No se cobró nada».

**Si no hay nada que pagar** (el plan se acaba de comprar, o se renueva solo) no hay botón: la página lo dice y lleva a la
suscripción.

Quien tiene un [plan de cortesía](subscriptions.md#regalar-un-plan-el-plan-de-cortesía) compra como un cliente nuevo, con una línea
más en el resumen: «Al pagar, este plan reemplaza al gratis que tienes ahora».

La pantalla tiene el resumen, las formas de pagar y **un** botón. Las formas salen de `GET /plans` (`payment_providers`):
primero las tarjetas (Stripe, Tilopay), luego PayPal, y el proveedor de prueba (`fake`) solo cuando el backend lo tiene
activo. Cada forma dice si renueva sola o si el cliente paga cada período.

Quién puede pagar: el dueño y quien tenga `organization.billing` (en una app de una empresa, el usuario). Los demás ven
una línea que dice a quién pedírselo, sin botón. Ocultar el botón es comodidad: cada acción vuelve a pedir el
permiso y el backend decide.

## Qué pasa cuando el cliente pulsa el botón

1. La web envía la petición al backend con una cabecera `Idempotency-Key` hecha para este intento.
2. El backend responde con el pago y lo que sigue (`next_action`). La web lo sigue:

| El backend dice                                 | La web hace                                                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `next_action: none` y `succeeded`               | Muestra «Pago confirmado» (el único éxito que existe)                                                                    |
| Una suscripción y **ningún** pago (`null`)      | También listo: no había nada que cobrar (un cambio sin costo). Nunca se lee como pago fallido                            |
| `refunded` o `partially_refunded`               | Un neutro «Este pago fue reembolsado». Nunca un éxito: el dinero volvió                                                  |
| `redirect`                                      | Va a la página de pago del proveedor (solo `https`, o `http` en esta máquina para desarrollo)                            |
| `authenticate`                                  | El banco pide confirmar (3-D Secure) y la página de regreso le pregunta al backend                                       |
| `embedded`                                      | El formulario de la tarjeta del proveedor dentro de la página y la página de regreso pregunta                            |
| `manual_instructions`                           | Los datos de la transferencia y la subida del comprobante; el pago sigue `pending` hasta aprobarse                       |
| Cualquier otra                                  | «No disponible aquí». Nunca un éxito                                                                                     |
| `failed`                                        | Dice por qué (el código del backend, en el idioma del cliente) y ofrece **Intentar de nuevo**                            |
| `unknown`                                       | «Estamos confirmando tu pago. No vuelvas a pagar.»                                                                       |
| `409` con `reason: payment_being_verified`      | El mismo texto que `unknown`: otro pago de la persona tiene un resultado desconocido                                     |
| Cualquier otro `409` (sin `reason`)             | Un error común: el pago no puede dar ese paso. Después de cancelar, la web lee el pago para decir cómo terminó de verdad |
| `502` con `reason: provider_refused`            | El proveedor dijo que no: «No se cobró nada. Prueba otra forma de pago». El intento terminó                              |
| `503` con `reason: provider_not_configured`     | Esa forma de pagar todavía no tiene claves: «No se cobró nada: elige otra»                                               |
| Sin respuesta (red, tiempo, cualquier otro 5xx) | «No recibimos respuesta y el pago anterior puede haberse hecho.» Se puede repetir el intento                             |

### Por qué hay una clave por intento

Un pago debe ocurrir **una vez** aunque el cliente haga doble clic, se corte la conexión después de cobrar la tarjeta o el
navegador reintente. La clave es la prueba: el backend recuerda la respuesta de una clave, así que la misma clave devuelve
el primer resultado en vez de cobrar otra vez. La regla de la web:

- Un clic mientras la primera llamada sigue en curso se ignora (un pago por doble clic).
- La clave se guarda **junto con los datos del intento** (la forma de pagar, la tarjeta de prueba) en la pestaña
  (`sessionStorage`, un lugar por dirección de checkout). El backend responde `422` a la misma clave con otros datos, así
  que un reintento debe enviar **exactamente** la misma clave y los mismos datos.
- Cuando **no llegó respuesta** (se cayó la red entre el navegador y la web, un tiempo agotado, un 5xx que no dice que no se cobró nada) la clave se queda.
  La página dice que el pago anterior puede haberse hecho, los selectores de la forma de pagar quedan bloqueados, y pulsar
  otra vez envía la **misma** clave con los **mismos** datos: no se cobra dos veces. Recargar o volver atrás encuentra el
  intento otra vez.
- Cuando el backend **sí respondió** (pagó, rechazó, falló, desconocido, `409`, o un `502` o `503` que dice que no se cobró nada), el intento terminó y la clave se olvida. El
  siguiente usa una clave **nueva**, porque un nuevo intento tras un fallo es un pago nuevo. Otro plan tiene su propio
  lugar, así que elegir otro plan a propósito nunca reutiliza la clave del primero.
- Cuando la web **rechaza la llamada en su puerta** porque otra pestaña cambió de empresa (la ventana «Esta página quedó
  desactualizada»), la llamada no llegó a nada y no se cobró nada: el intento también terminó y el siguiente usa una clave
  nueva.
- Las llamadas que cobran tienen su propio plazo, `TENSHI_API_PAYMENT_TIMEOUT_MS` (30 segundos por defecto): mayor que los
  15 segundos que el backend espera al proveedor (`PAYMENTS.TIMEOUT_MS`), para que la web nunca se rinda antes de que el
  backend responda.
- Otra petición con una clave vieja la rechaza el backend con `422`.

Es el estándar de la industria en pagos (Stripe, PayPal y Tilopay trabajan con claves de este tipo).

## La página de regreso: `/billing/return`

Después de pagar en la página del proveedor, el cliente vuelve a `/billing/return?payment=PAY-…`. **Volver no es una
confirmación**: cualquiera puede escribir esa dirección. La página solo le cree al backend, que supo el resultado por el
proveedor (un webhook firmado, o leyendo el pago al proveedor).

Qué hace la página:

1. **Siempre, una vez, al llegar**, llama `POST /me/payments/:id/confirm`: el backend lee el pago al proveedor en ese
   momento. Así un pago de Stripe con el webhook tarde o mal configurado no se queda pendiente. Si la dirección trae las
   claves que Tilopay agrega al guardar una tarjeta (`token`, `code`, `brand`, `crd`, `last-digits`), van dentro de
   `return`; solo esas cinco claves, como textos cortos, y todo lo demás de la dirección se descarta. Sin ellas la llamada
   no lleva `return`.
2. Consulta `GET /me/payments/:id` con esperas crecientes (1 s, 1,6 s, 2,6 s… hasta 8 s) hasta que el pago se resuelve o se
   acaba el tiempo. El tiempo es `TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS` (60 por defecto) y se cuenta **una sola vez, desde
   la llegada**: la llegada se guarda en la pestaña, así que un nuevo render o una recarga no reinicia la cuenta.
3. Antes de rendirse llama `confirm` una última vez.
4. Muestra «Pago confirmado» **solo** cuando el backend dice `succeeded`. Un pago reembolsado tiene su propia vista neutra.
   Los pagos fallidos muestran el motivo y un enlace para elegir otra vez. `unknown` dice que no se vuelva a pagar. Al
   acabarse el tiempo: «Seguimos confirmando tu pago; puedes salir de esta página, te avisaremos.»
5. **Un intento rechazado no es el final** mientras la página del proveedor siga abierta: el pago viene como `pending` o
   `requires_action` con un `failure_reason`. La página dice «El último intento no funcionó» con el motivo, e **Intentar de nuevo** lleva
   al mismo pago, donde el cliente sigue con otra tarjeta. Nada se compra dos veces.
6. **Un pago puede llegar tarde para cambiar el plan** (la empresa ya tiene otro). El dinero no se pierde: queda como
   [saldo a favor](subscriptions.md#el-saldo-a-favor), y la página lo dice junto a «Pago confirmado»: «Tienes $49 a favor».

La página de regreso también queda abierta mientras la compuerta de los términos está puesta (ver abajo): un pago a medias
debe poder confirmarse.

### Qué poner en `PAYMENTS.RETURN_URL` y `PAYMENTS.CANCEL_URL` (backend)

Estas dos direcciones están en la configuración del **backend** (`PAYMENTS`). El proveedor manda al cliente a ellas.

| Ajuste                | Valor                                         | Por qué                                                                   |
| --------------------- | --------------------------------------------- | ------------------------------------------------------------------------- |
| `PAYMENTS.RETURN_URL` | `<origen de la web>/billing/return`           | El backend agrega `?payment=<referencia>`. Es la página que sigue el pago |
| `PAYMENTS.CANCEL_URL` | `<origen de la web>/billing/plans?canceled=1` | El cliente salió sin pagar: cae en los planes con «No se cobró nada»      |

`<origen de la web>` es la misma dirección que `TENSHI_FRONTEND_ORIGIN`, con `https` en producción. Proveedores como PayPal
y Tilopay piden registrar estas direcciones también de su lado.

## ¿Cuál elijo? (para quien arma la app)

| Forma               | Lo que ve el cliente                                                   | Los datos de la tarjeta tocan tus servidores | Sirve para                                          | Estándar de la industria |
| ------------------- | ---------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------- | ------------------------ |
| **Redirect**        | La página del proveedor y luego de vuelta a tu web                     | No                                           | Casi todos los proyectos; el menor trabajo y riesgo | Sí                       |
| Formulario embebido | El formulario de la tarjeta dentro de tu página (iframe del proveedor) | No (es el iframe del proveedor)              | Cuando la imagen de la página importa mucho         | Sí                       |
| 3-D Secure          | La confirmación del banco, en el marco del proveedor                   | No                                           | Todo pago con tarjeta donde el banco lo pida        | Sí (SCA/PSD2)            |
| Transferencia       | Datos para pagar fuera de la web y un comprobante para subir           | No                                           | Mercados donde las tarjetas son raras               | Sí                       |

La página alojada (redirect) es la opción que deja tu alcance **PCI** lo más pequeño posible: el número de la tarjeta se
escribe en el sitio del proveedor y tu web y tu backend nunca lo ven. El formulario embebido también es **SAQ A**, porque el
iframe es del proveedor. Por eso la web no tiene campo para el número de tarjeta.

### Pagos de prueba (desarrollo)

El proveedor `fake` del backend no cobra nada. Cuando está activo, la pantalla muestra un selector **Tarjeta de prueba**:

| Tarjeta de prueba                     | Token                  | Lo que responde el backend                                                                   |
| ------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------- |
| Página del proveedor de prueba        | (redirect)             | El mismo flujo que un proveedor real                                                         |
| Tarjeta que funciona                  | `fake_tok_success`     | `succeeded` al instante                                                                      |
| Tarjeta rechazada                     | `fake_tok_decline`     | `failed` con `card_declined`                                                                 |
| Se cobró, pero se perdió la respuesta | `fake_tok_timeout`     | `unknown`                                                                                    |
| La petición nunca llega               | `fake_tok_unreachable` | `200` con `unknown`; luego los pagos nuevos se rechazan con `409 payment_being_verified`     |
| Tarjeta que pide confirmación         | `fake_tok_3ds`         | `requires_action` con `authenticate` y la `url` de una página del banco con Aprobar / Fallar |
| Página de prueba dentro de esta       | (embebida)             | `embedded` con el `iframe_url` de una página del backend                                     |

Sin el proveedor `fake` no hay selector. En producción nadie lo ve a menos que el backend tenga ahí el proveedor de prueba.

Dos cosas que conviene saber del proveedor de prueba:

- La opción **página alojada** va a una página que sirve el backend (`COMPANY.BACKEND_HOST` + `/payments/fake/checkout`, o
  `PAYMENTS.PROVIDERS.FAKE.CHECKOUT_URL` si está puesto) con los botones **Pagar y guardar la tarjeta**, **Pagar una vez**,
  **Rechazar** y **Cancelar**. Cada botón devuelve al cliente a `/billing/return`, que le pregunta al backend. «Pagar una vez»
  no guarda la tarjeta, así que la suscripción se renueva a mano.
- «La petición nunca llega» es un caso del **backend** (su proveedor no responde): la respuesta es `unknown` y se le dice al
  cliente que no vuelva a pagar. El caso en que la llamada no llega a la web (se cae la red entre el navegador y la web) es
  otro: se prueba cortando la llamada, y termina en «No recibimos respuesta» con la misma clave.

## Pagar dentro de la página: 3-D Secure y el formulario de tarjeta

El backend dice por qué camino va cada pago (`next_action`). Además de la página alojada (`redirect`), la web abre otros tres:

| `next_action`         | Lo que ve el cliente                                                                                                                     | Quién dibuja el formulario      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `authenticate`        | El banco pide confirmar el pago (3-D Secure): se abre el marco del proveedor, o la página del banco si hay una `url`                     | El proveedor (su SDK o marco)   |
| `embedded`            | El formulario de la tarjeta del proveedor dentro del checkout (Payment Element de Stripe). El cliente pulsa **Pagar ahora** en la página | El proveedor (iframe)           |
| `manual_instructions` | Los datos de una transferencia y un lugar para subir el comprobante (abajo)                                                              | Nadie: el dinero se mueve fuera |

Las reglas que lo mantienen seguro, iguales para todo proveedor:

- El SDK de un proveedor se abre solo cuando el backend da un `client_secret` **y** una clave pública (la trae la respuesta, o
  `GET /plans` la da en `payment_providers[].public_config.publishable_key`). Sin las dos, la web sigue la `url` de la
  respuesta (una página del proveedor) y, si tampoco hay, dice «No se pudo abrir esta forma de pagar» y ofrece otra. Nunca se
  muestra como pagado.
- El resultado nunca se toma del SDK ni del mensaje de un marco. Cuando el banco o el formulario terminan, el cliente va a
  `/billing/return`, que le pregunta al backend, y solo `succeeded` es un éxito.
- El número de la tarjeta se escribe en el iframe del proveedor: nunca llega a tu web ni a tu backend (**PCI SAQ A**, el nivel
  más bajo). La web no tiene campo de tarjeta.
- El código del SDK se carga **solo** en el checkout y en la página de regreso, y la Content-Security-Policy de esas dos páginas
  es la única que abre los dominios de los proveedores (abajo). Todo lo demás conserva la política estricta.
- Cambiar de idea es limpio: **Pagar de otra forma** cancela el pago que espera (`POST /me/payments/:id/cancel`) antes de que el
  cliente elija otra vez, así no queda nada pendiente. El backend le pregunta primero al proveedor, así que al cancelar puede descubrir que
  el pago **ya se había cobrado** (`succeeded`) o que todavía nadie lo sabe (`unknown`). Entonces el formulario nunca vuelve: la web abre
  la página que sigue ese pago y dice «No vuelvas a pagar».
- La clave del intento y sus datos (forma de pagar, cupón) siguen juntos, como arriba.

### Qué proveedor usa qué flujo (decisiones que puedes cambiar en `provider-adapters.ts`)

Es el único archivo que conoce nombres de proveedores; el resto de la web habla de flujos.

| Proveedor       | Flujo que pide la web                                                                                            | Por qué                                         |
| --------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Stripe          | `embedded` (Payment Element) cuando se conoce la clave pública y no es una prueba con tarjeta; si no, `redirect` | Estándar de la industria; la tarjeta no te toca |
| PayPal          | `redirect`                                                                                                       | Su propia página de aprobación                  |
| Tilopay         | `redirect`                                                                                                       | Su propia página                                |
| Prueba (`fake`) | `redirect` (página alojada), `embedded` (un marco) o una tarjeta de prueba (`direct`)                            | Solo desarrollo                                 |
| Manual          | `manual` (transferencia con comprobante)                                                                         | Mercados donde las tarjetas son raras           |

**¿Cuál elijo?** Si tus clientes tienen tarjeta: Stripe `embedded` los deja en tu página; si quieres el menor trabajo, deja
`redirect`. PayPal y Tilopay no piden nada de ti en la web. Un flujo con el token de la tarjeta escrita en un campo tuyo no se
ofrece a propósito: pondría el número de la tarjeta en tu página.

### Content-Security-Policy y los dominios de los proveedores

El checkout y la página de regreso le preguntan al backend qué proveedores ofrece (`GET /plans`, guardado 30 segundos en el
proxy) y abren **solo** los dominios de esos proveedores en su política: Stripe (`js.stripe.com`, `api.stripe.com`,
`hooks.stripe.com`, `m.stripe.network` para scripts y marcos), PayPal y Tilopay solo como destino del formulario. El marco del
proveedor de prueba es el origen de la API del backend.

La política es de la página que el navegador **cargó**, no de la dirección que muestra. Por eso quien llega al checkout recibe siempre una
página entera nueva, también con las flechas de atrás y adelante: sin eso, el formulario de Stripe se quedaba en blanco hasta pulsar
F5. En tus propios botones usa `CheckoutLink` (`features/billing`), la única forma de escribir esa dirección; y si una página llega
por otro camino, el servidor le pide al navegador que la cargue de nuevo.

> **Las páginas del proveedor de prueba.** El backend las sirve en `COMPANY.BACKEND_HOST` (o en
> `PAYMENTS.PROVIDERS.FAKE.CHECKOUT_URL` si está puesto). En desarrollo pon `COMPANY.BACKEND_HOST` con la dirección del
> backend (por ejemplo `http://localhost:4020`) para que abran las páginas de prueba alojada, embebida y de 3-D Secure, y para
> que la política permita el marco.

## Pagar por transferencia

Cuando el backend tiene el proveedor **manual** (`PAYMENTS.PROVIDERS.MANUAL`), el checkout lo ofrece como forma de pago. Al pulsar
el botón se crea un pago que espera (`pending`) y la pantalla pasa a la transferencia:

1. Los **datos** que da el backend: el monto, la **referencia** que el cliente escribe en el concepto y los datos del banco o
   de SINPE (cada campo con su botón **Copiar**). Se usa el primer método activo del backend.
2. El cliente **sube el comprobante** (PNG, JPG, WEBP o PDF, hasta 5 MB: el mismo límite de `PAYMENTS.PROOF_MAX_MB`), con
   barra de progreso. La web revisa tipo y tamaño, y el backend los revisa otra vez. Un comprobante que no se aceptó se puede
   reemplazar.
3. El pago sigue `pending` y la pantalla dice **«Tu comprobante está en revisión»** con las horas que prometes
   (`PAYMENTS.MANUAL_REVIEW_HOURS` de la web, 48 por defecto; `0` no promete tiempo).
4. Un administrador lo **aprueba** o lo **rechaza** en la plataforma. Aprobado: el pago es `succeeded`, el plan empieza y se
   avisa al cliente. Rechazado: el pago es `failed` con «El comprobante no fue aceptado» y el cliente empieza de nuevo. Mientras
   tanto el cliente sigue el pago en **Mis pagos**.
5. Mientras el pago espera el comprobante, **Cancelar este pago** lo cierra.

Cómo la revisa el administrador está en [Pagos de la plataforma](platform-payments.md#aprobar-o-rechazar-una-transferencia). Para probar todas las formas de pagar con las llaves de prueba de los proveedores: [guía del sandbox](payments-sandbox.md).

La subida pasa por una ruta de la web (`/billing/payments/:id/proof`) que revisa el origen, la sesión, el permiso y el tamaño
antes de enviarla al backend con la clave de API, que el navegador nunca ve.

## Cupones

Un cupón es un código que da el proyecto (una oferta). La web **nunca calcula un descuento**: se lo pregunta al backend y escribe lo
que responde.

| Dónde                                        | Qué pasa con el código                                                                                                 |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Al comprar un plan** («¿Tienes un cupón?») | El pedido se cotiza de nuevo con el cupón (`&coupon=` en la dirección) y el pago lo canjea. Hasta entonces no se gasta |
| **Al pagar el próximo periodo**              | Se canjea al aplicarlo: queda guardado en la cuenta y descuenta este pago                                              |
| **Mis pagos**, tarjeta **Cupones**           | Se canjea (`POST /me/coupons/redeem`) y espera los próximos pagos                                                      |

- **Un cupón por pago**, y los de la cuenta van primero. Por eso «¿Tienes un cupón?» no aparece cuando un cupón de la cuenta ya baja
  el pedido.
- **Algunos cupones son solo para algunos planes.** La tarjeta **Cupones** lo dice: «Solo para Pro y Team». Esos no descuentan nada de un
  paquete de créditos.
- Las razones por las que se rechaza un código se dicen en el idioma del cliente: no existe, venció, no tiene usos, no vale
  para este plan.
- **Cuando el proveedor cobra el plan solo** (Stripe, PayPal «automatic»), cobra su precio completo. Si un cupón baja el próximo cobro, el
  proveedor deja de cobrar y el cliente paga el monto menor cuando llega el aviso. La tarjeta **Cupones** lo dice antes de que
  alguien canjee.
- Con `PAYMENTS.COUPONS` apagado (`tenshi-frontend-config.json`) nada de esto se muestra; el backend sigue decidiendo.

## Mis pagos, recibos y datos de facturación

Tres pestañas más junto a **Uso** (solo aparecen cuando hay una forma de pagar y la persona administra la facturación; las
demás no ven nada y las direcciones responden 404):

| Pestaña                  | Dirección                                    | Qué tiene                                                                                                                                                                                                               |
| ------------------------ | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Pagos**                | `/billing/payments`, `/billing/payments/:id` | Cada pago con su estado; búsqueda por referencia y filtro por estado. El detalle tiene las líneas, la razón del fallo, **Continuar a la página de pago** o **Cancelar** mientras espera, y el panel de la transferencia |
| **Recibos**              | `/billing/receipts`, `/billing/receipts/:id` | Los 100 recibos más nuevos (el backend no los filtra); el detalle tiene las líneas, el descuento y el crédito, y **Descargar PDF** (la web lo entrega, sin clave en el navegador)                                       |
| **Datos de facturación** | `/billing/details`                           | Razón social, identificación tributaria y dirección que van en los **próximos** recibos (el país se elige por su nombre). Un recibo ya emitido nunca cambia. Solo el dueño o un admin edita; los demás leen             |

El estado de un pago es siempre el del backend: un pago está **Pagado** solo cuando dice `succeeded`.

## Métodos de pago: `/billing/payment-methods`

Una cuarta pestaña de dinero, **Métodos de pago**, lista las tarjetas y billeteras a las que se cobran las renovaciones
(backend 2.1, `/me/payment_methods`). Aparece donde algún proveedor activo puede guardar un método (`GET /app/capabilities`
`billing.payment_methods`); con solo transferencia bancaria no hay nada que guardar y la pestaña no está.

| Qué                            | Cómo funciona                                                                                                                                                                                                                                                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Principal**                  | La que se cobra en las renovaciones. El primer método guardado queda como principal, y también la tarjeta que guarda un pago. Solo una.                                                                                                                                                                                       |
| **Respaldo**                   | Opcional, como máximo uno. Cuando el banco rechaza la principal, se intenta **una vez** con el respaldo en el mismo intento, así el servicio no se corta.                                                                                                                                                                     |
| **Agregar**                    | **Agregar método de pago** abre el formulario del proveedor (el Payment Element de Stripe en modo de guardado, la página de Tilopay). No se cobra nada; el banco puede pedir aprobarlo. La misma tarjeta otra vez no se guarda dos veces: la página dice **Esa tarjeta ya estaba guardada**.                                  |
| **Editar**                     | Una tarjeta nunca se edita: su número nunca se guarda. La persona agrega la nueva y elimina la vieja, como hace todo SaaS grande.                                                                                                                                                                                             |
| **Eliminar**                   | Un método normal o el respaldo siempre se pueden quitar. La principal de una suscripción que se renueva sola se queda hasta que otra sea la principal (`409 principal_in_use`), o, si es la única, hasta que se agregue otra o se cancele la renovación (`409 last_method_in_use`). El menú dice por qué antes de intentarlo. |
| **La empresa cambia de manos** | Las tarjetas de quien se va se quitan y no se vuelven a cobrar. El plan sigue hasta el día que ya está pagado, y desde ahí lo paga el dueño nuevo (le llega un aviso). Una tarjeta que ya había guardado pasa a ser la principal.                                                                                             |
| **Vencida, vence pronto**      | Una marca en la tarjeta (30 días antes). Una tarjeta vencida no puede ser principal ni respaldo. Cuando la principal venció, el próximo cobro de **Mi suscripción** también lo dice.                                                                                                                                          |
| **Lo que muestra una tarjeta** | La marca, los últimos 4 dígitos, el vencimiento y la billetera (Apple Pay, Google Pay), como los dice el proveedor. El token queda entre el backend y el proveedor: nadie necesita verlo y ningún SaaS grande lo muestra. Una tarjeta que el proveedor nunca describió dice **Tarjeta guardada**.                             |

**¿Cuál elijo? Solo principal, o principal y respaldo.** Una principal sola es lo que piden casi todas las apps y alcanza
para la mayoría de los clientes. El respaldo vale la pena para un negocio que no puede quedarse sin servicio por una tarjeta
rechazada (una tarjeta de empresa que llegó a su límite): la renovación se intenta con el respaldo de inmediato, en vez de
esperar el siguiente reintento.

Los datos de la tarjeta nunca llegan a la web ni al backend: se escriben en el marco del proveedor y solo vuelve un token
(la forma estándar de quedarse en PCI SAQ A). PayPal y la transferencia no tienen lista aquí: PayPal guarda sus propios
métodos y una transferencia no necesita ninguno.

## Apple Pay y Google Pay

No son proveedores aparte: son billeteras que **Stripe** muestra dentro de su formulario de tarjeta, en los dispositivos
que las tienen (Apple Pay en Safari en un equipo Apple, Google Pay en Chrome con una tarjeta guardada en Google). El backend
dice cuáles están encendidas (`billing.wallets` de `GET /app/capabilities`, desde `PAYMENTS.PROVIDERS.STRIPE.WALLETS`), y el pago
llama a la opción de tarjeta **Tarjeta, Apple Pay · Google Pay (Stripe)**. Un pago o un método guardado con una billetera se
ve como **Apple Pay** o **Google Pay** en la suscripción, los recibos y el historial de créditos.

Para encenderlas: activa Apple Pay y Google Pay en el panel de Stripe (Settings › Payment methods) y registra para Apple Pay
cada dominio donde se sirve la app (`npm run tenshi -- payments stripe-domain <host>` en el backend). Las dos necesitan
HTTPS. **¿Cuál elijo?** Las dos: cuestan lo mismo que una tarjeta en Stripe, y la persona solo ve la que tiene su
dispositivo. Para pruebas locales Google Pay funciona en Chrome con las tarjetas de prueba de Stripe; Apple Pay necesita
Safari y un dominio real.

## Qué cobra una renovación

La suscripción dice su **Próximo cobro** en una frase (`subscription.next_charge`): cuánto, cuándo y quién lo hace. Mira
[el próximo cobro](subscriptions.md#el-próximo-cobro-solo-o-a-mano). **Pagar ahora** aparece cuando el cliente paga a mano
(`charged_by: "customer"`), y cuando el plan está atrasado porque falló la tarjeta guardada (`"saved_method"`); entonces no se ofrece la
transferencia mientras la tarjeta se siga intentando. Cuando un **cambio a un plan menor** espera el fin del periodo y el siguiente periodo ya se pagó, el cambio
ya no se puede deshacer (`409 next_period_paid`) y la pantalla lo dice.

## La prueba gratis y la tarjeta

El backend decide **cuándo** una prueba pide un método de pago (`trial_payment_method` en `GET /app/capabilities`):

|                                    | Prueba **sin** tarjeta al inicio (`end`)                   | Prueba **con** tarjeta al inicio (`start`)              |
| ---------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------- |
| El cliente                         | La empieza con un clic                                     | Guarda una tarjeta en el checkout; hoy no se cobra nada |
| Al terminar                        | Elige cómo pagar (**Elegir cómo pagar**) o el plan termina | Se cobra sola la tarjeta guardada                       |
| Pruebas que se vuelven clientes    | Menos: el cliente debe volver y pagar                      | Más: el primer cobro ocurre solo                        |
| Abuso (varias pruebas por persona) | Más fácil                                                  | Más difícil: pide una tarjeta                           |
| Estándar de la industria           | Sí (freemium, «sin tarjeta»)                               | Sí (lo habitual en suscripciones de Stripe)             |

¿Cuál elijo? Sin tarjeta si quieres la barrera más baja y más registros; con tarjeta si prefieres menos pruebas, pero mejor
calificadas. Es un ajuste del backend: la web lo sigue.

La prueba se pide siempre de forma **explícita** (`trial: true`). Si la persona ya usó su prueba gratis, el backend responde
`409 trial_not_available`: la web dice «Ya usaste tu prueba gratis», refresca los planes y no se cobra nada. Una prueba
nunca se cobra: con la tarjeta al inicio el checkout solo guarda la tarjeta (un pago de 0).

**Los «días gratis» se escriben solo para quien puede tenerlos.** La tarjeta de un plan dice «14 días gratis» cuando su botón empieza la
prueba. Quien ya usó la suya, o paga un plan, ve el precio y nada más, también en `/pricing` con la sesión abierta.

## Términos y privacidad

Cuando el backend los exige (`required_consents` en `GET /app/capabilities`), el registro muestra **una casilla por
texto**, cada una con su enlace. El formulario no envía hasta marcarlas todas; la web envía la versión que publicó el
backend, nunca una propia, y el backend responde `400 consents_required` si falta alguna.

### La compuerta «Acepta los términos para seguir»

Una persona puede no tener un consentimiento en su versión actual: se registró con Google o GitHub (sin formulario), o el
proyecto publicó una versión nueva de sus términos. `GET /me/context` las lista en `consents_missing` y la web pone **una
pantalla** delante de las páginas de la app: «Acepta los términos para seguir», con las casillas que faltan y un botón.
Cuando la persona acepta, las envía (`POST /privacy/consents/batch`, todas o ninguna) y continúa a la página que pidió.

**Dónde se decide.** En el servidor, para **cada** petición que llega a una página (una primera visita y un paso dado
dentro de la app): mientras `consents_missing` no esté vacío, una página de la app no se ejecuta, así que sus datos ni se
leen ni viajan en el HTML, y la persona va a `/accept-terms?returnTo=…` (la dirección se comprueba: solo páginas de la
app). Decidirlo en el navegador ocultaría la página pero igual enviaría sus datos. **Lo deciden las páginas, nunca un
layout**: cada página del shell llama a `requireContext` (directo o por `openPage`), y el marco (el layout del shell, sus
avisos y paneles) usa `requireFrameContext`, la misma sesión sin la compuerta. Un layout no se vuelve a dibujar cuando la
persona pasa de una página a otra, así que una redirección lanzada ahí se quedaría en la copia del marco que guarda el
navegador y se repetiría en cada paso (un bucle en `/accept-terms`). Es la práctica que recomienda Next.js (las
comprobaciones cerca de los datos, no en los layouts), y una prueba lee el código para que siga así. La compuerta deja
abiertas:
`/accept-terms`, el área de la cuenta (incluidas privacidad y cerrar sesión: la ley quiere que la persona pueda ver o
borrar sus datos sin aceptar), `/billing/return` (un pago a medias debe poder confirmarse) y las páginas públicas `/terms`
y `/privacy`.

**Es una compuerta de la interfaz, y es la práctica estándar.** Los servicios grandes también piden aceptar los términos
nuevos al entrar, y siguen cuando lo haces. El registro de **qué versión aceptó cada cuenta** lo guarda el backend
(`POST /privacy/consents/batch` y `consents_missing`), no la web; la web solo pregunta, y el backend aún puede rechazar una
petición por sus propias reglas.

### Las páginas legales: `/terms` y `/privacy`

Las dos son públicas y configurables en `tenshi-frontend-config.json`:

```json
{
  "LEGAL": {
    "TERMS": { "SOURCE": "file" },
    "PRIVACY": { "SOURCE": "link", "URL": "https://example.com/privacy" }
  }
}
```

| `SOURCE` | Qué pasa                                                                                                                                                                                                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `file`   | El texto es `content/legal/<terms o privacy>.<idioma>.md` de tu proyecto, uno por cada idioma que quieras (`terms.pt-BR.md`). Un idioma sin su archivo recibe el del idioma por defecto. Sin ninguno se muestra una plantilla de **ejemplo**, marcada como ejemplo, para que no la publiques sin querer |
| `link`   | La página de tu propio sitio (solo https). La web enlaza a ella (pestaña nueva) y no tiene página propia                                                                                                                                                                                                |

El markdown admite títulos (`#`, `##`, `###`), párrafos, listas, **negrita**, _cursiva_ y enlaces; nunca produce HTML, así
que un texto no puede inyectar un script. El pie del checkout, las casillas del registro y la compuerta enlazan a estas
páginas. Los proveedores de pago piden las direcciones de ambas, así que escribe textos reales antes de abrir al público.

## El plan elegido antes de pagar

Una visitante elige un plan en la página de precios y crea una cuenta. La elección debe seguir a la persona, no al
navegador:

- El registro la envía (`plan_intent`) y el backend la guarda. Quien inicie sesión, en cualquier dispositivo, cae en
  `/billing/plans` con ese plan elegido (en una app de varias empresas, después de «Crear tu empresa»).
- Tras un registro social la elección solo está en una cookie pequeña del navegador; la primera vez que hay sesión la web
  se la entrega al servidor (`PUT /me/plan_intent`) y borra la cookie.
- El plan se olvida (`DELETE /me/plan_intent`) cuando se usa: al suscribirse o al empezar la prueba.
- La cookie es solo un respaldo mientras no hay sesión.

## Lo que la plantilla te deja apagar

Nada de esto se impone a un proyecto (principio: todo es configurable):

| Si tu proyecto…                                                 | Entonces…                                                                                                                                                                                                          |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No tiene módulo billing o payments                              | `/billing/checkout` da 404 y ninguna pantalla enlaza a él                                                                                                                                                          |
| Es `single` o `multi`                                           | Las mismas pantallas; cambia quién paga                                                                                                                                                                            |
| Usa prueba al `end` o al `start`                                | Cambia el botón de la prueba (un clic, o el checkout)                                                                                                                                                              |
| Renueva sola o a mano                                           | Las formas de pago lo dicen; **Pagar ahora** aparece en las que se pagan a mano (por vencer o atrasadas) y cuando falló la tarjeta guardada. Una atrasada que el proveedor reintenta solo lo dice y no tiene botón |
| No tiene `required_consents`                                    | Un registro simple y sin compuerta                                                                                                                                                                                 |
| Apaga `PAYMENTS.COUPONS`                                        | Sin campo de cupón en el checkout ni tarjeta de cupones en Mis pagos                                                                                                                                               |
| No tiene proveedor manual                                       | Sin transferencia ni subida de comprobante                                                                                                                                                                         |
| No hay forma de pagar o la persona no administra la facturación | Sin pestañas de Pagos, Recibos ni Datos de facturación, y sus direcciones dan 404                                                                                                                                  |
| No tiene el proveedor `fake`                                    | Sin selector de tarjetas de prueba                                                                                                                                                                                 |
