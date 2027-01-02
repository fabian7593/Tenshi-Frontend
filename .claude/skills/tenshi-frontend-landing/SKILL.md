---
name: tenshi-frontend-landing
description: Create or change the public landing page of a SaaS made with Tenshi, the page a visitor sees before the sign-in. Use when the user asks for a landing page, a home page, a public page to sell the product, a waiting list or a "request a demo" form, when tenshi-new sends you here, or wants to change its texts, its sections or its kind. Asks what they sell, to whom and how people buy, recommends one of four kinds (self-service, demo, AI, waiting list) with its reason, writes the texts with them, turns it on and checks it. Never invents customers, numbers or opinions.
---

# The landing page

The page already exists in the project: four kinds, with their design, forms, prices and search engine data. You choose the kind with
the person and write the words. The guide is `docs/en/landing.md` (`docs/es/` for a Spanish speaker).

## Rules (always)

1. **Script first.** `npm run tf -- landing` turns it on and writes the files of words. The colors, the logo and the name come from
   `BRAND` in `tenshi-frontend-config.json`: do not write new ones, and do not write new sections or styles unless the person asks.
2. **Only what is true.** Every sentence comes from what the person told you or from what the product does today. Never a customer, an
   opinion, a number, an award, a certificate, a guarantee nor "the best". When something is missing, ask; when they do not
   have it, leave the section out. An example is always marked as an example (the page does it).
3. **Never typed prices.** The plans are read from the backend. If there are none, the section does not appear.
4. **One question at a time**, in the language of the person, in simple words, with your recommendation and why. Skip what they
   already said: if you come from `tenshi-new`, you know what they sell.
5. **Little text.** One idea per section, short words, what the reader gains before how it works. No "revolutionary",
   "powerful", "seamless", "all-in-one" nor "unlock". Read each sentence aloud: if a person would not say it, write it again.

## Steps

1. **See what there is:** `npm run tf -- config check` (it says whether a landing is on) and the files of `content/landing/`. With words
   of the project already there, go to step 5 and change only what they ask.
2. **Ask**, and stop when you can recommend a kind:
   - What do you sell, in one sentence, as you would tell a friend?
   - Who is it for, and what do they do today without it?
   - Can they use it today, or is it not ready yet?
   - How do they buy: alone, with the price in sight, or after talking with you?
   - What does it do better than how they work now? Ask for two or three things, and for a real example of each one.
   - What do people ask you before they buy?
3. **Recommend one kind**, with its reason in one line, and ask for a yes:

   | What they told you                                            | Kind           | The main button                            |
   | ------------------------------------------------------------- | -------------- | ------------------------------------------ |
   | It is not ready: they want to know who is interested          | `waitlist`     | An email, for the waiting list             |
   | It is expensive, for companies, or somebody has to explain it | `demo`         | "Ask for a demo", a form                   |
   | The product is what an AI answers or writes                   | `ai`           | "Create your account", after a real answer |
   | Anything else that people buy alone                           | `self-service` | "Create your account", with the prices     |

   **In doubt between two:** the one that matches how the **next ten customers** will buy. It changes later with one command.
   An internal tool, or a product that already has a website, needs none: say so and stop.

4. **Turn it on:** `npm run tf -- landing --type=<kind>`. It writes `content/landing/<language>.json` for each language of the project,
   with sample words, and never over a file that exists. If the kind asks for a contact (`demo`, `waitlist`), the backend needs its module: in the
   folder of the backend, `npm run tenshi module enable leads`, then `npm run tenshi migrate run`, and restart it. Without it the button
   is "Create your account".
5. **Write the words** in the language of the person first, one part at a time, and show them before going on:
   - `hero.title`: what they get, in up to eight words. `hero.body`: for whom and how, one sentence. `action`: the words of
     the button, a verb.
   - `self-service` and `ai`: `preview` is the example drawn on the page. Use names of things of their business (a real task, a kind of order),
     never the name of a customer.
   - `ai`: `example` is a question a customer would ask, the answer **their** AI gives, and the sentence of the document it
     came from. Ask the person to try it in the product and paste it. If it does not work yet, write it with them, from a real document.
   - `demo`: `access` says who sees what; `security` has only the protections that are on (`docs/en/landing.md` lists the ones
     Tenshi brings and where each one is turned on).
   - `questions`: the ones from step 2, with their answers. Ask for the answer: do not write it yourself.
   - `seo`: the title (what it is and the name) and the description, for the search engines and the links people share.
   - `{name}` is the name of the product: write it like that, so it changes in one place.
   - A part they have nothing for is deleted from the file: the page leaves it out.
6. **The other languages:** translate the finished file into each language of the project, with the words of `docs/en/i18n-glossary.md`. Same
   keys, same number of items, natural sentences and not word by word. The kind, the sections and their order are the
   same for all of them.
7. **Check it:** `npm run tf -- config check` says what is too long, missing or still a sample (search engines skip a sample).
   Then `npm run dev` and look at `/` without a session: on a phone (390 px) and on a computer, light and dark, and in the
   longest language. A plan that says "Not on sale yet" has no provider that can charge it: turn one on in the backend
   (`tenshi-payments-setup`). With `demo` or `waitlist`, send the form once with your own email and see it in Platform › Contacts.
8. **Show it to the person** and change what they say. Tell them where each thing is: the words in `content/landing/`, the
   kind and the sections in `LANDING` of `tenshi-frontend-config.json`, the contacts in Platform › Contacts.

## Other changes

- Another order or fewer sections: `npm run tf -- landing --sections=steps,plans,questions`. The names are in the guide.
- Another opening for the same kind: `--hero=window|statement|conversation|poster`.
- The picture of the shared links: a 1200 x 630 png in `public/`, and its path in `LANDING.IMAGE`.
- **They want a newsletter:** it is not the kind `waitlist`, which keeps the contacts of a product that is not ready. The newsletter is a box
  in the sign-up, and the news go to the accounts that said yes: `docs/en/email-and-announcements.md`.
- Turn it off: `npm run tf -- landing --off`. The words stay.
