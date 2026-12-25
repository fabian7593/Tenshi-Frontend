# El menú, sus grupos y los módulos, `/platform/modules`

Un SaaS crece: el menú de la plataforma de un Tenshi nuevo ya tiene unas veinte entradas. Por eso el menú se pliega en
grupos, y lo que está apagado simplemente no está.

## Los grupos del menú

El menú de la plataforma (el super admin) tiene cinco grupos. Cada uno se pliega, y el menú lo recuerda para cada
persona (una cookie, por un año):

| Grupo         | Qué tiene adentro                                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Personas      | Usuarios, roles, empresas                                                                                                           |
| Negocio       | Planes, suscripciones, pagos, cupones, créditos, métricas                                                                           |
| IA            | La IA, sus prompts, su uso, la búsqueda                                                                                             |
| Operaciones   | Tareas en segundo plano, archivos, listas de opciones, correo y notificaciones, auditoría, registros, caché, feature flags, módulos |
| Integraciones | Webhooks, herramientas de IA                                                                                                        |

Tres reglas lo mantienen tranquilo:

- **Un grupo con una sola entrada muestra la entrada sola**, y un grupo vacío no aparece.
- **El grupo que tiene la página en la que estás nunca se pliega**, así siempre ves dónde estás.
- **Lo técnico vive en Integraciones**, como la sección para quien programa de los productos grandes: quien no lo
  necesita nunca se topa con eso.

El menú de una empresa tiene un grupo, **Integraciones**: sus webhooks y **Conecta tu IA** (si su gente puede conectar
su propio asistente). Lo ven su dueño y sus administradores; el resto del equipo no.

Ctrl+K encuentra cualquier pantalla, así que nadie tiene que aprenderse el menú: también las pestañas dentro de una
página, como **Seguridad** o **Preferencias** de la cuenta. Una página que es pestaña de otra se declara con `parent`
(por ejemplo `parent: "account.home"`), así la búsqueda la encuentra por su propio nombre. Cuando el menú es más largo
que la pantalla, se mueve solo hasta la página abierta.

**Para quien programa.** Una entrada dice su grupo en su `nav.ts` con `group` (`people`, `business`, `ai`,
`operations`, `integrations`); una entrada sin grupo aparece antes de los grupos. Los nombres de los grupos están en
`shell.groups` de los textos.

## Los módulos: solo para ver

**Plataforma › Operaciones › Módulos** muestra cada parte de la aplicación y si está encendida, desde cuándo, qué
necesita y si sus datos se conservan mientras está apagada. Es solo para ver: quien construye la aplicación enciende y
apaga los módulos en su configuración, y el cambio funciona sin reiniciar. La guía del backend «Quién decide qué»
explica por qué, con los cuatro niveles (el proyecto, el super admin, una empresa, una persona).

| Lo que dice la página  | Qué quiere decir                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| Encendido              | Funciona ahora. Sus pantallas se ven para las personas cuyo rol lo permite               |
| Apagado                | No existe para nadie: ni menú, ni página, ni API. Sus datos se quedan                    |
| Encendido al reiniciar | Se encendió después de que la aplicación arrancó; funciona a partir del próximo reinicio |
| No se usa aquí         | Solo funciona en un SaaS con empresas, y este funciona sin ellas                         |
| Siempre encendido      | Una parte del núcleo: la configuración no la puede apagar                                |

Quién la ve: el super admin (el permiso `module.read`). El administrador de una empresa, nunca.

## Apagado quiere decir en ninguna parte

Cuando un módulo está apagado, la web no lo muestra: ni en el menú, ni en Ctrl+K, ni un botón, y su página responde
«Página no encontrada» (404), como si nunca hubiera existido. Cada entrada del menú dice su módulo (`module` en su `nav.ts`), y la web la esconde cuando el backend dice que
el módulo está apagado. La web nunca enciende nada por su cuenta.

Dos pruebas lo mantienen cierto:

- `src/features/switches.ts` lista cada módulo del backend con las pantallas que trae. Su prueba falla cuando una
  entrada del menú no dice su módulo, o nombra uno que no está en la lista.
- `e2e/switches.spec.ts` apaga cada módulo en el backend de pruebas y revisa el menú, Ctrl+K y la página.
