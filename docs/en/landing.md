# The landing page, `/`

The landing is the public page of your SaaS: what a person sees before they have an account. It says what you sell and has one
button. It comes ready, with four kinds, and it is **off** until you ask for it: without it, the address of your app opens the
sign-in, as always.

> **Do I need one?** Yes, if you sell to people who do not know you yet. No, if it is a tool for the people of one company, or
> if you already have a website: put a link to `/sign-in` or `/register` in it.

## The fast way

With Claude Code, write `/tenshi-frontend-landing`. It asks what you sell, to whom and how people buy, recommends a kind, writes the
texts with you and checks them. By hand it is one command and one file:

```bash
npm run tf -- landing --type=self-service
```

It turns the landing on and writes `content/landing/en.json` (and one for each language of your app) with sample words. Change
them for yours, run `npm run tf -- config check`, and open `/` without a session.

## The four kinds. Which one do I choose?

| Kind           | For what                                                         | What it shows first                                         | The button            |
| -------------- | ---------------------------------------------------------------- | ----------------------------------------------------------- | --------------------- |
| `self-service` | People buy alone, with the price in sight                        | A window of your app, with an example of a day              | Create your account   |
| `demo`         | It is expensive, or for companies: they want to talk to somebody | One statement across the page, and a board of who sees what | Ask for a demo        |
| `ai`           | The product is what the AI answers                               | A question, its answer and the sentence it came from        | Create your account   |
| `waitlist`     | It is not ready yet                                              | One sentence on the color of your brand, and one field      | Join the waiting list |

**Which one do I choose?** The one that matches how your **next ten customers** will buy.

- _A calendar for hairdressers at 15 dollars a month._ They look, they understand and they pay: `self-service`.
- _A system for clinics with 200 people._ Nobody buys it without seeing it with their own case: `demo`.
- _An assistant that answers with the documents of the company._ One good answer explains it better than ten sentences: `ai`.
- _You are still building it and want to know who is interested:_ `waitlist`. The day you open, change it for another kind
  with one command; the emails stay in your list.

> **Is this how the others do it?** Yes. Products people buy alone show the prices on the page (Notion, Canva); the ones for
> large companies ask you to talk to them (Workday); a new one starts with a list. What all of them share is one button per page.

## The words

They live in `content/landing/<language>.json`, one file per language with the same parts. They are read when the page is
asked for, so changing them needs no build (in production, a restart).

| Part        | What it is                                                                       | Kinds that use it by default |
| ----------- | -------------------------------------------------------------------------------- | ---------------------------- |
| `seo`       | The title and the description for the search engines and the links people share  | All                          |
| `action`    | The words of the button. Without it: «Create your account», «Ask for a demo»…    | All                          |
| `hero`      | The first sentence (`title`), one more (`body`) and a small note (`note`)        | All                          |
| `preview`   | The example of the window: its menu, its list and the name of the chart          | `self-service`               |
| `access`    | The example of the board: roles, parts of your product and what each role can do | `demo`                       |
| `example`   | The question, the answer and its source                                          | `ai`                         |
| `benefits`  | What people gain, two to six. Each one may have a small drawing (`piece`)        | `self-service`, `ai`         |
| `steps`     | How it works or how you begin                                                    | `self-service`, `demo`       |
| `audience`  | For whom                                                                         | `demo`                       |
| `plans`     | The title over the prices. The plans themselves come from **Plans and prices**   | `self-service`, `ai`         |
| `security`  | What protects the data                                                           | `demo`                       |
| `questions` | What people ask before they buy                                                  | All but `waitlist`           |
| `form`      | The title over the form                                                          | `demo`, `waitlist`           |
| `closing`   | The last sentence, with the button again                                         | `self-service`, `ai`         |

- `{name}` is the name of your product (`BRAND.NAME`): write it like that and it changes in one place.
- A part you delete is left out of the page. A language with no file shows the words of the default language.
- Each text has a length the design holds: `config check` says which one is too long and how many letters fit.
- While the file has the words of the sample, search engines are told to skip the page.

**Only what is true.** The page has no place for opinions of customers, numbers nor logos of companies, on purpose: a new product
does not have them, and inventing them is a lie people notice. The examples say **Example**.

### What you can say about security

What Tenshi already brings. Say only what your product has on:

| You can write                                    | It is true when                                                                   |
| ------------------------------------------------ | --------------------------------------------------------------------------------- |
| Each role sees and changes only what you decide  | Always: roles and permissions ([SaaS and roles](saas-and-roles.md))               |
| A record of what was done, by whom and when      | Always: the audit log                                                             |
| Two-step verification                            | `FEATURES.TWO_FACTOR` is on, and the backend offers it                            |
| Each person sees and closes their sessions       | `FEATURES.SESSIONS_PAGE` is on                                                    |
| Your data can be downloaded and deleted          | `FEATURES.PRIVACY_PAGE` is on                                                     |
| Backups, a country for the data, a certification | Only if **you** have them: they depend on where and how you run it, not on Tenshi |

## The configuration, `LANDING`

In `tenshi-frontend-config.json`. The command writes it; it can also be changed by hand (it needs a new build).

| Key        | Values                                                                                                    | Meaning                                                                         |
| ---------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `ENABLED`  | `true` or `false` (default)                                                                               | `/` shows the landing to who has no session, or goes to the sign-in             |
| `TYPE`     | `self-service` (default), `demo`, `ai`, `waitlist`                                                        | The kind: its look, its opening, its sections and its button                    |
| `HERO`     | `auto` (default), `window`, `statement`, `conversation`, `poster`                                         | How it opens. `auto` is the one of the kind                                     |
| `SECTIONS` | A list of `benefits`, `steps`, `example`, `audience`, `plans`, `security`, `questions`, `form`, `closing` | The sections after the opening, in your order. Without it, the ones of the kind |
| `IMAGE`    | `/file.png` of `public/`, 1200 x 630                                                                      | The picture of the links people share. Without it, the icon of the app          |

```bash
npm run tf -- landing --type=demo                          # another kind, with its own sections
npm run tf -- landing --sections=steps,plans,questions     # fewer sections, or another order
npm run tf -- landing --hero=statement                     # another opening
npm run tf -- landing --off                                # no landing; the words stay
```

The colors, the logo, the name and the letters are the ones of your brand ([Templates](templates.md)): the page has no colors of its
own, so changing the brand changes the landing, in light and dark.

## Who sees it

| Who                                                                              | What they see at `/`                                 |
| -------------------------------------------------------------------------------- | ---------------------------------------------------- |
| A visitor, at the address of your app                                            | The landing                                          |
| A person with a session                                                          | The app, as always                                   |
| Anybody at [the own domain of a company](branding-and-agency.md#your-own-domain) | The sign-in of that company: it is theirs, not yours |

Each language has its address: `/es`, `/pt-BR`, `/ja`… They are the same page, and the search engines are told about all of them.
`/` uses the language of the visitor. A person who chose a language in their account keeps it.

## The form and the contacts

`demo` and `waitlist` ask for an email. They need the module **leads** of the backend; in the folder of the backend:

```bash
npm run tenshi module enable leads
npm run tenshi migrate run
```

Without it nothing breaks: the button becomes «Create your account».

- The demo asks for the email and the name, and the company and a message if they want. The waiting list asks only for the email.
- Under the form a line says what the email is used for, with the link to your privacy page. Have one:
  [Terms and privacy](checkout.md#terms-and-privacy).
- When it is sent, a thank-you appears in the same place. It says the same when that email was already there: nobody can find out
  who is in your list.
- Robots: there is a field people do not see. What a robot sends is ignored, and each visitor can send five forms every ten minutes.

You get a notice (in the bell and by email) for each demo, and once a day at most for the waiting list. The contacts are in
**Platform** → **Contacts**:

1. Search by name, email or company, and filter by kind and by status.
2. Open one: what they wrote, the button to write an email back, the **status** (new, contacted, won, lost) and your **notes**.
3. **Delete** removes the person for good. It is what you do when somebody asks for it. The contacts also delete themselves after a
   year (`LEADS.KEEP_DAYS` in the backend).

Only a role with `lead.get_all` sees the page; changing needs `lead.update` and deleting `lead.delete`. The super admin has the three.

## Good to know

- **It is light.** The page is drawn on the server and has almost no JavaScript: the menu, the language, the theme and the form. It
  loads no picture, no script and no font from anybody else.
- **It measures nothing**, and its only cookie is the one of the language. If you add analytics, many countries ask you to tell
  people first.
- **A project of your own.** If one day you want a page of many sections, a blog or a content team, make a website apart and turn
  this one off. This one is for the day you start.
