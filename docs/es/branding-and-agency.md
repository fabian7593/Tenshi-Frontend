# Marca de la empresa y agencia con espacios de cliente

Cómo una empresa le pone su propia cara a la app (logo, color, nombre, dirección propia de inicio de sesión) y cómo una
agencia maneja los espacios de sus clientes. Las dos cosas son **opcionales** y cada una es un interruptor del backend
(`TENANCY`): una app que no las necesita no muestra nada de esto, sin menús vacíos ni direcciones muertas.

| Interruptor (backend)                          | Qué enciende                                                                  | Menú y pantallas                                                                       |
| ---------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `ORG_BRANDING` = `off`                         | nada: la app tiene una sola cara                                              | sin pestaña **Marca**, `/org/brand` es un 404                                          |
| `ORG_BRANDING` = `basic`                       | logo, nombre visible y color de acento de cada empresa                        | pestaña **Marca** (área Empresa)                                                       |
| `ORG_BRANDING` = `white_label`                 | lo anterior, más dirección propia de inicio de sesión y ocultar «powered by»  | **Marca** con la dirección, y `/o/{dirección}/sign-in`                                 |
| `CUSTOM_DOMAINS` = `true`                      | con `white_label`, la app entera en un dominio de la empresa                  | tarjeta **Tu propio dominio** en **Marca**                                             |
| `SUB_ACCOUNTS` = `true`                        | espacios de cliente bajo una agencia                                          | pestañas **Clientes** y **Acceso del equipo**, y una sección en el selector de empresa |
| `SUB_ACCOUNT_BILLING` = `parent` (por defecto) | la agencia paga sus espacios de cliente (límite del plan `client_workspaces`) | «Cubierto por {agencia}» en la facturación de cada cliente                             |
| `SUB_ACCOUNT_BILLING` = `each`                 | cada espacio de cliente tiene su plan y paga por sí mismo                     | sin «cubierto»; la hoja de límite se abre igual en el tope de la agencia               |

La web no lee esto de su propia configuración: pregunta a `GET /app/capabilities` y `GET /me/context`, y manda el backend.
Además, el plan tiene que **incluir** la función (`branding`, `white_label`, `custom_domain`) para que una empresa la tenga: el interruptor
dice lo que ofrece la app y el plan dice lo que recibe cada empresa. Todo lo de abajo necesita `TENANCY.MODE=multi`.

> **¿Es estándar?** Sí. Un logo y un color de acento por espacio de trabajo es lo que hacen Slack, Notion y Linear; una
> dirección de inicio de sesión con la marca de cada cliente («white label») es el estándar de las herramientas B2B que se
> venden a agencias (HubSpot, Zendesk, Intercom, Mailchimp). Los espacios de cliente bajo una cuenta de agencia, con el
> equipo de la agencia entrando en ellos, es el modelo de los administradores de Google Ads y Meta Business, de los portales
> de socios de HubSpot y de las cuentas Collaborator de Shopify.

## La marca: `/org/brand`

Pestaña **Marca** del área Empresa, para quien tenga `organization.update` (el dueño por defecto). Los demás no la ven.

1. **Logo.** PNG, JPEG o WebP, hasta el tamaño que diga el backend (hoy 512 KB), entre 64 y 2048 píxeles por lado. El archivo
   sube por la web (el token nunca llega al navegador) con la subida reanudable estándar del backend (tus), y luego el
   backend lo asocia a la empresa. **Quitar logo** lo borra.
2. **Nombre visible.** Se muestra en la barra en lugar del nombre de la empresa, y en el título de cada pestaña de la sesión
   («Suscripción ·» y el nombre visible). Vacío significa el nombre de la empresa.
3. **Color de acento.** Botones, enlaces y el ítem activo del menú. Ocho colores con nombre, un selector para cualquier otro y, plegado,
   un campo para escribir el código. Debajo, **¿Se lee bien?** dice en palabras lo que va a juzgar el backend (WCAG 2.x, la regla de accesibilidad habitual):
   - el color necesita un contraste de **3 a 1** contra el fondo de cada tema (claro y oscuro), porque se dibuja como botón,
     ícono o borde;
   - el texto sobre él, negro o blanco (el de más contraste), necesita **4.5 a 1**, porque se lee.
4. **Vista previa.** Dos copias pequeñas de la app, clara y oscura, que se repintan mientras escribes: menú con su ítem
   activo, un botón, un enlace, el logo y la línea «powered by». Lo que ves es lo que vestirá la app.
5. **Dirección de inicio de sesión** y **Ocultar «powered by»** (solo con `white_label`): ver abajo.

La web avisa y el backend vuelve a decidir en cada guardado. Un color que falla vuelve como `400 low_contrast` y se muestra
**en el campo del color**, con la razón de cada tema.

| Qué pasa                                                | Qué ve la persona                                                                                               |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| El plan no tiene la función (`402 feature_not_in_plan`) | Un bloque «Tu plan no incluye marca propia» con **Cambiar plan**. Lo guardado se conserva y vuelve con el plan. |
| La dirección está en uso (`409 slug_taken`)             | «Esa dirección ya la usa otra empresa.» en el campo de la dirección.                                            |
| La dirección fue abandonada (`409 slug_retired`)        | «...está en espera hasta {fecha}.» Una dirección que sueltas espera 90 días antes de que otra empresa la tome.  |
| Las subidas están apagadas (`404 uploads_off`)          | No se ofrece el botón del logo y una línea dice por qué; el nombre y el color siguen funcionando.               |
| La marca está apagada (`404 branding_off`)              | No hay pestaña.                                                                                                 |

### ¿Cuál elijo? `basic` o `white_label`

|                                      | `basic`                                       | `white_label`                                                |
| ------------------------------------ | --------------------------------------------- | ------------------------------------------------------------ |
| Logo, nombre y color                 | sí                                            | sí                                                           |
| «Powered by» con el nombre de la app | siempre visible                               | se puede ocultar                                             |
| Dirección propia de inicio de sesión | no                                            | `/o/{dirección}/sign-in`                                     |
| Dominio propio                       | no                                            | sí, si el plan tiene `custom_domain`                         |
| Sirve para                           | equipos que quieren que la app se sienta suya | agencias y revendedores cuyos clientes no deben ver tu marca |
| Pista de precio                      | plan intermedio                               | plan más alto                                                |

Empieza con `basic`. Elige `white_label` cuando tus clientes son agencias o revendedores que ponen la app delante de **sus
propios** clientes: ahí ocultar la marca vale dinero.

## La página de inicio de sesión de una empresa: `/o/{dirección}/sign-in`

Con `white_label`, cada empresa tiene su página de inicio de sesión en su propia dirección. Es el inicio de sesión normal
con el logo, nombre y color de la empresa en el panel izquierdo y, salvo que se oculte, «Powered by {app}». Detalles que
importan:

- **Una dirección equivocada no es un error.** `/o/cualquiera/sign-in` muestra el inicio de sesión normal de la app. El
  backend responde el mismo 404 para una empresa que no existe, una sin white label y una cerrada, así que la página no
  sirve para descubrir qué empresas existen.
- **El logo pasa por la web** (`/brand/logo/{archivo}`), nunca viene del backend, así la página conserva su política de
  seguridad estricta (`img-src 'self'`).
- El color de acento se aplica con un estilo que lleva el nonce de la política; no se permite estilo en línea. Entrar, salir y cambiar
  de empresa cargan una página entera nueva, así no queda en la pantalla nada de la empresa anterior
  ([por qué](security.md#dos-pestañas-del-mismo-navegador)).
- La página solo cambia el aspecto del formulario. Iniciar sesión funciona exactamente igual que en la página normal, y es la
  cuenta la que decide a qué empresa entra.

## Tu propio dominio

Con su propio dominio, una empresa abre **la app entera** en una dirección suya, por ejemplo `app.acme.com`: la entrada, la app
y los enlaces de sus invitaciones, con su logo, su color y su nombre en la pestaña del navegador. Está en **Empresa > Marca**,
debajo de la dirección de inicio de sesión, para quien pueda cambiar la marca.

> **¿Es estándar?** Sí. Un subdominio con dos registros DNS es como lo hacen Vercel, Shopify y HighLevel. Si alguna vez
> conectaste un dominio a una tienda o a una página, es lo mismo.

### Conéctalo en tres pasos

1. **Escribe tu dominio**, como `app.acme.com`, y pulsa **Continuar**.
2. **Crea dos registros.** La página los muestra con un botón para copiar. Van en el DNS de tu dominio, que está donde lo
   compraste (GoDaddy, Namecheap, Cloudflare…):

   | Tipo  | Nombre (ejemplo)              | Valor                      | Para qué sirve                   |
   | ----- | ----------------------------- | -------------------------- | -------------------------------- |
   | CNAME | `app.acme.com`                | la dirección de la app     | Trae las visitas a la app        |
   | TXT   | `_tenshi-verify.app.acme.com` | un código largo, solo tuyo | Demuestra que el dominio es tuyo |

   Algunos proveedores piden solo la primera parte del nombre (`app` y `_tenshi-verify.app`). En Cloudflare deja la nube en
   gris («Solo DNS»).

3. **Comprueba.** La página dice con palabras qué encontró en cada registro: listo, todavía no aparece, o tiene otro valor y
   cuál. Con la página abierta vuelve a mirar sola durante unos minutos. Cuando el registro TXT está, la tarjeta dice **Tu app
   abre en app.acme.com** y no hay nada más que hacer: el candado del navegador sale solo en la primera visita, que puede
   tardar unos segundos.

**¿Cuánto tarda?** Casi siempre unos minutos; con algunos proveedores, hasta 48 horas. No depende de la app: es lo que tarda el
DNS del mundo en enterarse de un registro nuevo.

**No borres después los dos registros.** Se revisan cada día. Si el registro TXT falta tres días seguidos, la app deja de abrir
ahí (para entonces el dominio podría ser de otra persona) y la tarjeta lo dice. Vuelve a crearlo, pulsa **Comprobar** y funciona
otra vez.

### Qué se puede y qué no

| Pregunta                                                     | Respuesta                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Puedo usar `acme.com`, sin nada delante?                    | No: las reglas del DNS no permiten un CNAME ahí. Usa `app.acme.com` y, si quieres, haz que `acme.com` redirija a él en tu proveedor.                                                                                                                             |
| ¿Los correos salen de mi dominio?                            | No, salen de la dirección del SaaS, con el nombre de tu empresa. Los enlaces de tus invitaciones abren tu dominio. Los correos de la cuenta (confirmarla, cambiar la contraseña) abren la dirección principal, porque una cuenta puede estar en varias empresas. |
| ¿Mi gente puede entrar con Google, GitHub o LinkedIn?        | Ahí no: esos servicios solo devuelven a la persona a la dirección principal. En tu dominio se entra con correo y contraseña, con la misma cuenta.                                                                                                                |
| Si ya entré en la dirección principal, ¿ya entré en la otra? | No. El navegador guarda aparte la sesión de cada dirección, así que entras una vez en cada una. Salir de una no cierra la otra.                                                                                                                                  |
| Si pago desde mi dominio, ¿a dónde vuelvo?                   | A tu dominio, con tu sesión abierta.                                                                                                                                                                                                                             |
| ¿Alguien puede crear una cuenta ahí?                         | Solo con una invitación. Abrir una cuenta por tu cuenta es en la dirección principal.                                                                                                                                                                            |
| ¿Lo puedo cambiar?                                           | Sí. Antes de comprobarlo, **Escribir otro dominio**. Cuando ya funciona, quítalo y conecta el nuevo.                                                                                                                                                             |
| ¿Qué pasa si lo quito?                                       | Deja de abrir al instante. Tu gente entra en `/o/{dirección}/sign-in` o en la dirección principal. No se pierde ningún dato.                                                                                                                                     |
| ¿Y si mi plan deja de incluirlo?                             | El dominio se guarda y deja de abrir. Cuando el plan lo vuelve a incluir, abre otra vez.                                                                                                                                                                         |

### Qué se ve en el dominio de una empresa

- **Solo esa empresa.** El selector muestra la empresa (y, si es una agencia, sus espacios de cliente), nunca las otras empresas
  de la persona, y ahí nadie crea una empresa. **Mi cuenta > Empresas**, igual.
- **Solo su gente.** Quien es de otra empresa y entra ahí lee «Tu cuenta no tiene acceso a {empresa}. Pídele una invitación. Si
  ya te la envió, abre el enlace de ese correo.», y no queda ninguna sesión abierta.
- **Los clientes de una agencia** entran en el dominio de su agencia y caen en su propio espacio. Ven la marca de la agencia, y
  nada más les dice que hay una.
- **Nada del SaaS.** Los precios, el sitio público y la plataforma no están ahí (contestan «página no encontrada»), y tampoco el
  nombre del SaaS, salvo el «Powered by» si la empresa no lo ocultó. Una empresa que no subió su logo muestra la primera letra
  de su nombre sobre su color (sobre el color de la app si no eligió uno), nunca la marca del SaaS. Los **términos y la página de privacidad** son los del SaaS, así que los
  enlaces de los consentimientos abren los de la dirección principal.
- **Una dirección que apunta a la app y no es de nadie** dice «Esta dirección todavía no está lista» y nada más, también mientras un
  dominio espera sus registros.

### ¿Cuál elijo? `/o/{dirección}` o tu propio dominio

|                    | `/o/{dirección}/sign-in`                 | Tu propio dominio                                               |
| ------------------ | ---------------------------------------- | --------------------------------------------------------------- |
| Qué lleva la marca | la página de entrar, y la app por dentro | todo, también la dirección, la pestaña y su ícono               |
| Dirección          | la del SaaS                              | la tuya                                                         |
| Para empezar       | nada: ya está con `white_label`          | dos registros DNS                                               |
| Google y otros     | sí                                       | no                                                              |
| Sirve para         | tu propio equipo                         | agencias y revendedores cuyos clientes no deben ver otro nombre |

Empieza con `/o/{dirección}`: funciona al instante. Conecta un dominio cuando quienes abren la app son **tus clientes**. Las
dos pueden estar a la vez: la dirección `/o/{dirección}` sigue funcionando.

### Para quien maneja el SaaS

Tres cosas lo encienden en el backend: `TENANCY.ORG_BRANDING: "white_label"`, `TENANCY.CUSTOM_DOMAINS: true` con
`TENANCY.CUSTOM_DOMAIN_TARGET` (el nombre al que apuntan tus clientes), y la función `custom_domain` en los planes que lo
incluyen. Después, el candado de los dominios, que son dos líneas del `.env`:
[El candado de tu dominio](deployment.md#el-candado-de-tu-dominio). Con el interruptor apagado, la tarjeta no está y no se le
pregunta nada a nadie.

## La agencia

Una **agencia** es una empresa que maneja **espacios de cliente** (client workspaces): cada cliente es una empresa
propia, con su gente, plan, datos y facturación, creada bajo la agencia. Úsala cuando tu cliente no es un equipo sino un
negocio que atiende a muchos: una agencia de redes sociales con un espacio por marca, un contador con un espacio por cliente.

El backend llama agencia (`kind: agency`) a una empresa cuando ya tiene su primer cliente. Antes es una empresa normal, y
aun así ve **Clientes** para poder crear el primero; **Acceso del equipo** aparece con ese primer cliente. Un espacio de cliente
no tiene ninguna de las dos pestañas.

> **¿A quién invito dónde?** Clientes y Acceso del equipo llevan una línea pequeña con una (i) que lo responde. **Tu equipo**:
> invítalo a la agencia; entra a los clientes con las reglas de Acceso del equipo. **La gente de tu cliente**: invítala dentro
> de su espacio (entra al cliente y ve a Miembros).

### Clientes: `/org/clients`

Números de todos los clientes (cuántos, activos, suspendidos, gente en todos los espacios, por plan), y luego la lista con
**Entrar** en cada fila y **Nuevo cliente** para quien tenga `organization.client_manage`. La búsqueda y los filtros
(estado, entregado) miran en **todos** los clientes, estés en la página que estés.

- **Nuevo cliente** pide solo un nombre. El espacio empieza **vacío**: las reglas del acceso del equipo deciden quién de la
  agencia entra.
- El límite del plan `client_workspaces` de la agencia pone tope a los espacios que todavía tiene, **con `parent` y con
  `each`** (un plan sin ese límite no permite ninguno; un espacio que paga por sí mismo sigue siendo un espacio más de la
  agencia). En el tope se abre sola la hoja «Cambiar plan» (`402 client_workspaces_limit`). Sin el módulo de cobros, el
  tope es `TENANCY.MAX_CLIENT_WORKSPACES` del backend (`0` = sin tope). Un espacio entregado a su cliente ya no cuenta.

### Pausar y reanudar un cliente

Un cliente que deja de trabajar contigo por un tiempo no tiene que cerrarse: **pausalo**. El menú de cada fila de la lista
y la página del cliente ofrecen **Pausar** (y **Reanudar** cuando ya está en pausa) a quien tenga
`organization.client_manage`.

- **Pausar** pregunta antes, con una frase corta con el nombre del cliente. Para una panadería: «¿Pausar la panadería?
  Nadie podrá entrar hasta que lo reanudes. No se borra nada.» Quienes estaban adentro salen en su siguiente página, con un aviso que dice por qué. Un espacio en pausa
  muestra **En pausa** con una (i), no cuenta contra `client_workspaces` y los números de arriba suman **En pausa**
  (**Activos** cuenta solo los espacios que funcionan, nunca uno en pausa).
- **Reanudar** necesita lugar en el plan. Con lugar funciona de una vez («La panadería funciona de nuevo.»). Sin lugar
  (`402 client_workspaces_limit`) se abre la hoja de planes de la app con **Cambiar de plan**, la misma hoja de cuando un
  cliente nuevo no cabe. Pausar otro cliente primero también hace lugar.
- El backend también pausa espacios solo cuando la agencia pasa a un plan con menos espacios de cliente (los más nuevos
  primero; ver [Volver a Free](subscriptions.md#volver-a-free)). Esos lo dicen en su (i) y vuelven solos con un plan más
  grande.
- Un espacio en pausa todavía se puede **entregar** (la entrega lo reanuda para su nuevo dueño) o **cerrar**: su página
  muestra **Cerrar este espacio**, con el nombre escrito para confirmar. Nadie puede entrar a un espacio en pausa, así que
  la agencia lo cierra desde afuera; no se borra nada.

¿Cuál elijo? Pausar, entregar o cerrar: **pausa** cuando el cliente puede volver (para él no cambia nada y deja de
contar), **entrega** cuando el cliente quiere quedarse con el espacio sin ti, **cierra** cuando el trabajo terminó para
siempre. Pausar en vez de borrar es el estándar de la industria para asientos y proyectos que no se usan (Slack desactiva
miembros, Vercel pausa proyectos, Atlassian suspende el acceso); los datos esperan.

### El tipo de una empresa: «Agencia» y «Cliente de {agencia}»

El selector de empresas (y su hoja en el teléfono) y **Mi cuenta > Empresas** ponen una marca pequeña junto a cada nombre:
**Agencia** para una empresa que maneja espacios de cliente, **Cliente de {agencia}** para un espacio de cliente. Una
empresa normal no lleva marca. El nombre de la agencia sale solo cuando el backend lo manda; sin él la marca dice solo
**Cliente** (la web nunca adivina una agencia). Un espacio de cliente en pausa sale ahí en gris, dice **En pausa** con el
motivo y no se puede entrar; quien lo intenta desde una página vieja llega a **Mi cuenta > Empresas** con un aviso.

### Acceso del equipo: `/org/team-access`

Una fila por cada rol de la agencia: **qué rol recibe dentro de los espacios de cliente** y **dónde**.

- **Todos los clientes**: todos con ese rol de la agencia entran a cada cliente.
- **Solo clientes asignados**: solo entran a un cliente las personas que le asignes (**Clientes > un cliente > Personas
  asignadas**).
- **Sin acceso**: el rol no entra a ningún cliente (lo normal por defecto).

Solo puedes dar roles **por debajo del tuyo** (si no, `403 forbidden_level`), y un cambio **cierra al instante las sesiones
abiertas** de esas personas en los espacios, y la página lo dice antes de guardar. El dueño de la agencia también necesita
una regla para el rol de dueño para entrar a los espacios.

Los roles que ofrece el selector «Rol en los espacios» son los de la propia agencia (la misma escalera de niveles).

#### ¿Qué alcance elijo? `all` o `assigned`

| Alcance    | Úsalo para                                                        | Costo                                                   |
| ---------- | ----------------------------------------------------------------- | ------------------------------------------------------- |
| `all`      | dueños y gerentes que deben ver cada cliente                      | un cliente nuevo queda abierto para ellos de inmediato  |
| `assigned` | ejecutivos de cuenta y editores que trabajan solo en sus clientes | asignas cada persona a cada cliente (y puedes quitarla) |

Regla práctica: **gerentes `all`, el resto `assigned`**. Es la elección estándar de «mínimo privilegio»: nadie ve un cliente
para el que no trabaja. Quitar una asignación termina de inmediato las sesiones de esa persona en ese cliente.

### Entrar a un cliente y volver

El selector de empresa tiene una sección **Clientes de {agencia}** con los espacios a los que puedes entrar. Entrar cambia
la sesión al espacio del cliente (el mismo mecanismo de cambiar de empresa); se ve mientras estás en la agencia o en uno de sus clientes, y el espacio donde estás va marcado ahí (✓), nunca repetido entre tus empresas. Adentro, una franja dice **Estás en {cliente},
de {agencia}** con **Volver a la agencia**. Si mientras tanto te quitaron la asignación, la respuesta es «No estás asignado a
este cliente.»

La franja es el **único** lugar donde un espacio de cliente nombra a la agencia, y solo se muestra a la gente de la agencia.
**La gente del cliente nunca ve la agencia**: para ellos el espacio es una empresa normal, con el menú normal.

### Facturación dentro de un cliente: «Cubierto por {agencia}»

Con facturación `parent`, un espacio de cliente no tiene suscripción propia. Su página de facturación muestra **Cubierto por
{agencia}** sin botones de comprar, cambiar ni cancelar (un intento responde `409 covered_by_agency`). La gente del cliente,
que no debe saber que hay una agencia, lee en cambio «Cubierto por la cuenta que administra este espacio». En la página de
uso de la **agencia**, la barra **espacios de cliente** muestra cuántos del límite se usan.

Con facturación `each`, el cliente paga por sí mismo como cualquier empresa y nada dice «cubierto».

### Entregar un cliente: **Transferir**

Cuando el trabajo termina o el cliente quiere su espacio, la agencia lo **entrega**. El orden es a propósito:

1. **Primero invita.** Entra al espacio del cliente e invita a la persona desde **Invitaciones**. Espera a que acepte.
2. En la agencia, abre el cliente y **elige a la persona** en la lista: solo trae a la gente del cliente que ya entró al espacio
   (`GET /organization/clients/{id}/possible_owners`). Si todavía no hay nadie, la tarjeta lo dice y te lleva a invitar.
3. **Escribe el nombre del espacio** para confirmar. Solo el dueño de la agencia puede hacerlo.

La persona queda como **dueña** del espacio. La agencia pierde el acceso de inmediato y las sesiones de su gente terminan. El
espacio sale de la cuenta de `client_workspaces` y, si la agencia tiene white label, deja de heredar su marca. Las tarjetas
que la agencia guardó en el espacio se quitan y no se vuelven a cobrar: la ventana lo dice antes de confirmar. Si el espacio
tenía su propio plan, sigue hasta el día que ya está pagado, y desde ahí lo paga su dueño nuevo (le llega un aviso).

> **¿Por qué «primero invita, luego elige»?** El espacio debe tener un dueño real antes de salir de la agencia, o
> quedaría sin nadie. El backend rechaza a quien no sea miembro (nunca inventa un dueño). El nombre escrito es la protección
> habitual para algo que no se puede deshacer desde la agencia.

### El cliente decide sobre la agencia

Después de la entrega, el nuevo dueño ve una tarjeta **Tu agencia** en **Empresa > Ajustes**, con dos opciones:

- **Mantener como colaboradora**: la agencia sigue con un rol que el cliente elige. Nunca es la dueña.
- **Quitar la agencia**: la agencia y su gente pierden el acceso para siempre (se escribe el nombre para confirmar).

Mientras el cliente no decide, la agencia no tiene acceso.

#### ¿Cuál elijo? Transferir o conservar

| Haces esto                                 | Resultado                                                                     | Elígelo cuando                                   |
| ------------------------------------------ | ----------------------------------------------------------------------------- | ------------------------------------------------ |
| Conservar el espacio (sin transferir)      | La agencia es dueña, lo paga (`parent`) y su equipo trabaja ahí               | Entregas un servicio y sigues llevando la cuenta |
| Transferir, el cliente mantiene la agencia | El cliente es dueño y paga; la agencia es colaboradora con el rol que él pone | Vendes la cuenta pero aún ayudas                 |
| Transferir, el cliente quita la agencia    | El cliente es dueño y la agencia queda fuera                                  | La relación termina                              |

## Ejemplo de principio a fin: una agencia de redes sociales con dos clientes

Una agencia de redes sociales usa tu SaaS. La app corre con `TENANCY.SUB_ACCOUNTS=true`, `ORG_BRANDING=white_label`,
`SUB_ACCOUNT_BILLING=parent` y el plan **Agency** (funciones `branding`, `white_label`; límite `client_workspaces: 5`).
Sus clientes son una panadería y un café.

1. **Marca.** La dueña de la agencia abre **Marca**, sube el logo, elige `#2563eb`, revisa las dos vistas previas, pone la
   dirección `my-agency` y oculta «powered by». Su equipo ahora inicia sesión en `/o/my-agency/sign-in`.
2. **Primer cliente.** En **Clientes**, **Nuevo cliente**: la panadería. Luego el café. La hoja «Cambiar plan» se abriría
   con el sexto.
3. **Acceso del equipo.** La dueña fija: el rol **Gerente** recibe **Gerente** en los espacios, **Todos los clientes**; el rol
   **Miembro** recibe **Editor**, **Solo clientes asignados**; su propio rol **Dueño** recibe **Gerente**, **Todos los
   clientes**, para poder entrar también.
4. **Asignaciones.** En la panadería asigna a un miembro. El miembro entra solo a la panadería; el café nunca aparece en su
   selector.
5. **Trabajo.** El miembro elige la panadería en **Clientes de** la agencia. La franja dice «Estás en la panadería, de la
   agencia». La facturación dice «Cubierto por la agencia»: nada que pagar. Al terminar pulsa **Volver a la agencia**.
6. **Entrega.** Un año después la panadería quiere su propio espacio. La dueña de la agencia entra, invita al panadero desde
   **Invitaciones** y él acepta. En **Clientes >** la panadería escribe el correo del panadero y teclea el nombre de la
   panadería.
7. **El cliente decide.** El panadero abre **Empresa > Ajustes** y ve que la agencia le entregó este espacio. Mantiene la
   agencia como colaboradora con rol **Soporte**. La cuenta de espacios de la agencia baja a uno; la panadería ahora elige
   su propio plan.

Durante todo el proceso, el panadero y su equipo nunca ven el nombre de la agencia en ningún lado salvo esa tarjeta (sus
propios ajustes, donde deciden), y el miembro nunca ve el café.

## Límites de la primera versión

- La lista de clientes filtra la página que ves, no todas las páginas (el backend aún no tiene búsqueda en
  `/organization/clients`). El filtro de estado tiene **En pausa** como opción propia, así que **Activo** significa
  activo y no en pausa.
- Los roles que se ofrecen para una regla son los de la propia agencia; un rol que existe solo en los espacios de cliente
  no se puede asignar desde aquí.
- El logo pasa por la web en una sola petición (hasta unos cientos de KB), no como subida reanudable desde el navegador.
