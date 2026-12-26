# Mapa de todas las pantallas

Cada pantalla de la app, quién la abre y la guía que la explica. Una pantalla solo la ve quien tiene su permiso, y solo
cuando su módulo está encendido: no te preocupes si no las ves todas.

El menú tiene tres partes, una para cada tipo de persona:

- **Espacio de trabajo**: la gente que usa tu producto.
- **Empresa**: quien maneja una empresa, tu cliente.
- **Plataforma**: tú, que manejas el SaaS.

Y **Cuenta**, que la tiene todo el mundo.

## Espacio de trabajo

| Pantalla               | Dirección        | Para qué                                                        | Guía                                                                                       |
| ---------------------- | ---------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Inicio                 | `/app`           | El inicio: una tarjeta por cada parte que la persona puede usar | [El menú, sus grupos y los módulos](menu-and-modules.md)                                   |
| Tus pantallas          | `/app/<table>`   | Lo que generas de tus propias tablas                            | [Generador y skills](generator.md)                                                         |
| Chat                   | `/ai/chat`       | Preguntarle a la IA, con archivos y fuentes                     | [IA: chat, niveles, planes y topes del mes](ai.md)                                         |
| Fuentes                | `/ai/sources`    | Los archivos con los que responde la IA                         | [IA: chat, niveles, planes y topes del mes](ai.md)                                         |
| Agentes                | `/ai/agents`     | La IA hace una tarea en varios pasos                            | [IA: chat, niveles, planes y topes del mes](ai.md)                                         |
| Tareas                 | `/ai/tasks`      | Pedidos ya preparados, en tarjetas                              | [IA: chat, niveles, planes y topes del mes](ai.md)                                         |
| Ejecuciones            | `/ai/runs`       | Lo que hizo cada agente                                         | [IA: chat, niveles, planes y topes del mes](ai.md)                                         |
| Reportes               | `/reports`       | Reportes hechos con los datos de la app                         | [Reportes](reports.md)                                                                     |
| Programados            | `/schedules`     | Lo que corre solo a una hora                                    | [Programados: tareas y reportes que corren solos](schedules.md)                            |
| Mis tareas             | `/tasks`         | El trabajo largo que empezó esta persona                        | [Tareas en segundo plano: «Mis tareas» y las tareas de la plataforma](background-tasks.md) |
| Chat para tus clientes | `/customer-chat` | Las conversaciones de los clientes de la empresa                | [El chat para el cliente de tu cliente](customer-chat.md)                                  |

## Empresa

| Pantalla               | Dirección            | Para qué                                                                  | Guía                                                                                                  |
| ---------------------- | -------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Empresa                | `/org`               | El estado de la empresa                                                   | [Tipos de SaaS, empresas y roles](saas-and-roles.md)                                                  |
| Miembros               | `/org/members`       | El equipo: sus roles, suspender y quitar                                  | [Tipos de SaaS, empresas y roles](saas-and-roles.md)                                                  |
| Invitaciones           | `/org/invitations`   | Invitar por correo                                                        | [Tipos de SaaS, empresas y roles](saas-and-roles.md)                                                  |
| Roles                  | `/org/roles`         | Qué puede hacer cada rol de la empresa                                    | [Tipos de SaaS, empresas y roles](saas-and-roles.md)                                                  |
| Suscripción            | `/billing`           | El plan, cambiarlo, cancelarlo, lo que se usó, las tarjetas y los recibos | [La suscripción](subscriptions.md)                                                                    |
| Créditos               | `/credits`           | Los créditos de IA y comprar más                                          | [Créditos: la billetera, los paquetes, el precio de cada acción, las tarifas y el ajuste](credits.md) |
| IA                     | `/org/ai`            | Quién puede gastar IA, y cuánto al mes                                    | [IA: chat, niveles, planes y topes del mes](ai.md)                                                    |
| Marca                  | `/org/brand`         | Logo, color y dirección web de la empresa                                 | [Marca de la empresa y agencia con espacios de cliente](branding-and-agency.md)                       |
| Clientes               | `/org/clients`       | Los espacios de clientes de una agencia                                   | [Marca de la empresa y agencia con espacios de cliente](branding-and-agency.md)                       |
| Acceso del equipo      | `/org/team-access`   | Quién de la agencia entra a cuál cliente                                  | [Marca de la empresa y agencia con espacios de cliente](branding-and-agency.md)                       |
| Chat para tus clientes | `/org/customer-chat` | Poner el chat en la web de la empresa                                     | [El chat para el cliente de tu cliente](customer-chat.md)                                             |
| Webhooks               | `/org/webhooks`      | Mandar los eventos de la empresa a otro sistema                           | [Webhooks: conecta tu SaaS con cualquier cosa](webhooks.md)                                           |
| Ajustes de la empresa  | `/org/settings`      | El nombre, traspasar la empresa, cerrarla                                 | [Tipos de SaaS, empresas y roles](saas-and-roles.md)                                                  |

## Plataforma

| Pantalla                | Dirección                 | Para qué                                                                 | Guía                                                                                                             |
| ----------------------- | ------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Resumen                 | `/platform`               | El estado de todo el SaaS                                                | [El menú, sus grupos y los módulos](menu-and-modules.md)                                                         |
| Usuarios                | `/platform/users`         | Todas las personas con cuenta. [Abajo](#usuarios)                        |                                                                                                                  |
| Empresas                | `/platform/organizations` | Tus clientes: plan, estado, entrar como soporte                          | [Tipos de SaaS, empresas y roles](saas-and-roles.md)                                                             |
| Roles                   | `/platform/roles`         | Los roles de la plataforma y qué puede hacer cada uno                    | [Tipos de SaaS, empresas y roles](saas-and-roles.md)                                                             |
| Auditoría               | `/platform/audit`         | Quién hizo qué, y cuándo. [Abajo](#auditoría)                            |                                                                                                                  |
| Planes                  | `/platform/plans`         | Lo que vendes, con sus precios y límites                                 | [Planes y precios](plans-and-prices.md)                                                                          |
| Suscripciones           | `/platform/subscriptions` | Quién tiene cuál plan                                                    | [Los pagos y los cupones de la plataforma](platform-payments.md)                                                 |
| Pagos                   | `/platform/payments`      | Cada cobro, y los reembolsos                                             | [Los pagos y los cupones de la plataforma](platform-payments.md)                                                 |
| Cupones                 | `/platform/coupons`       | Descuentos                                                               | [Los pagos y los cupones de la plataforma](platform-payments.md)                                                 |
| Métricas del negocio    | `/platform/metrics`       | Cuánto entra cada mes y quién se va                                      | [El panel de negocio:](business-metrics.md)                                                                      |
| Contactos               | `/platform/leads`         | Quién escribió en tu página pública                                      | [La página de presentación (landing)](landing.md)                                                                |
| Paquetes de créditos    | `/platform/credit-packs`  | Los paquetes que vendes. Al lado, sus tarifas y el precio de cada acción | [Créditos: la billetera, los paquetes, el precio de cada acción, las tarifas y el ajuste](credits.md)            |
| Modelos de la IA        | `/platform/ai`            | Qué modelos responden, y su examen                                       | [IA: chat, niveles, planes y topes del mes](ai.md)                                                               |
| Uso y margen de la IA   | `/platform/ai/usage`      | Lo que te cuesta la IA, por empresa                                      | [El uso y el costo de la IA](ai-usage.md)                                                                        |
| Prompts de la IA        | `/platform/ai/prompts`    | Lo que se le dice a la IA                                                | [Los prompts de la IA y la búsqueda por significado](ai-prompts.md)                                              |
| Herramientas de IA      | `/platform/ai-tools`      | Lo que puede hacer un asistente conectado                                | [Herramientas de IA:](ai-tools.md)                                                                               |
| Correo                  | `/platform/email`         | Si el correo funciona, y los anuncios                                    | [Correo y anuncios](email-and-announcements.md)                                                                  |
| Notificaciones          | `/platform/notification`  | Los textos de los avisos                                                 | [Notificaciones: la campana y los textos que escribes](notifications.md)                                         |
| Archivos                | `/platform/files`         | Los archivos de todos                                                    | [Archivos e importaciones: la bandeja de subidas, el botón «Importar» y el almacenamiento](files-and-imports.md) |
| Listas                  | `/platform/lists`         | Las opciones de las listas de tus formularios                            | [Las listas de opciones](lists.md)                                                                               |
| Tareas en segundo plano | `/platform/jobs`          | Lo que está corriendo y lo que falló                                     | [Tareas en segundo plano: «Mis tareas» y las tareas de la plataforma](background-tasks.md)                       |
| Webhooks                | `/platform/webhooks`      | Mandar los eventos del SaaS a otro sistema                               | [Webhooks: conecta tu SaaS con cualquier cosa](webhooks.md)                                                      |
| Registros               | `/platform/logs`          | Los errores, para encontrar qué le pasó a un cliente                     | [Registros, caché y funciones por etapas](logs-cache-and-flags.md)                                               |
| Caché                   | `/platform/cache`         | Vaciar lo que se guarda para ir rápido                                   | [Registros, caché y funciones por etapas](logs-cache-and-flags.md)                                               |
| Funciones por etapas    | `/platform/flags`         | Abrir una función primero a unas personas                                | [Registros, caché y funciones por etapas](logs-cache-and-flags.md)                                               |
| Módulos                 | `/platform/modules`       | Encender o apagar cada parte del SaaS                                    | [El menú, sus grupos y los módulos](menu-and-modules.md)                                                         |

### Usuarios

Quién: los roles de la plataforma que pueden listar usuarios, por ejemplo el super admin.

| Quieres                                               | Haz esto                                                                                                                      |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Crear una cuenta                                      | **Nuevo usuario**: nombre, correo y rol. A la persona le llega un correo con un enlace para elegir la contraseña; dura un día |
| Que alguien no pueda entrar                           | **Desactivar**. Sus sesiones se cierran al momento y no se borra nada. **Activar** la devuelve                                |
| Darle otro rol                                        | Abre a la persona y presiona **Cambiar el rol**. Sus sesiones se cierran, y entra otra vez con el nuevo                       |
| Cerrar una sesión, por ejemplo de un teléfono perdido | Abre a la persona, **Sesiones**, y **Cerrar** o **Cerrar todas las sesiones**                                                 |
| Borrar una cuenta                                     | **Borrar**. Pide escribir una confirmación, porque no hay vuelta atrás                                                        |

No puedes cambiar a las personas de tu nivel o más arriba, ni dar un rol más alto que el tuyo. Para suspender una empresa
entera, usa **Empresas**.

### Auditoría

Quién: los roles con el permiso `audit.get_all`.

Contesta «quién hizo esto, y cuándo». Busca por una persona, elige un tema (entradas, roles, empresas, pagos, la IA) y las
fechas. Toca una línea para verla completa: la persona, la dirección de internet y qué cambió. Nadie puede editarla ni
borrar una línea desde la app.

Para un error que tuvo un cliente, mira en [Registros](logs-cache-and-flags.md): la auditoría guarda lo que hicieron las
personas, y los registros lo que hizo el programa.

## Cuenta

| Pantalla              | Dirección                | Para qué                                                                                     | Guía                                                                     |
| --------------------- | ------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Perfil                | `/account`               | Nombre, foto, teléfono, correo y qué correos recibir                                         |                                                                          |
| Seguridad             | `/account/security`      | Cambiar la contraseña y encender el segundo paso con una app del teléfono                    |                                                                          |
| Sesiones              | `/account/sessions`      | Los dispositivos donde está abierta la cuenta. Cerrar uno, o todos los demás                 |                                                                          |
| Cuentas conectadas    | `/account/connected`     | Entrar con Google y otros. Módulo `oauth`                                                    |                                                                          |
| Empresas              | `/account/companies`     | Las empresas de la persona, y las invitaciones que esperan. Solo con `TENANCY.MODE: "multi"` | [Tipos de SaaS, empresas y roles](saas-and-roles.md)                     |
| Preferencias          | `/account/preferences`   | Idioma, claro u oscuro, y formatos                                                           | [Idiomas](languages.md)                                                  |
| Notificaciones        | `/account/notifications` | Qué avisos recibir, y cómo                                                                   | [Notificaciones: la campana y los textos que escribes](notifications.md) |
| Privacidad            | `/account/privacy`       | Descargar mis datos, lo que acepté y borrar mi cuenta                                        |                                                                          |
| Uso de IA             | `/account/ai`            | Cuánta IA usó esta persona. Módulo `ai`                                                      | [El uso y el costo de la IA](ai-usage.md)                                |
| Lo que la IA recuerda | `/account/memory`        | Leer y borrar lo que la IA guarda de la persona                                              | [Lo que la IA recuerda (memoria entre conversaciones)](ai-memory.md)     |
| Conecta tu IA         | `/account/connect-ai`    | Usar la app desde Claude y otros asistentes. Módulo `mcp`                                    | [Conecta tu IA:](connect-your-ai.md)                                     |
| Webhooks              | `/account/webhooks`      | Mandar los eventos de la persona a otro sistema. Módulo `webhooks`                           | [Webhooks: conecta tu SaaS con cualquier cosa](webhooks.md)              |

**El segundo paso.** En **Seguridad**, la persona lee un código cuadrado con una app como Google Authenticator y escribe
sus 6 dígitos. Después la app da unos códigos de recuperación: son para el día que se pierda el teléfono, así que hay que
guardarlos.

**Borrar la cuenta.** En **Privacidad**, la persona escribe su correo, y la contraseña o un código de la app. Sus datos
personales se borran y no se puede deshacer. Quien es dueño de una empresa con equipo, primero la traspasa o la cierra.

## Sin iniciar sesión

| Pantalla                                 | Dirección               |
| ---------------------------------------- | ----------------------- |
| Tu página pública, si la encendiste      | `/`                     |
| Planes y precios                         | `/pricing`              |
| Registrarse y entrar                     | `/register`, `/sign-in` |
| Olvidé la contraseña                     | `/forgot-password`      |
| Términos y privacidad                    | `/terms`, `/privacy`    |
| El chat de una empresa para sus clientes | `/c/<llave>`            |
