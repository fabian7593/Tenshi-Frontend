# Planes y precios

Cómo vender con Tenshi Frontend: la página pública de precios y las pantallas donde la plataforma crea planes y precios.
Existen solo cuando el backend tiene el módulo **billing** (`billing` en `GET /app/capabilities`). Sin él no hay
`/pricing`, ni entrada **Planes** en el menú, ni enlaces a ninguno: las dos direcciones responden 404. La tenencia
`single` y la `multi` se comportan igual.

## Lo que ve un visitante: `/pricing`

Abierta a cualquiera, sin sesión. La página lee la lista pública (`GET /plans`, solo con la clave de API) y dibuja una
tarjeta por plan: nombre, descripción, el precio final en dólares, cada cuánto se renueva, límites, créditos y
funciones, y la prueba gratis.

- **Mientras no haya cómo pagar**, un plan con precio muestra su tarjeta con el botón apagado: «Todavía no está a la venta». Pasa cuando
  ningún proveedor de pago está encendido, por ejemplo mientras esperas tu cuenta de Stripe. El plan gratis, y los días gratis que no piden
  tarjeta, siguen abriendo el registro. Enciende un proveedor y el botón vuelve solo, aquí y en **Elegir un plan**.
- **El selector de la forma de pago.** Todo precio a la venta se puede encontrar: las opciones son las formas de pago que tus planes tienen de
  verdad, en este orden: Mensual, Anual, Cada 3 meses (y parecidas), 3 meses en un pago, Pago único. Aparece solo cuando algún plan se puede
  pagar de dos formas o más; con más de tres opciones es una lista. Un plan sin la forma elegida muestra su propio precio. Los días gratis, los
  asientos y el botón de una tarjeta son siempre los del precio que muestra. El mismo selector está en **Elegir un plan** y en la vista previa
  del editor.

  | Vendes                                          | Qué ofrece el selector         |
  | ----------------------------------------------- | ------------------------------ |
  | Pro por mes y por año                           | Mensual · Anual                |
  | Pro por mes, cada 6 meses y por año             | Mensual · Anual · Cada 6 meses |
  | Pro por mes y para siempre                      | Mensual · Pago único           |
  | Pro por mes y por año, Agency solo para siempre | Mensual · Anual · Pago único   |
  | Cada plan con un solo precio                    | Sin selector                   |

  Dos precios activos de un mismo plan con el mismo periodo (dos mensuales) son la misma opción y solo se ve el primero: archiva el viejo.
  Cuando pagar varios meses cuesta menos que pagar mes a mes, una línea junto al selector lo dice: «Ahorra hasta un 20% pagando varios
  meses» (mira [los descuentos](#descuentos-por-pagar-varios-meses)).

- **La tarjeta que destaca («Recomendado»).** El backend no tiene esa marca, así que la web sigue la disposición habitual
  de una página de precios: con tres planes, el del medio; con dos, el que no es el plan con el que todos empiezan; en
  otro caso, ninguna. ¿Estándar de la industria? Sí, destacar un nivel es como casi todas las páginas de precios guían
  la elección.
- **La prueba gratis.** Su texto sigue el ajuste `billing.trial_payment_method` de toda la app:
  - `end`: «14 días gratis, sin tarjeta». La tarjeta se pide cuando termina la prueba.
  - `start`: «14 días gratis. Te pedimos la tarjeta ahora y no cobramos nada hasta el 20 de diciembre». La tarjeta se
    pide al empezar y el primer cobro es el día en que termina la prueba.
- **El botón.** Sin sesión va a `/register?plan=<código>&price=<id>`. Con sesión va a `/billing/plans?plan=<código>&price=<id>`,
  la pantalla que elige o cambia el plan (ver [La suscripción](subscriptions.md)).
- **Cómo se acomodan.** Según cuántos hay, para que ninguno quede solo en su fila: tres en una fila, cuatro de dos en dos, cinco en
  tres y dos.
- **Los buscadores** pueden mostrar esta página, los textos legales, el registro y la entrada. El resto de la app nunca sale en ellos.
- **Sin planes a la venta.** Un mensaje corto dice que los precios aún no están publicados. Nunca hay una página de
  «próximamente».

La lista se guarda poco tiempo (30 segundos por defecto, `TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS`), para que una página
muy visitada no llame al backend en cada visita; un cambio hecho en las pantallas de planes se ve al instante.

### El plan viaja por el registro

El plan elegido va en la dirección (`?plan=&price=`, y `&seats=5` si se paga por persona), en campos ocultos del formulario
de registro y en una cookie pequeña de la web (`tenshi_plan`, httpOnly, 7 días, solo el plan, el precio y el número de
personas) para que sobreviva a la confirmación del correo, que puede abrirse más tarde. El registro también se lo dice al
backend, así que la persona lo encuentra igual si confirma o inicia sesión en otro dispositivo. El enlace de inicio de
sesión después de confirmar y el registro social también lo llevan, y al entrar la persona aterriza en `/billing/plans` con
el plan señalado y su número de personas puesto. Un plan que no está en la página de precios se descarta.

## Crear un plan (plataforma, **Planes**)

Pide los permisos de las rutas de planes; la entrada del menú aparece para quien puede leer o cambiar planes, y cada
acción vuelve a preguntar en el servidor.

1. **Planes** lista todos los planes con su estado (a la venta o archivado), si se muestra en la página de precios, el
   plan por defecto, el precio más barato y los suscriptores (con cuántos están en prueba). Busca por nombre o código;
   filtra por estado o por «se muestra en la página de precios».
2. **Nuevo plan** abre una página completa, en este orden:

   | Sección                     | Qué llenas                                                                                                                                                                                                                           |
   | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
   | **Datos básicos**           | **Nombre**, descripción, si **se muestra en la página de precios** y si es **el plan con el que todos empiezan**. El código sale del nombre (doblado en **Detalles técnicos**: solo lo usan los enlaces, los cupones y los reportes) |
   | **Traducciones**            | El nombre y la descripción en los otros idiomas: [más abajo](#los-textos-en-otros-idiomas)                                                                                                                                           |
   | **Límites**                 | Cuánto permite el plan de cada cosa, cada límite con su nombre: [más abajo](#los-límites-personas-espacios-de-clientes-y-los-tuyos)                                                                                                  |
   | **Funciones**               | Una lista con interruptores: enciende lo que incluye el plan. Cada uno dice qué hace: [más abajo](#las-funciones-una-lista-no-un-código)                                                                                             |
   | **Inteligencia artificial** | Con el módulo `ai`: los créditos de cada mes, las piezas y los niveles ([IA](ai.md#la-ia-de-un-plan-editor-de-planes)), y [si el plan puede perder plata](#este-plan-puede-perder-plata)                                             |
   | **Otros créditos**          | Solo si tu app vende otra cosa por créditos: [más abajo](#créditos-de-ia-u-otros-créditos)                                                                                                                                           |
   | **Primer precio**           | Opcional. Deja el monto vacío para hacer un plan gratis. Con un precio mensual, debajo están los [descuentos por pagar varios meses](#descuentos-por-pagar-varios-meses)                                                             |

3. A la derecha, la **vista previa** es la misma tarjeta de `/pricing`, con su selector si el plan tiene varios precios: ves lo que verán los visitantes mientras
   escribes.
4. **Crear plan.** Si es público, queda en la página de precios de inmediato.

**¿No sabes qué es un campo?** Cada uno tiene una **(i)** junto a su nombre: para qué sirve, y un ejemplo. Se abre al pasar el mouse, con el
teclado o con un toque, y se cierra con Escape o con un toque afuera. Los precios y los [cupones](platform-payments.md#cupones) también la
tienen.

En el teléfono las secciones se pliegan bajo su título y la barra de guardar queda abajo.

## Los límites: personas, espacios de clientes y los tuyos

Dos límites son iguales en casi todas las apps, así que tienen su propio campo:

| Campo                    | Qué dice                                                                                                            | Si queda vacío              | Cuándo se ve                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------- |
| **Personas por empresa** | El máximo de personas que puede tener una empresa con este plan. Cuentan los miembros y las invitaciones pendientes | Sin máximo                  | Cuando el backend cuenta personas (`TENANCY.SEATS`)               |
| **Espacios de clientes** | Cuántos espacios de sus propios clientes puede abrir una agencia, cada uno con su gente y sus datos aparte          | No es un plan para agencias | Cuando la app tiene [agencias](branding-and-agency.md#la-agencia) |

_Ejemplo._ Pro tiene **Personas por empresa** 10. La empresa A tiene 9 personas y una invitación pendiente: está llena. Para invitar a alguien más,
cambia de plan o cancela la invitación. Y Agency tiene **Espacios de clientes** 25: un espacio en pausa no cuenta.

- **Con un precio por persona, Personas por empresa no cuenta**: la empresa tiene las personas que paga. Mira
  [cobro por asiento](#cobro-por-asiento-por-persona).
- **Los otros límites también son una lista**: cada módulo encendido dice cuáles tiene (exportaciones, conversaciones del chat del sitio web…),
  con su (i) y qué significa el campo vacío: sin límite, no incluido, o el valor normal de la app. Los que ya tienen un valor sensato (el
  archivo más grande, cuándo pregunta un agente antes de seguir) están doblados en **Más límites**.
- **Un límite de tu propia app** aparece aquí con su nombre en cuanto su módulo lo declara (`planLimits`: `docs/es/modules/billing.md` del backend, sección 3.16).
  Mientras tanto, **Agregar un límite de tu app que no está en la lista** recibe el nombre que consulta tu código, cuántos, y cuándo vuelve
  a empezar la cuenta.

## Las funciones: una lista, no un código

Nadie tiene que saberse un nombre de memoria. El backend responde qué funciones existen (`GET /plan/options`) y el editor las muestra como
interruptores, por grupo: la empresa y su marca, sus clientes y sus otras herramientas, y las **de tu app**. Las piezas de la IA tienen su
propia sección.

| Lo que ves                                                | Qué significa                                                                                                                                   |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Un interruptor con su nombre y una línea                  | Una función de un módulo encendido. Enciéndela y el plan la tiene de inmediato, también para quien ya lo paga                                   |
| «Tu app tiene esto apagado ahora»                         | El plan ya la tenía, pero la configuración no la usa: no cambia nada hasta que se encienda                                                      |
| **De tu app**                                             | Lo que declaran tus propios módulos, los interruptores de `FEATURE_FLAGS` y cualquier código viejo que un plan todavía tenga: no se pierde nada |
| **Agregar una función de tu app que no está en la lista** | Doblado: solo para un nombre que consulta tu código y ningún módulo declara todavía                                                             |

## ¿Créditos de IA u otros créditos?

|                     | **Créditos de IA al mes** (sección Inteligencia artificial)                                                     | **Otros créditos**                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Para qué son        | Las preguntas, los agentes y lo que corre solo: se gastan cuando la IA responde                                 | Otra cosa que tu app vende por unidades, por ejemplo SMS                            |
| Quién los descuenta | Tenshi, solo, con lo que costó cada respuesta                                                                   | Tu código, cuando entrega esa cosa                                                  |
| Cuándo se dan       | Todos los meses, también en un plan que se paga por año                                                         | Tenshi guarda cuántos da el plan y los muestra en su tarjeta; tu código los entrega |
| Qué más tienen      | Lo que se guarda para el mes siguiente, el extra y la revisión de [perder plata](#este-plan-puede-perder-plata) | Solo el tipo (`sms`) y cuántos                                                      |

**¿Cuál elijo?** Créditos de IA, si tu app tiene IA. Otros créditos, casi nunca: déjalo vacío si de verdad no vendes esa otra cosa.
Escribir `ai` ahí se rechaza, porque ya tiene su sección.

## Una sola moneda para todo el proyecto

Cada precio de un plan, [paquete de créditos](credits.md#paquetes-de-créditos-platformcredit-packs) y [cupón](platform-payments.md#cupones)
de monto está en **una sola moneda**, la del proyecto: `PAYMENTS.CURRENCY` del backend, `USD` por defecto. La web la lee del
backend (`billing.currency` de `GET /app/capabilities`) y los formularios la dicen con palabras: el monto de un precio dice «En
dólares estadounidenses, la moneda de todo el proyecto, con decimales, por ejemplo 9,99». Nadie elige una moneda en un
formulario, y una acción envía la del proyecto aunque el navegador diga otra; el backend rechaza cualquier otra.

**Un ejemplo.** El proyecto cobra en dólares y un plan cuesta `US$9.99`. Un cliente en México paga con una tarjeta en
pesos mexicanos: a la tarjeta se le cobran US$9.99, y su banco los convierte a pesos con su propio tipo de cambio (algunos
bancos cobran una pequeña comisión por pagar en el extranjero). El cliente paga lo mismo que todos; Tenshi no convierte nada y tiene una sola lista de precios.

**¿Por qué una sola?** Así cobra la mayoría de los SaaS: GitHub, por ejemplo, cobra en dólares en todos los países. Una sola
moneda da una sola lista de precios, números que se pueden sumar en el [panel del negocio](business-metrics.md) y ningún tipo
de cambio que mantener. Algunos proveedores de pago pueden mostrar un precio local y convertir por debajo (Stripe lo llama
Adaptive Pricing): eso es un ajuste del proveedor, no de Tenshi, y el proyecto sigue cobrando en su moneda.

**¿Cuál elijo?** `USD` cuando tus clientes están en varios países: cualquier tarjeta puede pagarlo. Una moneda local (`CRC`,
`EUR`, `MXN`) solo cuando todos tus clientes pagan en ella, por ejemplo un SaaS que se vende en un solo país. Cámbiala antes de
vender: los precios, paquetes y cupones que ya existen conservan la moneda en que se crearon (el backend lo explica en
`docs/es/modules/billing.md`, sección 3.17).

## Tipos de precio: ¿cuál elijo?

Los montos se escriben en la moneda del proyecto con decimales (`19.99`); la web los convierte una sola vez al número entero que guarda
el backend (`1999`) y muestra «Se guardará como $19.99» antes de guardar. El precio es final: es lo que paga la persona.
Más decimales de los que tiene la moneda se rechazan, nunca se redondean.

**¿Cuántos decimales tiene una moneda?** Los mismos que en el backend, de una sola tabla (`src/lib/i18n/currency.ts`): dos para casi
todas (`19,99 US$`, `4500,00 ₡`, `59000,00 COL$`), ninguno para el yen, el won, el peso chileno o el guaraní, y tres para los dinares de
Kuwait, Baréin, Jordania o Túnez. En una lista de precios el `,00` no se escribe; en un recibo sí. El navegador trae su propia tabla y
no coincide con la de los bancos (dice que el peso colombiano no tiene centavos), así que nunca se le pregunta: un cero de más es un
cobro cien veces mayor.

| Tipo                      | Qué es                                                                      | Elígelo cuando                                      | Ejemplo                            |
| ------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------- |
| **Se renueva**            | Se cobra de nuevo cada período hasta que la persona cancela. Admite prueba. | Es una suscripción: la opción de siempre.           | Pro, $19 cada mes, 14 días gratis  |
| **Pagado por adelantado** | Un pago cubre varios períodos y luego termina.                              | Quieres el dinero por adelantado por un plazo fijo. | Pase de temporada, $99 por 6 meses |
| **Pago único**            | Un pago, nunca vence, no se cobra nada más.                                 | El acceso es de por vida, o es una compra puntual.  | Licencia de por vida, $299 una vez |

Estándar de la industria: los precios recurrentes (mensual y anual) son la norma en SaaS; un precio anual algo menor que
doce mensuales es una forma común de retener clientes más tiempo; las ofertas de por vida son una táctica conocida pero
menos frecuente, porque cortan el ingreso.

## Descuentos por pagar varios meses

Un cliente que paga 6 o 12 meses de una vez paga menos por cada uno. Tú solo escribes el porcentaje y la web calcula el precio.

**Paso a paso**, con Pro a $20 al mes:

1. En el plan, debajo de su precio mensual, busca **Descuento por pagar varios meses**.
2. **6 meses, % de descuento**: escribe `10`. Debajo dice: «Pagan $108 y ahorran $12.»
3. **12 meses, % de descuento**: escribe `20`. Debajo dice: «Pagan $192 y ahorran $48.»
4. En un plan nuevo se guardan con **Crear plan**. En uno que ya existe, pulsa **Poner el descuento a la venta**.

| El cliente paga | Cuenta               | Paga | Cada mes le sale en |
| --------------- | -------------------- | ---- | ------------------- |
| Mes a mes       | $20                  | $20  | $20                 |
| Cada 6 meses    | $20 × 6, menos 10 %  | $108 | $18                 |
| Cada año        | $20 × 12, menos 20 % | $192 | $16                 |

- **Es un precio como los demás.** 6 meses es un precio que se renueva cada 6 meses, y 12 meses es el anual. Está en la página de precios
  para todos, y quien lo compra lo sigue pagando cuando se renueva.
- Copia la moneda, el cobro por persona y la prueba gratis del precio mensual. Sin un precio mensual no hay de dónde calcular: agrégalo
  primero.
- El porcentaje es un número entero de 1 a 90. Vacío es sin descuento.
- **Para cambiar uno que ya está a la venta**, archiva ese precio y escribe el nuevo. Hasta entonces el campo está apagado, y lo dice.
- **Un descuento demasiado grande se rechaza** cuando el plan da IA: quien paga 12 meses recibe igual los créditos de cada mes. Mira
  [¿Este plan puede perder plata?](#este-plan-puede-perder-plata).

### ¿Cuál elijo: un descuento o un cupón?

|                 | Descuento por pagar varios meses                          | [Cupón](platform-payments.md#cupones)                                           |
| --------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Quién lo recibe | Todo el que paga 6 o 12 meses                             | Quien tiene el código                                                           |
| Dónde se ve     | En la página de precios, siempre                          | En ninguna parte: tú das el código en un correo o una campaña                   |
| Cuánto dura     | Mientras conserve ese precio                              | Lo que decidas: un pago, varios o para siempre, con último día y límite de usos |
| Elígelo para    | La oferta que siempre tienes: «paga el año y ahorra 20 %» | Una campaña, un amigo, una disculpa: «SUMMER20, hasta el 31»                    |

Empieza con el descuento de 12 meses: es el que tiene casi todo SaaS, y trae la plata del año al principio. Usa cupones para lo que tiene un
final. Se pueden usar los dos a la vez, y entonces el cupón se quita del precio que ya tiene el descuento: mira el total antes de dar uno.

## ¿Este plan puede perder plata?

La IA te cuesta plata cada vez que responde. Un plan que da muchos créditos por un precio bajo puede costar más de lo que trae. En la sección
**Inteligencia artificial** del editor, el panel **¿Este plan puede perder plata?** hace la cuenta mientras escribes:

_Ejemplo._ «Lo máximo que puede costar su IA: $4.20 de $20 (21%).» Es el peor caso: todos los créditos del mes gastados en el modelo más caro
del plan. Con un tope de 35 % (`AI.MARGIN.PLAN_MAX_PERCENT`), dice **Bien**.

| Dice           | Significa                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Bien**       | Está por debajo del tope, o el plan no da créditos de IA                                                                        |
| **Muy alto**   | Se pasa, o el plan se paga una vez y da créditos de IA: **se rechazará**. Da menos créditos, sube el precio o baja el descuento |
| **Al guardar** | El precio no está en dólares: el backend lo revisa cuando guardas                                                               |

Mira **un mes de la forma de pago más barata**, porque los créditos se dan todos los meses. Con los descuentos del ejemplo, es la anual:
$192 ÷ 12 = $16 al mes, no $20. Así, un descuento puede convertir un plan bueno en uno que se rechaza. El panel cuenta los descuentos mientras
los escribes, en un plan nuevo y en uno que ya existe, antes de ponerlos a la venta.

Si uno es demasiado grande, no se pone a la venta y la página dice cuál fue y por qué: «El descuento por 12 meses, $48 al año, no se puso a
la venta. Con este precio, la IA del plan podría costar más de lo que deja. Sube el precio, baja el descuento o da menos créditos.»

Un plan que se paga una vez no puede dar créditos de IA cada mes: el panel dice **Muy alto** apenas eliges **Pago único**. Vende su IA en
paquetes.

El resto de lo que trae un plan de la IA está en [IA](ai.md#este-plan-puede-perder-plata).

## Cobro por asiento (por persona)

**Un asiento es el lugar de una persona. Si una empresa compra 5 asientos, entran 5 personas.** Al crear un precio, la
opción **Se cobra** tiene dos respuestas:

- **Por empresa.** Un solo precio, tenga las personas que tenga. Cuántas caben lo dice **Personas por empresa**, en los límites del plan; el
  precio mismo también lo dice: «Un solo precio, hasta 10 personas.»
- **Por persona.** El monto es lo que cuesta **una** persona en cada período. La empresa elige cuántas y paga por cada una.
  En ese plan el límite de personas no cuenta: caben tantas como asientos se compraron.

Debajo hay un ejemplo que cambia mientras escribes: con $7 al mes dice «5 personas pagan $35 al mes».

**Un ejemplo con números.** El plan Team cuesta $7 por persona al mes.

| Qué pasa                                                     | Qué se paga                                                            |
| ------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Una empresa compra 3 asientos el día 1                       | $7 × 3 = **$21**                                                       |
| Quiere invitar a una cuarta persona                          | Nada todavía: la pantalla le ofrece **Comprar 1 asiento más**          |
| El día 16, con medio mes por delante, pasa de 3 a 5 asientos | Solo los 2 nuevos, por el medio mes que queda: $7 × 2 ÷ 2 = **$7** hoy |
| El día 1 siguiente, su fecha de siempre                      | $7 × 5 = **$35**                                                       |
| Baja a 4 asientos                                            | Nada hoy. Desde la próxima fecha de cobro, **$28**                     |

Lo que ve cada quien:

- **En `/pricing`** la tarjeta dice «$7 por persona al mes» y trae un control − / + con el total al lado: «5 personas · $35
  al mes». Empieza en 1, y un visitante que elige 5 llega al pago con 5 (el número viaja con el plan, ver arriba).
- **Dentro de la app** el control empieza en las personas que hay (miembros e invitaciones pendientes) y no baja de ahí,
  porque todas necesitan un lugar; la pantalla dice por qué.
- **Subir, bajar y deshacer** los asientos: [La suscripción](subscriptions.md#los-asientos).

**¿Cuál elijo: por empresa con niveles, o por persona?**

| Si…                                                                                                                      | Elige                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Tus clientes son pocos, pequeños y parecidos, y quieres un precio que se entienda de un vistazo                          | **Por empresa**: Free, Pro y Business, cada uno con su límite de personas                                               |
| Cada cliente tiene un equipo que crece y cada persona le saca provecho (un CRM, una mesa de ayuda, gestión de proyectos) | **Por persona**                                                                                                         |
| Lo que te cuesta dinero no son las personas sino los archivos, la IA o los mensajes                                      | **Por empresa**, con límites o créditos                                                                                 |
| Vendes a agencias que tienen espacios de cliente                                                                         | **Por empresa**: por persona, cada cliente de la agencia también tendría esa cantidad de personas. La pantalla lo avisa |
| Todavía no sabes                                                                                                         | **Por empresa**: es más fácil de explicar y de cambiar                                                                  |

Los dos son estándar de la industria: GitHub, Slack, Notion y Google Workspace cobran por persona; muchos SaaS pequeños
venden niveles. Se pueden mezclar: Free con 2 personas, y Team por persona. Lo que cuesta cada uno: por persona, la gente
comparte una cuenta para ahorrarse un asiento; por niveles, un cliente con 11 personas paga un nivel entero por una.

**Por persona** aparece apagado, y dice por qué, en dos casos: en un **pago único** (no hay otro cobro donde sumar
personas) y cuando el backend tiene los asientos apagados (`TENANCY.SEATS`). En una app sin empresas la pregunta no sale:
cada persona paga su propia cuenta.

## Los textos en otros idiomas

El nombre y la descripción se escriben una vez: es el texto **original**. En **Traducciones** hay una pestaña por idioma
activo; lo que llenes ahí lo lee quien usa ese idioma en la página de precios, en su suscripción, al pagar, en los correos y
en el recibo. Donde dejes un texto vacío, la gente lee el original, y la pestaña dice «sin traducir». La pestaña de tu idioma
por defecto va al final y dice «texto original»: casi siempre escribiste el original en él, así que solo la llenas si lo
escribiste en otro idioma.

_Ejemplo._ Plan **Team**, con **Equipo** en español. Un cliente en español ve «Equipo», uno en japonés ve «Team».

**¿Cuál elijo: traducir o no?** Con un solo idioma activo no hay nada que hacer (la sección no sale). Con dos o más, traduce
siempre la descripción, que es una frase, y el nombre solo si es una palabra con significado («Team», «Business»); un
nombre de marca se queda igual. Es lo que hacen Notion y Canva.

Guardar un idioma no toca los demás. Un idioma que [quites de la plataforma](languages.md#dejar-solo-uno-o-unos-pocos) deja
de verse aquí, pero sus textos no se pierden: vuelven con él. Lo mismo sirve para los paquetes y los precios por acción de los
[créditos](credits.md).

## Un precio en uso se archiva, nunca se edita

Quien se suscribió pagó un precio. Cambiarlo después cambiaría lo que aceptó, así que el backend se niega a editar un
precio al que apunta una suscripción o un pago. La pantalla lo dice antes de intentarlo («Un precio que alguien ya usa
nunca cambia») y, si lo intentas, ofrece **Archivar este precio**. Para cambiar un precio en uso: archívalo y agrega uno
nuevo al lado. Quienes tienen el viejo lo conservan y siguen pagándolo; los visitantes nuevos ven el nuevo. Un precio que
nadie ha usado sí se puede editar. Archivar en vez de editar o borrar es el estándar de la industria (Stripe funciona
igual).

Lo mismo vale para los planes: un plan que alguien tiene nunca se borra, se **archiva** (sale de la página de precios y
los suscriptores lo conservan). El plan con el que todos empiezan no se puede archivar: primero haz a otro plan el
predeterminado. Un plan archivado no admite precios nuevos.

## Errores que puedes ver

- «Ya existe un plan con este código»: los códigos son únicos, incluso con planes archivados.
- «Alguien ya usa este precio»: archívalo y agrega uno nuevo.
- «El plan con el que todos empiezan no se puede archivar»: primero haz a otro plan el predeterminado.
- «Con este precio, la IA del plan podría costar más de lo que deja…»: sube el precio, baja el descuento o da menos
  créditos. Mira [¿Este plan puede perder plata?](#este-plan-puede-perder-plata).
- «El plan y su precio mensual se guardaron. El descuento por 12 meses, $48 al año, no se puso a la venta.»: un plan nuevo se
  guarda antes que sus precios, así que se abre su página y dice qué se guardó, qué precio se rechazó y por qué. Agrégalo ahí, en
  **Precios**.

El de la IA tiene un código estable en el backend (`ai_at_a_loss`). Los tres primeros no, así que la web nombra el caso
según lo que estabas haciendo. En todos, la web escribe su propio texto (el mensaje del backend nunca llega a la pantalla).
