# Planes y precios

Cómo vender con Tenshi Frontend: la página pública de precios y las pantallas donde la plataforma crea planes y precios.
Existen solo cuando el backend tiene el módulo **billing** (`billing` en `GET /app/capabilities`). Sin él no hay
`/pricing`, ni entrada **Planes** en el menú, ni enlaces a ninguno: las dos direcciones responden 404. La tenencia
`single` y la `multi` se comportan igual.

## Lo que ve un visitante: `/pricing`

Abierta a cualquiera, sin sesión. La página lee la lista pública (`GET /plans`, solo con la clave de API) y dibuja una
tarjeta por plan: nombre, descripción, el precio final en dólares, cada cuánto se renueva, límites, créditos y
funciones, y la prueba gratis.

- **Selector mensual / anual.** Aparece solo cuando algún plan vende un precio mensual y uno anual; con uno solo no hay
  nada que cambiar y no hay selector. Un plan sin precio del período elegido muestra el precio que tiene.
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
- **Sin planes a la venta.** Un mensaje corto dice que los precios aún no están publicados. Nunca hay una página de
  «próximamente».

La lista se guarda poco tiempo (30 segundos por defecto, `TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS`), para que una página
muy visitada no llame al backend en cada visita; un cambio hecho en las pantallas de planes se ve al instante.

### El plan viaja por el registro

El plan elegido va en la dirección (`?plan=&price=`), en dos campos ocultos del formulario de registro y luego en una
cookie pequeña de la web (`tenshi_plan`, httpOnly, 7 días, solo dos identificadores) para que sobreviva a la
confirmación del correo, que puede abrirse más tarde. El enlace de inicio de sesión después de confirmar también lo
lleva. Un plan que no está en la página de precios se descarta. Límites: abrir el enlace de confirmación en otro
dispositivo pierde la cookie (el backend no puede llevar el plan dentro del correo). El registro social también lo lleva, y al iniciar sesión la persona aterriza en `/billing/plans` con el plan señalado.

## Crear un plan (plataforma, **Planes**)

Pide los permisos de las rutas de planes; la entrada del menú aparece para quien puede leer o cambiar planes, y cada
acción vuelve a preguntar en el servidor.

1. **Planes** lista todos los planes con su estado (a la venta o archivado), si se muestra en la página de precios, el
   plan por defecto, el precio más barato y los suscriptores (con cuántos están en prueba). Busca por nombre o código;
   filtra por estado o por «se muestra en la página de precios».
2. **Nuevo plan** abre una página completa. Se llenan: **nombre**, **código** (minúsculas, dígitos, `-` o `_`; nunca
   cambia después de crear el plan), descripción, si **se muestra en la página de precios**, si es **el plan con el que
   todos empiezan**, **límites** (qué se limita, cuánto, por día, semana, mes o en total), **funciones** (escribe un
   nombre y pulsa Enter) y, si el módulo de créditos está activo, **créditos** por período.
3. A la derecha, la **vista previa** es la misma tarjeta de `/pricing`: ves lo que verán los visitantes mientras
   escribes.
4. Opcionalmente escribe el **primer precio**. Deja el monto vacío para hacer un plan gratis.
5. **Crear plan.** Si es público, queda en la página de precios de inmediato.

En el teléfono las secciones se pliegan bajo su título y la barra de guardar queda abajo.

## Tipos de precio: ¿cuál elijo?

Los montos se escriben en dólares con decimales (`19.99`); la web los convierte una sola vez al número entero que guarda
el backend (`1999`) y muestra «Se guardará como $19.99» antes de guardar. El precio es final: es lo que paga la persona.
Más decimales de los que tiene la moneda se rechazan, nunca se redondean.

| Tipo                      | Qué es                                                                      | Elígelo cuando                                      | Ejemplo                            |
| ------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------- |
| **Se renueva**            | Se cobra de nuevo cada período hasta que la persona cancela. Admite prueba. | Es una suscripción: la opción de siempre.           | Pro, $19 cada mes, 14 días gratis  |
| **Pagado por adelantado** | Un pago cubre varios períodos y luego termina.                              | Quieres el dinero por adelantado por un plazo fijo. | Pase de temporada, $99 por 6 meses |
| **Pago único**            | Un pago, nunca vence, no se cobra nada más.                                 | El acceso es de por vida, o es una compra puntual.  | Licencia de por vida, $299 una vez |

Estándar de la industria: los precios recurrentes (mensual y anual) son la norma en SaaS; un precio anual algo menor que
doce mensuales es una forma común de retener clientes más tiempo; las ofertas de por vida son una táctica conocida pero
menos frecuente, porque cortan el ingreso.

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

## Lo que aún no está

Un plan que necesita un pago no tiene botón en la pantalla que elige un plan hasta que exista la fase de pagos. La prueba
gratis, los cambios que no cobran, cancelar y reanudar ya funcionan: ver [La suscripción](subscriptions.md).
