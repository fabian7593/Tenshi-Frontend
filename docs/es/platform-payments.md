# Los pagos y los cupones de la plataforma

> **Para:** quienes administran el producto (el lado de la plataforma). Lo que ven los clientes al pagar está en [Pagar](checkout.md).

Dos pantallas del área **Plataforma**, generadas y ajustadas con un archivo spec. El dinero siempre lo decide el backend: la
web muestra lo que él responde y nunca calcula un monto ni un estado por su cuenta.

| Pantalla    | Dirección                                                             | Permiso para leer | Permiso para cambiar |
| ----------- | --------------------------------------------------------------------- | ----------------- | -------------------- |
| **Pagos**   | `/platform/payments`, `/platform/payments/:id`                        | `payment.get_all` | `payment.update`     |
| **Cupones** | `/platform/coupons`, `/platform/coupons/new`, `/platform/coupons/:id` | `coupon.get_all`  | `coupon.update`      |

El super admin las tiene por defecto; cualquier otro rol de plataforma puede recibirlas (ver [Roles](saas-and-roles.md)).
Quien solo lee ve todo sin los botones que mueven dinero. **Cada acción del servidor revisa el permiso otra vez**: ocultar un
botón es una cortesía, no la protección.

## Qué las apaga (la plantilla es configurable)

- Sin **billing** o sin **payments** en el backend: no hay pantalla ni enlaces; las direcciones responden 404.
- Sin el proveedor **manual**: los pagos se pueden leer, pero no hay **Aprobar** ni **Rechazar** (la página lo dice).
- Con `PAYMENTS.COUPONS` apagado: no hay pantalla de cupones ni enlace.
- `single` o `multi`: con empresas la columna es **Empresa** (la que pagó, con el correo de quien hizo el pago debajo); sin ellas es **Usuario**.

## La lista de pagos

Una tabla como las demás de la plataforma: búsqueda por referencia (`PAY-...`), filtros (estado, proveedor, flujo, fechas y
**Quién pagó**: una parte del nombre o del correo de la persona, o del nombre de la empresa; nadie escribe un id), orden, paginación y un menú para **mostrar u ocultar columnas**. Cada filtro, y las columnas ocultas, van en
la dirección, así que una lista filtrada se comparte como enlace.

## Un pago

`/platform/payments/:id` muestra, de arriba abajo:

1. El pago: referencia, estado, monto, **monto reembolsado** y lo que queda, proveedor, flujo, marca y últimos 4 dígitos si el
   proveedor los dio, y el motivo del fallo si falló.
2. Quién pagó: la empresa (o el usuario) y la suscripción que pagó.
3. Los **comprobantes subidos** (una transferencia): cada archivo se abre en un visor servido por una ruta de la web
   (`/platform/payments/:id/proofs/:proofId`), que revisa la sesión y el permiso y envía el archivo con la llave de la API.
   **El navegador nunca ve la llave ni un token.**
4. El **recibo** del pago y su PDF, si tiene.
5. Los **reembolsos**, cada uno con su estado y su explicación.
6. El **historial**: lo que el proveedor le avisó al backend (webhooks), con su resultado en palabras (aplicado, ignorado, falló,
   recibido y aún sin aplicar). El nombre que el proveedor le dio al evento y su error van plegados en **Detalles técnicos**. El pago de
   una cuenta borrada dice **Cuenta borrada**, nunca un id; el plan se nombra en el idioma de quien lee.

## Aprobar o rechazar una transferencia

Revisar a mano una transferencia (mirar el comprobante y el banco antes de liberar el plan) es la forma **estándar** de vender
con SINPE o transferencia; los proveedores que cobran tarjeta no la necesitan.

- **Aprobar** pide confirmación. Cuando el backend acepta, el pago queda `succeeded`, la suscripción o la compra empieza y se
  avisa al cliente.
- **Rechazar** pide un **motivo**, de hasta 250 caracteres. **El cliente lo lee** en Mis pagos, con un botón para pagar de
  nuevo.
- Si alguien decidió antes, la página dice **«Alguien ya aprobó o rechazó este pago»** y muestra el estado nuevo. Nada se
  aplica dos veces: cada intento lleva su propia `Idempotency-Key`.

## Devolver dinero (reembolso)

El reembolso **vuelve al medio de pago original por medio del proveedor** (Stripe, PayPal, Tilopay). Es el estándar de la
industria: el dinero regresa por donde llegó. En una transferencia el backend solo **registra** el reembolso y el diálogo
avisa que hay que **devolver el dinero a mano**.

### ¿Cuál elijo: total o parcial?

| Elige                 | Cuándo                                                                                       | Notas                                               |
| --------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| **Todo lo que queda** | El cliente debe recibir todo: un error, un cobro doble, una cancelación en los primeros días | El monto es lo que el backend aún deja devolver     |
| **Una parte**         | Un ajuste justo: un mes de un periodo más largo, un gesto de buena voluntad                  | Escribe el monto; el diálogo rechaza más del máximo |

El máximo es `amount - amount_refunded` (lo que aún no se ha reembolsado; un reembolso abierto cuenta como gastado). Después
de uno parcial puedes reembolsar otra vez, hasta ese máximo.

Como mueve dinero, el diálogo pide que **escribas el monto de nuevo** antes de que el botón funcione. Es una guarda contra un
clic equivocado, no una medida de seguridad.

### Qué significa el estado de un reembolso

| Estado      | Significado                                                | Qué haces                                         |
| ----------- | ---------------------------------------------------------- | ------------------------------------------------- |
| `succeeded` | El proveedor devolvió el dinero                            | Nada                                              |
| `pending`   | El proveedor aún no responde                               | Espera, o **Resolver** tras mirar en el proveedor |
| `unknown`   | No se pudo preguntar al proveedor o se perdió la respuesta | Mira en el proveedor y luego **Resolver**         |
| `failed`    | El reembolso no ocurrió; su monto queda libre otra vez     | Puedes reembolsar de nuevo                        |

Un reembolso `pending` o `unknown` queda visible en el pago con **Resolver** y su explicación. **Resolver** pregunta si el
dinero **se devolvió** o **no se devolvió**, y el backend lo cierra. El monto reembolsado y el estado del pago se leen de
nuevo del backend después de cada acción.

El cliente ve el reembolso en el detalle del pago y en el recibo.

## Cupones

El editor tiene el código (se escribe en mayúsculas y no se cambia después), el nombre, el descuento (un **porcentaje** o un
**monto**), cuánto dura (una vez, un número de periodos o para siempre), los planes a los que aplica, el último día de
vigencia, los usos máximos y los usos máximos por cuenta. El detalle muestra **cuántas veces se usó**. La lista muestra
**primero los más nuevos** (el cupón que acabas de crear queda arriba); cualquier columna con flecha la ordena de otra
forma.

Un **monto** está en la [única moneda de todo el proyecto](plans-and-prices.md#una-sola-moneda-para-todo-el-proyecto): el
campo la dice con palabras («En dólares estadounidenses, la moneda de todo el proyecto») y nadie elige una moneda. Un
porcentaje sirve con cualquier precio.

Lo que un cupón **descuenta** (código, descuento, duración) queda fijo al crearlo, se haya usado o no. Después solo se
pueden cambiar el nombre, los límites, el último día y los planes, y esos cambios cuentan de ahí en adelante: los pagos
ya hechos conservan el descuento que tuvieron.

### ¿Cuál elijo: archivar o crear otro?

Un cupón que **se usó** no se puede borrar: dejaría cobros antiguos sin su descuento. Un cambio nunca reescribe lo que
ya pasó. Entonces:

- Para **detener** una oferta: **Archívala**. Desaparece del checkout; los pagos ya hechos la conservan en su registro.
- Para **cambiar lo que descuenta** (otro porcentaje, otra duración): archívala y **crea otro** con otro código.
- Para **acotarla o ampliarla** (menos usos, otro último día, otros planes): edítala.
- Un cupón que **nadie usó** además se puede **borrar para siempre**.

Archivar en vez de borrar datos que tocan dinero es el estándar de la industria (la contabilidad debe poder explicar cada
cobro antiguo).

## Dónde está el código

`src/features/billing`: `dal/payments-admin.ts` y `dal/coupons-admin.ts` (leer), `actions/payments-admin.ts` y
`actions/coupons-admin.ts` (cambiar; cada una revisa el permiso y manda la `Idempotency-Key`), las reglas en
`payments-admin-rules.ts` y `coupon-admin-rules.ts` (puras, con pruebas) y el visor de comprobantes en
`route-handlers-admin.ts`.
