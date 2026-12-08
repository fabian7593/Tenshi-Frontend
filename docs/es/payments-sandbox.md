# Probar toda la web contra el sandbox de los proveedores

> **Nivel:** avanzado · **Para:** el dueño del proyecto, una vez, antes de cobrar dinero real.

Las pruebas automáticas usan un proveedor falso: demuestran que la web hace lo que dice el backend, no que Stripe, PayPal o
Tilopay lo acepten. Esta guía corre **la web completa contra el backend con las llaves de prueba** de cada proveedor. Nada
aquí mueve dinero real y ninguna llave entra en este repositorio.

> El backend tiene su propia guía para las llamadas a los proveedores solas (`npm run test:sandbox`, en su
> `docs/en/PAYMENTS-SANDBOX.md`). Haz esa primero: si pasa, un fallo aquí casi seguro es la web o la configuración.

## 0. Qué necesitas

- El backend corriendo con las llaves de **prueba** del proveedor (sección 1) y una base de datos desechable.
- Esta web corriendo contra él (`npm run dev`, o `npm run build && npm start`).
- Un **túnel** para que los proveedores lleguen a los webhooks del backend (sección 2).
- Una libreta, un archivo de texto o una hoja para anotar lo que ves (sección 5).

## 1. Dónde va cada llave

| Llave                                                                                                                          | Dónde                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| **Llaves secretas** (Stripe `sk_test_...`, secreto de PayPal, usuario, clave y llave de Tilopay) y los **secretos de webhook** | Un archivo local del **backend**, fuera de git, como dice su guía (`TENSHI_PAYMENTS_<NOMBRE>_<LLAVE>`). Nunca en esta web |
| **Llaves públicas** (Stripe `pk_test_...`, client id de PayPal)                                                                | El mismo archivo del backend. La web las **recibe** en `public_config` de `GET /plans`; no las copias a la web            |
| `COMPANY.BACKEND_HOST`, `PAYMENTS.RETURN_URL`, `PAYMENTS.CANCEL_URL`                                                           | La configuración de la web y la del backend (ver [Pagar](checkout.md))                                                    |

```powershell
# Ejemplo: el archivo con las llaves, fuera de cualquier repositorio (el nombre de la carpeta es tuyo)
$env:TENSHI_SANDBOX_ENV_FILE = "$HOME\secrets\tenshi-sandbox.env"
```

Nunca pongas una llave en un comando, en un chat ni en una captura. Si una se filtra, **renuévala** en el panel del proveedor.

## 2. El túnel para los webhooks

El proveedor llama a una dirección pública y tu computadora no tiene una. Un túnel se la da.

- **Cloudflare Tunnel** (gratis, sin cuenta para un túnel rápido): `cloudflared tunnel --url http://localhost:<puerto del backend>`.
  Imprime una dirección como `https://algo.trycloudflare.com`. Es la que usa esta guía.
- **ngrok** es el estándar más conocido (`ngrok http <puerto del backend>`); su plan gratis pide una cuenta.
- Stripe también tiene su CLI (`stripe listen --forward-to localhost:<puerto del backend>/payments/webhooks/stripe`), que no
  necesita túnel.

El webhook de cada proveedor es `<dirección del túnel>/payments/webhooks/<proveedor>` (`stripe`, `paypal`, `tilopay`).
Regístralo en el panel de pruebas del proveedor (la guía del backend lista los eventos). La dirección gratis cambia cada vez
que arrancas el túnel: actualiza el panel cuando cambie.

Para las páginas que regresan a la web, pon `PAYMENTS.RETURN_URL` y `PAYMENTS.CANCEL_URL` con la dirección de la web que usas
(`http://localhost:<puerto de la web>/billing/return`, `.../billing/plans?canceled=1`). Para esto no se necesita el túnel: el
que regresa es el **navegador**.

## 3. La lista de comprobación, por proveedor

Usa una empresa de prueba nueva para cada proveedor. Antes de cada bloque, confirma en **Plataforma → Pagos** que el
proveedor aparece y que los precios tienen una moneda que el proveedor acepta. Después de cada paso la revisión es la misma
en dos pantallas: la **página de regreso** (el estado es del backend) y **Mis pagos** (referencia, estado, monto).

### Stripe (embedded)

Tarjetas de prueba: la lista oficial está en [docs.stripe.com/testing](https://docs.stripe.com/testing) (léela el día que
pruebes: los números pueden cambiar). Cualquier fecha futura, 3 dígitos cualesquiera, cualquier código postal.

| #   | Haz                                                                                                | Debes ver                                                                                                                     |
| --- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1   | Compra un plan de pago con la tarjeta que **funciona** (`4242 4242 4242 4242`)                     | El formulario de tarjeta **dentro de la página** (Payment Element), luego la página de regreso «Pagado», el plan activo       |
| 2   | Paga con una tarjeta que el banco **rechaza** (la lista tiene varias, p. ej. fondos insuficientes) | Un mensaje en nuestras palabras, el plan sin cambio, el pago `failed` en Mis pagos y en **Plataforma → Pagos**                |
| 3   | Paga con una tarjeta que pide **3-D Secure** (la lista las marca «requires authentication»)        | La ventana del reto del proveedor; acéptalo: «Pagado». Falla el reto: «no se pagó», el plan sin cambio                        |
| 4   | Cambia de plan hacia arriba y luego hacia abajo                                                    | El primero cobra solo la diferencia (y lo dice antes); el segundo queda programado para el fin del periodo                    |
| 5   | **Suspende** la empresa en la plataforma y luego reanúdala                                         | La suscripción se pausa (el proveedor deja de cobrar) y luego continúa en su fecha, no antes                                  |
| 6   | En **Plataforma → Pagos** abre el pago y devuelve **una parte**                                    | Un reembolso `succeeded`, `amount_refunded` y el estado `partially_refunded`; el cliente ve la nota en el pago y en el recibo |
| 7   | Mira el pago                                                                                       | La **marca y los últimos 4 dígitos** de la tarjeta, y en el historial el webhook recibido (procesado)                         |

### PayPal (redirect)

PayPal **no tiene lista de tarjetas para la billetera**: pagas con la **cuenta personal de sandbox** de tu panel de
desarrollador (_Testing tools → Sandbox accounts_). Para pagos con tarjeta dentro de la página de PayPal, las tarjetas están en
[developer.paypal.com/tools/sandbox/card-testing](https://developer.paypal.com/tools/sandbox/card-testing/).

| #   | Haz                                                                                                                   | Debes ver                                                                                             |
| --- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | Compra un plan de pago. La página te lleva a PayPal; entra con la cuenta personal de prueba y aprueba                 | El regreso a **nuestra página de regreso**, que le pregunta al backend, y luego «Pagado»              |
| 2   | Regresa **sin** pagar (el enlace de cancelar)                                                                         | `/billing/plans?canceled=1`, nada cobrado, el pago cancelado o pendiente, nunca «Pagado»              |
| 3   | Un pago que PayPal rechaza (usa una cuenta de sandbox con una fuente de fondos que falle, si la tienes)               | «no se pagó» en nuestras palabras                                                                     |
| 4   | Cambio de plan, y **suspender y reanudar** (necesita `PAYMENTS.PROVIDERS.PAYPAL.RENEWAL = "automatic"` en el backend) | Lo mismo que Stripe 4 y 5                                                                             |
| 5   | Devuelve **una parte** del pago desde la plataforma                                                                   | Un reembolso y los montos actualizados; el webhook `PAYMENT.CAPTURE.REFUNDED` aparece en el historial |
| 6   | Mira el pago                                                                                                          | La billetera **sin dígitos**, y el webhook recibido                                                   |

PayPal no tiene aquí 3-D Secure: el proveedor hace su propia verificación.

### Tilopay (redirect)

Tilopay **no publica** sus tarjetas de prueba ni sus páginas de sandbox: pide a tu contacto de Tilopay un **comercio de
prueba** y las **tarjetas de prueba** (éxito, rechazo y, si las ofrece, 3-D Secure). Anota lo que te den y la fecha.

| #   | Haz                                                                              | Debes ver                                                                                         |
| --- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1   | Compra un plan de pago; paga en la página de Tilopay con la tarjeta que funciona | El regreso a nuestra página de regreso, «Pagado», el plan activo                                  |
| 2   | Paga con la tarjeta que se rechaza                                               | «no se pagó» en nuestras palabras, el plan sin cambio                                             |
| 3   | La tarjeta de 3-D Secure, si te dieron una                                       | El reto en la página del proveedor y luego el resultado correcto                                  |
| 4   | Un cambio de plan                                                                | Un cobro de la tarjeta guardada (Tilopay no tiene suscripción: la cobra el backend)               |
| 5   | Reembolso parcial desde la plataforma                                            | Un reembolso `succeeded`, o `pending`/`unknown` con **Resolver** si Tilopay no responde           |
| 6   | El webhook                                                                       | Es solo un aviso: el pago se vuelve a leer en la API de Tilopay; el historial lo muestra recibido |

### Manual (transferencia)

No necesita sandbox. Paga por transferencia, sube un comprobante, aprúebalo desde **Plataforma → Pagos** y luego rechaza otro
con un motivo (el cliente debe leerlo y ver la opción de pagar de nuevo).

## 4. Cuando algo falla

1. **No reintentes a ciegas.** Un segundo intento puede cobrar dos veces en una cuenta real; aquí solo confunde las notas.
2. Mira el pago en **Plataforma → Pagos**: su **estado**, el **motivo del fallo** y el **historial** (los webhooks que
   llegaron y los que no).
3. Si el historial no tiene webhook: el túnel está caído o cambió de dirección, o el secreto del webhook está mal.
4. Si el pago sigue `pending` mucho tiempo: el proveedor no respondió; usa **Resolver** solo después de mirar el panel del
   proveedor.
5. Compara con la guía del backend (`npm run test:sandbox`): si también falla, son las llaves o la cuenta del proveedor.

**Qué anotar** (sin llaves ni números de tarjeta completos): fecha, proveedor, número de paso, qué hiciste, qué esperabas, qué
viste, la **referencia del pago** (`PAY-...`), el texto exacto del mensaje que salió y una captura de tu propia pantalla con
las llaves ocultas.

## 5. Al terminar

- Los tres proveedores pasaron cada paso, o los pasos que fallaron están anotados con los datos de arriba.
- Ninguna llave de prueba quedó en un archivo dentro de un repositorio (`npm run secret-scan` en esta web y `git status` en el
  backend).
- El túnel está cerrado y los webhooks de prueba se quitaron de los paneles.
- Antes del dinero **real**: las llaves de producción van solo en el archivo de producción del backend, y el primer pago real
  es uno pequeño que tú mismo reembolsas.
