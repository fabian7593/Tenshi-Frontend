# Languages

> Español: [Idiomas](../es/languages.md) · Words to use: [Translation glossary](i18n-glossary.md)

The web comes in five languages, and each person sees it in theirs. No address changes (`/org/members` is the same page for
everybody) and nobody has to choose anything to start.

| Code    | Name in the picker | Who it is for                                                           |
| ------- | ------------------ | ----------------------------------------------------------------------- |
| `en`    | English            | The default language                                                    |
| `es`    | Español            | Neutral Latin American Spanish                                          |
| `pt-BR` | Português (Brasil) | Brazilian Portuguese; a browser in `pt` or `pt-PT` gets it too          |
| `zh-CN` | 简体中文           | Simplified Chinese; a browser in `zh`, `zh-Hans` or `zh-SG` gets it too |
| `ja`    | 日本語             | Japanese                                                                |

The codes are the standard ones (BCP 47) and the same of the backend, so an account has **one** language: the one of the web, of
its emails and of its receipts.

## How each person gets their language

The first of these that exists wins:

1. **The language of the account.** It comes with the sign-in, on any device.
2. **The language chosen in this browser** (the picker of the public pages). A cookie remembers it for a year.
3. **The language of the browser** (`Accept-Language`).
4. **The default one** (`I18N.DEFAULT_LOCALE`).

**Example.** A person in Tokyo opens your SaaS. Her browser asks for Japanese, so the price page and the sign-up are in Japanese. She
creates the account: the web tells the backend `ja`, so the email that confirms it is in Japanese too. Months later she works from a
hotel computer in English: the sign-in page is in English, and once she is in, everything is in Japanese.

A person changes it in **My account → Preferences**, in the language menu of the header, or in the profile. The page changes at
once, without losing what was open, and the backend keeps it for the next sign-in and for the emails.

**With Google or GitHub**, a new account is born in the language of the browser, not in the one picked from the menu: the provider
sends the person back to the backend, which only sees the browser. Changing it in Preferences settles it.

**Traditional Chinese is not guessed.** A browser in `zh-TW` or `zh-HK` gets the default language, not Simplified Chinese: they
are two scripts, and for many people a sensitive matter. Whoever wants Simplified Chinese picks it from the menu.

**A company does not have a language.** The language belongs to the person: in the same company one reads in Spanish and another in
Japanese. That is how Slack, Notion and Stripe do it. An invitation to someone with no account goes in the language of the
person who invites.

## The picker

Each language shows its name in its own language: whoever does not read English still finds «日本語». The picker offers the
languages of `I18N.LOCALES` that the backend also has (`languages` of `GET /app/capabilities`): there is no point in choosing a
language the emails cannot come in. If the backend does not answer, it offers the ones of `I18N.LOCALES`. With a single language
there is no picker at all: neither in the header, nor on the public pages, nor in Preferences.

The language is in the account menu, or in the top bar with `LAYOUT.TOPBAR.LANGUAGE: true`. `LAYOUT.LANGUAGE_SWITCHER: false` takes the menu out of both and of the public pages, and leaves the choice in Preferences.

## What is translated and what is not

| Text                                                                         | Translated? | Where it lives                                                                                                                                        |
| ---------------------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Everything the web says: screens, buttons, errors, empty states, page titles | Yes         | `src/messages/<language>.json` and `src/features/<feature>/messages/<language>.json`                                                                  |
| Dates, numbers, percentages and amounts                                      | Yes         | The web standard (`Intl`) writes them: `Dec 29, 2026`, `29 dic 2026`, `2026/12/29`; nothing by hand                                                   |
| Emails, receipts, the notices of the bell, the names of the permissions      | Yes         | The **backend** writes them in the language of the account                                                                                            |
| The notifications your platform writes                                       | You do it   | One version for each language, in the editor: see [Notifications](notifications.md)                                                                   |
| A refusal of the backend                                                     | Yes         | The backend sends a code, and the web has its text in the five languages                                                                              |
| The names and descriptions of your plans, credit packs and priced actions    | You do it   | A tab per language in their editor: see [Plans and prices](plans-and-prices.md#the-texts-in-other-languages). Where there is none, the original shows |
| The notices the platform sends by itself («Your plan is active»)             | Yes         | The backend writes them; you can write your own text in each language: see [Notifications](notifications.md#the-notices-the-platform-sends-by-itself) |
| The roles that come with the app (Owner, Administrator, Client)              | Yes         | The **backend** names them in the language of the page. A role you create or rename shows as you wrote it                                             |
| The names of companies and coupons, what people write                        | No          | They are your data: they show as you wrote them                                                                                                       |
| The name of your brand                                                       | No          | `BRAND` of the configuration                                                                                                                          |
| The terms and the privacy policy                                             | No          | You write them: `content/legal/terms.<language>.md`. Without one, the page shows yours in the default language                                        |
| The example legal templates                                                  | en and es   | They are only there to be replaced                                                                                                                    |
| The documentation                                                            | en and es   | `docs/`                                                                                                                                               |

**The language changes how an amount is written, never the amount.** A plan of 19 dollars is `$19` in English, `19 US$` in Spanish,
`US$ 19` in Portuguese and `US$19` in Chinese. The web never converts currencies.

## Which one do I choose: one language or several?

| Your case                                                     | What to set                                             |
| ------------------------------------------------------------- | ------------------------------------------------------- |
| Your customers are in one country, or your support speaks one | **One.** Leave only that one: no picker, nothing to ask |
| You sell in Latin America                                     | `es`, `pt-BR` and, if you also sell outside, `en`       |
| You sell to the whole world                                   | The five. It is the default                             |
| You do not have anybody who can answer in Japanese            | Take `ja` out until you do                              |

**Example.** A booking app for hair salons in Costa Rica: `LOCALES: ["es"]`, `DEFAULT_LOCALE: "es"`. A language you turn on is a
promise: that person will write to your support in it. Turning one on later costs one line, so start with the ones you can serve.

### Leave only one, or a few

In `tenshi-frontend-config.json`:

```json
{ "I18N": { "DEFAULT_LOCALE": "es", "LOCALES": ["es"] } }
```

Do the same in the backend (`PREFERENCES.LANGUAGES` and `SERVER.DEFAULT_LANGUAGE`), so the emails agree with the web.
`npm run tf -- config check --backend` warns when the web offers a language the backend does not have. The message files you do not
use can stay where they are: they are not sent to the browser, and neither `npm run messages` nor the tests look at them. An account in a language you took out sees the default one.

## Add a language

For example French (`fr`):

1. **Turn it on in the backend first**, so it can write its emails (its guide "Languages (i18n)").
2. One line in `LANGUAGE_NAMES` (`src/lib/i18n/languages.ts`): `fr: "Français"`. The name goes in its own language.
3. Copy the English files: `src/messages/en.json` to `fr.json`, and the same in every `src/features/*/messages/`.
4. Register them in `src/lib/i18n/messages.ts` and `src/messages/features.ts`, and add the three sentences of
   `src/app/global-error-texts.json`. `npm run typecheck` points at what is missing.
5. Translate them. Add a column with your words to the [glossary](i18n-glossary.md) first: it keeps one word for each thing.
   - Do not touch what is between braces: `{name}` stays `{name}`.
   - Plurals have the forms of the language: `{count, plural, one {# membre} other {# membres}}`. Chinese and Japanese have only
     `other`.
   - Tags such as `<link>…</link>` stay; only the words inside change.
6. Add `"fr"` to `I18N.LOCALES`, then `npm run tf -- config schema` and `npm run messages`: it fails with the list of what is missing.
7. Look at the screens in that language, on a phone too. German and Portuguese are longer than English; a button that fits in one
   may not fit in the other.

The sentences of the [generator](generator.md#texts-in-every-language) start in English for a new language until you add them to
`scripts/cli/generate-texts.ts`.

**A language written from right to left** (Arabic, Hebrew) needs work on the layout: the template does not do it today.

### The letters

Chinese and Japanese use the fonts of the device (PingFang and Hiragino on a Mac, Microsoft YaHei and Yu Gothic UI on Windows, Noto
on Android and Linux). Nothing is downloaded: a Chinese font weighs several megabytes. Latin letters and numbers keep the font of your
brand in the middle of a Chinese sentence, and your logo always keeps its own. In those languages lines do not start with a closing
mark, and there is no extra space between letters. A Japanese keyboard can write full-width digits (`１９`): the number and amount
fields read them as `19`.

## Before you launch in a language

The texts in `pt-BR`, `zh-CN` and `ja` were written with the help of an AI and follow the glossary. **Have a native speaker read them
before production**: the sign-up, the checkout and the cancellation first. The fix is a text in a JSON
file, and no code.

## Rules for whoever writes screens

- No text in the code: a key in the messages of the feature, **in the five languages, in the same change**. A phase is not finished
  with a language in English.
- `npm run messages` fails when a language lacks a key, when a variable is missing (`{name}`), when a text is empty or when a file is not
  registered. The CI runs it.
- Never join two pieces of a sentence in the code: the order of the words changes with the language. One whole sentence per key.
- Dates, numbers and amounts with the formatters of `next-intl`; a list of names with `format.list`.
