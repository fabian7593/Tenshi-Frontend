# Créditos: la billetera, los paquetes, el precio de cada acción, las tarifas y el ajuste

Cómo ve y compra créditos un cliente, y qué hace la plataforma con ellos. Existe solo donde el backend tiene encendido el
módulo **credits** (necesita **billing**; comprar un paquete necesita además **payments** con un proveedor). Sin el módulo no
hay pantalla de billetera, ni chip de saldo, ni paquetes, ni precios, ni tarifas, ni ajuste, ni avisos de créditos: la dirección
`/credits` no muestra nada y ningún menú apunta a ella. Las apps de una sola empresa (`single`) y de varias (`multi`) se
comportan igual; solo cambia el dueño de la billetera (la cuenta o la empresa).

> **¿Qué es una billetera de créditos?** Un saldo prepagado: el cliente compra créditos primero y los gasta después. Es la forma
> estándar de vender trabajo medido, como las llamadas de IA (OpenAI, Anthropic y casi todos los productos de IA cobran así): el
> cliente nunca recibe una factura sorpresa y tú nunca ejecutas una llamada que nadie pagó. Los créditos se gastan de dos formas:
> en una **acción** de tu app con precio fijo («Escribir la descripción de un producto: 5 créditos») y en las **llamadas de
> IA**, como las del chat, que se cobran por tokens.

**Qué se cobra y qué no se cobra nunca.** Los créditos pagan trabajo de la IA. El precio por acción es para el trabajo de la IA que
tu app vende a un precio fijo, siempre el mismo («Escribir la descripción de un producto: 5 créditos»). Descargar un reporte (PDF,
Excel, PowerPoint o CSV) o un recibo, y abrir un reporte, **nunca se cobra**: lo escribe el código, sin llamar a la IA. Pedir un
[gráfico con palabras](reports.md#un-gráfico-con-palabras-o-a-mano) sí gasta créditos, por tokens, porque ahí trabaja la IA.

## La billetera del cliente: `/credits`

Menú: **Créditos**. Una pantalla, de arriba abajo: el anillo, los paquetes, qué cuesta cada acción y el historial.

### 1. El anillo

Un anillo y una leyenda con los números del backend (`GET /me/credits`). La web nunca calcula un saldo:

| Número              | De dónde sale                            | Qué significa para el cliente                                                                           |
| ------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| **Disponible**      | `available` (`balance` menos `reserved`) | Lo que se puede gastar ya. Es el número grande del centro.                                              |
| **Libre para usar** | `available` menos lo que vence pronto    | Créditos sin fecha de fin cercana.                                                                      |
| **Vencen pronto**   | `expiring_soon` (la suma de `credits`)   | Parte de lo disponible que termina en los próximos días (`CREDITS.EXPIRING_SOON_DAYS`). Úsalos primero. |
| **Reservado**       | `reserved`                               | Retenido mientras corre una llamada de IA o una acción. Lo que no se use vuelve.                        |

La fecha de fin más próxima se escribe bajo la leyenda («300 vencen el 12 dic»). El anillo tiene un texto alternativo con los
mismos cuatro números y, sin créditos, lo dice en vez de dibujar un círculo vacío.

### 2. Los paquetes

Los paquetes a la venta (`GET /me/credits/packs`, solo los activos, en el orden de la plataforma). **Comprar** abre el mismo
checkout que un plan (`/billing/checkout?kind=pack&price=<id del paquete>`): el pedido muestra el paquete, sus créditos y lo que se
cobra (`GET /me/credits/packs/:id/quote`), y el cliente elige cómo pagar y pulsa un botón. Quién puede comprar: el dueño y quien tenga `organization.billing` (en una app de una
sola empresa, el usuario); los demás ven una línea que dice a quién pedírselo.

Ejemplo: la dueña canjeó un cupón del 20 %. El paquete de $5 dice «Precio $5 · Cupón SUMMER20 − $1 · Total de hoy $4», y paga $4. Un cupón que es
solo para algunos planes no descuenta nada de un paquete, y tampoco el [saldo a favor](subscriptions.md#el-saldo-a-favor), que es para el
plan.

**Los créditos cuentan solo cuando el pago está `succeeded`.** Una tarjeta rechazada, un pago pendiente (una transferencia que
espera aprobación) o uno reembolsado no suman nada, y la pantalla nunca dice «comprado» antes que el backend. La pantalla de
éxito de un paquete tiene un enlace **Ir a mis créditos**. La página vuelve a pedir el saldo al backend, así que lo que ve el
cliente es lo que tiene el backend. Igual que con los planes, cada intento lleva su propia `Idempotency-Key`: pulsar dos veces, o
que falle la red y la persona reintente, compra una sola vez.

### 3. Cuando se acaban los créditos

Como el «uso extra» de Claude: eliges qué pasa cuando se acaban los créditos, para que la IA no se detenga a mitad del
trabajo. La tarjeta sale debajo de los paquetes para quien puede comprar (`GET /me/credits/auto-pay`), y solo si la
plataforma ofrece alguna forma de pagar sola.

| Opción                              | Qué pasa                                                                                                                                                                                          | Lo más que cobra                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| **Detener la IA**                   | No se cobra nada solo. Cuando se acaban, la IA se detiene hasta que compras un paquete.                                                                                                           | Nada                                                      |
| **Recarga automática**              | Cuando quedan menos créditos que el número que pones, se compra solo el paquete elegido, como máximo N veces al mes. Pagas antes de usar.                                                         | «Gastas como máximo $15 al mes (3 × $5)»                  |
| **Usar ahora y pagar a fin de mes** | La IA sigue hasta un límite de créditos y lo usado se cobra por paquetes y al cerrar el mes. Solo si el plan lo trae (`credits_overage`) y la plataforma lo encendió (`CREDITS.OVERAGE.ENABLED`). | «Como máximo $20 al cerrar el mes, al precio del paquete» |

Ejemplo: la dueña elige **Recarga automática** con el paquete Starter ($5, 500 créditos). La pantalla propone comprarlo cuando
queden 50 (la décima parte del paquete) y como máximo 3 veces al mes; sube a 4 con **+**, ve «Gastas como máximo $20 al
mes (4 × $5)» y pulsa **Guardar** (`PUT /me/credits/auto-pay`).

- Las dos formas cobran la **tarjeta principal**. Sin una tarjeta que se pueda cobrar sola, las opciones quedan apagadas y
  un aviso lleva a **Agregar una tarjeta** (`/billing/payment-methods`). Con empresas paga quien lo elige, y solo lo elige
  quien tiene `organization.billing`.
- Elegir **Detener la IA** y **Guardar** apaga el pago automático (`DELETE`); los números quedan para la próxima vez. Un
  extra que se debe se cobra igual al cerrar su mes.
- **Si un cobro falla**, la IA queda en pausa: la tarjeta dice «En pausa» y **Cobrar de nuevo**
  (`POST /me/credits/auto-pay/retry`) la reanuda cuando el cobro pasa.
- Los números se revisan antes de llamar al backend: un entero mayor que 0, las compras al mes hasta el máximo de la
  plataforma (`CREDITS.AUTO_TOP_UP.MAX_PER_MONTH`) y el límite del extra hasta el del plan.
- **Guardar** se enciende solo cuando algo cambió. La pestaña **IA** de la empresa muestra un resumen y lleva aquí
  (`/credits#when-out`).

#### ¿Cuál elijo?

- **Recarga automática** si quieres que la IA no se detenga y pagar siempre por adelantado. Es la opción segura (la
  plataforma no arriesga nada) y la que viene encendida de fábrica.
- **Usar ahora y pagar a fin de mes** para equipos que no quieren pensar en paquetes y aceptan una factura que varía, con
  un tope. La plataforma presta créditos, así que viene apagada.
- **Detener la IA** si prefieres decidir cada compra a mano.

¿Es estándar? Sí: Claude («uso extra» con límite mensual), OpenAI (recarga automática) y Cursor (pago por uso con límite)
hacen lo mismo.

### 4. Qué cuesta cada acción

Una lista corta con el nombre, una línea de explicación y los créditos de cada acción que hoy cobra
(`GET /me/credits/prices`): «Escribir la descripción de un producto · La IA escribe el texto de un producto para tu tienda ·
5 créditos». Una acción gratis no sale en la lista y, si ninguna acción cobra, la tarjeta no aparece. Así nadie tiene que
pulsar un botón para saber su precio.

Con el módulo `ai` encendido, sigue la tarjeta **Cómo cobra la IA** (`#ai-cost`): la IA cobra por los tokens que lee (la
pregunta, lo anterior de la conversación y las instrucciones) y escribe; una conversación larga cuesta más por mensaje;
antes de una respuesta se reserva un poco más y el resto vuelve (**Reserva** y **Liberación** en el historial); y debajo de
cada respuesta del chat, **Por qué costó esto** dice sus tokens. No lleva números a propósito: las tarifas son de la plataforma.

### 5. El historial

Cada movimiento de la billetera, el más nuevo primero (`GET /me/credits/history`, por id, así una compra y el gasto del
mismo segundo mantienen su orden), diez filas por página con **Anterior** y
**Siguiente**; la página y el filtro viven en la dirección (`?page=2&type=consume`), así que un enlace o el botón de atrás
funcionan. Los chips filtran por tipo y la línea bajo los chips explica el tipo elegido:

| Tipo       | En pantalla            | Qué es                                                                                                |
| ---------- | ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `grant`    | De tu plan             | Créditos que el plan da en cada periodo, o que se regalaron.                                          |
| `purchase` | Compra                 | Créditos comprados en un paquete.                                                                     |
| `reserve`  | Reserva                | Créditos apartados mientras corre una llamada de IA o una acción. Solo con su propio filtro: vuelven. |
| `release`  | Liberación             | Créditos apartados que no se usaron y volvieron. Solo con su propio filtro.                           |
| `consume`  | Uso                    | Créditos gastados por una llamada de IA o una acción.                                                 |
| `overage`  | Usado, se paga después | Créditos usados antes de pagarlos: se cobran al cerrar el mes.                                        |
| `expire`   | Vencimiento            | Créditos que llegaron a su fecha de fin.                                                              |
| `refund`   | Reembolso              | Créditos devueltos, por ejemplo tras un pago reembolsado.                                             |
| `adjust`   | Ajuste                 | Una corrección manual de la plataforma, siempre con motivo.                                           |

**Todos** deja fuera lo que se apartó y volvió, porque para una persona es ruido: una pregunta de 3 créditos serían tres filas
(`?holds=false`). Un tipo que el backend agregue después se muestra con su propio código, nunca oculto ni como error. Cada fila
tiene la fecha, el tipo, el monto (con signo), el saldo después y **para qué fue, en palabras**: «Chat con la IA», «Créditos del
plan», «Paquete de créditos», o el nombre de la acción (el de la lista de precios, o el que tenía cuando se cobró). Lo que el
backend escribió (el modelo, el motivo interno) está en el detalle, doblado en **Detalles técnicos**.

Las columnas son **Fecha**, **Tipo**, **Créditos** (con signo: verde suma, rojo resta), **Pagado** (el dinero de una
compra, escrito en el idioma de la página; un guion en cualquier otro movimiento), **Saldo después** y **Detalle**. Una fila
abre su detalle con un clic, y su fecha es un botón, así el teclado también llega: el movimiento con su hora, el saldo y los
créditos disponibles después, y para una compra lo pagado, con qué (**Visa •••• 4242**, **Apple Pay**), el estado del pago, su
referencia y el recibo: **Ver recibo** y **Descargar recibo (PDF)**, el mismo PDF de `/billing/receipts`. Quien no puede leer
recibos ve el dinero pero no los enlaces. Así muestran una compra de créditos Stripe, OpenAI o Twilio: los créditos en el
libro, el dinero y la factura a un clic (backend 2.1x, `payment` de cada fila de compra).

### Una agencia y sus clientes

Una agencia que paga el plan de sus clientes también paga los créditos que ellos usan (`TENANCY.SUB_ACCOUNT_CREDITS: "shared"` del
backend, el valor de fábrica). Nadie tiene que hacer nada; las pantallas lo dicen:

| Quién                                  | Qué muestra `/credits`                                                                                                                                                                                   |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **La agencia** (Agencia Horizonte)     | Su billetera, como cualquier otra, y la tarjeta **Lo que usó cada cliente este mes**: su equipo, Café Norte, Clínica Sol, y los créditos de cada uno. En el historial, cada fila dice qué cliente la usó |
| **Un cliente** (Café Norte)            | «Los créditos los paga Agencia Horizonte», cuántos usó su equipo este mes, y el historial de lo que usó. Sin saldo, sin paquetes, sin **Comprar créditos**                                               |
| **Un cliente cuando no queda ninguno** | La hoja y la página dicen que no quedan créditos y que se los pida a Agencia Horizonte. La agencia recibe el aviso y el correo                                                                           |
| **Un cliente que paga lo suyo**        | Su propia billetera, como cualquier empresa                                                                                                                                                              |

Ejemplo: un miembro de Café Norte le pregunta al chat y cuesta 4 créditos. La billetera de Agencia Horizonte pasa de 300 a 296; la
agencia lee «Chat con la IA · Café Norte» en su historial, y el miembro ve 4 en «créditos usados este mes».

La pestaña **IA** de un cliente dice que los topes y las compras se manejan en la agencia. En la consola, **Ajustar** no se ofrece en
la página de ese cliente: dice que se le den los créditos a su agencia, con un enlace.

### El chip de saldo

En la barra superior (y la del teléfono) un chip pequeño muestra los créditos disponibles y lleva a `/credits`. Se oculta sin el
módulo, sin billetera (un usuario de varias empresas que no ha entrado a una) o cuando el saldo no se puede leer; un fallo del
chip nunca rompe la página.

**¿Cuál elijo? Mostrar el chip de saldo o no.** Muéstralo (lo normal) cuando los créditos son algo que el cliente gasta todo el
día, como las llamadas de IA: ver el número quita la sorpresa. Quítalo cuando los créditos son un extra pequeño del producto que
se usa de vez en cuando: el chip sería ruido, y bastan la entrada **Créditos** del menú y el aviso de créditos bajos. El chip es
un componente del shell; quítalo de `topbar.tsx` y `phone-bar.tsx` para apagarlo en toda la app.

## La plataforma: paquetes, tarifas y ajuste

Todo esto es para el rol de plataforma (el super admin o quien tenga el permiso) y cada acción vuelve a pedir el permiso en el
servidor; el backend decide.

### Paquetes de créditos: `/platform/credit-packs`

Necesita `credit_pack.get_all` para ver y `credit_pack.update` para cambiar. La lista muestra todos los paquetes, también los
inactivos, con sus créditos, precio, orden y estado. **Nuevo paquete** pide nombre, créditos y precio (unidades enteras de
moneda con decimales, `7,00`, guardado en unidades menores). El precio está en la [única moneda de todo el proyecto](plans-and-prices.md#una-sola-moneda-para-todo-el-proyecto):
el campo la dice con palabras («En dólares estadounidenses, la moneda de todo el proyecto») y nadie elige otra; un cliente con
tarjeta en otra moneda también lo compra, y su banco hace la conversión. **Una vez creado, los créditos y el precio de un
paquete nunca cambian** (el backend solo deja editar el nombre, si está a la venta y el orden): si cambia el
precio, desactiva el paquete y crea otro, así los recibos viejos siguen diciendo lo que el cliente compró de verdad. Un paquete
que se vendió no se puede borrar; desactívalo. Cada campo tiene una **(i)** que dice para qué sirve, con un ejemplo cuando ayuda.

**Su nombre en otros idiomas.** Con dos o más idiomas activos el formulario tiene una pestaña por idioma: «Starter» puede ser
«Inicial» para quien lee en portugués. Donde lo dejes vacío, la gente lee el original. Las reglas, y cuándo vale la pena, son las
de los [planes](plans-and-prices.md#los-textos-en-otros-idiomas).

### El precio de cada acción: `/platform/credit-prices`

Menú: **Precios por acción**, junto a **Paquetes de créditos**. Necesita `credit_action_price.get_all` para ver y
`credit_action_price.update` para cambiar. Una sola tabla: la acción (en tu idioma, cuando tiene traducción), su precio en créditos y si cobra o es gratis. Así venden Clay,
Apollo o Midjourney: un saldo, y un precio a la vista para cada cosa que puedes hacer con él.

**Quién hace qué:**

- **El código declara la acción.** El programador la escribe una vez en el backend (`declareCreditAction`, con un primer precio) y
  protege la ruta que hace el trabajo. Por eso aquí no hay botón «Nuevo»: una acción que ningún código cobra no significaría
  nada. La (i) de arriba de la pantalla lo dice. El precio ocupa el lugar de los tokens: el programador lo dice en
  cada llamada de IA de la acción (`free: coveredByAction(res)`), o el cliente paga dos veces.
- **La plataforma cambia el precio**, el nombre y la línea que lee la gente (también [en cada idioma](plans-and-prices.md#los-textos-en-otros-idiomas)),
  o la apaga. El precio nuevo lo usa el próximo cobro; uno que ya está corriendo conserva el precio con el que empezó. Aquí
  también cada campo tiene su (i). Pon el precio por encima de lo que te cuesta la IA cada vez: nada lo revisa en las
  acciones de tu app.
- **El cliente ve** el precio en la billetera, en el historial y en el aviso cuando el saldo no alcanza.

Una acción **apagada** o que cuesta **0** no tiene precio, y la tabla dice «Gratis». Si usa la IA, entonces lo que usa se cobra
por sus tokens, como el chat; para regalarla de verdad, el programador escribe `free: true` en su llamada de IA, y la plataforma
paga el modelo. Una fila que dice «Ya no está en la
app» se queda solo para que las filas viejas del historial conserven su nombre.

**Qué paga el cliente.** Los créditos se retienen antes del trabajo, se cobran solo si terminó bien y se devuelven si falló: nadie
paga una descripción que nunca llegó.

**¿Cuál elijo? Un precio por acción o un límite del plan.**

| Quieres…                                                                    | Usa                                                                              | Ejemplo                                              |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Que cada uso cueste algo, y que quien usa más pague más                     | Un **precio por acción**, aquí                                                   | «Escribir la descripción de un producto: 5 créditos» |
| Una cantidad incluida en cada plan, y que la gente suba cuando necesite más | Un **límite del plan** (Planes, ver la guía de planes)                           | «Pro: hasta 10 personas»                             |
| Dejar que la gente lo pruebe gratis y cobrar después                        | La acción, con el interruptor apagado o en 0, y `free: true` en su llamada de IA | Una herramienta nueva, el primer mes                 |

Si dudas, empieza por los límites del plan: se entienden más fácil. Suma créditos cuando un uso te cueste dinero de verdad (IA,
correos, búsquedas en otros servicios). Usar los dos a la vez está bien y es común.

### Tarifas de créditos: `/platform/credit-rates`

Necesita `ai_credit_rate.get_all` / `ai_credit_rate.update`. Una tarifa dice cuántos créditos cuesta un millón de tokens, por
proveedor y modelo (entrada, salida y, opcionalmente, entrada en caché). **Cada llamada de IA se cobra con la tarifa de su
modelo.** Un cambio se aplica a las próximas llamadas; lo ya cobrado no cambia, y la pantalla lo dice. La tarifa por defecto (proveedor
`*`, modelo `*`) siempre existe y no se puede borrar: es lo que cuesta cualquier modelo sin tarifa propia. Cada campo tiene una
**(i)** que dice qué es, con un ejemplo: entrada es lo que la IA lee, salida lo que escribe, y entrada en caché lo que ya había leído
hace un momento. El proveedor y el modelo de una tarifa nueva se eligen de listas (`GET /ai_credit_rate/options`): cada proveedor
que Tenshi conoce, los que usa tu configuración de IA marcados «lo usa tu app» y primero, y para cada proveedor sus modelos;
**Todos los proveedores** y **Todos los modelos** dicen con palabras la tarifa por defecto. Solo se escribe un modelo que las listas
todavía no tienen, después de elegir **Otro modelo…**. Los proveedores se nombran como la gente los conoce («OpenAI», «Google
Gemini»), también en la tabla.

**¿Cuál elijo?** Una sola tarifa alcanza mientras uses un modelo barato: edita la tarifa por defecto. Agrega una tarifa cuando un
modelo te cueste más que el resto, eligiéndolo de la lista; una tarifa que vende un modelo por menos de lo que te cuesta no se puede
guardar.

### Ajustar una billetera

En el detalle de una empresa (`/platform/organizations/<id>`) en una app de varias empresas, o en el detalle de un usuario en una
de una sola, una sección **Créditos** muestra el saldo, lo reservado y lo disponible, y el botón **Ajustar créditos** (necesita
`credits.adjust`). El diálogo pide:

- **Monto**: un número entero distinto de 0. Positivo suma, negativo resta.
- **Motivo**: obligatorio (hasta 250 caracteres). Se escribe en el historial del cliente y en la auditoría.

La web envía el ajuste con una **`Idempotency-Key` que pertenece al intento**: si la conexión falla después de que el backend lo
aplicó y la persona vuelve a pulsar **Ajustar**, sale la misma llave y el backend responde el mismo resultado, así que la
billetera se mueve una vez. Un intento nuevo (el diálogo abierto otra vez, u otro monto o motivo) lleva una llave nueva. Cuando
funciona, la pantalla muestra el **saldo que responde el backend** (nunca uno calculado por la web) con una confirmación escrita.

Un ajuste negativo que dejaría el saldo bajo cero lo rechaza el backend (`409 below_zero`) y la pantalla lo dice.

**¿Cuál elijo? Regalar créditos o ajustar.** Un ajuste es una corrección con motivo (un reembolso a mano, un error, buena
voluntad tras una caída). Un regalo regular (un bono de bienvenida) va en el plan (`credits` del plan) para que se renueve y
venza con las reglas del backend, no en la mano de una persona.

## La hoja de una llamada rechazada (`402` y `429`)

Cualquier llamada de cualquier pantalla que el backend rechace con `402 Payment Required` o con `429 quota_exceeded` abre **una**
hoja, desde un solo lugar (el cliente de la API), no una por pantalla:

| El backend dice                                              | La hoja dice                                                            | Su botón                                 |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- | ---------------------------------------- |
| `402` `insufficient_credits` de una **acción**               | Esta acción cuesta 5 créditos y tienes 2                                | **Comprar créditos** (a `/credits`)      |
| `402` `insufficient_credits` de cualquier otra cosa          | Te quedaste sin créditos                                                | **Comprar créditos** (a `/credits`)      |
| `402` `insufficient_credits` en un cliente cuya agencia paga | Los créditos de este espacio los paga {agencia}: pídele que agregue más | ninguno, solo **Cerrar**                 |
| `402` `seats_limit` en un plan que se paga por persona       | No hay un asiento libre, y lo que cuesta uno más                        | **Comprar 1 asiento más**                |
| Cualquier otro `402` (una cuota, límite o función del plan)  | Tu plan no incluye esto                                                 | **Cambiar de plan** (a `/billing/plans`) |
| `429` con `data.reason` `quota_exceeded`                     | Llegaste a un límite por ahora: vuelve a contar en la fecha             | ninguno, solo **Cerrar**                 |

Detalles que importan:

- La web decide solo por el estado y `data.reason`, nunca por el texto del mensaje (el texto puede cambiar o traducirse).
  Decidir por un código estable es el estándar de la industria para los errores de una API.
- El rechazo de una acción trae su precio y lo que la persona tiene (`data.credits` y `data.available`), así que la hoja se abre
  con los dos números. Si falta el segundo, dice «y no tienes suficientes» en vez de un número.
- Un `429` **no** es una mejora de plan: ningún plan sube ese límite, así que la hoja solo dice cuándo vuelve a contar (por
  `data.resets_at`, si no por `Retry-After`; sin ninguno, «más tarde»). Un límite de frecuencia común (`429` `rate_limited` o
  `provider_rate_limited`) no abre la hoja: la pantalla muestra su propio error.
- Quien no puede comprar ni cambiar el plan (un miembro de una empresa) ve el mismo mensaje con «Pídeselo al dueño o a un admin»
  y sin botón.
- Cómo viaja: el cliente de la API nota el rechazo y la Server Action deja una cookie corta (`tenshi_need`, dos minutos, solo un
  código con una fecha o un precio, sin secretos). El navegador la lee tras la llamada, la borra y abre la hoja. Una página que solo se está
  dibujando no puede escribir cookies; sigue mostrando su propio error.
- La hoja no se muestra en las pantallas de facturación y de créditos: ya explican el estado y tienen los botones.
- La hoja es un diálogo normal: atrapa el foco, se cierra con Esc y devuelve el foco.

## Lo que la plantilla te deja apagar

| Apagas…                                                             | Qué desaparece                                                                                            |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| módulo `credits`                                                    | La billetera, el chip, los paquetes, los precios por acción, las tarifas, el ajuste y los avisos          |
| módulo `billing`                                                    | Todo lo que necesita checkout (comprar un paquete), la hoja de cambio de plan y los avisos de suscripción |
| módulo `payments`                                                   | Los botones **Comprar** (no hay cómo pagar); la billetera se sigue mostrando                              |
| `CREDITS.AUTO_TOP_UP.ENABLED` y `CREDITS.OVERAGE.ENABLED` (backend) | La tarjeta «Cuando se acaban los créditos»; con una sola apagada, esa opción queda gris                   |

## Dónde mirar en el código

`src/features/credits` (reglas y pruebas junto a las pantallas), `src/features/notices` (el host de la hoja), `src/lib/need` (lo
que pide una llamada rechazada), `e2e/mock-backend/credits.ts` y `e2e/mock-backend/auto-pay.ts` (los mocks que responden como el backend), `e2e/credits.spec.ts`, `e2e/auto-pay.spec.ts` y
`e2e/real/credits.spec.ts`.
