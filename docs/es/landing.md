# La página de presentación (landing), `/`

La landing es la página pública de tu SaaS: lo que ve una persona antes de tener una cuenta. Dice qué vendes y tiene un solo
botón. Viene lista, con cuatro tipos, y está **apagada** hasta que la pidas: sin ella, la dirección de tu app abre el inicio de
sesión, como siempre.

> **¿Necesito una?** Sí, si le vendes a gente que todavía no te conoce. No, si es una herramienta para la gente de una sola
> empresa, o si ya tienes un sitio web: pon en él un enlace a `/sign-in` o a `/register`.

## La manera rápida

Con Claude Code, escribe `/tenshi-frontend-landing`. Te pregunta qué vendes, a quién y cómo compra la gente, te recomienda un tipo,
escribe los textos contigo y los revisa. A mano es un comando y un archivo:

```bash
npm run tf -- landing --type=self-service
```

Enciende la landing y escribe `content/landing/es.json` (y uno por cada idioma de tu app) con textos de muestra. Cámbialos por
los tuyos, ejecuta `npm run tf -- config check` y abre `/` sin iniciar sesión.

## Los cuatro tipos. ¿Cuál elijo?

| Tipo           | Para qué                                                | Qué muestra primero                                    | El botón                     |
| -------------- | ------------------------------------------------------- | ------------------------------------------------------ | ---------------------------- |
| `self-service` | La gente compra sola, con el precio a la vista          | Una ventana de tu app, con el ejemplo de un día        | Crea tu cuenta               |
| `demo`         | Es caro, o es para empresas: quieren hablar con alguien | Una frase de lado a lado, y un tablero de quién ve qué | Pide una demo                |
| `ai`           | El producto es lo que responde la IA                    | Una pregunta, su respuesta y la frase de donde salió   | Crea tu cuenta               |
| `waitlist`     | Todavía no está listo                                   | Una frase sobre el color de tu marca, y un solo campo  | Entrar en la lista de espera |

**¿Cuál elijo?** El que se parece a cómo van a comprar tus **próximos diez clientes**.

- _Una agenda para peluquerías de 15 dólares al mes._ Miran, entienden y pagan: `self-service`.
- _Un sistema para clínicas de 200 personas._ Nadie lo compra sin verlo con su propio caso: `demo`.
- _Un asistente que responde con los documentos de la empresa._ Una buena respuesta lo explica mejor que diez frases: `ai`.
- _Todavía lo estás construyendo y quieres saber a quién le interesa:_ `waitlist`. El día que abras, lo cambias por otro tipo
  con un comando; los correos se quedan en tu lista.

> **¿Así lo hacen los demás?** Sí. Los productos que la gente compra sola muestran los precios en la página (Notion, Canva);
> los de empresas grandes te piden hablar con ellos (Workday); uno nuevo empieza con una lista. Lo que todos comparten es un solo
> botón por página.

## Los textos

Están en `content/landing/<idioma>.json`, un archivo por idioma con las mismas partes. Se leen cuando alguien pide la página, así
que cambiarlos no necesita compilar (en producción, reiniciar).

| Parte       | Qué es                                                                                  | Tipos que la usan de fábrica |
| ----------- | --------------------------------------------------------------------------------------- | ---------------------------- |
| `seo`       | El título y la descripción para los buscadores y los enlaces que la gente comparte      | Todos                        |
| `action`    | Las palabras del botón. Sin ella: «Crea tu cuenta», «Pide una demo»…                    | Todos                        |
| `hero`      | La primera frase (`title`), una más (`body`) y una nota pequeña (`note`)                | Todos                        |
| `preview`   | El ejemplo de la ventana: su menú, su lista y el nombre del gráfico                     | `self-service`               |
| `access`    | El ejemplo del tablero: los roles, las partes de tu producto y qué puede hacer cada rol | `demo`                       |
| `example`   | La pregunta, la respuesta y su fuente                                                   | `ai`                         |
| `benefits`  | Qué gana la gente, de dos a seis. Cada uno puede llevar un dibujo pequeño (`piece`)     | `self-service`, `ai`         |
| `steps`     | Cómo funciona o cómo se empieza                                                         | `self-service`, `demo`       |
| `audience`  | Para quién                                                                              | `demo`                       |
| `plans`     | El título de los precios. Los planes salen de **Planes y precios**                      | `self-service`, `ai`         |
| `security`  | Qué protege los datos                                                                   | `demo`                       |
| `questions` | Lo que la gente pregunta antes de comprar                                               | Todos menos `waitlist`       |
| `form`      | El título del formulario                                                                | `demo`, `waitlist`           |
| `closing`   | La última frase, con el botón otra vez                                                  | `self-service`, `ai`         |

- `{name}` es el nombre de tu producto (`BRAND.NAME`): escríbelo así y se cambia en un solo lugar.
- Una parte que borras no sale en la página. Un idioma sin archivo muestra los textos del idioma principal.
- Cada texto tiene el largo que el diseño aguanta: `config check` dice cuál se pasó y cuántas letras caben.
- Mientras el archivo tenga los textos de muestra, a los buscadores se les pide que no la muestren.

**Solo lo que es verdad.** La página no tiene lugar para opiniones de clientes, números ni logos de empresas, a propósito: un
producto nuevo no los tiene, e inventarlos es una mentira que se nota. Los ejemplos dicen **Ejemplo**.

### Qué puedes decir de la seguridad

Lo que Tenshi ya trae. Di solo lo que tu producto tiene encendido:

| Puedes escribir                                                | Es verdad cuando                                                              |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Cada rol ve y cambia solo lo que tú decides                    | Siempre: roles y permisos ([SaaS y roles](saas-and-roles.md))                 |
| Un registro de qué se hizo, quién y cuándo                     | Siempre: la auditoría                                                         |
| Verificación en dos pasos                                      | `FEATURES.TWO_FACTOR` está encendido y el backend la ofrece                   |
| Cada persona ve y cierra sus sesiones                          | `FEATURES.SESSIONS_PAGE` está encendido                                       |
| Tus datos se pueden descargar y borrar                         | `FEATURES.PRIVACY_PAGE` está encendido                                        |
| Copias de seguridad, un país para los datos, una certificación | Solo si **tú** las tienes: dependen de dónde y cómo lo instales, no de Tenshi |

## La configuración, `LANDING`

En `tenshi-frontend-config.json`. La escribe el comando; también se puede cambiar a mano (necesita compilar de nuevo).

| Clave      | Valores                                                                                                      | Qué significa                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `ENABLED`  | `true` o `false` (de fábrica)                                                                                | `/` muestra la landing a quien no tiene sesión, o va al inicio de sesión     |
| `TYPE`     | `self-service` (de fábrica), `demo`, `ai`, `waitlist`                                                        | El tipo: su aspecto, cómo abre, sus secciones y su botón                     |
| `HERO`     | `auto` (de fábrica), `window`, `statement`, `conversation`, `poster`                                         | Cómo abre. `auto` es la del tipo                                             |
| `SECTIONS` | Una lista de `benefits`, `steps`, `example`, `audience`, `plans`, `security`, `questions`, `form`, `closing` | Las secciones que siguen, en tu orden. Sin ella, las del tipo                |
| `IMAGE`    | `/archivo.png` de `public/`, 1200 x 630                                                                      | La imagen de los enlaces que la gente comparte. Sin ella, el icono de la app |

```bash
npm run tf -- landing --type=demo                          # otro tipo, con sus propias secciones
npm run tf -- landing --sections=steps,plans,questions     # menos secciones, u otro orden
npm run tf -- landing --hero=statement                     # otra apertura
npm run tf -- landing --off                                # sin landing; los textos se quedan
```

Los colores, el logo, el nombre y las letras son los de tu marca ([Plantillas](templates.md)): la página no tiene colores propios, así
que al cambiar la marca cambia la landing, en claro y en oscuro.

## Quién la ve

| Quién                                                                                      | Qué ve en `/`                                        |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| Un visitante, en la dirección de tu app                                                    | La landing                                           |
| Una persona con la sesión abierta                                                          | La app, como siempre                                 |
| Cualquiera en [el dominio propio de una empresa](branding-and-agency.md#tu-propio-dominio) | El inicio de sesión de esa empresa: es suyo, no tuyo |

Cada idioma tiene su dirección: `/es`, `/pt-BR`, `/ja`… Son la misma página, y a los buscadores se les avisa de todas. `/` usa el
idioma del visitante. Quien eligió un idioma en su cuenta lo conserva.

## El formulario y los contactos

`demo` y `waitlist` piden un correo. Necesitan el módulo **leads** del backend; en la carpeta del backend:

```bash
npm run tenshi module enable leads
npm run tenshi migrate run
```

Sin él no se rompe nada: el botón pasa a ser «Crea tu cuenta».

- La demo pide el correo y el nombre, y la empresa y un mensaje si la persona quiere. La lista de espera pide solo el correo.
- Debajo del formulario una línea dice para qué se usa el correo, con el enlace a tu página de privacidad. Ten una:
  [Términos y privacidad](checkout.md#términos-y-privacidad).
- Al enviarlo, sale un agradecimiento en el mismo lugar. Dice lo mismo si ese correo ya estaba: nadie puede averiguar quién está
  en tu lista.
- Robots: hay un campo que la gente no ve. Lo que manda un robot se ignora, y cada visitante puede enviar cinco formularios cada
  diez minutos.

Te llega un aviso (en la campana y por correo) por cada demo, y como mucho uno al día por la lista de espera. Los contactos están
en **Plataforma** → **Contactos**:

1. Busca por nombre, correo o empresa, y filtra por tipo y por estado.
2. Abre uno: lo que escribió, el botón para contestarle por correo, el **estado** (nuevo, contactado, ganado, perdido) y tus
   **notas**.
3. **Eliminar** borra a la persona para siempre. Es lo que haces cuando alguien lo pide. Además, los contactos se borran solos
   después de un año (`LEADS.KEEP_DAYS` en el backend).

Solo ve la página un rol con `lead.get_all`; cambiar necesita `lead.update` y borrar, `lead.delete`. El super admin tiene los tres.

## Conviene saber

- **Es liviana.** La página se dibuja en el servidor y casi no lleva JavaScript: el menú, el idioma, el tema y el formulario. No
  carga ninguna imagen, script ni letra de nadie más.
- **No mide nada**, y su única cookie es la del idioma. Si le agregas analítica, muchos países piden avisarle antes a la gente.
- **Un sitio aparte.** Si un día quieres una página de muchas secciones, un blog o un equipo que escribe, haz un sitio aparte y
  apaga esta. Esta es para el día que empiezas.
