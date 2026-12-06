# Tipos de SaaS, empresas y roles

Lo que la web sigue cuando el producto es un SaaS: qué tipo de SaaS es, cómo una cuenta se relaciona con muchas
empresas, la escalera de roles, los roles por empresa, los asientos y cómo llegan los errores a una persona. El diseño
completo está en [`specs/110-saas-shapes-and-roles.md`](../../specs/110-saas-shapes-and-roles.md).

> **Estado.** La parte del backend está lista (Tenshi 2.1j). Las fases 2a.1 (bases y empresas) y 2a.2 (miembros,
> invitaciones, asientos y el traspaso de la empresa) están hechas: las pantallas están abajo. Los roles de la empresa
> (2a.3) vienen después, luego 2b a 2d (cobros) y 2e (marca y agencia). Cada fase actualiza esta página con sus pantallas.

## Pantallas de la fase 2a.1

| Pantalla              | Dónde                                         | Qué hace                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Crea tu empresa       | `/welcome`                                    | Un paso para una cuenta sin empresa. Las invitaciones que esperan a la cuenta van sobre el formulario: la que se abrió desde el enlace de un correo (su token espera en una cookie) y la lista de `GET /me/invitations` (empresa, quién invitó, rol, cuándo vence y un botón Unirme que llama a `POST /me/invitations/{id}/accept`, entra a la empresa y va al inicio). Si la cuenta no puede crear empresas, dice que espera una invitación. |
| Selector de empresa   | barra superior (hoja inferior en el teléfono) | Las empresas con el rol en cada una, la actual marcada, "Nueva empresa" (o un aviso si llegó al límite) y "Todas las empresas" para quien tiene `organization.get_all`.                                                                                                                                                                                                                                                                       |
| Pestaña Empresas      | `/account/companies` (Mi cuenta)              | Solo en apps multiempresa (si no, 404), entre Conectadas y Notificaciones. **Tus empresas** (la lista del selector: rol, la actual marcada, **Entrar** en las otras) e **Invitaciones pendientes** (la misma lista y acción que la bienvenida; sin ninguna, una línea corta). La pestaña lleva el número de invitaciones pendientes con un nombre accesible. La entrada del selector va a `/account/companies#invitations`.                   |
| Ajustes de la empresa | `/org/settings`                               | Dos secciones, una debajo de la otra: **General** (renombrar) y **Zona de peligro** (salir, cerrar). No son pestañas: la página de la empresa ya tiene sus pestañas arriba. La Zona de peligro va debajo de una línea, con el título en rojo y un aviso, para que no parezca parte de General. Aún sin marca.                                                                                                                                 |
| Cerrar una empresa    | Zona de peligro                               | Tarjetas con íconos: qué hace cerrar (`close_preview`: la fecha, que los cobros se detienen, quién pierde el acceso, los créditos que se pierden como advertencia, que los datos se conservan) junto a una tarjeta en línea donde se escribe el nombre. Programa el cierre para el último día pagado o cierra de inmediato. Un cierre programado se ve como una tarjeta con los días que faltan y Deshacer.                                   |
| Aviso de cierre       | cada página de la empresa                     | Lo ve todo miembro mientras haya un cierre programado (la fecha viene en `/me/context`, `organization.closes_at`). Solo quien tiene `organization.close` recibe el botón Deshacer.                                                                                                                                                                                                                                                            |
| Salir de una empresa  | Zona de peligro                               | Cualquier miembro. El último propietario recibe `last_owner` y debe pasar la propiedad antes (Miembros, menú de la fila, Pasar la empresa). Al salir terminan las sesiones allí: la persona entra de nuevo.                                                                                                                                                                                                                                   |
| Todas las empresas    | `/platform/organizations`                     | Lista generada de todas las empresas de la plataforma.                                                                                                                                                                                                                                                                                                                                                                                        |

Notas. El backend solo recibe un `name` para una empresa (sin slug). La lista de invitaciones de una cuenta
(`GET /me/invitations`) solo trae algo si el email de la cuenta está comprobado; si no, viene vacía y el enlace del correo
de invitación (`/accept-invitation/<token>`) es la puerta: guarda el token en una cookie y va a `/welcome`, donde la tarjeta
no muestra el nombre de la empresa. La web nunca compara códigos de rol: si puede crear una empresa y por qué no
(`create_organization_denied`: `organization_limit` o `creation_not_allowed`) viene de `/me/context`.

## Pantallas de la fase 2a.2

El área de la empresa es `/org`, con las pestañas **Miembros**, **Invitaciones** y **Ajustes**. Cada pestaña aparece solo
para quien tiene su permiso (`organization.member_read`, `organization.invite`; Ajustes para cualquier miembro de una
empresa). `/org` va a la primera pestaña que la persona puede abrir. El menú tiene **una** entrada, **Empresa**,
encendida en todas las pestañas; las pestañas no son entradas del menú (se declaran con `parent: "org.home"`, ver
`specs/030-roles-and-navigation.md`), pero la paleta de comandos las sigue listando y cada una sigue cerrando su página a
quien no tiene su permiso. Nada de esto existe en modo `single` ni `personal`:
las rutas responden 404 y el menú no tiene entrada. Nadie tiene que tener un rol llamado "admin": las pantallas usan solo
los roles que la empresa realmente tiene, el nivel de la persona y los permisos de `/me/context`.

| Pantalla             | Dónde                   | Qué hace                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Miembros             | `/org/members`          | El medidor de asientos con **Invitar** arriba, y una tabla con búsqueda, orden (nombre, correo, miembro desde), filtro por rol y páginas. La fila de la propia persona dice "Tú". Quien tiene `organization.member_manage` recibe un menú por fila.                                                                                                                                               |
| Cambiar rol          | menú de la fila         | Ofrece solo los roles que la empresa tiene, que se pueden asignar y que están por debajo de la persona (`GET /organization_role/get_all` ya lista solo los de abajo más el propio). Envía `PUT /organization_member/edit?id=` con el `role_code`. Un rol igual o superior nunca aparece; si el backend aun así rechaza, se muestra el texto del motivo.                                           |
| Quitar               | menú de la fila         | Pregunta antes (`DELETE /organization_member/delete?id=`). La fila del propietario no tiene menú y nadie se quita a sí mismo (usa Salir en Ajustes).                                                                                                                                                                                                                                              |
| Pasar la empresa     | menú de la fila         | Solo el propietario, a otro miembro activo (`organization.transfer`). Una ventana explica el efecto, deja elegir **el rol con el que se queda** (`previous_owner_role`; "Que lo elija el sistema" no envía nada) y pide escribir el nombre de la empresa. Después la sesión del dueño anterior en esa empresa termina: la web va a iniciar sesión con un aviso y entra de nuevo con su nuevo rol. |
| Medidor de asientos  | arriba de Miembros      | "N de M asientos", dividido en miembros e invitaciones en espera, con una barra rayada. Los asientos vienen de la métrica `members` de `GET /me/usage`. En el último asiento avisa; lleno, **Invitar** se desactiva con el motivo. Sin tope dice cuántos hay en uso. Un `402 seats_limit` del backend muestra el texto de la web, nunca el del backend.                                           |
| Invitaciones         | `/org/invitations`      | El formulario (email, un rol por debajo de la persona, "enviar la invitación por correo") y la tabla de invitaciones de la empresa con su estado: **Pendiente**, **Aceptada**, **Vencida**, **Cancelada**. Las pendientes se reenvían (`POST /organization_invitation/{id}/resend`) o se cancelan (`DELETE`, con confirmación).                                                                   |
| Enlace de invitación | tras invitar / reenviar | Si no se envía el correo, o tras reenviar, el enlace (`accept_url`) aparece una sola vez con **Copiar enlace**. El backend lo muestra solo esa vez, así que después no se puede copiar: se reenvía para obtener uno nuevo.                                                                                                                                                                        |
| Solo estás tú        | `/org/members`          | Cuando la persona está sola, una tarjeta con el formulario de invitación, para que el primer compañero sea un solo paso.                                                                                                                                                                                                                                                                          |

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
- Agregar directamente a un usuario existente (`POST /organization_member/add`) no está en esta fase; va con la 2a.4.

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
`plan`, `upgrade_available`): la pantalla muestra «5 de 10 asientos» y ofrece un plan con más.

## Los errores que lee una persona

El backend habla inglés para los desarrolladores (`info`). **La web nunca muestra `info`, ni el nombre de un campo o
de una columna, a una persona.** Lee los códigos estables y escribe su propio texto en cada idioma:

- `data.reason` para una regla (`seats_limit`, `last_owner`, `custom_roles_disabled`...): un texto de
  `messages/{en,es}.json`;
- `data.errors: [{ field, code, params? }]` para un formulario: el texto del código (`required`, `too_long` con
  `params.max`...) debajo del campo, con la etiqueta del campo;
- un código desconocido: el error genérico y amable, con una forma de intentar otra vez.

Ver [Arquitectura](architecture.md) y [Seguridad](security.md).
