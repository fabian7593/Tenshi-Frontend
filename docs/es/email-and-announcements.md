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
cuántas personas reciben tus novedades y cuántas direcciones no (dadas de baja, rebotadas, marcadas como spam). Esas direcciones siguen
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

## El boletín: novedades solo para quien dice que sí

Los anuncios siempre respetan la baja y cada uno lleva un botón para darse de baja. En muchos países eso no alcanza: la ley
pide un sí explícito antes de un correo comercial (el RGPD en Europa, por ejemplo). Tu desarrollador lo enciende con una línea
en el backend, y la web hace lo demás:

```bash
npm run tenshi config set -- EMAIL.NEWSLETTER.ENABLED=true
```

| Quién                                        | Qué ve                                                                                                                                                                                                                |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Quien crea una cuenta**                    | La casilla «Quiero recibir novedades y ofertas por correo», aparte de los términos. Empieza vacía y nadie la necesita para registrarse                                                                                |
| **Quien entró con Google o ya tenía cuenta** | Una línea encima de la página, **una sola vez**: «¿Quieres recibir nuestras novedades y ofertas por correo?». El sí y el no son una respuesta. Si todavía tiene términos por aceptar, la casilla sale en esa pantalla |
| **Cualquiera, después**                      | El interruptor **Recibir novedades** en Cuenta → Preferencias. Cuenta → Privacidad lleva ahí, y el botón de cada correo cambia lo mismo                                                                               |
| **Super admin**                              | Cuántas personas hay **Suscritas** en la pantalla de Correo y, al escribir, «Hoy 152 personas reciben tus anuncios»                                                                                                   |

_Ejemplo._ Una escuela de idiomas lo enciende con 400 clientes. Ese día dice «Hoy nadie recibe tus anuncios», y está bien:
nadie ha dicho que sí todavía. Durante la semana 152 personas contestan la pregunta, y el siguiente anuncio sale para ellas.

**¿Cuál elijo?** Encendido, cuando vendes a gente de varios países o vas a escribir ofertas. Apagado, para una herramienta
interna. Si ya tienes clientes empiezas de cero, y de eso se trata: un sí que nadie dio no vale nada.

A quien entra por [el dominio propio de una empresa](security.md#el-dominio-de-una-empresa) no se le pregunta: las novedades
son tuyas, no de esa empresa. Los detalles (la prueba de cada sí, cómo pedir otro consentimiento) están en la guía del backend,
«El boletín».

## Qué avisos llegan también por correo

Cada persona lo elige en **Cuenta → Preferencias → Qué recibir**: un interruptor de **Correo** y uno de **En la app** por
cada tema. Unos pocos dicen **Siempre** y no se pueden apagar; la **(i)** a su lado dice por qué (seguridad, dinero,
accesos). Mira [Notificaciones](notifications.md).
