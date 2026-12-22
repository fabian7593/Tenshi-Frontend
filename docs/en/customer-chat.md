# The chat for the customer of your customer, `/org/customer-chat`

Your SaaS has customers: companies. Those companies have customers of their own: the people who visit their website. This
chat is for them. A company turns it on, pastes one line in its website, and a button appears in the corner. A visitor, with no
account, asks «do you have gluten-free dishes?» and the AI answers **only with the files of that company**. The company pays
with its [credits](credits.md).

The page exists only where the module **customer_chat** is on, and only a role with the permission `ai.customer_chat` sees it
(the owner and the admins of the company have it). How the backend answers, keeps the conversations and counts the month is in
`docs/en/modules/customer-chat.md` of the backend.

> **Is this how the others do it?** Yes. Intercom Fin, the AI agent of Zendesk and Lyro of Tidio work like this: a line in the
> website, answers from the files of the business, and a way to leave an email when the AI does not know. The difference here:
> it comes inside your SaaS, so every company of yours has its own, and you decide in which plans.

## Who is who

| Who                               | In a SaaS for restaurants                      | What they can do here                                                                                           | What they should do                                                                  |
| --------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **You, the super admin**          | The one who sells the SaaS to the restaurants  | Turn the module on, decide which plans include it and how many conversations a month each plan has              | Put it in the plans that pay for it, and set a monthly number the credits can afford |
| **The owner of the company**      | The owner of the restaurant, who pays the plan | Everything on this page: turn it on, the first message, the color, the files, the websites, the limit, the line | Upload the menu and the hours first, then turn it on                                 |
| **An admin of the company**       | The manager                                    | The same as the owner (the role has `ai.customer_chat`)                                                         | Read the conversations and write back to the emails                                  |
| **The rest of the team**          | A waiter                                       | Nothing: the page is not in their menu. A role can get it with `ai.customer_chat`                               | Nothing                                                                              |
| **The customer of your customer** | A person who wants to book a table             | Ask on the website or on the page of the chat, and leave an email. No account, no password                      | Ask                                                                                  |

**B2B or B2C?** It is made for a B2B SaaS (your customers are companies), and it also works without companies: in a SaaS where
each account works alone (a dentist, a coach, a freelancer), each account has the same page in its work area, `/customer-chat`,
and the chat answers with the files of that account.

## A small example

The owner of a restaurant wants the website to answer questions at night.

1. **Company** → **Chat for your customers**. The tab **Set up** opens.
2. **Answer the visitors of my website**: on.
3. **First message**: «Hi! Ask me about our menu, our hours or how to book a table.» The **Preview** on the side changes while
   they write.
4. **What it may read** → **Only the files I choose** → the menu and the hours (not the prices of the suppliers).
5. **Your websites** → `https://www.restaurant.example` and Enter.
6. **Save**. The card **Put it on your website** ticks the first two steps (on, and the address of the website) and shows the
   line to paste.
7. They copy the line and paste it in the website, at the end of each page (whoever makes the website can do it). They open
   the website, come back and press **Check now**: the card says **It works on https://www.restaurant.example**.

That night a visitor asks «do you have gluten-free dishes?». The chat answers with what the menu says. Another one asks «can I
bring my dog?»: the files do not say it, so the chat offers to leave an email. The owner gets a notice (in the bell and by
email) and the conversation is in the tab **Conversations**, with the badge **Left an email**.

## The page, part by part

The page has two tabs, so it never gets crowded.

**Set up**

| Part                                        | What it is for                                                                                                                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Answer the visitors of my website**       | On or off. Off: the chat does not open anywhere and nothing is spent                                                                                                                 |
| **First message**                           | What the chat says before the visitor writes. Empty: a short greeting with the name of the company                                                                                   |
| **Color**                                   | The color of the button and of the top of the chat. The text on it turns black or white, whichever reads better                                                                      |
| **What it may read**                        | **All the files of the company**, or **Only the files I choose**. With no files yet, it says so, with a link to **Add files**                                                        |
| **Your websites**                           | Where the line works, up to 10. A page of the website counts as the website. Anything that is not a website is said on the field before saving                                       |
| **Its own page**                            | A page with only the chat, to share as a link. Useful without a website, or to try it                                                                                                |
| **Your limit for the month**                | A lower limit than the plan, if the company wants one. Empty: the limit of the plan                                                                                                  |
| **Put it on your website**                  | Three steps that are ticked when they are ready: it is on, the website is in the list, and the line is on the website. **Check now** reads it again. Below, the link of its own page |
| **Technical details** → **Make a new line** | If the line was copied where it should not be. It asks first: the old line and the old link stop working at once                                                                     |
| **This month**                              | On or off, and «120 of 1,000 conversations», with the day it starts again                                                                                                            |
| **Preview**                                 | The chat as a visitor sees it, with the first message and the color being written                                                                                                    |

**Conversations**: the newest first, with when, where (the website or its own page), the first question, how many questions and
**Left an email**. **Read** opens it whole, with the email as a link to write back. **Delete** asks first. Conversations are
deleted by themselves after 90 days (`CUSTOMER_CHAT.KEEP_DAYS` of the backend).

## What the visitor sees

- A round button in the corner of the website, in the color of the company. It opens the chat; on a phone the chat takes the
  whole screen.
- The chat speaks the language of the browser of the visitor (English, Spanish, Portuguese, Chinese or Japanese), and the AI
  answers in the language of the question.
- When the AI does not know, cannot answer now, or the month is used up: a box to leave an email. Only the team of the company
  sees it.
- After any answer, **Would you rather a person from the team wrote to you?** opens the same box: the visitor never has to wait
  for the AI to say it does not know.
- If the visitor comes back, the conversation is still there (it is kept in that browser).
- Every answer says it was written by AI.

## What it never does

- **It never does anything in the app.** No tools, no reports, no changes: it only answers.
- **It never reads anything else.** Only the files chosen by the company, never those of another company, never the general
  knowledge of the model or the web.
- **It never remembers the visitor.** No memory between conversations, no account, nothing of the person but the email they leave.
- **It never takes files** from the visitor.
- **It never opens on a website that is not listed.** The browser refuses to show it there.
- **It never spends beyond the month.** When the limit or the credits run out, new visitors can only leave their email.
- **It never shows anything technical** to the visitor: no codes, no errors, only plain words.

## Who decides what

| Level                         | Decides                                                                                                     | Where                                                        |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Who installs the SaaS         | Whether the module exists, the length of a message, how long conversations are kept, the limits per visitor | `MODULES.customer_chat` and `CUSTOMER_CHAT.*` of the backend |
| You, the super admin          | Which plans include it and how many conversations a month                                                   | The plans: the feature `customer_chat` and its monthly limit |
| The owner or an admin         | On or off, the words, the color, the files, the websites, a lower monthly limit                             | This page                                                    |
| The customer of your customer | Only what to ask, and whether to leave an email                                                             | The chat                                                     |

Where the plan does not include it, the page explains what it is, and the owner sees **Change plan**. Where the module is off,
the page and the menu entry do not exist.

## When it does not open

| What happens                                 | Why, and what to do                                                                                                                                                                                  |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The button does not appear on the website    | **Put it on your website** says it. If the line is on a website that is not in the list (often the same name with or without `www.`), the card names it and **Add** puts it in the list and saves it |
| The card says that the website is not secure | Its address starts with `http://`. The chat opens only on `https://`: ask who hosts the website to turn it on                                                                                        |
| «This chat is not available»                 | It is off, the plan does not include it, a new line was made, or its own page is off                                                                                                                 |
| Every answer offers the email                | The month is used up, the company has no credits, or the files do not talk about that                                                                                                                |
| «Too many messages in a short time»          | The same visitor wrote many messages in a minute: it protects the credits of the company                                                                                                             |

## How it is kept safe

- **The line is public, not a secret.** Anyone can read it in the website. What protects the company is what the line alone
  cannot do: open on another website, go beyond the limits, or read anything but the chosen files.
- **Only the listed websites can show it.** The page of the chat answers with `frame-ancestors` naming those websites, so a
  browser refuses to show it anywhere else. The script `/c/widget.js` is the only file other websites may load.
- **The visitor never sees a broken square.** The frame of the chat is hidden until the chat answers from inside it. On a
  website that is not in the list, or with the chat off, nothing shows; the web tells the backend where the line was opened
  (`POST /customer-chat/public/:key/opened`, only with its API key), and the company reads it in its card.
- **The page cannot lie about where it is.** When the server draws the page it decides the website and signs it (a ticket with
  the keys of the web, 12 hours); every question brings the ticket back.
- **Limits per visitor, per address and per month**, in the backend. A program outside a browser can say any website, so these
  limits are always on.

## Which one do I choose?

- **All the files or only the chosen ones?** Only the chosen ones when the company keeps internal files (prices of suppliers,
  contracts). All of them when every file is for the public.
- **Website or its own page?** The website, so the visitor does not leave it. Its own page to share in an email, on social
  networks, or when there is no website yet.
- **What monthly limit?** Start with the one of the plan. Lower it if the credits of the month must last for other AI work.

## Where to look in the code

| What                                                 | Where                                                                        |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| The rules: websites, keys, colors, the line to paste | `src/features/customer-chat/rules.ts`                                        |
| The page of the company and its parts                | `src/features/customer-chat/page.tsx` and `components/` of that folder       |
| The page of a visitor, `/c/<key>`                    | `src/features/customer-chat/visitor-page.tsx`, `components/visitor-chat.tsx` |
| The script for the websites, `/c/widget.js`          | `src/features/customer-chat/widget.ts`                                       |
| Who may frame the page (`frame-ancestors`)           | `src/features/customer-chat/embed.ts`, used by `src/proxy.ts`                |
| The signed ticket                                    | `src/features/customer-chat/ticket.ts`                                       |
| The tests in the browser                             | `e2e/customer-chat.spec.ts`, with `e2e/mock-backend/customer-chat.ts`        |
