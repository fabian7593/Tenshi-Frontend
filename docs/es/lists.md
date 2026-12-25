# Las listas de opciones, `/platform/lists`

Muchos formularios piden elegir: el tipo de una mascota, el motivo de una visita, de dónde llegó un cliente. Cuando es quien
maneja el SaaS el que decide esas opciones, viven en una **lista**. Esta pantalla edita las listas, sin una versión nueva de
la app y sin un programador.

## ¿Cuál elijo?

Un campo con opciones puede ser tres cosas. Pregunta **quién cambia las opciones**:

| Quién decide                                                            | Qué es                              | Ejemplo                                            | Dónde se cambia                               |
| ----------------------------------------------------------------------- | ----------------------------------- | -------------------------------------------------- | --------------------------------------------- |
| **El programa**: hace algo distinto con cada valor                      | Una lista fija (`options`)          | El estado de un pedido: pendiente, pagado, enviado | En el código, con una versión nueva           |
| **Quien maneja el SaaS**: solo clasifica, y es igual para todos         | Una lista de esta pantalla (`list`) | Tipos de mascota: perro, gato, ave                 | **Plataforma › Listas**, y se ve de inmediato |
| **Cada empresa**: cada una tiene las suyas, y nadie ve las de las demás | Una tabla propia (`--belongs-to`)   | Los servicios de una barbería, sus sucursales      | En la pantalla de esa tabla                   |

_Ejemplo._ Una app para clínicas veterinarias. "En espera, en consulta, terminada" es fija: la app manda el aviso cuando una
visita termina. "Perro, gato, ave" es una lista: el día que una clínica pida conejos, agregas **Conejo** aquí y todas las
clínicas lo tienen. Los veterinarios son una tabla: cada clínica escribe los suyos.

¿No sabes cuál? Empieza con una lista. Se cambia en un minuto, y nadie tiene que publicar nada.

Cómo escribe cada una un desarrollador está en la documentación del backend, "Fechas, y campos con valores fijos". Cómo las
dibujan las pantallas está en [En qué se convierte cada campo](generator.md#en-qué-se-convierte-cada-campo).

## Quién la ve

Solo el **super admin** (la persona que maneja la plataforma), en **Plataforma › Operaciones › Listas**, donde el backend
tiene encendido el módulo **udc**. El dueño, el admin y los miembros de una empresa nunca ven esta pantalla: solo eligen las
opciones en sus formularios. Un rol de la plataforma con el permiso de leer las listas las ve, y cada botón (agregar, editar,
quitar) necesita su propio permiso.

## Las listas

Cada tarjeta dice el nombre de la lista, cuántas opciones tiene, y **Ningún formulario la usa** cuando es así: sigue ahí
porque una persona escribió opciones en ella, o porque el formulario que la usaba ya no está. Las listas vienen de los módulos
de la app: esta pantalla edita lo que tienen adentro, no crea listas nuevas.

## Las opciones de una lista

Abre una lista y sus opciones aparecen en el orden en que la gente las ve en un formulario.

| Qué haces              | Cómo                                                                 | Qué pasa                                                                                                                                                                     |
| ---------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Agregar una**        | **Agregar opción**, y escribe su nombre. Lo demás es opcional        | Queda al final, y los formularios la ofrecen de inmediato                                                                                                                    |
| **Decirla en idiomas** | Las pestañas debajo del nombre, una por cada idioma de la plataforma | Cada persona la lee en su idioma. Sin traducción lee el nombre original                                                                                                      |
| **Cambiar su nombre**  | **Editar**                                                           | Lo que ya la tiene también muestra el nombre nuevo                                                                                                                           |
| **Moverla**            | Las flechas de su fila, con el ratón, un dedo o el teclado           | Se guarda de inmediato; si no se puede guardar, vuelve el orden de antes y te lo dice                                                                                        |
| **Quitarla**           | **Quitar**. Pregunta primero                                         | Los formularios dejan de ofrecerla. **Lo que ya la tiene la conserva y sigue mostrando su nombre**, y se puede guardar otra vez con ella. Si agregas el mismo nombre, vuelve |

- Dos opciones de una lista no pueden tener el mismo nombre: nadie podría distinguirlas.
- La descripción es una nota para ti. Quien llena los formularios no la ve.
- Nadie escribe ni ve un código. La app crea uno para cada opción y nunca cambia, por eso el nombre sí puede cambiar.

## Qué ve la gente en un formulario

- Una lista con las opciones activas, en tu orden. Un campo opcional también ofrece **Ninguno**.
- Un registro con una opción que quitaste la conserva en su formulario, en la lista, en el detalle y en el filtro, con su nombre.
- Una lista sin opciones dice que las agrega la persona que administra la plataforma.
- Si el módulo está apagado o las opciones no llegan, la pantalla igual abre y lo dice. Los registros que tienen una opción
  dicen **Nombre no disponible** y no pierden nada.

## Para desarrolladores

- La pantalla es `src/features/lists`. Lo que necesitan un formulario, una lista y un detalle es `src/lib/lists` (`nameIn`,
  `filterOptions`), `fieldLists()` de `@/features/lists/server` y `ListSelect` de `src/components/ui`. El generador los escribe por ti.
- Una pantalla hecha a mano usa las mismas tres piezas:

  ```tsx
  const lists = await fieldLists(access, { kind: "PET_KIND" }, [pet]); // en el servidor, con lo que hay en la pantalla
  <ListSelect
    {...control}
    name="kind"
    label={t("kind")}
    value={kind}
    onValueChange={setKind}
    list={lists.kind}
  />; // en el formulario
  nameIn(lists.kind, pet.kind); // donde se lee el nombre
  ```

- Las opciones se piden una vez por cada lista y página, en el idioma de quien lee (`GET /udc/options?type=`), y cualquier
  persona con sesión puede leer las que usa un formulario.
