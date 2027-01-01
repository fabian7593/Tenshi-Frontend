# Plans and prices

How to sell with Tenshi Frontend: the public price page, and the screens where the platform creates plans and prices.
They exist only when the backend has the module **billing** (`billing` in `GET /app/capabilities`). Without it there is no
`/pricing`, no **Plans** entry in the menu and no link to either: both addresses answer 404. `single` and `multi`
tenancy behave the same.

## What a visitor sees: `/pricing`

Open to anyone, with no session. The page reads the public list (`GET /plans`, API key only) and draws one card per plan:
name, description, the final price in US dollars, how often it renews, limits, credits and features, and the free trial.

- **While there is no way to pay**, a plan with a price shows its card with the button off: «Not on sale yet». It happens when no
  payment provider is on, for example while you wait for your account at Stripe. The free plan, and the free days that ask for no
  card, still open the sign-up. Turn a provider on and the button comes back by itself, here and in **Choose a plan**.
- **The selector of the way of paying.** Every price on sale can be found: the options are the ways of paying your plans really have, in this
  order: Monthly, Yearly, Every 3 months (and the like), 3 months at once, One-time payment. It appears only when some plan can be paid in
  two ways or more; with more than three options it is a list. A plan that does not have the chosen way shows its own price. The free days,
  the seats and the button of a card are always the ones of the price it shows. The same selector is in **Choose a plan** and in the preview
  of the editor.

  | You sell                                     | What the selector offers            |
  | -------------------------------------------- | ----------------------------------- |
  | Pro monthly and yearly                       | Monthly · Yearly                    |
  | Pro monthly, every 6 months and yearly       | Monthly · Yearly · Every 6 months   |
  | Pro monthly and for life                     | Monthly · One-time payment          |
  | Pro monthly and yearly, Agency only for life | Monthly · Yearly · One-time payment |
  | Every plan with one price                    | No selector                         |

  Two active prices of one plan with the same period (two monthly ones) are the same option, and only the first one is shown: archive the
  old one. When paying several months costs less than paying month by month, a line beside the selector says it: «Save up to 20% paying
  several months» (see [the discounts](#discounts-for-paying-several-months)).

- **The card that stands out ("Recommended").** The backend has no such flag, so the web follows the usual layout of a
  price page: with three plans, the one in the middle; with two, the one that is not the plan everybody starts with;
  otherwise none. Industry standard: yes, highlighting one tier is how most price pages guide the choice.
- **The free trial.** Its text follows the setting `billing.trial_payment_method` of the whole app:
  - `end`: "14 days free, no card needed". The card is asked when the trial ends.
  - `start`: "14 days free. We ask for your card now and charge nothing until December 20." The card is asked at the start
    and the first charge is on the day the trial ends.
- **The button.** Signed out, it goes to `/register?plan=<code>&price=<id>`. Signed in, it goes to `/billing/plans?plan=<code>&price=<id>`,
  the screen that chooses or changes the plan (see [The subscription](subscriptions.md)).
- **How they line up.** By how many there are, so none is left alone in its row: three in a row, four two by two, five in three and
  two.
- **Search engines** may show this page, the legal texts, the sign-up and the sign-in. The rest of the app never appears in them.
- **No plans on sale.** A short message says prices are not published yet. There is never a "coming soon" page.

The list is kept for a short time (30 seconds by default, `TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS`), so a busy page does
not call the backend on every visit; a change made in the plan screens shows at once.

### The plan travels through the sign-up

The chosen plan rides in the address (`?plan=&price=`, and `&seats=5` when it is paid per person), in hidden fields of the
register form and in a small cookie of the web (`tenshi_plan`, httpOnly, 7 days, only the plan, the price and the number of
people) so it survives the email confirmation, which may be opened later. The sign-up also tells the backend, so the person
finds it the same way if they confirm or sign in on another device. The sign-in link after the confirmation and a social
sign-up carry it too, and after signing in the person lands on `/billing/plans` with the plan pointed out and their number of
people set. A plan that is not on the price page is dropped.

## Creating a plan (platform, **Plans**)

Needs the permissions of the plan routes; the menu entry shows for who can read or change plans, and every action asks
again on the server.

1. **Plans** lists every plan with its status (on sale or archived), whether it is shown on the price page, the default
   one, the cheapest price and the subscribers (with how many are in trial). Search by name or code; filter by status or
   by "shown on the price page".
2. **New plan** opens a full page, in this order:

   | Section                     | What you fill in                                                                                                                                                                                                                               |
   | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | **Basics**                  | **Name**, description, whether it is **shown on the price page** and whether it is **the plan everybody starts with**. The code comes out of the name (folded under **Technical details**: only the links, the coupons and the reports use it) |
   | **Translations**            | The name and the description in the other languages: [below](#the-texts-in-other-languages)                                                                                                                                                    |
   | **Limits**                  | How much of each thing the plan allows, each limit with its name: [below](#the-limits-people-client-workspaces-and-your-own)                                                                                                                   |
   | **Features**                | A list with switches: turn on what the plan includes. Each one says what it does: [below](#the-features-a-list-not-a-code)                                                                                                                     |
   | **Artificial intelligence** | With the module `ai`: the credits of each month, the pieces and the levels ([AI](ai.md#the-ai-of-a-plan-plan-editor)), and [whether the plan can lose money](#can-this-plan-lose-money)                                                        |
   | **Other credits**           | Only if your app sells something else by credits: [below](#ai-credits-or-other-credits)                                                                                                                                                        |
   | **First price**             | Optional. Leave the amount empty to make a free plan. With a monthly price, the [discounts for paying several months](#discounts-for-paying-several-months) are under it                                                                       |

3. At the right, the **preview** is the same card as `/pricing`, with its selector when the plan has several prices, so you see what visitors will see while you type.
4. **Create plan.** The plan is on the price page right away if it is public.

**Not sure what a field is?** Each one has an **(i)** beside its name: what it is for, and an example. It opens by passing the mouse over
it, with the keyboard or with a tap, and closes with Escape or a tap outside. The prices and the [coupons](platform-payments.md#coupons)
have it too.

On a phone the sections fold under their titles and the save bar stays at the bottom.

## The limits: people, client workspaces and your own

Two limits are the same in almost every app, so they have a field of their own:

| Field                  | What it says                                                                                        | Left empty                    | When it is shown                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------- | -------------------------------------------------------------- |
| **People per company** | The most people a company may have on this plan. The members count, and the invitations waiting too | No maximum                    | When the backend counts people (`TENANCY.SEATS`)               |
| **Client workspaces**  | How many workspaces of their own clients an agency may open, each with its people and data apart    | It is not a plan for agencies | When the app has [agencies](branding-and-agency.md#the-agency) |

_Example._ Pro has **People per company** 10. Company A has 9 people and one invitation waiting: it is full. To invite somebody else, it
changes plan or cancels the invitation. And Agency has **Client workspaces** 25: a workspace that is paused does not count.

- **With a price per person, People per company does not count**: the company has the people it pays for. See
  [charging per seat](#charging-per-seat-per-person).
- **The other limits are a list too**: every module that is on says which ones it has (exports, conversations in the chat of the website…), with
  its (i) and what an empty field means: no limit, not included, or the usual value of the app. The ones that already have a sensible
  value (the largest file, when an agent asks before going on) are folded under **More limits**.
- **A limit of your own app** appears here with its name as soon as its module declares it (`planLimits`: `docs/en/modules/billing.md` of the backend, section 3.16).
  Until then, **Add a limit of your app that is not on the list** takes the name your code asks for, how many, and when the count starts again.

## The features: a list, not a code

Nobody has to know a name by heart. The backend answers which features exist (`GET /plan/options`), and the editor shows them as switches,
by group: the company and its brand, its customers and its other tools, and the ones **of your app**. The pieces of the AI are in their own
section.

| What you see                                          | What it means                                                                                                   |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| A switch with its name and a line                     | A feature of a module that is on. Turn it on and the plan has it at once, also for who already pays it          |
| "Your app has this turned off now"                    | The plan already had it, but the configuration does not use it: it changes nothing until it is on               |
| **Of your app**                                       | What your own modules declare, the flags of `FEATURE_FLAGS`, and any old code a plan still has: nothing is lost |
| **Add a feature of your app that is not on the list** | Folded: only for a name your code asks for and no module declares yet                                           |

## AI credits or other credits?

|                     | **AI credits each month** (section Artificial intelligence)                                             | **Other credits**                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| What they are for   | Questions, agents and what runs by itself: they are spent when the AI answers                           | Something else your app sells by units, for example SMS                               |
| Who takes them off  | Tenshi, by itself, with what each answer cost                                                           | Your code, when it delivers the thing                                                 |
| When they are given | Every month, also in a plan paid by the year                                                            | Tenshi keeps how many the plan gives and shows them on its card; your code gives them |
| What else they have | What is kept for the next month, the overage and the check of [losing money](#can-this-plan-lose-money) | Only the kind (`sms`) and how many                                                    |

**Which one do I choose?** AI credits, if your app has AI. Other credits, almost never: leave it empty unless you really sell that
other thing. Writing `ai` there is refused, because it already has its section.

## One currency for the whole project

Every plan price, [pack of credits](credits.md#credit-packs-platformcredit-packs) and amount [coupon](platform-payments.md#coupons)
is in **one currency**, the one of the project: `PAYMENTS.CURRENCY` of the backend, `USD` by default. The web reads it from
the backend (`billing.currency` of `GET /app/capabilities`) and the forms say it in words: the amount of a price reads "In US
dollars, the currency of the whole project, with decimals, for example 9.99". Nobody chooses a currency in a form, and an
action sends the one of the project even if the browser was told something else; the backend refuses any other one.

**An example.** The project charges in US dollars and a plan costs `US$9.99`. A customer in Mexico pays with a card in
Mexican pesos: the card is charged US$9.99, and their bank converts it to pesos with its own rate (some banks add a small
fee for paying abroad). The customer pays the same as everybody; Tenshi does not convert anything and keeps one price list.

**Why only one?** It is how most SaaS charge: GitHub, for example, charges in US dollars in every country. One currency
keeps one price list, numbers that can be added up in the [business panel](business-metrics.md) and no exchange rates to
keep. Some payment providers can show a local price and convert underneath (Stripe calls it Adaptive Pricing): that is a
setting of the provider, not of Tenshi, and the project still charges in its currency.

**Which one do I choose?** `USD` when the customers are in several countries: every card can pay it. A local currency
(`CRC`, `EUR`, `MXN`) only when every customer pays in it, for example a SaaS sold only in one country. Change it before
selling: the prices, packs and coupons that already exist keep the currency they were made in (the backend explains
it in `docs/en/modules/billing.md`, section 3.17).

## Price types: which one do I pick?

Amounts are typed in the currency of the project with decimals (`19.99`); the web converts them once to the whole number the backend keeps
(`1999`) and shows "It will be saved as $19.99" before saving. The price is final: it is what the person pays. More
decimals than the currency has are refused, never rounded.

**How many decimals has a currency?** The same as in the backend, from one table (`src/lib/i18n/currency.ts`): two for almost all
(`US$19.99`, `₡4500.00`, `COL$59000.00`), none for the yen, the won, the Chilean peso or the guaraní, and three for the dinars of
Kuwait, Bahrain, Jordan or Tunisia. In a price list the `.00` is not written; in a receipt it is. The browser has its own table and
it does not match the one of the banks (it says the Colombian peso has no cents), so it is never asked: one zero too many is a
charge a hundred times bigger.

| Type                | What it is                                                             | Pick it when                                   | Example                            |
| ------------------- | ---------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------- |
| **Renews**          | Charged again every period until the person cancels. Can have a trial. | It is a subscription: the usual choice.        | Pro, $19 every month, 14 days free |
| **Paid in advance** | One payment covers several periods, then it ends.                      | You want the money up front for a fixed term.  | Season pass, $99 for 6 months      |
| **Paid once**       | One payment, never expires, nothing is charged again.                  | The access is for life, or a one-off purchase. | Lifetime licence, $299 once        |

Industry standard: recurring prices (monthly and yearly) are the norm for SaaS; a yearly price a bit under twelve monthly
ones is a common way to keep customers longer; lifetime deals are a known tactic but rarer, because they stop income.

## Discounts for paying several months

A customer who pays 6 or 12 months at once pays less for each one. You only type the percentage, and the web works out the price.

**Step by step**, with Pro at $20 a month:

1. In the plan, under its monthly price, find **Discount for paying several months**.
2. **6 months, % off**: type `10`. Under it: «They pay $108 and save $12.»
3. **12 months, % off**: type `20`. Under it: «They pay $192 and save $48.»
4. In a new plan they are saved with **Create plan**. In one that exists, press **Put the discount on sale**.

| The customer pays | Sum                 | Pays | Each month comes to |
| ----------------- | ------------------- | ---- | ------------------- |
| Month by month    | $20                 | $20  | $20                 |
| Every 6 months    | $20 × 6, less 10 %  | $108 | $18                 |
| Every year        | $20 × 12, less 20 % | $192 | $16                 |

- **It is a price like the others.** 6 months is a price that renews every 6 months, and 12 months is the yearly one. It is on the price
  page for everyone, and who buys it keeps paying it when it renews.
- It copies the currency, the charge per person and the free trial of the monthly price. Without a monthly price there is nothing to
  count from: add it first.
- The percentage is a whole number from 1 to 90. Empty is no discount.
- **To change one that is already on sale**, archive that price and type the new one. The field is off until then, and says so.
- **Too big a discount is refused** when the plan gives AI: a customer who pays 12 months gets the credits of every month just the same.
  See [Can this plan lose money?](#can-this-plan-lose-money).

### Which one do I choose: a discount or a coupon?

|                  | Discount for paying several months                      | [Coupon](platform-payments.md#coupons)                                              |
| ---------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Who gets it      | Everyone who pays 6 or 12 months                        | Who has the code                                                                    |
| Where it is seen | On the price page, always                               | Nowhere: you give the code in an email or a campaign                                |
| How long         | While they keep that price                              | What you decide: one payment, some, or forever, with a last day and a limit of uses |
| Pick it for      | The offer you always have: «pay the year and save 20 %» | A campaign, a friend, an apology: «SUMMER20, until the 31st»                        |

Start with the discount of 12 months: it is the one almost every SaaS has, and it brings the money of the year at the start. Use coupons
for what has an end. Both can be used at once, and then the coupon comes off the price that already has the discount: look at the total
before you give one.

## Can this plan lose money?

The AI costs you money each time it answers. A plan that gives many credits for a low price can cost more than it brings. In the section
**Artificial intelligence** of the editor, the panel **Can this plan lose money?** does the sum while you type:

_Example._ «The most its AI can cost: $4.20 of $20 (21%).» It is the worst case: every credit of the month spent in the most expensive model
of the plan. With a limit of 35 % (`AI.MARGIN.PLAN_MAX_PERCENT`), it says **Good**.

| It says          | It means                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Good**         | It is under the limit, or the plan gives no AI credits                                                                                          |
| **Too high**     | It is over it, or the plan is paid once and gives AI credits: **it will be refused**. Give fewer credits, raise the price or lower the discount |
| **After saving** | The price is not in dollars: the backend checks it when you save                                                                                |

It looks at **one month of the cheapest way of paying**, because the credits are given every month. With the discounts of the example,
that is the yearly one: $192 ÷ 12 = $16 a month, not $20. So a discount can turn a good plan into one that is refused. The panel counts the
discounts while you type them, in a new plan and in one that exists, before you put them on sale.

If one is too big, it is not put on sale and the page says which one it was and why: «The discount for 12 months, $48 per year, was not put
on sale. With this price, the AI of the plan could cost more than it leaves. Raise the price, lower the discount or give fewer credits.»

A plan paid once cannot give AI credits every month: the panel says **Too high** as soon as you choose **Paid once**. Sell its AI in packs.

The rest of what a plan brings of the AI is in [AI](ai.md#can-this-plan-lose-money).

## Charging per seat (per person)

**A seat is the place of one person. If a company buys 5 seats, 5 people come in.** When you create a price, the option
**Charged** has two answers:

- **Per company.** One price, however many people it has. How many fit is said by **People per company**, in the limits of the plan; the
  price itself says it too: «One price, up to 10 people.»
- **Per person.** The amount is what **one** person costs in each period. The company chooses how many and pays for each
  one. In that plan the limit of people does not count: as many fit as seats were bought.

Under it there is an example that changes while you type: with $7 a month it says "5 people pay $35 per month."

**An example with numbers.** The plan Team costs $7 per person a month.

| What happens                                                  | What is paid                                                            |
| ------------------------------------------------------------- | ----------------------------------------------------------------------- |
| A company buys 3 seats on day 1                               | $7 × 3 = **$21**                                                        |
| It wants to invite a fourth person                            | Nothing yet: the screen offers **Buy 1 more seat**                      |
| On day 16, with half a month ahead, it goes from 3 to 5 seats | Only the 2 new ones, for the half month left: $7 × 2 ÷ 2 = **$7** today |
| The next day 1, its usual date                                | $7 × 5 = **$35**                                                        |
| It goes down to 4 seats                                       | Nothing today. From the next billing date, **$28**                      |

What each person sees:

- **On `/pricing`** the card says "$7 per person per month" and has a − / + control with the total beside it: "5 people ·
  $35 per month". It starts at 1, and a visitor who chooses 5 arrives at the payment with 5 (the number travels with the
  plan, see above).
- **Inside the app** the control starts at the people there are (members and pending invitations) and does not go below
  that, because all of them need a place; the screen says why.
- **Adding, lowering and undoing** seats: [The subscription](subscriptions.md#the-seats).

**Which one do I choose: per company with tiers, or per person?**

| If…                                                                                                              | Choose                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Your customers are few, small and alike, and you want a price that is understood at a glance                     | **Per company**: Free, Pro and Business, each with its limit of people                                            |
| Each customer has a team that grows and every person gets value from it (a CRM, a help desk, project management) | **Per person**                                                                                                    |
| What costs you money is not the people but the files, the AI or the messages                                     | **Per company**, with limits or credits                                                                           |
| You sell to agencies that have client workspaces                                                                 | **Per company**: per person, each client of the agency would have that many people too. The screen warns about it |
| You do not know yet                                                                                              | **Per company**: it is easier to explain and to change                                                            |

Both are industry standard: GitHub, Slack, Notion and Google Workspace charge per person; many small SaaS sell tiers. They
can be mixed: Free with 2 people, and Team per person. What each one costs: per person, people share an account to save a
seat; with tiers, a customer with 11 people pays a whole tier for one of them.

**Per person** appears off, and says why, in two cases: with **Paid once** (there is no other charge where people could be
added) and when the backend has the seats off (`TENANCY.SEATS`). In an app with no companies the question does not appear:
each person pays for their own account.

## The texts in other languages

The name and the description are written once: that is the **original** text. In **Translations** there is a tab per active
language; what you fill there is read by whoever uses that language on the price page, in their subscription, when they pay,
in the emails and on the receipt. Where you leave a text empty, people read the original, and the tab says "not translated".
The tab of your default language comes last and says "original text": you nearly always wrote the original in it, so you only
fill it if you wrote the original in another language.

_Example._ Plan **Team**, with **Equipo** in Spanish. A customer in Spanish sees "Equipo", one in Japanese sees "Team".

**Which one do I choose: translate or not?** With one active language there is nothing to do (the section does not appear).
With two or more, always translate the description, which is a sentence, and the name only when it is a word with a meaning
("Team", "Business"); a brand name stays as it is. It is what Notion and Canva do.

Saving one language does not touch the others. A language you
[take off the platform](languages.md#leave-only-one-or-a-few) is no longer shown here, but its texts are not lost: they come
back with it. The same works for the packs and the action prices of the [credits](credits.md).

## A price in use is archived, never edited

Someone who subscribed paid a price. Changing it afterwards would change what they agreed to, so the backend refuses to
edit a price that a subscription or a payment points to. The screen says so before you try ("A price that someone already
uses never changes"), and if you try, it offers **Archive this price**. To change a price in use: archive it and add a new
one beside it. The people who have the old one keep it and keep paying it; new visitors see the new one. A price nobody
has used can still be edited. Archiving instead of editing or deleting is the industry standard (Stripe works the same
way).

The same idea applies to plans: a plan that someone has is never deleted, you **archive** it (it leaves the price page,
the subscribers keep it). The plan everybody starts with cannot be archived: make another plan the default first. An
archived plan takes no new prices.

## Errors you may see

- "A plan with this code already exists": codes are unique, even for archived plans.
- "Someone already uses this price": archive it and add a new one.
- "The plan everybody starts with cannot be archived": make another plan the default first.
- "With this price, the AI of the plan could cost more than it leaves…": raise the price, lower the discount or give fewer
  credits. See [Can this plan lose money?](#can-this-plan-lose-money).
- "The plan and its monthly price were saved. The discount for 12 months, $48 per year, was not put on sale.": a new plan is
  saved before its prices, so its page opens and says what was saved, which price was refused and why. Add it there, under
  **Prices**.

The one of the AI has a stable code in the backend (`ai_at_a_loss`). The first three do not, so the web names the case from
what you were doing. In every case the web writes its own text (the message of the backend never reaches the screen).
