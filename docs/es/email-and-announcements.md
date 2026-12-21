# Correo y anuncios

La pantalla **Correo** (`/platform/email`, en el menú de la plataforma, dentro de **Operaciones**) responde dos preguntas
del super admin: _¿salen mis correos?_ y _¿cómo les cuento algo nuevo a mis clientes?_ Existe solo donde el backend tiene
el módulo `email` encendido, y solo la abre el super admin.

_Ejemplo._ Un SaaS para tiendas pequeñas lanza reportes semanales para su plan Pro. El super admin abre **Correo**, ve
**Funciona**, escribe un anuncio para la gente del plan Pro en inglés y en español, comprueba que les llega a 240
personas y lo envía. Cada dueña lo lee en su idioma; quien se dio de baja de las novedades no recibe nada.

## Quién ve qué

| Rol                                         | Qué ve                                                                          |
| ------------------------------------------- | ------------------------------------------------------------------------------- |
| **Super admin** (maneja la plataforma)      | Toda la pantalla: si el correo funciona, el correo de prueba y los anuncios.    |
| **Dueño o admin de una empresa**            | Nada. La entrada no está en su menú y la dirección responde «No tienes acceso». |
| **Miembro** (trabaja dentro de una empresa) | Nada aquí. Recibe los anuncios y elige qué avisos le llegan también por correo. |
| **Cliente** (una persona en un SaaS B2C)    | Lo mismo que un miembro: recibe anuncios y elige sus avisos.                    |

El admin de una empresa nunca lee los ajustes de correo de la plataforma, ni sus anuncios, ni los de otra empresa: lo
rechaza el backend, no solo el menú. Stripe e Intercom funcionan igual: el dueño de la cuenta les escribe a los clientes;
los clientes solo reciben.

## ¿Funciona el correo?

La primera tarjeta lo dice en palabras, con una etiqueta de color:

| Etiqueta                          | Qué significa                                                                                 | Qué hacer                                                      |
| --------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **Funciona**                      | Los correos salen por tu proveedor.                                                           | Nada.                                                          |
| **Sin configurar**                | Al proveedor le falta su servidor o su clave, así que no sale nada.                           | Pídele a tu desarrollador que lo complete en la configuración. |
| **Apagado a propósito**           | Los correos solo se escriben en el registro del servidor. Útil mientras construyes.           | Nada mientras desarrollas; nunca en producción.                |
| **No se envían, solo se guardan** | Los correos se guardan como archivos en el servidor para que los abras. Solo para desarrollo. | Lo mismo.                                                      |

Debajo, cada línea tiene una **(i)**: quién envía (tu servidor de correo, Brevo, Resend), la dirección del remitente que
ve la gente, si los correos salen en segundo plano (y se reintentan cuando el proveedor falla un momento), si se siguen
los rebotes, y a quién le pueden llegar los anuncios. Dos tarjetas cuentan lo que este servidor envió desde que arrancó,
y cuántas direcciones no reciben novedades (dadas de baja, rebotadas, marcadas como spam). Esas direcciones siguen
recibiendo lo que deben recibir: un cambio de contraseña, un recibo.

**Enviar un correo de prueba** envía un correo, ahora, a **tu propia** dirección. Es la forma más rápida de saber que el
remitente, el dominio y el proveedor están bien. Nunca le llega a nadie más.

## Anuncios

Un anuncio es una novedad para la gente de tu plataforma: una función nueva, un cambio de precios, una ventana de
mantenimiento. **No** es una herramienta de marketing con campañas y aperturas (para eso, usa Mailchimp o Brevo); es el
correo de «Qué hay de nuevo» que Linear o Notion les envían a sus usuarios.

### Paso a paso

1. **Correo → Nuevo anuncio.**
2. **Quién lo recibe.** Una de tres:
   - **Todos**: cada persona de la plataforma.
   - **La gente de algunos planes**: quien paga esos planes, y sus equipos. Marca uno o más planes.
   - **La gente de algunas empresas**: busca cada empresa por su nombre y márcala. Las elegidas aparecen como etiquetas
     que puedes quitar.
3. **Qué dice.** Una pestaña por cada idioma de tu plataforma, cada una con **Asunto** y **Mensaje** (texto simple; una
   línea en blanco empieza un párrafo). Escribe los idiomas que quieras; un idioma vacío se salta. Cada persona lee su
   idioma; cuando falta, el idioma principal de la plataforma, o el primero que escribiste.
4. **Revisar y enviar.** Antes de que salga nada ves:
   - a cuántas personas les llega, y cuántas en cada idioma;
   - cuántas quedan fuera porque se dieron de baja de las novedades o su dirección rebotó, y, cuando tu proyecto lo
     pide, porque no aceptaron recibir anuncios;
   - el correo tal como sale, en cada idioma.
5. **Enviar anuncio** pregunta una vez más con el número de personas («Enviar a 240 personas»). Una vez que sale, no se
   puede deshacer.

Los correos salen en segundo plano, por tandas, y se reintentan cuando el proveedor falla. La lista de la pantalla Correo
muestra cada anuncio con su estado (**Esperando para salir**, **Saliendo**, **Enviado**, **En pausa, se volverá a intentar**)
y «Enviado a 238 de 240 personas».

**¿Cuál elijo? Todos, algunos planes o algunas empresas.**

- **Todos** para lo que cambia la plataforma para todos: una ventana de mantenimiento, términos nuevos, una lista de
  precios nueva.
- **Algunos planes** para lo que solo tienen esos planes: «Los reportes semanales ya están en Pro».
- **Algunas empresas** para unas pocas cuentas: quienes prueban una función en beta, o las empresas de un servidor viejo
  que estás mudando.

### Consentimiento para correos de marketing

Algunos países piden un sí explícito antes de los correos de marketing (el RGPD en Europa, por ejemplo). Los anuncios
siempre respetan «darse de baja de las novedades» y cada correo lleva el enlace para darse de baja. Si tu proyecto también
necesita un sí explícito, tu desarrollador pone en el backend `EMAIL.ANNOUNCEMENT_CONSENT` con el consentimiento que la
gente acepta (por ejemplo, `marketing`), y solo a ellos les llegan los anuncios. La línea **Los anuncios llegan a** de la
primera tarjeta muestra cuál se usa.

## Qué avisos llegan también por correo

Cada persona lo elige en **Cuenta → Preferencias → Qué recibir**: un interruptor de **Correo** y uno de **En la app** por
cada tema. Unos pocos dicen **Siempre** y no se pueden apagar; la **(i)** a su lado dice por qué (seguridad, dinero,
accesos). Mira [Notificaciones](notifications.md).
