# Notifications: the bell and the texts you write

What the app sends to a person: a line in the **bell** and, when the notification asks for it, an **email**. This guide has
two parts: the notices that arrive by themselves, and the notifications your platform writes, with **one version
for each language**. The screens exist only where the backend has the module **notification** on.

## The bell

The bell of the top bar shows the newest notices, and **Account > Notifications** (`/account/notifications`) the whole list. Each notice has an
icon of its kind and opens the page where you can act on it: the backend sends the address with the notice, so the web never
guesses. A notice without an address is only read. Someone can be in several companies, so a notice about one of them (its plan,
its credits, its domain) opens **that** company first and then the page.

### The notices about the plan

They arrive in the bell and by email, in the language of each person, to whoever can act on them:

| Notice                                     | When it arrives                                                                        | It opens                      |
| ------------------------------------------ | -------------------------------------------------------------------------------------- | ----------------------------- |
| **Your plan is active**                    | A plan was bought, or a free trial became a paid plan                                  | Billing                       |
| **Your plan changed**                      | It went up today, or a smaller plan was chosen for a later day                         | Billing                       |
| **Your plan ends on…**                     | Someone canceled it: it says until when you keep it                                    | Billing, where it is undone   |
| **Your plan goes on**                      | The cancellation was undone                                                            | Billing                       |
| **Your plan ended**                        | The day arrived: the account is back on the default plan                               | Billing                       |
| **We refunded…**                           | The platform gave money back                                                           | Billing                       |
| **Your plan renews on…**                   | A plan of 6 months or more will be charged by itself: the day, the amount and the card | Billing, where it is canceled |
| **Your plan ends on…, and does not renew** | It was paid in advance and the time is running out                                     | The plans                     |
| **Pay your plan before…**                  | You pay each period by hand, and the next one is near                                  | Billing                       |
| **We could not charge your plan**          | A charge failed: until when the plan works                                             | Billing                       |
| **We received your transfer**              | The platform approved it                                                               | Billing                       |
| **We could not confirm your transfer**     | The platform rejected it: the reason and what to do                                    | Billing                       |
| **Paused because of the plan**             | Something did not fit a smaller plan, or the access of a person is on pause            | The plans, or your companies  |

One notice for each fact: canceling right now sends only «ended», and a plan replaced by another one sends nothing about the
old one.

**Which one do I choose? The notices of Tenshi or the ones of my payment provider.** They are on
(`NOTIFICATIONS.BILLING_UPDATES_ENABLED` in the backend). Leave them on: telling the customer about every change is industry
standard and they come in the language of each person. Turn them off only when your provider already sends its own (Stripe
can), so nobody gets two emails about the same thing.

**Is this the same as the banner?** No. The [banner](notices.md) is what is true **now** and asks for something (a payment
that failed). The bell is the **history** of what happened. A failed payment shows in both, and that is fine.

### The notices about your access, the credits and the platform

| Notice                                   | When it arrives                                                    | To whom                                  | It opens                          |
| ---------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------- | --------------------------------- |
| **You now have access to…**              | Somebody added you to a company without an invitation              | you                                      | Your companies                    |
| **Your access to… is on pause**          | Somebody put it on pause                                           | you                                      | Your companies                    |
| **You have access to… again**            | It is back                                                         | you                                      | Your companies                    |
| **You no longer have access to…**        | Somebody took you out of the company                               | you                                      | Your companies                    |
| **You are now the owner of…**            | The company was handed over to you                                 | the new owner                            | Your companies                    |
| **You are no longer the owner of…**      | The company has another owner                                      | the one before                           | Your companies                    |
| **… ran out of AI credits**              | A call did not fit. Once, until more come in                       | the owners and admins of the company     | Credits                           |
| **… AI credits expire on…**              | Credits that were bought are about to expire                       | who pays                                 | Credits                           |
| **… sent a transfer of…: review it**     | A customer uploaded the receipt                                    | who manages the payments of the platform | The payment                       |
| **The payment… needs you to look at it** | A wrong amount, or a refund the provider refused                   | who manages the payments of the platform | The payment                       |
| **The AI of… is not answering**          | The provider refuses the key, or your account there has no balance | the super admins                         | nothing: the text says what to do |

_Example._ Company A has 3 credits left and a member asks for something that needs 12. The member sees the [sheet](credits.md) at that moment. The owner is in another company of his: the bell tells him «Company A ran out of AI credits», and the button takes him to the credits of company A.

**And the security ones?** «Your password was changed», a new email, 2FA turned off or a locked account go **only by email**, never in the bell: if somebody else got in, the bell is the first thing they would see and clear. Nobody can turn them off.

**Can a person choose which ones to receive?** Yes, in **Account > Preferences**, in the card **What to receive**; the bell page has a link to it. There is one line for each subject (payments, your plan, AI credits, your companies, scheduled tasks, shared with you, messages) with two switches: **Email** and **In the app**. Each person sees only the subjects that may reach them: somebody who does not pay has no payments, and the ones of the platform are for its people.

A **lock** says what cannot be turned off: the emails of security, and the line in the bell of everything about money or access. So nobody misses a charge that failed because of a switch they touched months ago, and whoever does not want the email turns it off. GitHub and Vercel do the same: subjects, channels, and a few that always arrive.

Next to each **Always** there is an **(i)** that says why, in words: security, because if somebody else got in, the email is how you find out; payments, your plan, credits and companies, because missing them can cost money or access; the notices of the platform, because they are what the people who run it must act on.

_Example._ The owner of three companies gets many emails. They turn off the email of **AI credits** and of **Your plan**, and leave the one of **Payments**. The bell keeps telling them everything.

The complete list, with the setting of each notice, is in the guide «Notifications and email» of the backend, under «Which notices does your SaaS send?».

## The notifications of your platform

Menu: **Notifications**, under **Operations** in the platform. It needs `notification.get_all` to see the list, `notification.create` to add,
`notification.update` to change and `notification.delete` to delete. Who can only see opens a page to read, without fields. The list has **one row per notice**, in your language: what it says, what it is about, how it arrives (in the app,
by email) and whether its text is the original one or yours; filter it by **What it is about** and **Text**. Each notice has a name
in the code (for example `WELCOME`): your app sends it by that name and each person receives the version of their language. The
screen keeps that name folded under **Name in the code**, and nobody types it: a new notice takes it from its subject.

### One version for each language

Open a notification and you see one **tab for each active language** of the platform. Each tab has the texts a person reads:
the subject, the message of the email, the message in the app and the button. A tab says «not translated» when that language
has no version yet. It opens on the tab of **your** language; a row of the list that is a translation opens on its own.

1. Open the tab of a language. If it is not translated, press **Write this version**: it starts with the texts of the default
   language, so you translate over them instead of starting from nothing.
2. Change the texts and press **Save this version**. Only that language changes.
3. Press **Send me a test** to receive that version yourself, on your email and your bell. The test sends what is saved, so
   the button waits until you save.

**A new one is written in all the languages at once:** one tab for each, with the default language required and the others optional,
and **Create** saves them together. When you change several languages of one that exists, **Save everything** does the same. If your
platform has the AI, [Complete with AI](ai-complete.md) writes them all from one sentence, and you decide what stays.

**What does a person receive when their language has no version?** The version of the default language; if there is none, the
first one that was written. Nobody is left without the message, so you can start with one language and translate later.

**What is the same in every language** has its own card below: the type, the design of the email, and whether it is also sent
by email. A change there applies to all the versions at once.

**Deleting.** It deletes only the version of the open tab, and the dialog says which language those people will get then.
When it is the last version, the dialog says that the whole notification goes away. The notifications of the system (the ones
the backend needs, such as the welcome) cannot lose their last version.

**Example.** A booking app for beauty salons works in Spanish and English. It writes `BOOKING_REMINDER` in Spanish, its default
language, and sees the tab «English (not translated)». Customers in English receive the Spanish text for now. A week later
someone opens that tab, presses **Write this version**, translates three lines and saves. From that moment each customer
reads it in their language, and the programmer changed nothing.

**Which one do I choose? One version for each language, or only one.**

| Your customers…                         | Do this                                                                                 |
| --------------------------------------- | --------------------------------------------------------------------------------------- |
| All read the same language              | Leave one active language: the tabs do not appear and the form is simpler               |
| Read two or more languages              | One version for each. Start with the default language and translate the most used ones  |
| Read many, and you cannot translate all | Translate the messages that ask for something (a payment, a date) first, the rest later |

Versions by language with a fallback to the default one is industry standard (Intercom, Customer.io and Courier work like
this). The active languages are chosen in [Languages](languages.md).

### With only one active language

There are no tabs: the notification is a normal form, and a new one is written in the default language of the platform. If you
activate another language later, the tabs appear by themselves and what you had is the version of the default language.

### The notices the platform sends by itself

«Your Pro plan is active», «Your plan ends on December 24»: the backend sends these, already written in the five languages. You
do not have to do anything. If you want to say it your own way, open the notice in the same list: it is named by what it says,
and a line tells you that people get the original text. The list has only the notices your app can send: with no companies, the ones
about members are not there, and they appear when you turn companies on.

1. Write the **subject**, the **message** and the **short text** of the bell, in the tab of the language you want to change.
2. **Data you can use** has what changes in each notice (`{plan}`, a date): press one and it goes where you were writing. Beside
   it you see **how it reads, with sample data**.
3. Save. The notice says **Text changed by you**, and only that language changed.

**Back to the original text** undoes it, language by language. Data that the notice does not have (`{customer}`) is refused next
to its field. The type, the design and whether it is also sent by email are decided by the code.

**Which one do I choose? The original texts with my tone around them, or all in my own words.**

| What the notice says                                | Write                                                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| An amount, a date or what happens next              | Your greeting and then `{details}`: it is the original message, and it always says the right amount and date |
| Something general («Your plan is active. Welcome!») | Your own words                                                                                               |

_Example._ Subject: `Welcome to {plan}`. Message: `Thank you for trusting us. {details}`. The customer reads «Thank you for
trusting us. Your Pro plan is active from today…». Changing the texts of the system notices with data in braces is industry
standard (Stripe, Auth0 and Shopify work like this).

A notice whose text is written by the code of your project says so and has no form: it is changed there.

### What you may see

| Situation                                       | What the screen says                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| A code that already exists in that language     | There is already a notification with this code in that language.                     |
| A language that was turned off meanwhile        | That language is not active on the platform. Reload the page to see the active ones. |
| You leave a tab with changes                    | The tab says «not saved», and your text is still there when you come back            |
| Someone else wrote that version a moment before | The same «There is already» text: reload and edit theirs instead of writing over it  |

## Where to look in the code

`src/features/notification` has the screens, written by hand: the list (`components/notices-table.tsx`, one row per notice with
`notice-list.ts`), the new notice (`components/template-creator.tsx`) and the editor of versions (`components/template-editor.tsx`, rules in `versions.ts`, its Server Actions in
`template-actions.ts`). A notice the platform sends by itself is drawn by `components/notice-panel.tsx`, with its rules in
`notice-rules.ts`. The mocks are `e2e/mock-backend/notification-templates.ts` and `system-notices.ts`, and the browser tests are
`e2e/notification-templates.spec.ts`, `e2e/system-notices.spec.ts` and `e2e/notifications.spec.ts`.
