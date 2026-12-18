# Complete with AI: a form filled from one sentence

**Complete with AI** is a button inside a form. The person writes what they need in their own words, the AI proposes a value for each
field, and the person decides which ones stay. **It never saves**: the form is saved with its usual button, as always.

In the template it is in the notifications of the platform (`/platform/notification/new`, and when one is edited), where it helps the
most: one sentence becomes the texts in the five languages. It is a generic piece, so any form of your app can have it
([how](#adding-it-to-a-form-of-your-app)).

It needs the module **ai** of the backend, the permissions `ai.create` and `ai.get_all`, and the permission of the form itself:
nobody fills with the AI a form they could not fill by hand.

> **Is this how the others do it?** Yes. Google Docs has «Help me write» and Notion and HubSpot have the same: a sentence, a proposal
> that is marked, and accept or discard. The difference here: it fills a whole form, field by field, and not only one text.

## A small example

Marco writes the notifications of the platform. Panadería Luna wants to welcome its new clients in five languages.

1. He opens **New notification** and presses **Complete with AI**.
2. In **Describe what you need** he writes: «Welcome the new clients of Panadería Luna and tell them that bread is 10% off this week».
3. **Write a proposal**. It can take up to a minute, and the form stays open meanwhile.
4. It says: «The AI suggested 5 fields. They are marked in the form.» Each suggested field has a frame, the
   words **Suggested by the AI** and two buttons, to accept it or to discard it. The tabs of the languages say it too.
5. He presses **Review field by field**, reads the subject in the five languages at once, accepts it, and discards the text of the
   email because he prefers his own.
6. He writes the code `LUNA_WELCOME` and presses **Create**. Only then it is saved, in the five languages.

If he had pressed **Discard**, the form would be as it was before.

**Who pays it.** The notifications are a screen of the platform, so the platform pays the AI: no plan is asked and no company spends
credits. In a form of your customers it is a question like the ones of the chat, and the same sentence ends with «It used 3 credits.»

## The panel, step by step

| What you see                       | What it is for                                                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Describe what you need**         | The sentence, up to 4,000 characters. What is already written in the form goes with it and stays, unless you ask to change it  |
| **Write a proposal**               | Asks the AI. In a form of a customer it uses credits, like the chat                                                            |
| **Review field by field**          | One field at a time, in all its languages, with what it says now beside what is suggested. **Accept and go on** or **Discard** |
| **Accept all**                     | Everything stays in the form. It is still not saved                                                                            |
| **Discard**                        | Everything suggested goes away                                                                                                 |
| The frame in a field               | What is suggested and not decided yet. Writing in the field counts as accepting it: it is your text now                        |
| **Accept or discard what the AI…** | While something is not decided, the button that saves waits. So nobody saves by accident a text nobody read                    |

What the proposal does **not** touch: the fields about which your sentence says nothing, and the ones where it says the same you
already have.

**When it does not work.** Without credits, or over the cap of the month, the window of the credits opens as in the chat, and your
sentence stays written. If the AI could not follow the form, it asks you to say it in another way. If the backend does not answer, the
form works as without the AI.

## The notifications, with and without it

| Your platform                           | The page of a new notification                                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Several languages                       | One form with a tab for each language. The default one is required; the others may wait. **Create** saves them together |
| One language, with **Complete with AI** | The same form, without tabs                                                                                             |
| One language, without the AI            | The generated form, as before                                                                                           |

When you edit one, a button **Save everything** appears as soon as two or more things are not saved (two languages, or a language and
the type), so nobody goes tab after tab.

The notices the platform sends by itself (a payment, a trial that ends) do not have it: their texts have blanks that the code fills.

## Which one do I choose?

| You want                                                   | Use                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------- |
| To fill a form: many fields, or many languages             | **Complete with AI** in that form                             |
| One text to copy somewhere else                            | The [chat](ai.md)                                             |
| The same text again and again, changing a few words        | A [task in a card](ai.md), with its blanks                    |
| That the AI changes the data by itself, with your approval | The [chat with the app](ai.md), which asks before each change |

**And for your SaaS: who has it?**

| You want               | Change in the backend                                     | What the person sees                                       |
| ---------------------- | --------------------------------------------------------- | ---------------------------------------------------------- |
| Everybody has it       | Nothing: it is so by default without plans                | The button                                                 |
| It is sold with a plan | `complete` in `AI.PLAN_FEATURES` (it is there by default) | Without it in the plan, one line says a higher plan has it |
| Nobody has it          | `AI.FEATURES.COMPLETE: false`                             | Nothing                                                    |
| The platform pays one  | `platform: true` when you register that form              | The button, without a plan and without credits             |

Use `platform: true` only for the screens of who runs the SaaS. Example: in a SaaS for restaurants, «Write a notice for everybody» is
of the platform; «Write the description of a dish» is of the customer, who pays it with the credits of the plan.

## Adding it to a form of your app

Two parts: the backend says which fields the AI may propose, and the web puts the button.

**1. In the backend**, register the form where its module loads. The names are the ones of the body of the route that saves it.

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

| Type                 | For                                            |
| -------------------- | ---------------------------------------------- |
| `text`, `long_text`  | One line, or several. With `maxLength`         |
| `number`, `integer`  | An amount, with `minimum` and `maximum`        |
| `boolean`            | A switch                                       |
| `date`               | A day                                          |
| `choice`             | One of its `options`                           |
| `list`               | Several short texts                            |
| `translatable: true` | Any text of them, one for each active language |

Never register a password, a card, nor a field that gives a permission: what is not registered, the AI does not see nor propose.

**2. In the page** (server), ask whether this person may use it, and pass the answer to the form:

```tsx
import { aiOfferOf } from "@/features/ai-complete/server";

const offer = await aiOfferOf(session, context, "product.record");
return <ProductForm offer={offer} />;
```

**3. In the form** (browser), one hook, one panel, and a frame around each field:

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

| Piece                           | What it does                                                                 |
| ------------------------------- | ---------------------------------------------------------------------------- |
| `aiOfferOf`                     | Whether there is a button, only the line about the plan, or nothing          |
| `useAiComplete`                 | Keeps what is suggested apart from the form, until the person decides        |
| `ai.suggested(name, language?)` | The suggested value, to show it in the field. `undefined` when there is none |
| `ai.edited(name, language?)`    | The person wrote over it: it is not a suggestion any more                    |
| `<AiField>`                     | The frame, the words and the two buttons of a field                          |
| `<AiComplete>`                  | The button, the panel and the review                                         |
| `<AiPendingNote>`               | Why the button that saves is waiting                                         |

A form without an offer (`null`) draws nothing extra, so you can write it once for every project.

## What protects you

- **It is only a proposal.** What the AI writes goes into the fields as text. The form is checked and saved as if the person had typed
  it: the same limits, the same permission, the same route.
- **Only the fields of the form.** The server reads the registered form again, sends only its fields and takes back only its fields,
  with their type, their options and their length. Anything else is dropped, whatever the browser sent.
- **Nothing hidden.** Each suggested field is marked, and what the AI wrote in a language of another tab is marked in that tab too.

## Where to look in the code

| What                                                         | Where                                                                                   |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| What a proposal is, what changes and what it cost            | `src/features/ai-complete/rules.ts`                                                     |
| The hook, and the pieces                                     | `src/features/ai-complete/use-ai-complete.ts`, `src/features/ai-complete/components/`   |
| The action, and the calls to the backend                     | `src/features/ai-complete/actions/complete.ts`, `src/features/ai-complete/dal/forms.ts` |
| The notification: from the form of the backend to the editor | `src/features/notification/ai-template.ts`                                              |
| A new notification, and saving several languages             | `template-creator.tsx` of `src/features/notification/components/`, `template-save.ts`   |
| The form in the backend                                      | `tenshi/builtin/notification/utils/NotificationTemplateForm.ts`                         |
| The tests in the browser                                     | `e2e/ai-complete.spec.ts`, with `e2e/mock-backend/ai-complete.ts`                       |
