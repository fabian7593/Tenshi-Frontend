# Registros, caché y funciones por etapas

Tres pantallas del super admin, en el menú de la plataforma, dentro de **Operaciones**. Responden tres preguntas de todos
los días de quien maneja un SaaS: _¿qué falló?_ (**Registros**), _¿por qué sigue apareciendo este dato viejo?_ (**Caché**) y
_¿quién tiene la función nueva?_ (**Funciones por etapas**). Cada una existe solo donde el backend tiene su módulo encendido
(**registros**, **cache**, **preferences**).

## Quién ve qué

| Rol                                    | Registros | Caché                                         | Funciones por etapas |
| -------------------------------------- | --------- | --------------------------------------------- | -------------------- |
| **Super admin** (maneja la plataforma) | Sí        | Sí, y **Vaciar** con el permiso para vaciarla | Sí, solo lectura     |
| **Dueño o admin de una empresa**       | No        | No                                            | No                   |
| **Miembro** o **cliente**              | No        | No                                            | No                   |

El admin de una empresa nunca lee los registros de la plataforma, ni los de otra empresa: lo rechaza el backend, no solo el
menú. Una línea del registro puede llevar el correo de cualquier persona y la dirección desde la que entró, así que se queda
con la gente que maneja la plataforma, como en Vercel o Supabase.

**¿Registros o auditoría?** La auditoría responde _quién cambió qué_ (un rol asignado, un plan cambiado), y los registros
responden _qué pasó en el servidor_ (un error, una llamada rechazada). Las dos son de la plataforma; los registros son solo
para el super admin.

## Registros

_Ejemplo._ La dueña de una tienda le escribe a soporte: «No puedo pagar». El super admin abre **Registros**, escribe el correo
de la dueña en **Persona**, elige ayer en **Desde** y encuentra la línea **Error · El proveedor de pagos no respondió** a
las 15:20. El proveedor estaba caído; no hay nada que arreglar en la plataforma.

Cada fila dice, en palabras: **cuándo**, el **nivel**, **qué pasó** y **quién** (o «Nadie con sesión»). Buscas por:

- **Nivel**: **Error** (algo falló y alguien lo vio fallar), **Aviso** (un rechazo: una contraseña equivocada, una página
  que no existe, demasiadas solicitudes), **Info** (todo lo demás).
- **Texto**, en la caja de búsqueda: las palabras que ves en la pantalla, o las del servidor.
- **Desde** y **Hasta**: días completos, en la zona horaria de la app.
- **Persona**: el nombre o el correo, o parte de ellos, y la lupa. En el menú de una fila, **Ver solo a esta persona** hace
  lo mismo.
- **Tareas automáticas**: las que salieron bien quedan fuera, porque corren cada minuto y taparían lo demás; este filtro las
  trae. Una que falló siempre está.

Lo que pasa todos los días se dice en tu idioma («Entró a su cuenta», «Intentó entrar con una contraseña equivocada»). Lo
demás sale como lo escribió el servidor, en inglés, y sus detalles lo dicen.

Las líneas más nuevas salen primero. **Ver detalles** abre la línea a un lado; la función, la parte del servidor, el
código de respuesta, la dirección y el dispositivo quedan plegados en **Detalles técnicos**, para cuando tu desarrollador
los pida.

**¿Cuánto tiempo se guardan los registros?** Lo que tu backend los guarde: la pantalla solo lee, y el backend no borra las
líneas viejas por sí solo. Tu desarrollador elige qué se registra (los ajustes `LOG` del backend) y programa una
limpieza.

## Caché

La caché son datos que el servidor tiene a mano para que las páginas carguen más rápido: lo que puede hacer cada rol, las
listas de los formularios, los números de las métricas, las respuestas de la IA. La pantalla muestra cada parte en
palabras simples, qué guarda, y qué tan seguido la respuesta estaba lista («Lista el 92 % de las veces»). También dice
dónde vive la caché: en la memoria de este servidor, o en Redis, compartida por todos los servidores.

**Vaciar** vacía una parte. Es seguro: no se pierde nada y se vuelve a llenar sola. Antes de vaciar, dice qué irá más
lento por un momento, por ejemplo «cada página vuelve a leer los permisos de la persona».

**¿Cuándo la vacío?** Casi nunca: la plataforma vacía sola lo que cambia. Vacía una parte cuando tu desarrollador cambió
datos directamente en la base de datos (un rol, una lista de opciones) y las pantallas siguen mostrando lo viejo. Vaciar
**Respuestas de la IA** hace que las preguntas repetidas vuelvan a costar.

## Funciones por etapas

Una función por etapas se enciende poco a poco: primero para tu equipo, luego para algunas personas, luego para todos. Los
productos grandes lo hacen todo el tiempo (GitHub, Vercel y Linear lanzan así la mayoría de sus funciones).

La pantalla lista cada una de tu proyecto, **solo lectura**, cada uno descrito en palabras:

- **Encendido para todos.** / **Apagado para todos.**
- **Encendido para el rol Administrador, 2 personas elegidas a mano, o el 20 % de la gente.**

Lo que da un plan no está aquí: se ve y se cambia en el plan ([Planes y precios](plans-and-prices.md)).

Nunca muestra quiénes son las personas elegidas, solo cuántas. Las funciones que venden los planes tienen nombre en cinco idiomas;
las de tu proyecto toman el nombre y la descripción que escribas en `FEATURE_FLAGS` (`NAME`, `DESCRIPTION`), un texto o uno por idioma.

**¿Por qué no las puedo cambiar aquí?** Viven en la configuración del proyecto (`FEATURE_FLAGS` del backend),
así cada cambio se revisa como el código y nadie enciende media función por error. Pídele a tu desarrollador que cambie
uno; la pantalla muestra el estado nuevo en cuanto el backend lo lee.

**¿Cuál elijo? Un flag o un plan.**

- **Un flag** para una función que _todavía no está lista para todos_: ves cómo le va con unas pocas personas antes de
  encenderla para todos.
- **Un plan** para una función que _ya está lista_ y que solo pagan algunos clientes. Un flag puede decir «solo en el
  plan Pro» mientras la pruebas, y después el plan la incluye para siempre.
