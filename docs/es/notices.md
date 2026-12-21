# Avisos: el banner, las barras de uso y la hoja

Lo que la app le dice al cliente sin que lo pida: un pago que falló, una suscripción a punto de terminar, créditos que se
acaban. Todo sale de números y fechas que el backend ya da; la web solo elige qué mostrar. Existe solo donde el módulo dueño del
dato está encendido: sin **billing** no hay avisos de suscripción, ni hoja de cambio de plan, ni barras de uso; sin **credits**
no hay aviso de créditos. Las apps de una empresa y de varias se comportan igual (en una de varias, los avisos son de la empresa
donde está la persona, y a un miembro que no puede pagar se le dice a quién pedírselo). La campana, que guarda la historia de lo
que pasó, tiene su propia guía: [Notificaciones](notifications.md).

> **¿Es lo estándar?** Sí. Avisar de un pago fallido con un periodo de gracia es lo que hace todo producto con suscripciones
> (Stripe llama «reintentos inteligentes» a la ventana de reintentos y `past_due` al estado en que se avisa al cliente pero
> conserva el acceso). Avisar al 80 % de una cuota y bloquear al 100 % es también la pareja habitual.

## El banner de la app

Un banner a la vez, bajo la barra superior de cada pantalla del área con sesión. Cuando varias cosas son ciertas, se muestra
primero la más importante; cuando la persona lo descarta, aparece la siguiente.

| Prioridad | Aviso                                | Cuándo sale                                                                                                                                 | Botón                | Se puede descartar                                                |
| --------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ----------------------------------------------------------------- |
| 1         | **Tu último pago falló**             | La suscripción está `past_due`. El texto dice el fin de los días de gracia (`grace_ends_at`).                                               | **Pagar ahora**      | **No**: se queda hasta que se pague o terminen los días de gracia |
| 2         | **Tu plan necesita un pago**         | Un plan que se paga a mano y cuya fecha de aviso de renovación (`renewal_notice_at`) ya llegó                                               | **Pagar ahora**      | Sí                                                                |
| 3         | **Tu suscripción termina pronto**    | La suscripción está marcada para terminar al final del periodo y esa fecha cae dentro de `billing.renewal_notice_days` días (7 por defecto) | **Mantener mi plan** | Sí                                                                |
| 4         | **Tu prueba gratis termina pronto**  | La prueba termina en 3 días o menos (`trial_ends_at`)                                                                                       | **Ver mi plan**      | Sí                                                                |
| 5         | **No te quedan créditos**            | Se acabaron: la IA se detiene hasta que entren más                                                                                          | **Comprar créditos** | Sí                                                                |
| 6         | **Te quedan pocos créditos**         | Ya se usó el 80 % de los créditos (`low` en `GET /me/credits`, `CREDITS.LOW_NOTICE_PERCENT`). Dice cuántos quedan de cuántos                | **Comprar créditos** | Sí                                                                |
| 7         | **Tu pago fue aprobado / rechazado** | Una transferencia (pago manual) se decidió en los últimos 14 días. El rechazo es el que trae el motivo `rejected`                           | **Ver mis pagos**    | Sí                                                                |

Cómo leer la tabla:

- **Pagar ahora aparece solo cuando el cliente paga a mano** (`next_charge.charged_by: "customer"`), o cuando la tarjeta guardada falló y no queda
  ningún intento. Mientras el cobro se intenta de nuevo solo, el primer aviso lo dice y el botón es **Ver mi plan**: no hay nada que pagar dos
  veces. Lo que el cupón o el saldo cubre (`"none"`) no tiene aviso: se renueva solo.
- **Descartado es descartado por la sesión.** Se recuerda en la pestaña del navegador (`sessionStorage`); cerrar la pestaña o
  volver a entrar lo trae de vuelta si la situación sigue. El pago fallido no tiene botón de cerrar.
- **El banner no repite lo que la página ya dice.** El aviso de créditos bajos se oculta en `/credits`, la decisión de una
  transferencia en la pestaña de pagos, y los avisos de suscripción en las páginas de facturación (`/billing/...`), que muestran el
  mismo estado completo y tienen sus propios botones.
- **Las fechas son del backend.** La web nunca calcula cuándo terminan los días de gracia; escribe `grace_ends_at`. El aviso de
  una prueba o de una suscripción que termina usa la fecha de la suscripción.
- **Cuándo quedan pocos lo dice el backend**, con la misma regla que su aviso y su correo, y cuenta también los créditos del plan.
  A quien nunca tuvo créditos no se le dice que se acabaron. La gente de un cliente cuyos créditos paga la agencia no ve ninguno de
  los dos: los ve la agencia.
- **Un pago decidido es noticia 14 días.** Se lee de los últimos diez pagos de la persona, y se dice solo en la empresa para la
  que se pagó: quien tiene dos empresas no lee en una que rechazaron un pago de la otra.
- **Se leen una vez por carga.** Los avisos se leen al cargar o refrescar la página, no por sondeo, así que un pago que se
  confirma no hace desaparecer el banner solo hasta la página siguiente. Es una decisión a propósito: cuesta dos llamadas por
  página y ningún temporizador.
- **Miembros.** Quien no puede pagar (un miembro de una empresa) ve el mismo banner con «Pídeselo al dueño o a un admin de la
  empresa» y sin botón.
- **Un plan de cortesía no pide nada.** Quien tiene un plan que regaló la plataforma nunca ve un aviso de pago ni de «termina pronto»:
  no hay nada que pagar. Su página de facturación dice hasta cuándo dura.
- **Colores.** Peligro para el pago fallido, advertencia para los que terminan, información para la prueba, éxito para un pago
  aprobado. Cada banner tiene ícono y texto, nunca solo color, y funciona en el tema claro y el oscuro.

**¿Cuál elijo? Avisos solo en la web, o también por correo.** El banner de la web llega a quien usa la app ahora, que es quien
puede actuar. Un correo llega a quien dejó de venir (el caso típico de un pago fallido y de una prueba por terminar). El backend
manda por sí mismo los correos de renovación y de pago fallido cuando el módulo `notification` está encendido; la web no agrega
correos. También escribe cuando se decide una transferencia, cuando se acaban los créditos de una empresa y cuando los créditos
comprados están por vencer (la lista está en [Notificaciones](notifications.md)). Déjalos todos encendidos: quien paga muchas veces no es quien usa la app. El banner de
créditos bajos no tiene correo a propósito: en ese momento todavía hay tiempo. Si no quieres banners en la web, quita `<AppNotices />` de `src/app/(shell)/layout.tsx`; las
barras de uso y la hoja del 402 siguen funcionando.

## Las barras de uso

En **Uso** (`/billing/usage`) cada límite del plan tiene una barra (`GET /me/usage`):

| Porcentaje usado | Barra y texto                        | Qué ofrece la pantalla                               |
| ---------------- | ------------------------------------ | ---------------------------------------------------- |
| Menos de 80 %    | Normal («Dentro del límite»)         | nada                                                 |
| 80 % a 99 %      | **Advertencia** («Cerca del límite») | nada todavía                                         |
| 100 %            | **Peligro** («Límite alcanzado»)     | **Cambiar de plan** a quien puede, o a quién pedirlo |

Un límite sin tope dice «Sin límite». La página dice también cuándo vuelve a contar (`reset_at`), o que nunca lo hace. El nivel
nunca depende solo del color: cambian también el texto y el ícono.

## La hoja de una llamada rechazada

Se describe junto a los créditos, porque también lleva a comprar créditos: [La hoja de una llamada
rechazada](credits.md#la-hoja-de-una-llamada-rechazada-402-y-429). En corto: cualquier `402` o `429` de cuota de cualquier
llamada abre una hoja con **Comprar créditos**, **Cambiar de plan**, o solo la fecha en que vuelve a contar una cuota.

## Lo que la plantilla te deja apagar

| Apagas…           | Qué desaparece                                                          |
| ----------------- | ----------------------------------------------------------------------- |
| módulo `billing`  | Los avisos de suscripción, las barras de uso, la hoja de cambio de plan |
| módulo `credits`  | El aviso de créditos bajos y la hoja de **Comprar créditos**            |
| módulo `payments` | Los botones **Pagar ahora**; los avisos siguen diciendo qué pasa        |

## Dónde mirar en el código

`src/features/notices/rules.ts` tiene la prioridad y los umbrales (con sus pruebas al lado), `app-notices.tsx` es el componente de
servidor que lee los datos y `components/notice-banner.tsx` es el banner. Los escenarios del mock que producen cada aviso están en
`e2e/mock-backend/subscriptions.ts` (`pastDueAuto`, `payDue`, `endingSoon`, `trialSoon`) y los controles `/__billing` y
`/__credits`; las pruebas de navegador son `e2e/notices.spec.ts`.
