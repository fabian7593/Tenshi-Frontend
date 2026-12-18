# Completar con IA: un formulario lleno a partir de una frase

**Completar con IA** es un botón dentro de un formulario. La persona escribe lo que necesita con sus palabras, la IA propone un valor
para cada campo, y la persona decide cuáles se quedan. **Nunca guarda**: el formulario se guarda con su botón de siempre.

En la plantilla está en las notificaciones de la plataforma (`/platform/notification/new`, y al editar una), donde más ayuda: una
frase se convierte en los textos en los cinco idiomas. Es una pieza genérica, así que cualquier formulario de tu app puede tenerla
([cómo](#agregarla-a-un-formulario-de-tu-app)).

Necesita el módulo **ai** del backend, los permisos `ai.create` y `ai.get_all`, y el permiso del propio formulario: nadie llena con
la IA un formulario que no podría llenar a mano.

> **¿Así lo hacen los demás?** Sí. Google Docs tiene «Ayúdame a escribir», y Notion y HubSpot tienen lo mismo: una frase, una propuesta
> marcada, y aceptar o descartar. La diferencia aquí: llena un formulario entero, campo por campo, y no un solo texto.

## Un ejemplo pequeño

Marco escribe las notificaciones de la plataforma. Panadería Luna quiere dar la bienvenida a sus clientes nuevos en cinco idiomas.

1. Abre **Notificación nueva** y pulsa **Completar con IA**.
2. En **Describe lo que necesitas** escribe: «Dale la bienvenida a los clientes nuevos de Panadería Luna y cuéntales que el pan tiene
   10 % de descuento esta semana».
3. **Escribir una propuesta**. Puede tardar hasta un minuto, y el formulario sigue abierto mientras tanto.
4. Dice: «La IA sugirió 5 campos. Están marcados en el formulario.» Cada campo sugerido tiene un marco, las palabras
   **Sugerido por la IA** y dos botones, para aceptarlo o para descartarlo. Las pestañas de los idiomas también lo dicen.
5. Pulsa **Revisar campo por campo**, lee el asunto en los cinco idiomas a la vez, lo acepta, y descarta el texto del correo porque
   prefiere el suyo.
6. Escribe el código `LUNA_WELCOME` y pulsa **Crear**. Solo entonces se guarda, en los cinco idiomas.

Si hubiera pulsado **Descartar**, el formulario estaría como antes.

**Quién lo paga.** Las notificaciones son una pantalla de la plataforma, así que la plataforma paga la IA: no se pide un plan y
ninguna empresa gasta créditos. En un formulario de tus clientes es una pregunta como las del chat, y la misma frase termina con
«Usó 3 créditos.»

## El panel, paso a paso

| Lo que ves                            | Para qué sirve                                                                                                               |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Describe lo que necesitas**         | La frase, hasta 4000 caracteres. Lo que ya está escrito en el formulario va con ella y se queda, a menos que pidas cambiarlo |
| **Escribir una propuesta**            | Le pregunta a la IA. En un formulario de un cliente usa créditos, como el chat                                               |
| **Revisar campo por campo**           | Un campo a la vez, en todos sus idiomas, con lo que dice ahora junto a lo sugerido. **Aceptar y seguir** o **Descartar**     |
| **Aceptar todo**                      | Todo se queda en el formulario. Todavía no se guarda                                                                         |
| **Descartar**                         | Todo lo sugerido se va                                                                                                       |
| El marco de un campo                  | Lo sugerido que aún no se decide. Escribir en el campo cuenta como aceptarlo: ya es tu texto                                 |
| **Acepta o descarta lo que sugirió…** | Mientras algo no esté decidido, el botón de guardar espera. Así nadie guarda sin querer un texto que nadie leyó              |

Lo que la propuesta **no** toca: los campos de los que tu frase no dice nada, y aquellos donde dice lo mismo que ya tienes.

**Cuando no funciona.** Sin créditos, o pasado el tope del mes, se abre la ventana de los créditos como en el chat, y tu frase sigue
escrita. Si la IA no pudo seguir el formulario, te pide que lo digas de otra forma. Si el backend no responde, el formulario
funciona como sin la IA.

## Las notificaciones, con y sin ella

| Tu plataforma                       | La página de una notificación nueva                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Varios idiomas                      | Un formulario con una pestaña por idioma. El idioma por defecto es obligatorio; los demás pueden esperar. **Crear** los guarda juntos |
| Un idioma, con **Completar con IA** | El mismo formulario, sin pestañas                                                                                                     |
| Un idioma, sin la IA                | El formulario generado, como antes                                                                                                    |

Al editar una, aparece el botón **Guardar todo** en cuanto hay dos cosas o más sin guardar (dos idiomas, o un idioma y el tipo), para
que nadie vaya pestaña por pestaña.

Los avisos que la plataforma manda sola (un cobro, una prueba que termina) no lo tienen: sus textos tienen espacios que llena el código.

## ¿Cuál elijo?

| Quieres                                                | Usa                                                            |
| ------------------------------------------------------ | -------------------------------------------------------------- |
| Llenar un formulario: muchos campos, o muchos idiomas  | **Completar con IA** en ese formulario                         |
| Un texto para copiarlo en otro lado                    | El [chat](ai.md)                                               |
| El mismo texto una y otra vez, cambiando unas palabras | Una [tarea en tarjeta](ai.md), con sus espacios                |
| Que la IA cambie los datos sola, con tu aprobación     | El [chat con la app](ai.md), que pregunta antes de cada cambio |

**¿Y para tu SaaS: quién lo tiene?**

| Quieres                    | Cambia en el backend                            | Lo que ve la persona                                             |
| -------------------------- | ----------------------------------------------- | ---------------------------------------------------------------- |
| Que lo tengan todos        | Nada: así viene cuando no hay planes            | El botón                                                         |
| Venderlo con un plan       | `complete` en `AI.PLAN_FEATURES` (ya viene ahí) | Sin eso en el plan, una línea dice que un plan superior lo tiene |
| Que no lo tenga nadie      | `AI.FEATURES.COMPLETE: false`                   | Nada                                                             |
| Que lo pague la plataforma | `platform: true` al registrar ese formulario    | El botón, sin plan y sin créditos                                |

Usa `platform: true` solo en las pantallas de quien maneja el SaaS. Ejemplo: en un SaaS para restaurantes, «Escribir un aviso para
todos» es de la plataforma; «Escribir la descripción de un plato» es del cliente, que la paga con los créditos de su plan.

## Agregarla a un formulario de tu app

Son dos partes: el backend dice qué campos puede proponer la IA, y la web pone el botón.

**1. En el backend**, registra el formulario donde carga su módulo. Los nombres son los del cuerpo de la ruta que lo guarda.

```ts
import { registerAIForm } from "@TenshiJS/ai/forms/AIForms";

registerAIForm({
  key: "product.record",
  module: "product",
  permission: "product.create",
  description: "A product of the catalog of a shop",
  fields: [
    {
      name: "name",
      type: "text",
      maxLength: 80,
      translatable: true,
      description: "The name, as a customer reads it",
    },
    {
      name: "details",
      type: "long_text",
      maxLength: 600,
      translatable: true,
      description: "Two or three sentences that sell it",
    },
    {
      name: "price",
      type: "number",
      minimum: 0,
      description: "The price, only if the person says it",
    },
    {
      name: "category",
      type: "choice",
      options: ["bread", "cakes"],
      description: "Where it goes in the catalog",
    },
  ],
});
```

| Tipo                 | Para                                                |
| -------------------- | --------------------------------------------------- |
| `text`, `long_text`  | Una línea, o varias. Con `maxLength`                |
| `number`, `integer`  | Una cantidad, con `minimum` y `maximum`             |
| `boolean`            | Un interruptor                                      |
| `date`               | Un día                                              |
| `choice`             | Una de sus `options`                                |
| `list`               | Varios textos cortos                                |
| `translatable: true` | Cualquier texto de esos, uno por cada idioma activo |

Nunca registres una contraseña, una tarjeta ni un campo que dé un permiso: lo que no está registrado, la IA no lo ve ni lo propone.

**2. En la página** (servidor), pregunta si esta persona puede usarla, y pásale la respuesta al formulario:

```tsx
import { aiOfferOf } from "@/features/ai-complete/server";

const offer = await aiOfferOf(session, context, "product.record");
return <ProductForm offer={offer} />;
```

**3. En el formulario** (navegador), un hook, un panel y un marco alrededor de cada campo:

```tsx
const ai = useAiComplete({
  offer,
  values: { name: names, price },
  onAccept: (accepted) => {
    if (isTexts(accepted.name)) setNames({ ...names, ...accepted.name });
    if (typeof accepted.price === "number") setPrice(accepted.price);
  },
});
const suggested = ai.suggested("price");

<AiComplete
  ai={ai}
  labels={{ fieldOf: (name) => t(`fields.${name}`) }}
  example={t("aiExample")}
/>
<AiField ai={ai} name="price" label={t("fields.price")}>
  <NumberField
    label={t("fields.price")}
    locale={locale}
    value={typeof suggested === "number" ? suggested : price}
    onValueChange={(next) => {
      ai.edited("price");
      setPrice(next);
    }}
  />
</AiField>
<Button type="submit" disabled={ai.pending.length > 0}>{t("save")}</Button>
<AiPendingNote shown={ai.pending.length > 0} />
```

| Pieza                           | Lo que hace                                                              |
| ------------------------------- | ------------------------------------------------------------------------ |
| `aiOfferOf`                     | Si hay botón, solo la línea del plan, o nada                             |
| `useAiComplete`                 | Guarda lo sugerido aparte del formulario, hasta que la persona decide    |
| `ai.suggested(name, language?)` | El valor sugerido, para mostrarlo en el campo. `undefined` cuando no hay |
| `ai.edited(name, language?)`    | La persona escribió encima: ya no es una sugerencia                      |
| `<AiField>`                     | El marco, las palabras y los dos botones de un campo                     |
| `<AiComplete>`                  | El botón, el panel y la revisión                                         |
| `<AiPendingNote>`               | Por qué espera el botón de guardar                                       |

Un formulario sin oferta (`null`) no dibuja nada extra, así que lo escribes una sola vez para todos los proyectos.

## Lo que te protege

- **Es solo una propuesta.** Lo que escribe la IA entra en los campos como texto. El formulario se revisa y se guarda como si la
  persona lo hubiera escrito: los mismos límites, el mismo permiso, la misma ruta.
- **Solo los campos del formulario.** El servidor lee otra vez el formulario registrado, envía solo sus campos y recibe solo sus
  campos, con su tipo, sus opciones y su largo. Lo demás se descarta, haya enviado lo que haya enviado el navegador.
- **Nada escondido.** Cada campo sugerido está marcado, y lo que la IA escribió en un idioma de otra pestaña se marca también en esa
  pestaña.

## Dónde mirar en el código

| Qué                                                   | Dónde                                                                                   |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Qué es una propuesta, qué cambia y cuánto costó       | `src/features/ai-complete/rules.ts`                                                     |
| El hook, y las piezas                                 | `src/features/ai-complete/use-ai-complete.ts`, `src/features/ai-complete/components/`   |
| La acción, y las llamadas al backend                  | `src/features/ai-complete/actions/complete.ts`, `src/features/ai-complete/dal/forms.ts` |
| La notificación: del formulario del backend al editor | `src/features/notification/ai-template.ts`                                              |
| Una notificación nueva, y guardar varios idiomas      | `template-creator.tsx` de `src/features/notification/components/`, `template-save.ts`   |
| El formulario en el backend                           | `tenshi/builtin/notification/utils/NotificationTemplateForm.ts`                         |
| Las pruebas en el navegador                           | `e2e/ai-complete.spec.ts`, con `e2e/mock-backend/ai-complete.ts`                        |
