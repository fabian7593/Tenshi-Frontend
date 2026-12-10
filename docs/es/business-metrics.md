# El panel de negocio: `/platform/metrics`

Cómo va el negocio, en una pantalla de la plataforma: el ingreso recurrente de hoy, quién paga, quién se va y por qué. Se lee
de **una** llamada del backend, `GET /subscriptions/metrics`, y existe solo donde el módulo **billing** está encendido. Es una
pantalla de **plataforma**: solo un rol con el permiso `subscription.metrics_read` ve la entrada del menú y la página. En una
app de varias empresas un rol de empresa (su dueño o admin incluidos) nunca lo tiene: el backend responde `403` y la web no
muestra ni entrada, ni página, ni CSV. Cada petición vuelve a pedir el permiso en el servidor.

> **¿Son las métricas estándar?** Sí en lo principal. El MRR (ingreso mensual recurrente) es el valor mensual normalizado de las
> suscripciones activas y con pago atrasado, sin pruebas ni planes gratis; el ARR es el MRR por 12, y el churn son las
> suscripciones que terminaron entre las que pagaban al inicio. Así las definen Stripe Billing analytics y casi todos los
> tableros. Las dos diferencias (la base de la tasa de bajas y la conversión de pruebas) se explican abajo, en «¿Cuál elijo?».

## Qué muestra la pantalla

### Las reglas que sigue

- **El dinero va por moneda y nunca se suma.** `{ "USD": 12000, "CRC": 450000 }` se muestra como dos líneas, una por moneda, con
  el formato del idioma. Un total entre monedas necesitaría un tipo de cambio que nadie acordó, así que no existe. Los montos
  llegan en unidades menores (centavos) y la web divide por los decimales de la moneda, nunca por 100.
- **Una tarjeta sin datos lo dice.** «Sin datos» (una razón sin nada que dividir) o «Sin montos» (todavía no hay dinero) en vez de
  un cero que parece un resultado.
- **Cada tarjeta tiene un ícono de información** (también alcanzable con el teclado) con la definición del backend, en español y
  en inglés. Las definiciones se repiten abajo.
- **Se cuenta por empresa o por cuenta.** En una app de varias empresas cada conteo es de empresas; en una de una sola, de
  cuentas (`counted_by`). La pantalla dice cuál.

### El rango y el interruptor

| Control                                              | Qué hace                                                                                                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **30 días** (por defecto), **90 días**, **12 meses** | El rango de los números «del rango». Vive en la dirección: `?range=90d`.                                                                                            |
| **Personalizado**                                    | `Desde` y `Hasta` (días enteros, UTC: el día `Hasta` está incluido). Máximo **366 días**; un rango que no se puede usar muestra los últimos 30 días y dice por qué. |
| **Interruptor del MRR**                              | `mrr_past_due`: contar a los clientes que están en sus días de gracia (**Incluidos**, lo normal) o dejarlos fuera (**Excluidos**).                                  |
| **Descargar CSV**                                    | Los mismos números como archivo, hecho en el servidor de la web (abajo).                                                                                            |

Las tarjetas «de hoy» (MRR, ARR, activas, en prueba, pago atrasado, cancelación programada, cortesías) no dependen del rango; las «del
rango» (clientes nuevos que pagan, ingresos, bajas, conversión) sí.

### Las tarjetas y sus definiciones

Son las definiciones del backend (`docs/en/modules/billing.md`, sección 3.8) como las muestran las tarjetas.

| Tarjeta                       | Definición                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **MRR**                       | Ingreso mensual recurrente de hoy, por moneda. Lo que cobra la próxima renovación de cada suscripción activa, por mes (un año se divide entre 12), con el descuento recurrente del cupón restado y nunca el crédito. Una suscripción con pago atrasado en sus días de gracia cuenta salvo que la excluyas. No cuentan las pruebas, las empresas pausadas ni los precios prepagados o de por vida. Un cupón `once` no es un descuento recurrente: el MRR conserva el precio completo. |
| **ARR**                       | Ingreso anual recurrente: el MRR por 12, por moneda.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Activas**                   | Suscripciones que pagan hoy. Una pausada (su empresa está suspendida) solo se cuenta como pausada.                                                                                                                                                                                                                                                                                                                                                                                   |
| **En prueba**                 | Suscripciones en prueba gratis hoy.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Pago atrasado**             | Suscripciones cuya renovación falló y siguen dentro de sus días de gracia (`PLANS.GRACE_DAYS`).                                                                                                                                                                                                                                                                                                                                                                                      |
| **Cancelación programada**    | Suscripciones que terminan al final del periodo. También se cuentan en activas, en prueba o con pago atrasado, porque pagan hasta entonces.                                                                                                                                                                                                                                                                                                                                          |
| **Asientos pagados**          | Los asientos que se pagan hoy en los planes que se cobran [por persona](plans-and-prices.md#cobro-por-asiento-por-persona) (`paid_seats`). No cuentan los de una cortesía, una prueba o una empresa pausada. La tarjeta sale solo cuando hay al menos uno; la tabla de los planes y el CSV también los tienen.                                                                                                                                                                       |
| **Cortesías activas**         | [Planes que regaló la plataforma](subscriptions.md#regalar-un-plan-el-plan-de-cortesía) y siguen vigentes (`complimentary_active`). No pagan nada, así que no cuentan en el MRR, en activas ni en los clientes nuevos que pagan.                                                                                                                                                                                                                                                     |
| **Clientes nuevos que pagan** | Clientes nuevos que pagan en el rango: **suscripciones pagas nuevas más pruebas gratis que se convirtieron** (`new_subscriptions` + `trials_converted`). Una compra que reemplaza otro plan del mismo dueño no es nueva.                                                                                                                                                                                                                                                             |
| **Ingresos del rango**        | Lo cobrado con éxito en el rango menos lo reembolsado en él, por moneda. Planes **y paquetes de créditos**. Vacío si el módulo de pagos está apagado.                                                                                                                                                                                                                                                                                                                                |
| **Bajas (churn)**             | Suscripciones que terminaron (canceladas o vencidas) en el rango, y la tasa de bajas: las que terminaron entre las suscripciones que pagaban al inicio del rango (`active_at_start`). Una prueba gratis que nunca pagó y un plan reemplazado por otro del mismo dueño no son bajas.                                                                                                                                                                                                  |
| **Conversión de pruebas**     | Pruebas gratis cuyo primer periodo pagado empezó en el rango, entre las pruebas que empezaron en él. Es una razón del rango, no de una cohorte: con un rango corto puede pasar de 100 %. Una prueba que pasó a pago con un cobro de 0 (cupón de 100 % o crédito) también cuenta como convertida.                                                                                                                                                                                     |

### Las gráficas

| Gráfica                                  | Qué dibuja                                                                                                                                                                                                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Últimos 12 meses**                     | Suscripciones nuevas y terminadas de cada uno de los últimos 12 meses (barras). Los ingresos de cada mes, por moneda, están en su tabla. El MRR de un mes pasado no se dibuja: el backend no guarda el cupón ni el crédito de ese momento, y un número inventado es peor que ninguno. |
| **Por qué terminaron las suscripciones** | Barras horizontales, una por motivo (abajo).                                                                                                                                                                                                                                          |
| **Suscriptores y MRR por plan**          | Barras horizontales con los suscriptores de cada plan; el MRR de cada plan, por moneda, está en su tabla. Un plan borrado se muestra como «Plan eliminado».                                                                                                                           |

Toda gráfica es **accesible**: tiene un texto alternativo que dice qué muestra, y **«Mostrar como tabla»** abre los mismos números
como una tabla real, para quien no ve los colores o prefiere leer. Los colores salen del sistema de diseño (tokens, nunca colores
crudos) y la gráfica se revisa en el tema claro y el oscuro. Ningún color es el único portador del significado.

**El valor exacto.** Cada barra (o fila) muestra un tooltip con el mes o el nombre y los valores exactos, con el mismo formato
de moneda y de número que las tarjetas. Se abre con el ratón, con el teclado (Tab entra a la gráfica; las flechas, Inicio y Fin
mueven; Esc cierra) y con un toque en el teléfono; a 390 px no se sale de la pantalla y sigue el tema claro y el oscuro. Cada
barra tiene además un `aria-label` con el mismo texto, y la tabla sigue ahí. El tooltip al pasar por una gráfica es el estándar
de la industria (Stripe, Vercel, Linear).

> **La elección de librería.** Las gráficas son SVG y CSS escritos a mano, sin librería de gráficos. Motivo: son tres gráficas
> simples (barras), la librería sumaría entre 50 y 100 KB de JavaScript a cada build, sus colores habría que forzarlos a los
> tokens del diseño, y su accesibilidad (texto alternativo y tabla) seguiría siendo nuestra de escribir. Si más adelante
> necesitas zoom o ejes de tiempo, Recharts o visx son las opciones habituales; los datos ya llegan en la forma que
> esperan.

### Los motivos de baja

`churned_by_reason` suma `churned`. Cada motivo tiene texto en español y en inglés (un motivo que el backend agregue después se
cuenta en «Sin motivo», nunca se pierde):

| Código                | Español                             | English                          | Quién lo decide                                     |
| --------------------- | ----------------------------------- | -------------------------------- | --------------------------------------------------- |
| `too_expensive`       | Muy caro                            | Too expensive                    | El cliente, al cancelar                             |
| `missing_features`    | Faltan funciones                    | Missing features                 | El cliente                                          |
| `not_using`           | No lo usa                           | Not using it                     | El cliente                                          |
| `switching`           | Se pasa a otro producto             | Switching to another product     | El cliente                                          |
| `other`               | Otro motivo                         | Other reason                     | El cliente                                          |
| `organization_closed` | Empresa cerrada                     | Company closed                   | La plataforma (se cerró la empresa)                 |
| `admin`               | Terminada por un admin              | Ended by an admin                | La plataforma (un admin la terminó)                 |
| `provider_canceled`   | Cancelada por el proveedor de pagos | Canceled by the payment provider | Stripe o PayPal la terminó                          |
| `unknown`             | Sin motivo                          | No reason given                  | Cancelada sin motivo                                |
| `expired_unpaid`      | Venció tras una renovación fallida  | Expired after a failed renewal   | La renovación falló y terminaron los días de gracia |
| `expired`             | Terminó el periodo prepagado        | Prepaid period ended             | Terminó una suscripción prepagada o de por vida     |

`plan_replaced` (el cliente compró otro plan) no es una clave: no es baja, el cliente sigue ahí. Los motivos que el cliente puede
elegir en el formulario de cancelar salen de `GET /app/capabilities` → `billing.cancel_reasons`, así que el formulario y el
panel nunca se contradicen.

## El CSV

**Descargar CSV** envía los mismos números como archivo (`metrics-<desde>_<hasta>.csv`). Lo hace **el servidor de la web**, con
la misma llamada que hace la página, así que el token nunca llega al navegador y el archivo siempre coincide con la pantalla.
Las columnas son `section,metric,currency,value`: una fila por número, y una fila por moneda para el dinero. Abre en Excel y en
Sheets (UTF-8 con marca de orden, líneas CRLF), y las celdas se escapan para que un nombre que empiece con `=` no se ejecute
como fórmula. La ruta pide la sesión y el permiso, responde `403` si no, y el archivo nunca se guarda en caché.

## ¿Cuál elijo?

- **¿Contar los días de gracia en el MRR?** Deja el interruptor en **Incluidos** (lo normal) para contar una suscripción con pago
  atrasado mientras sigue funcionando: el cliente aún puede pagar, y Stripe también la cuenta. Elige **Excluidos** para la vista
  conservadora (solo lo que se ha pagado).
- **¿Qué base para la tasa de bajas?** El panel divide entre los suscriptores al inicio del rango: el estándar simple, una base
  que puedes comprobar a mano (`active_at_start`) y que no se mueve al cambiar el final del rango. Stripe divide entre los
  suscriptores al inicio **más** los nuevos, lo que da una tasa menor cuando entraron muchos. Si quieres el número de Stripe,
  divide `churned` entre `active_at_start + new_subscriptions + trials_converted` (los tres están en el CSV).
- **¿La conversión es de una cohorte?** No, es del rango: léela a 90 días o 12 meses, no a 30, si empiezan pocas pruebas.
- **¿Mostrar el panel a otros roles?** Dales `subscription.metrics_read` en la pantalla de roles. Está separado de
  `subscription.get_all` porque listar suscripciones no necesita mostrar los ingresos.

## Lo que la plantilla te deja apagar

| Apagas…           | Qué desaparece                                              |
| ----------------- | ----------------------------------------------------------- |
| módulo `billing`  | La entrada, la página y el CSV (responden 404 / sin acceso) |
| módulo `payments` | Nada del panel, pero **Ingresos** dice «Sin montos»         |
| el permiso        | La entrada, la página y el CSV para ese rol                 |

Las apps de una y de varias empresas funcionan; la pantalla dice si cuenta cuentas o empresas.

## Dónde mirar en el código

`src/features/metrics` (`rules.ts` tiene el formato, el rango, los motivos y el CSV, con sus pruebas; `components/charts.tsx` las
gráficas), el mock en `e2e/mock-backend/metrics.ts` y las pruebas de navegador en `e2e/platform-metrics.spec.ts` y
`e2e/real/metrics.spec.ts`.
