# Pagar: el checkout, la página de regreso y los términos

Cómo paga un cliente en la web, paso a paso, y qué tienes que configurar para que funcione. Existe solo donde el backend
tiene los módulos **billing** y **payments** con al menos un proveedor activo. Sin ellos no hay `/billing/checkout`: la
dirección responde 404 y ninguna pantalla enlaza a ella. Las apps de una empresa (`single`) y de varias (`multi`) se
comportan igual; solo cambia quién paga (el usuario, o el dueño o un admin de la empresa).

> Lo que todavía no está abierto (marcado `TODO(2c)` en el código): pagar con 3-D Secure dentro de la página
> (`authenticate`), con un formulario del proveedor dentro de la página (`embedded`) o por transferencia
> (`manual_instructions`). Si el backend pide una de esas, la pantalla dice «Esta forma de pagar todavía no está disponible
> aquí» y nunca muestra un éxito. Los proveedores que solo tienen esas formas no se ofrecen. Hoy todo proveedor se paga en
> su propia página (`redirect`).

## La pantalla única: `/billing/checkout`

Cuatro cosas terminan en la misma pantalla, así el cliente la aprende una sola vez:

| Lo que hace el cliente                          | Dirección                                       | Lo que muestra el resumen (todas las cifras vienen del backend)                                                                                                                                                                         |
| ----------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compra un plan                                  | `/billing/checkout?kind=buy&plan=pro&price=2`   | El plan, el período y el precio                                                                                                                                                                                                         |
| Cambia a un plan más caro (paga la diferencia)  | `/billing/checkout?kind=change&price=3`         | El precio, el crédito del tiempo no usado y lo que se cobra hoy                                                                                                                                                                         |
| Paga el próximo período a mano, o uno atrasado  | `/billing/checkout?kind=renew`                  | El plan y el precio en que está la suscripción (`subscription.price`: una suscripción anual muestra y cobra el año, aunque el plan liste primero el precio mensual). Sin ese precio no hay monto y la pantalla dice que lo fija el plan |
| Empieza una prueba gratis con tarjeta al inicio | `/billing/checkout?kind=trial&plan=pro&price=1` | «Hoy no se cobra nada» y el día del primer cobro                                                                                                                                                                                        |

Nunca escribes estas direcciones: los botones **Elegir {plan}**, **Cambiar a {plan}**, **Pagar ahora** y **Elegir cómo pagar**
llevan allí. La página nunca calcula dinero. Muestra las cifras que da el backend (el precio del plan, la cotización de un
cambio, el precio que ya se paga) y el backend toma el monto del plan, nunca de la petición, así que cambiar la dirección
no cambia lo que se cobra.

La pantalla tiene el resumen, las formas de pagar y **un** botón. Las formas salen de `GET /plans` (`payment_providers`):
primero las tarjetas (Stripe, Tilopay), luego PayPal, y el proveedor de prueba (`fake`) solo cuando el backend lo tiene
activo. Cada forma dice si renueva sola o si el cliente paga cada período.

Quién puede pagar: el dueño y quien tenga `organization.billing` (en una app de una empresa, el usuario). Los demás ven el
resumen y una línea que dice a quién pedírselo, sin botón. Ocultar el botón es comodidad: cada acción vuelve a pedir el
permiso y el backend decide.

## Qué pasa cuando el cliente pulsa el botón

1. La web envía la petición al backend con una cabecera `Idempotency-Key` hecha para este intento.
2. El backend responde con el pago y lo que sigue (`next_action`). La web lo sigue:

| El backend dice                                   | La web hace                                                                                   |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `next_action: none` y `succeeded`                 | Muestra «Pago confirmado» (el único éxito que existe)                                         |
| Una suscripción y **ningún** pago (`null`)        | También listo: no había nada que cobrar (un cambio sin costo). Nunca se lee como pago fallido |
| `refunded` o `partially_refunded`                 | Un neutro «Este pago fue reembolsado». Nunca un éxito: el dinero volvió                       |
| `redirect`                                        | Va a la página de pago del proveedor (solo `https`, o `http` en esta máquina para desarrollo) |
| `authenticate`, `embedded`, `manual_instructions` | «Todavía no disponible aquí». Nunca un éxito. `TODO(2c)`                                      |
| `failed`                                          | Dice por qué (el código del backend, en el idioma del cliente) y ofrece **Intentar de nuevo** |
| `unknown`                                         | «Estamos confirmando tu pago. No vuelvas a pagar.»                                            |
| `409` con `reason: payment_being_verified`        | El mismo texto que `unknown`: otro pago de la persona tiene un resultado desconocido          |
| Cualquier otro `409` (sin `reason`)               | Un error común: el pago ya estaba cancelado, o no puede dar ese paso                          |
| Sin respuesta (red, tiempo, 5xx)                  | «No recibimos respuesta y el pago anterior puede haberse hecho.» Se puede repetir el intento  |

### Por qué hay una clave por intento

Un pago debe ocurrir **una vez** aunque el cliente haga doble clic, se corte la conexión después de cobrar la tarjeta o el
navegador reintente. La clave es la prueba: el backend recuerda la respuesta de una clave, así que la misma clave devuelve
el primer resultado en vez de cobrar otra vez. La regla de la web:

- Un clic mientras la primera llamada sigue en curso se ignora (un pago por doble clic).
- La clave se guarda **junto con los datos del intento** (la forma de pagar, la tarjeta de prueba) en la pestaña
  (`sessionStorage`, un lugar por dirección de checkout). El backend responde `422` a la misma clave con otros datos, así
  que un reintento debe enviar **exactamente** la misma clave y los mismos datos.
- Cuando **no llegó respuesta** (se cayó la red entre el navegador y la web, un tiempo agotado, un 5xx) la clave se queda.
  La página dice que el pago anterior puede haberse hecho, los selectores de la forma de pagar quedan bloqueados, y pulsar
  otra vez envía la **misma** clave con los **mismos** datos: no se cobra dos veces. Recargar o volver atrás encuentra el
  intento otra vez.
- Cuando el backend **sí respondió** (pagó, rechazó, falló, desconocido, `409`), el intento terminó y la clave se olvida. El
  siguiente usa una clave **nueva**, porque un nuevo intento tras un fallo es un pago nuevo. Otro plan tiene su propio
  lugar, así que elegir otro plan a propósito nunca reutiliza la clave del primero.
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
| **Redirect** (hoy)  | La página del proveedor y luego de vuelta a tu web                     | No                                           | Casi todos los proyectos; el menor trabajo y riesgo | Sí                       |
| Formulario embebido | El formulario de la tarjeta dentro de tu página (iframe del proveedor) | No (es el iframe del proveedor)              | Cuando la imagen de la página importa mucho         | Sí (`TODO(2c)`)          |
| Transferencia       | Instrucciones para pagar fuera de la web                               | No                                           | Mercados donde las tarjetas son raras               | Sí (`TODO(2c)`)          |

La página alojada (redirect) es la opción que deja tu alcance **PCI** lo más pequeño posible: el número de la tarjeta se
escribe en el sitio del proveedor y tu web y tu backend nunca lo ven. Por eso la web no tiene campo para el número de
tarjeta.

### Pagos de prueba (desarrollo)

El proveedor `fake` del backend no cobra nada. Cuando está activo, la pantalla muestra un selector **Tarjeta de prueba**:

| Tarjeta de prueba                     | Token                  | Lo que responde el backend                                                               |
| ------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------- |
| Página del proveedor de prueba        | (redirect)             | El mismo flujo que un proveedor real                                                     |
| Tarjeta que funciona                  | `fake_tok_success`     | `succeeded` al instante                                                                  |
| Tarjeta rechazada                     | `fake_tok_decline`     | `failed` con `card_declined`                                                             |
| Se cobró, pero se perdió la respuesta | `fake_tok_timeout`     | `unknown`                                                                                |
| La petición nunca llega               | `fake_tok_unreachable` | `200` con `unknown`; luego los pagos nuevos se rechazan con `409 payment_being_verified` |

Sin el proveedor `fake` no hay selector. En producción nadie lo ve a menos que el backend tenga ahí el proveedor de prueba.

Dos cosas que conviene saber del proveedor de prueba:

- La opción **página alojada** va a `https://checkout.fake.invalid`, salvo que el backend tenga
  `PAYMENTS.PROVIDERS.FAKE.CHECKOUT_URL` apuntando a una página tuya. Ese pago termina **solo** con un webhook firmado (o un
  `confirm` que lo lea): nadie paga en esa página, así que para un pago completo y rápido usa una tarjeta de prueba.
- «La petición nunca llega» es un caso del **backend** (su proveedor no responde): la respuesta es `unknown` y se le dice al
  cliente que no vuelva a pagar. El caso en que la llamada no llega a la web (se cae la red entre el navegador y la web) es
  otro: se prueba cortando la llamada, y termina en «No recibimos respuesta» con la misma clave.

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
app). Decidirlo en el navegador ocultaría la página pero igual enviaría sus datos. La compuerta deja abiertas:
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

| `SOURCE` | Qué pasa                                                                                                                                                                                     |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `file`   | El texto es `content/legal/<terms o privacy>.<en o es>.md` de tu proyecto. Sin el archivo se muestra una plantilla de **ejemplo**, marcada como ejemplo, para que no la publiques sin querer |
| `link`   | La página de tu propio sitio (solo https). La web enlaza a ella (pestaña nueva) y no tiene página propia                                                                                     |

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

| Si tu proyecto…                    | Entonces…                                                                                                                                                                                                                           |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No tiene módulo billing o payments | `/billing/checkout` da 404 y ninguna pantalla enlaza a él                                                                                                                                                                           |
| Es `single` o `multi`              | Las mismas pantallas; cambia quién paga                                                                                                                                                                                             |
| Usa prueba al `end` o al `start`   | Cambia el botón de la prueba (un clic, o el checkout)                                                                                                                                                                               |
| Renueva sola o a mano              | Las formas de pago lo dicen; **Pagar ahora** aparece solo en renovaciones que se pagan a mano (por vencer o atrasadas). Una atrasada que el proveedor reintenta sola lo dice y no tiene botón (cambiar la tarjeta es de la fase 2c) |
| No tiene `required_consents`       | Un registro simple y sin compuerta                                                                                                                                                                                                  |
| No tiene el proveedor `fake`       | Sin selector de tarjetas de prueba                                                                                                                                                                                                  |
