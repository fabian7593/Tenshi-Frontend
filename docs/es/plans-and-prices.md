# Planes y precios

Cómo vender con Tenshi Frontend: la página pública de precios y las pantallas donde la plataforma crea planes y precios.
Existen solo cuando el backend tiene el módulo **billing** (`billing` en `GET /app/capabilities`). Sin él no hay
`/pricing`, ni entrada **Planes** en el menú, ni enlaces a ninguno: las dos direcciones responden 404. La tenencia
`single` y la `multi` se comportan igual.

## Lo que ve un visitante: `/pricing`

Abierta a cualquiera, sin sesión. La página lee la lista pública (`GET /plans`, solo con la clave de API) y dibuja una
tarjeta por plan: nombre, descripción, el precio final en dólares, cada cuánto se renueva, límites, créditos y
funciones, y la prueba gratis.

- **El selector de la forma de pago.** Todo precio a la venta se puede encontrar: las opciones son las formas de pago que tus planes tienen de
  verdad, en este orden: Mensual, Anual, Cada 3 meses (y parecidas), 3 meses en un pago, Pago único. Aparece solo cuando algún plan se puede
  pagar de dos formas o más; con más de tres opciones es una lista. Un plan sin la forma elegida muestra su propio precio. Los días gratis, los
  asientos y el botón de una tarjeta son siempre los del precio que muestra. El mismo selector está en **Elegir un plan** y en la vista previa
  del editor.

  | Vendes                                          | Qué ofrece el selector       |
  | ----------------------------------------------- | ---------------------------- |
  | Pro por mes y por año                           | Mensual · Anual              |
  | Pro por mes y para siempre                      | Mensual · Pago único         |
  | Pro por mes y por año, Agency solo para siempre | Mensual · Anual · Pago único |
  | Cada plan con un solo precio                    | Sin selector                 |

  Dos precios activos de un mismo plan con el mismo periodo (dos mensuales) son la misma opción y solo se ve el primero: archiva el viejo.

- **La tarjeta que destaca («Más elegido»).** El backend no tiene esa marca, así que la web sigue la disposición habitual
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
2. **Nuevo plan** abre una página completa. Se llenan: **nombre**, **código** (minúsculas, dígitos, `-` o `_`; nunca
   cambia después de crear el plan), descripción, si **se muestra en la página de precios**, si es **el plan con el que
   todos empiezan**, **límites** (qué se limita, cuánto, por día, semana, mes o en total), **funciones** (escribe un
   nombre y pulsa Enter) y, si el módulo de créditos está activo, **créditos** por período. Con el módulo `ai`, la
   sección **Inteligencia artificial** dice qué trae el plan de la IA y revisa que no pueda perder plata: mira
   [IA](ai.md).
3. A la derecha, la **vista previa** es la misma tarjeta de `/pricing`, con su selector si el plan tiene varios precios: ves lo que verán los visitantes mientras
   escribes.
4. Opcionalmente escribe el **primer precio**. Deja el monto vacío para hacer un plan gratis.
5. **Crear plan.** Si es público, queda en la página de precios de inmediato.

En el teléfono las secciones se pliegan bajo su título y la barra de guardar queda abajo.

## Tipos de precio: ¿cuál elijo?

Los montos se escriben en dólares con decimales (`19.99`); la web los convierte una sola vez al número entero que guarda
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

## Cobro por asiento (por persona)

**Un asiento es el lugar de una persona. Si una empresa compra 5 asientos, entran 5 personas.** Al crear un precio, la
opción **Se cobra** tiene dos respuestas:

- **Por empresa.** Un solo precio, tenga las personas que tenga. Cuántas caben lo dice el límite del plan.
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

El backend no da un código estable para estos casos, así que la web nombra el caso según lo que estabas haciendo y
escribe su propio texto (el mensaje del backend nunca llega a la pantalla).
