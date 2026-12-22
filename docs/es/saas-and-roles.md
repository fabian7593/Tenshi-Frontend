# Tipos de SaaS, empresas y roles

Lo que la web sigue cuando el producto es un SaaS: qué tipo de SaaS es, cómo una cuenta se relaciona con muchas
empresas, la escalera de roles, los roles por empresa, los asientos y cómo llegan los errores a una persona. El diseño
completo está en [`specs/110-saas-shapes-and-roles.md`](../../specs/110-saas-shapes-and-roles.md).

> **Estado.** La parte del backend está lista (Tenshi 2.1: empresas, roles y la consola de plataforma). Las fases 2a.1 (bases y empresas), 2a.2 (miembros,
> invitaciones, asientos y el traspaso de la empresa), 2a.3 (los roles de la empresa) y 2a.4 (la consola del super admin
> para empresas) están hechas: las pantallas están abajo. Después vienen 2b a 2d (cobros) y 2e (marca y agencia). Cada
> fase actualiza esta página con sus pantallas.

## Pantallas de la fase 2a.1

| Pantalla                 | Dónde                                           | Qué hace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------ | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Crea tu empresa          | `/welcome`                                      | Un paso para una cuenta sin empresa. Las invitaciones que esperan a la cuenta van sobre el formulario: la que se abrió desde el enlace de un correo (su token espera en una cookie) y la lista de `GET /me/invitations` (empresa, quién invitó, rol, cuándo vence y un botón Unirme que llama a `POST /me/invitations/{id}/accept`, entra a la empresa y va al inicio). Si la cuenta no puede crear empresas, dice que espera una invitación.                                                                                                                                                                                                         |
| Enlace de una invitación | `/accept-invitation/<token>` y luego `/welcome` | Lo dice antes de pedir nada: «Te invitaron a Café Norte», el rol y con qué cuenta entrar (`n***@example.com`). Un enlace vencido, usado o cancelado lo dice, con lo que hay que hacer. Quien entró con otra cuenta recibe **Entrar con otra cuenta** en lugar de Unirme. Después de iniciar sesión la persona vuelve aquí, también si ya trabaja en otra empresa.                                                                                                                                                                                                                                                                                     |
| Selector de empresa      | barra superior (hoja inferior en el teléfono)   | Las empresas con el rol en cada una (su nombre, como lo llama la empresa; nunca un código como `org_owner`), la actual marcada, "Nueva empresa" (o un aviso si llegó al límite) y "Todas las empresas" para quien tiene `organization.get_all`. Desde **7 opciones** (empresas más espacios de cliente) arriba aparece un **campo de búsqueda** (tildes y mayúsculas no cuentan; la flecha abajo va a los resultados, Enter elige el primero, Esc cierra) con «Ninguna empresa coincide» cuando nada encaja, y abajo **Ver todas las empresas** lleva a `/account/companies`. Así lo hacen Slack y Vercel. Con menos de 7: sin buscador y sin enlace. |
| Pestaña Empresas         | `/account/companies` (Mi cuenta)                | Solo en apps multiempresa (si no, 404), entre Conectadas y Notificaciones. **Tus empresas** (la lista del selector: rol, la actual marcada, **Entrar** en las otras; desde 7 empresas tiene buscador y desde 21 pagina de 20 en 20, todo en el navegador porque la lista llega completa) e **Invitaciones pendientes** (la misma lista y acción que la bienvenida; sin ninguna, una línea corta). La pestaña lleva el número de invitaciones pendientes con un nombre accesible. La entrada del selector va a `/account/companies#invitations`.                                                                                                       |
| Ajustes de la empresa    | `/org/settings`                                 | Dos secciones, una debajo de la otra: **General** (renombrar) y **Zona de peligro** (salir, cerrar). No son pestañas: la página de la empresa ya tiene sus pestañas arriba. La Zona de peligro va debajo de una línea, con el título en rojo y un aviso, para que no parezca parte de General. Aún sin marca.                                                                                                                                                                                                                                                                                                                                         |
| Cerrar una empresa       | Zona de peligro                                 | Tarjetas con íconos: qué hace cerrar (`close_preview`: la fecha, que los cobros se detienen, quién pierde el acceso, los créditos que se pierden como advertencia, que los datos se conservan) junto a una tarjeta en línea donde se escribe el nombre. Programa el cierre para el último día pagado o cierra de inmediato. Un cierre programado se ve como una tarjeta con los días que faltan y Deshacer.                                                                                                                                                                                                                                           |
| Aviso de cierre          | cada página de la empresa                       | Lo ve todo miembro mientras haya un cierre programado (la fecha viene en `/me/context`, `organization.closes_at`). Solo quien tiene `organization.close` recibe el botón Deshacer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Salir de una empresa     | Zona de peligro                                 | Cualquier miembro. El último propietario recibe `last_owner` y debe pasar la propiedad antes (Miembros, menú de la fila, Pasar la empresa). Al salir terminan las sesiones allí: la persona entra de nuevo.                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Todas las empresas       | `/platform/organizations`                       | La consola de la plataforma para empresas (2a.4, abajo).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

Notas. El backend solo recibe un `name` para una empresa (sin slug). La lista de invitaciones de una cuenta
(`GET /me/invitations`) solo trae algo si el email de la cuenta está comprobado; si no, viene vacía y el enlace del correo
de invitación (`/accept-invitation/<token>`) es la puerta: guarda el token en una cookie y va a `/welcome`, donde la tarjeta
dice el nombre de la empresa (`POST /public/invitation`). La web nunca compara códigos de rol: si puede crear una empresa y por qué no
(`create_organization_denied`: `organization_limit` o `creation_not_allowed`) viene de `/me/context`.

Una cuenta sin empresa (una cuenta nueva, o una persona de la plataforma con el rol de las cuentas nuevas) llega a toda su
cuenta: perfil, seguridad y verificación en dos pasos, sesiones, preferencias, privacidad y borrar la cuenta. Arriba de
cada página de la cuenta un aviso ofrece **Crear tu empresa** (o **Ver mis invitaciones** cuando no puede crear una), y los
dos van a `/welcome`. Cualquier otra página de la app la manda a `/welcome`; el menú solo muestra su cuenta. Lo deciden las
páginas (`requireContext`, como la puerta de los términos), nunca el layout del shell, que no se vuelve a dibujar de una
página a otra.

## Pantallas de la fase 2a.2

El área de la empresa es `/org`, con las pestañas **Miembros**, **Invitaciones**, **Roles** (2a.3, más abajo) y
**Ajustes**. Cada pestaña aparece solo para quien tiene su permiso (`organization.member_read`, `organization.invite`,
`organization.role_manage`; Ajustes para cualquier miembro de una empresa). `/org` va a la primera pestaña que la persona puede abrir. El menú tiene **una** entrada, **Empresa**,
encendida en todas las pestañas; las pestañas no son entradas del menú (se declaran con `parent: "org.home"`, ver
`specs/030-roles-and-navigation.md`), pero la paleta de comandos las sigue listando y cada una sigue cerrando su página a
quien no tiene su permiso. Nada de esto existe en modo `single` ni `personal`:
las rutas responden 404 y el menú no tiene entrada. Nadie tiene que tener un rol llamado "admin": las pantallas usan solo
los roles que la empresa realmente tiene, el nivel de la persona y los permisos de `/me/context`.

| Pantalla             | Dónde                   | Qué hace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Miembros             | `/org/members`          | El medidor de asientos con **Invitar** arriba, y una tabla con búsqueda, orden (nombre, correo, miembro desde), filtro por rol y páginas. La fila de la propia persona dice "Tú". Quien tiene `organization.member_manage` recibe un menú por fila.                                                                                                                                                                                                                                                                                                               |
| Cambiar rol          | menú de la fila         | Ofrece solo los roles que la empresa tiene, que se pueden asignar y que están por debajo de la persona (`GET /organization_role/get_all` ya lista solo los de abajo más el propio). Envía `PUT /organization_member/edit?id=` con el `role_code`. Un rol igual o superior nunca aparece; si el backend aun así rechaza, se muestra el texto del motivo.                                                                                                                                                                                                           |
| Suspender, Reactivar | menú de la fila         | **Suspender** pregunta antes y envía `PUT /organization_member/edit?id=` con `status: suspended`: la persona no puede entrar a esta empresa, su rol y su trabajo se conservan y su asiento queda libre. **Reactivar** la devuelve (necesita un asiento libre). Úsalo en vez de Quitar para una ausencia.                                                                                                                                                                                                                                                          |
| Quitar               | menú de la fila         | Pregunta antes (`DELETE /organization_member/delete?id=`). La fila del propietario no tiene menú y nadie se quita a sí mismo (usa Salir en Ajustes).                                                                                                                                                                                                                                                                                                                                                                                                              |
| Pasar la empresa     | menú de la fila         | Solo el propietario, a otro miembro activo (`organization.transfer`). Una ventana explica el efecto, deja elegir **el rol con el que se queda** (`previous_owner_role`; "Que lo elija el sistema" no envía nada) y pide escribir el nombre de la empresa. Después la sesión del dueño anterior en esa empresa termina: la web va a iniciar sesión con un aviso y entra de nuevo con su nuevo rol.                                                                                                                                                                 |
| Medidor de asientos  | arriba de Miembros      | "N de M asientos", dividido en miembros e invitaciones en espera, con una barra rayada. Los asientos vienen de la métrica `members` de `GET /me/usage`. En el último asiento avisa; lleno, **Invitar** se desactiva con el motivo. Sin tope dice cuántos hay en uso. Un `402 seats_limit` del backend muestra el texto de la web, nunca el del backend.                                                                                                                                                                                                           |
| Invitaciones         | `/org/invitations`      | El formulario (email, un rol por debajo de la persona y **cómo invitar**: **Por correo**, lo normal, o **Copiar un enlace**; el botón dice «Enviar invitación» o «Crear enlace») y la tabla de invitaciones de la empresa con su estado: **Pendiente**, **Aceptada**, **Vencida**, **Cancelada**. Las pendientes se reenvían con **Reenviar correo**, o reciben un **Nuevo enlace** que solo crea el enlace y lo muestra (los dos son `POST /organization_invitation/{id}/resend`, con `send_email` en true o false), o se cancelan (`DELETE`, con confirmación). |
| Enlace de invitación | tras invitar / reenviar | Con **Copiar un enlace** (o **Nuevo enlace** en la lista) el enlace (`accept_url`) aparece grande con **Copiar enlace** y la línea «Compártelo tú. Por seguridad solo se muestra ahora; si lo pierdes, crea uno nuevo desde la lista.» Con **Por correo** dice «Invitación enviada a {email}» y deja el enlace en un detalle plegable («¿Prefieres copiar el enlace?»). El backend guarda solo un hash del enlace, así que solo se puede mostrar una vez, igual que un token en GitHub o Stripe; después se crea uno nuevo.                                       |
| Solo estás tú        | `/org/members`          | Cuando la persona está sola, una tarjeta con el formulario de invitación, para que el primer compañero sea un solo paso.                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Notas.

- Cada miembro muestra nombre, apellido y correo. Si la persona no tiene nombre, va el correo en su lugar. Si la cuenta
  se borró, la fila dice **Cuenta borrada**. Nunca se muestra un id.
- El servidor hace la búsqueda, el orden y las páginas. La página pide una sola página a la vez, así que una empresa con
  miles de personas sigue rápida. La búsqueda mira nombre, apellido y correo. Se puede ordenar por nombre, correo y
  miembro desde. No hay orden por rol, porque el servidor ordena por el código del rol, no por el nombre que tú lees.
- Ejemplo: con 64 personas y 25 por página, la página 2 muestra de la 26 a la 50. Escribe `sol` en la búsqueda y el
  servidor responde solo con quienes coinciden, con el total correcto.
- La tabla de invitaciones tiene la columna **Invitado por**, con el nombre de quien la envió. Queda vacía si no hay.
- Una persona sin `member_manage` ve la lista pero ningún menú. Sin `member_read` la pestaña no existe y la ruta muestra la
  página de sin acceso.
- **A una empresa se entra solo por invitación.** La web no tiene un botón de «agregar una cuenta existente», a
  propósito. Agregar a alguien sin invitación se salta su consentimiento, muestra su nombre y su correo a la empresa y
  revela si un correo tiene cuenta. Los SaaS públicos (GitHub, Slack, Notion, Linear, Stripe) solo invitan. Por eso la
  ruta del backend `POST /organization_member/add` viene apagada (`TENANCY.MEMBERS_DIRECT_ADD = false`, responde `404`),
  y la consola de la plataforma (2a.4) tampoco la ofrece: soporte entra a la empresa como soporte, reenvía la invitación
  o copia su enlace.
- **¿Cuál elijo?** Un SaaS público (la gente se registra sola): deja el interruptor apagado e invita. Una herramienta
  interna donde la empresa crea las cuentas de su personal: el backend puede encenderlo (`saas.members_direct_add` en
  `/app/capabilities` lo indica) y la pantalla para eso la agregas tú.

## Pantallas de la fase 2a.3: los roles de la empresa

Una cuarta pestaña, **Roles**, se suma a la página de la empresa: **Miembros, Invitaciones, Roles, Ajustes**. Existe
solo cuando se cumple todo esto; si no, no hay pestaña, no hay página (`/org/roles` responde 404 o "sin acceso") y no
hay entrada en la paleta de comandos:

- la app es de varias empresas (`single` y `personal` no tienen nada de esto);
- la persona trabaja dentro de una empresa;
- la app deja que cada empresa edite sus roles (`TENANCY.ORG_CUSTOM_ROLES`, `org_custom_roles` en
  `/app/capabilities`);
- la persona tiene `organization.role_manage` (por defecto, solo el dueño).

| Pantalla              | Dónde                                 | Qué hace                                                                                                                                                                                                                                                       |
| --------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| La escalera           | `/org/roles`                          | Una tabla con los roles de la empresa, de arriba hacia abajo: **Rol**, **Por encima de** (los roles que puede manejar, por su nombre), **Tipo**, **Personas** y **Permisos**. En el teléfono y la tableta cada fila es una tarjeta. **Nuevo rol** está arriba. |
| El editor             | `/org/roles/new`, `/org/roles/[code]` | Una página completa: nombre, descripción, su **lugar entre los roles** y los permisos agrupados por módulo, con un interruptor cada uno. Una barra abajo deja **Guardar** a mano. El rol de la persona y los roles de su nivel o más arriba no tienen editor.  |
| Volver a la plantilla | editor de una copia                   | Pregunta antes. La copia de la empresa se va y las personas que tenían el rol lo conservan, con lo que da la plantilla.                                                                                                                                        |
| Borrar                | editor de un rol propio               | Pide escribir el nombre del rol. Está desactivado mientras haya personas con ese rol.                                                                                                                                                                          |

**Qué ve cada persona.** Nadie ve un rol de su nivel o más arriba: el backend lo deja fuera de la lista y responde `404`
para él, así que la web no dibuja nada ahí. El rol de la persona se muestra de solo lectura, con la marca **Tú**. La
tabla lista solo los roles que la empresa de verdad tiene. Una empresa puede no tener un rol admin, y la pantalla nunca
lo supone. El dueño ve todos los roles por debajo del dueño; un manager con `role_manage` ve los roles por debajo del
manager y el suyo.

**Plantilla, copia o rol propio.** La columna **Tipo** dice cuál es cada fila:

- **Plantilla**: un rol de la plataforma que la empresa usa tal cual. Su nombre y sus permisos son los de la plataforma.
- **Personalizado**, "Basado en Manager": la **copia** de la empresa de una plantilla. Tiene el nivel de su plantilla y
  los permisos que la empresa eligió. La plantilla y las otras empresas no cambian.
- **Rol propio**: un rol que hizo la empresa, en un nivel de 11 a 59 y siempre por debajo de quien lo crea.

**Qué pasa al editar una plantilla.** Un aviso arriba del editor lo dice antes de guardar: al guardar se crea una copia
del rol para esta empresa, la plantilla de la plataforma no cambia y desde entonces la empresa usa la copia. No se pierde
nada por probar: hasta que guardas, no se creó nada. El nivel de una copia no cambia (conserva el de su plantilla); solo
un rol propio tiene un **lugar entre los roles**, que se elige en palabras: «Por encima de Miembro», «Al mismo nivel que
Soporte», «El más bajo», siempre por debajo del tuyo, con la línea de a quién puede manejar. El número que hay detrás (de 11 a 59) queda plegado en «Ajustar el lugar exacto», para quien necesite espacio entre dos roles.

**Por qué un interruptor sale apagado.** Los permisos son los de la empresa (el alcance `organization`), agrupados por
módulo, con el nombre y la descripción en tu idioma (un permiso sin textos muestra su clave). Los roles de la plataforma
(`/platform/roles`) muestran los mismos nombres, en dos partes: **En la plataforma** (alcanza toda la app, para tu equipo) y
**Dentro de una empresa** (solo sirve dentro de una empresa a la que la persona pertenece). Su código sale del nombre y su lugar
se elige en palabras («Debajo de Solo lectura, sobre Cliente»): nadie escribe un código ni un número. Nadie da un permiso que no
tiene. Un permiso que no tienes sale con el interruptor apagado y la línea "No lo tienes, así que no puedes darlo". Si el
rol ya lo tiene (alguien por encima de ti se lo dio), el interruptor sale encendido y puedes apagarlo, pero no volver a
encenderlo: la línea dice "No lo tienes: puedes quitarlo, pero no volver a darlo", y su alcance no cambia. Quitar un
permiso siempre se puede; el servidor solo revisa lo que se agrega. Un permiso que tienes solo para tus propias filas (`scope: own`) no ofrece "Todo": solo "Solo lo suyo". La lista y estos
límites vienen de `GET /organization_role/permissions` (`can_give`: `all`, `own` o `null`), la misma regla que aplica el
servidor al guardar, así que la pantalla y el servidor coinciden. Ocultar y desactivar es una comodidad: el servidor
revisa cada permiso otra vez y su respuesta es lo que la persona lee.

**Borrar.** Solo se borra un rol propio de la empresa, y solo cuando nadie lo tiene. Si hay personas con ese rol, el
botón está apagado y el editor dice cuántas ("3 personas tienen este rol. Dales otro rol primero."). Si una invitación
pendiente todavía lo ofrece, el servidor lo rechaza y el editor dice que aún hay personas o invitaciones con ese rol.
La copia de una plantilla no se borra: vuelve a la plantilla.

**Después de guardar.** Los selectores de rol de **Miembros** e **Invitaciones** muestran el cambio al instante, y una
persona que tiene el rol recibe los permisos nuevos en su siguiente petición, sin volver a iniciar sesión.

**¿Cuál elijo?** (una decisión por producto, en `TENANCY.ORG_CUSTOM_ROLES`)

- **Roles fijos** (`ORG_CUSTOM_ROLES` apagado). Todas las empresas usan los roles de la plataforma. Elígelo cuando tu
  producto es simple y quieres un soporte fácil: un control de horas donde cada empresa tiene "Dueño" y "Miembro" y nada
  más. No hay pestaña Roles. Los roles ya hechos quedan guardados y vuelven si lo enciendes otra vez.
- **Cada empresa edita sus roles** (`ORG_CUSTOM_ROLES` encendido). Elígelo cuando las empresas son distintas: una
  herramienta de agencias donde un cliente quiere un "Revisor" que solo ve proyectos y otro quiere un rol "Finanzas" que
  ve las facturas. El dueño crea los roles que necesita entre Miembro y él mismo.

Los errores de esta pantalla llegan como códigos y la web escribe el texto: `custom_roles_disabled`, `role_in_use`,
`code_taken`, `not_editable`, `not_customized`, `roles_limit`, `permission_not_held`, `scope_not_held`,
`forbidden_level`. El `info` del backend nunca llega a la pantalla.

## Pantallas de la fase 2a.4: la consola de las empresas

El super admin maneja las empresas de la plataforma desde `/platform/organizations`. Existe solo en una app con varias
empresas (`single` y `personal` responden 404) y solo para quien tiene `organization.get_all`; un admin de empresa no la
ve, ni siquiera en el selector. Ocultar y deshabilitar es comodidad: el backend revisa cada llamada de nuevo.

| Pantalla            | Dónde                          | Qué hace                                                                                                                                                                                                                                                                                |
| ------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| La lista            | `/platform/organizations`      | Búsqueda por nombre, filtro por estado (**Activa**, **Suspendida**, **Cerrada**), orden y páginas (todo lo hace el servidor). Cada fila: nombre (un enlace), plan, estado como etiqueta (un cierre programado suma «Cierra el ...») y miembros.                                         |
| El detalle          | `/platform/organizations/[id]` | Una página completa: nombre, estado (una empresa suspendida muestra desde cuándo y **el motivo**), plan, suscripción, miembros y fecha de creación. Botones según permiso y estado: **Entrar como soporte**, **Renombrar**, **Suspender** o **Reactivar**. El cierre va abajo, en rojo. |
| Renombrar           | diálogo del detalle            | El mismo formulario de Ajustes, para la empresa de la página (`PUT /organization/edit?id=`).                                                                                                                                                                                            |
| Suspender           | diálogo del detalle            | Un motivo de 3 a 500 caracteres y una línea con lo que pasa: nadie entra, las sesiones se cierran, el cobro se pausa y el dueño recibe un correo con el motivo. Una empresa ya suspendida responde `already_suspended`.                                                                 |
| Reactivar           | confirmación del detalle       | Una pregunta y un botón. La empresa vuelve a funcionar y los días que estuvo suspendida se devuelven al período pagado.                                                                                                                                                                 |
| Cerrar y deshacer   | sección «Cierre» del detalle   | El mismo panel que tiene el dueño en Ajustes (es un solo componente): la vista previa del backend, el nombre escrito para confirmar y **Deshacer el cierre** cuando está programado. Necesita `organization.close`.                                                                     |
| Entrar como soporte | diálogo del detalle            | Pide un motivo (3 a 500 caracteres; el dueño puede leerlo). El diálogo dice el modo (solo ver, o ver y actuar) y que la visita termina sola. Después la sesión cambia como lo hace el selector de empresa y va a la empresa.                                                            |

**No hay botón para borrar** (una empresa se cierra, nunca se borra) **ni botón para agregar gente** (la gente entra solo
por invitación; soporte entra a la empresa).

**Qué ve una persona suspendida.** Recibe un correo. En **Mi cuenta > Empresas** y en la pantalla de bienvenida esa empresa
dice **Acceso suspendido**, con una (i) que explica que alguien que la administra suspendió el acceso y que su trabajo se
conserva; no tiene **Entrar** (la web pide `GET /me/organizations?on_hold=true`; el selector de empresa nunca la muestra). Si
el acceso vuelve con la sesión abierta, la pantalla de bienvenida lista sus empresas con **Entrar**. Elegir una empresa a la
que ya no puede entrar (la quitaron, cerró) lleva a **Mi cuenta > Empresas** con un aviso y la lista al día.

**Cómo se ve una empresa suspendida para su gente.** Nadie puede entrar. En el selector y en **Mi cuenta > Empresas**
muestra la marca **Suspendida** y no se puede elegir; el dueño además lee el motivo. Si alguien estaba adentro cuando se
suspendió, su siguiente petición lo saca (el backend cierra las sesiones y responde `organization_suspended` a un token
que se coló) y vuelve a iniciar sesión, ahora en otra empresa. Si era su única empresa, cae en la pantalla de
bienvenida, que dice **«_La empresa_ está suspendida: nadie puede entrar hasta que la plataforma la reactive»** (con el motivo
para el dueño) en vez de «esperando una invitación».

**Visitas de soporte.** Soporte es el super admin trabajando dentro de una empresa, sin membresía: no ocupa asiento y no
sale en la lista de miembros. Tiene los permisos del dueño, con dos límites que nunca cambian: no puede traspasar la
empresa (`organization.transfer`) ni cerrarla (`organization.close`).

- **El banner.** En cada página de la empresa mientras dura la visita: «Estás en _la empresa_ como soporte · solo ver ·
  termina a las 15:40», el motivo y **Salir de soporte**. No se puede descartar. La hora se escribe en el idioma y la zona
  horaria del navegador. **Salir de soporte** vuelve a la consola.
- **Solo ver (`read`).** Todo botón que cambia algo queda apagado, con el motivo «Modo soporte: solo ver» (invitar,
  cambiar rol, quitar, renombrar, roles, cerrar). Si alguien fuerza un cambio igual (una petición editada), el backend
  responde `403 support_read_only` y la web muestra su propio texto.
- **Ver y actuar (`write`).** Las mismas pantallas funcionan, salvo traspasar la empresa y cerrarla: esos botones quedan
  apagados con «Modo soporte: no se permite traspasar la empresa ni cerrarla» (`support_not_allowed` si se fuerza).
- **Cuándo termina.** Una visita termina con **Salir de soporte**, cuando se acaba su tiempo, cuando se apaga el soporte
  o cuando la persona cambia de empresa. Pasado el tiempo, la siguiente petición responde `401 support_visit_ended`. La
  sesión de plataforma no sobrevive al fin de la visita (los tokens eran los de la visita), así que la web va a **iniciar
  sesión con un aviso** y, al entrar, a la consola de las empresas.
- **Qué ve la empresa.** En **Ajustes > Visitas de soporte** (solo quien tiene `organization.update`): quién entró (el
  nombre, nunca el correo), cuándo, cuánto duró, en qué modo y el motivo. Sin visitas, la sección explica para qué sirve.
  Cuando el proyecto apaga el soporte, la sección no se dibuja aunque el backend siga respondiendo (es historial).

**¿Cuál elijo?** (una decisión por producto, en `TENANCY.SUPPORT_ACCESS`; `saas.support_access` de `/app/capabilities`
se lo dice a la web)

- **`off`.** Nadie de la plataforma entra a una empresa. Elígelo cuando tus clientes manejan datos que ni tu propio
  equipo debe abrir: una clínica o una herramienta de nómina. La consola igual lista, renombra, suspende y cierra; no hay
  botón de soporte, ni banner, ni sección de visitas.
- **`read`** (el valor por defecto). Soporte mira y no cambia nada. Elígelo para la mayoría de los productos: un cliente
  escribe «no me cargan las facturas», el agente entra, ve la misma pantalla y le pide al dueño que lo arregle o le
  explica qué hacer. Nada se puede romper por error.
- **`write`.** Soporte actúa como el dueño, salvo traspasar y cerrar. Elígelo cuando los clientes esperan que les
  arregles las cosas: una herramienta de agencia donde soporte importa los datos de un cliente nuevo o corrige un rol
  equivocado. Cada cambio queda en la auditoría con «vía soporte» y la visita.

La duración de una visita es `TENANCY.SUPPORT_SESSION_MINUTES` (60 por defecto). El backend la manda como
`saas.support_session_minutes` de `/app/capabilities`, así el diálogo dice los minutos exactos antes de entrar, y el
banner muestra la hora real de fin.

Los errores de estas pantallas llegan como códigos y la web escribe el texto: `organization_suspended`,
`already_suspended`, `not_suspended`, `organization_closed`, `support_read_only`, `support_not_allowed`,
`support_visit_ended`, `not_in_support`. El `info` del backend nunca llega a la pantalla.

## Pantallas de la fase 2g.2: dueños, tipos y miembros en la consola

La consola de las empresas responde las primeras preguntas de un caso de soporte sin entrar a la empresa: de quién es,
qué es y quién está adentro.

| Pantalla    | Dónde                          | Qué cambió                                                                                                                                                                                                                                                      |
| ----------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| La lista    | `/platform/organizations`      | Columnas nuevas **Dueño** (nombre y correo del dueño más antiguo, y **+1** cuando tiene más) y **Tipo** (**Agencia**, **Cliente de {agencia}** o **Estándar**). El estado dice **En pausa** para un espacio de cliente que su agencia pausó.                    |
| Los filtros | `/platform/organizations`      | Un filtro **Tipo** (`?kind=standard`, `agency` o `client`) junto al estado. La búsqueda encuentra el nombre de la empresa **o el correo de un dueño**: un caso de soporte suele traer un correo.                                                                |
| El detalle  | `/platform/organizations/[id]` | Dueño y tipo en el resumen, y una sección nueva **Miembros**: nombre, correo, rol, estado y desde cuándo, del más antiguo al más nuevo, con su propia búsqueda, un filtro de estado y páginas. Es solo lectura: la plataforma nunca cambia miembros desde aquí. |

Un espacio de cliente que todavía es de su agencia **no tiene dueño** propio (el dueño es la agencia), así que su fila
dice **Sin dueño**. Un miembro que el plan dejó en pausa dice **En pausa por el plan** en la consola y en la pestaña
Miembros de la empresa; no ocupa asiento y vuelve solo cuando el plan crece (ver
[Volver a Free](subscriptions.md#volver-a-free)). Dentro de la empresa, **Reactivar** en el menú de la fila trae antes a
esa persona si hay un asiento libre; si no hay, el diálogo lo dice y la hoja de planes de la app ofrece **Cambiar de
plan**.

¿Cuál elijo? Para encontrar una empresa desde un caso, busca el **correo** de quien escribió (los dueños coinciden); usa
**Tipo** para revisar juntas a las agencias y sus clientes. Mostrar el dueño y los miembros en solo lectura en una
consola de administración es el estándar de la industria (las consolas de Vercel, Atlassian y Slack hacen lo mismo):
soporte lee primero y entra solo cuando hace falta.

## El tipo de SaaS

Un tipo es un conjunto de interruptores, no otro camino de código. La web nunca lo decide: lee `saas` de
`GET /app/capabilities` y lo sigue, así que un interruptor cambiado en el backend se ve sin compilar de nuevo.

| Tipo                        | Para                                                    | Interruptores del backend            | Lo que muestra la web                                               |
| --------------------------- | ------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------- |
| `personal`                  | una persona por cuenta (notas, herramientas personales) | `MODE=single`                        | Cuenta > Suscripción, Créditos; sin pantallas de empresa            |
| `team`                      | una empresa con dueño, admins y miembros                | `MODE=multi`, `SEATS`                | el área de Organización: miembros, invitaciones, roles, facturación |
| `team`, planes individuales | el mismo producto vendido también a una persona         | como `team`; el plan tiene 1 asiento | las mismas pantallas; el medidor dice 1 de 1                        |
| `agency` (2e)               | una agencia que maneja los espacios de sus clientes     | como `team` + `SUB_ACCOUNTS`         | más adelante                                                        |

Apagar un interruptor conserva los datos y deja de usarlos; encenderlo otra vez los trae de vuelta.

## Una cuenta, muchas empresas

- **La cuenta es la persona; la empresa es el cliente.** El inicio de sesión, la 2FA, el perfil y las sesiones son de
  la cuenta. Los datos, el plan, los pagos y los créditos son de la empresa.
- **Cualquiera puede crear su propia empresa**, también siendo miembro de otras, cuando `can_create_organization` de
  `GET /me/context` es verdadero. El backend revisa el rol de la plataforma, el interruptor
  `TENANCY.USERS_CAN_CREATE_ORGANIZATIONS` y el límite `TENANCY.MAX_OWNED_ORGANIZATIONS`.
- **Todavía sin empresa:** `organization` es `null` en `GET /me/context`. La web muestra el paso «crea tu empresa» o
  «esperando una invitación».
- **Salir:** `POST /me/organization/leave`. El último dueño no puede salir (`last_owner`): primero transfiere.
- **Una prueba gratis por cuenta dueña**, no por empresa.

## ¿Dónde estoy?: el nombre de la empresa, siempre a la vista

Quien trabaja en dos empresas nunca debe dudar en cuál está. En un SaaS con empresas la app lo dice en los mismos lugares de todas
las páginas:

- **Debajo del logo**, y arriba en el teléfono (también dentro de **Más**): el nombre completo de la empresa, nunca cortado, y qué es.
  No repite lo que está al lado: cuando el logo ya lleva el nombre, queda solo «Cliente de…» o «Agencia», y nada si es una empresa
  como cualquier otra.
- **En el menú**, la sección de la empresa lleva su nombre.
- **En el selector** de la barra de arriba; ahí un nombre largo se corta en el teléfono, y al pasar el cursor sale completo.

| Quién                                                     | Qué lee                                        |
| --------------------------------------------------------- | ---------------------------------------------- |
| Quien es dueño, en su empresa                             | Panadería Luna · Empresa                       |
| Alguien de la agencia, en su agencia                      | Agencia Horizonte · Agencia                    |
| La misma persona, dentro del espacio de un cliente        | Café Norte · Cliente de Agencia Horizonte      |
| Un miembro que trabaja en ese cliente                     | Café Norte · Empresa (nunca lee de la agencia) |
| El super admin, o una persona del equipo de la plataforma | La plataforma · Toda la app                    |
| Alguien que todavía no tiene empresa                      | Sin empresa · Crea una o entra a una           |

Es el **nombre real** de la empresa. El logo de al lado puede mostrar otro, cuando la empresa o su agencia tienen marca propia. En un
SaaS sin empresas esta línea no existe.

## La página de inicio: qué puedo hacer aquí

Al iniciar sesión, cada persona llega a la página que le toca:

| Quién                                                               | Llega a     |
| ------------------------------------------------------------------- | ----------- |
| El super admin y el equipo de la plataforma (un rol sin empresa)    | `/platform` |
| Los demás: el dueño, el administrador y los miembros de una empresa | `/app`      |
| Quien todavía no tiene empresa y necesita una                       | `/welcome`  |

Cada persona tiene una sola página de inicio (`/app`, o `/platform` para la plataforma): en un SaaS con empresas, quien lleva la
plataforma no ve otra en su menú. Dice, de arriba hacia abajo:

1. **Dónde está y con qué rol**: «Estás en Panadería Luna como Soporte».
2. **Lo primero que hay que hacer**, con un botón, solo mientras no esté hecho:

| Quién                     | Qué dice                  | Su botón            | Se va cuando               |
| ------------------------- | ------------------------- | ------------------- | -------------------------- |
| Quien no tiene empresa    | Empieza por tu empresa    | Crear o entrar      | entra a una                |
| Quien puede invitar       | Empieza por tu equipo     | Invitar a mi equipo | hay dos personas           |
| Quien paga                | Empieza por tu plan       | Ver los planes      | hay un plan                |
| Quien lleva la plataforma | Empieza por lo que vendes | Ver mis planes      | hay un plan en el catálogo |

3. **Lo que puede hacer aquí**: una tarjeta por página, con una frase que dice para qué sirve. Usa el mismo filtro que el menú, así que
   una tarjeta siempre abre: un miembro ve el chat y sus notificaciones; «Soporte» ve el buzón de los clientes; el dueño ve además
   el equipo, el plan y los créditos.

**Para desarrolladores.** Los pasos son una lista (`src/features/home/first-step.ts`): pon ahí el tuyo («Crea tu primer proyecto») con
la pregunta que dice si ya está hecho. Las tarjetas están en `src/features/home/cards.ts`: **las páginas de tus propios módulos salen
primero, solas**, y su frase es `home.cards.<id de la entrada>` en los textos (sin ella, la tarjeta muestra solo su nombre).

**¿Qué primer paso elijo?** El paso después del cual la persona **ve que la app le sirve**. En un producto para equipos es invitar a
alguien; en uno que usa una persona sola, crear lo primero. Un paso, no una lista de siete.

## La escalera de roles

Dentro de una empresa:

| Nivel   | Rol                                      | Tiene                                                                   |
| ------- | ---------------------------------------- | ----------------------------------------------------------------------- |
| 70      | dueño                                    | todos los permisos de la empresa, siempre; uno por empresa; no se edita |
| 60      | admin (opcional)                         | lo que el dueño le deja                                                 |
| 11 a 59 | roles de la empresa (gerente, editor...) | una parte de lo que tiene quien los creó                                |
| 10      | miembro                                  | el rol por defecto                                                      |

**No toda empresa tiene todos los roles.** Solo hacen falta el dueño y el miembro: el admin es opcional, y cada empresa
crea solo los roles que necesita (un dueño, un rol de soporte y miembros es una empresa válida; el dueño es su super
admin). Las pantallas nunca suponen que un rol existe.

**La regla de oro:** nadie actúa sobre una persona o un rol de su nivel o superior, y nadie da un permiso que no tiene.
Las pantallas la siguen, y el backend la rechaza de todas formas.

**Lo que ve una persona:** los roles por debajo de su nivel y su propio rol, nunca los de arriba (un admin no ve que
existe un rol de dueño). El backend los deja fuera de la lista y responde `404` por ellos. La pantalla de roles y su
entrada en el menú existen solo para quien tiene `organization.role_manage`, por defecto solo el dueño.

## Miembro o Cliente: un rol, dos nombres

El rol que recibe toda persona nueva (código `client`, nivel 10) tiene el mismo código, los mismos permisos y el mismo nivel en todas partes. Solo cambia la palabra en pantalla, según la forma del SaaS:

| Tu SaaS            | Ejemplo                               | Quién lo tiene                                                                   | En pantalla | Por qué                                                                            |
| ------------------ | ------------------------------------- | -------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------- |
| Con empresas (B2B) | Un sistema de pedidos para panaderías | Una persona del equipo de una panadería que atiende pedidos y no administra nada | **Miembro** | Trabaja dentro de una empresa. El cliente del SaaS es la empresa, y paga su dueño. |
| Sin empresas (B2C) | Una app de recetas                    | Quien se registra y usa la app                                                   | **Cliente** | Usa el SaaS y lo paga por su cuenta. No hay equipo.                                |

**¿Por qué no «Cliente» dentro de una empresa?** Porque ahí «cliente» ya significa otra cosa:

- en una agencia, un **cliente** es una empresa a la que la agencia atiende (una cafetería que cuida una agencia de marketing);
- en el chat para tus clientes, un **cliente** es el cliente de tu cliente: alguien que escribe en el sitio de la panadería y no tiene cuenta.

Si una persona del equipo de la agencia leyera «Cliente» junto a su nombre, nadie sabría si es del equipo o una empresa atendida. Por eso, dentro de una empresa, el rol es **Miembro**.

**Lo que nunca cambia:** el código (`client`), sus permisos y su nivel; el código compara códigos, nunca nombres. El super admin, o una empresa con roles propios, puede renombrarlo («Cajero», «Vendedor»): desde ahí se lee como lo escribieron.

## Dónde ve una persona su rol

Dos lugares discretos, para que el marco no crezca:

- **El menú de la cuenta** (el avatar): bajo el nombre y el correo, una línea: **Dueño en _la empresa_**, **Rol: Administrador**
  en una app de una sola empresa, o **Miembro en _el cliente_, por _la agencia_** dentro del espacio de un cliente al que se
  entró por una agencia.
- **Mi cuenta › Perfil**, la tarjeta **Tu rol**: el nombre en una insignia y una (i) que abre, al pasar el mouse, al enfocarla
  o al tocarla, qué permite hacer el rol. El texto es la descripción del rol cuando tiene una (backend 2.1x,
  `role.description` de `/me/context`, traducida para los roles que trae Tenshi); si no, la web lo dice para los cuatro tipos
  que tiene toda app (dueño de la plataforma, administrador, dueño de la empresa, usuario) y, para un rol que creó el proyecto o
  una empresa, que lo que puede hacer lo eligió quien administra los roles. Una línea dice quién puede cambiarlo: un
  administrador o, en una empresa, quien administra su equipo.

El rol se muestra; aquí nunca se usa para decidir nada: los menús y el backend ya lo hacen.

## Roles por empresa

Con `org_custom_roles` encendido, una empresa edita **su copia** de una plantilla (la primera edición la crea;
«restablecer» vuelve a la plantilla) y crea roles propios en los niveles 11 a 59, como máximo 50. Sus miembros
conservan su rol y simplemente reciben la versión de la empresa. El dueño le da `organization.role_manage` al admin si
quiere ayuda; el admin entonces edita solo roles por debajo de 60. Las rutas del backend son
`/organization_role/get_all`, `get`, `add`, `edit`, `reset` y `delete`. Por qué funciona así: el ADR 0021 del backend
(`docs/es/adr/0021-roles-per-company.md`); la regla de los errores es su ADR 0022.

## Asientos

Con `seats` encendido, el límite `members` del plan cuenta los miembros activos **más las invitaciones pendientes**.
Invitar por encima responde `402` con `reason` `seats_limit` y los números (`limit`, `used`, `members`, `invitations`,
`plan`, `upgrade_available`): la pantalla muestra «5 de 10 asientos» y ofrece un plan con más. En un plan que se paga por
persona (`per_seat: true`) el límite son los asientos que compró la empresa, y la pantalla ofrece ahí mismo **Comprar 1 asiento
más** con su precio ([Los asientos](subscriptions.md#los-asientos)).

## Los errores que lee una persona

El backend habla inglés para los desarrolladores (`info`). **La web nunca muestra `info`, ni el nombre de un campo o
de una columna, a una persona.** Lee los códigos estables y escribe su propio texto en cada idioma:

- `data.reason` para una regla (`seats_limit`, `last_owner`, `custom_roles_disabled`...): un texto de
  `messages/<idioma>.json`;
- `data.errors: [{ field, code, params? }]` para un formulario: el texto del código (`required`, `too_long` con
  `params.max`...) debajo del campo, con la etiqueta del campo;
- un código desconocido: el error genérico y amable, con una forma de intentar otra vez.

Ver [Arquitectura](architecture.md) y [Seguridad](security.md).
