# Plans and prices

How to sell with Tenshi Frontend: the public price page, and the screens where the platform creates plans and prices.
They exist only when the backend has the module **billing** (`billing` in `GET /app/capabilities`). Without it there is no
`/pricing`, no **Plans** entry in the menu and no link to either: both addresses answer 404. `single` and `multi`
tenancy behave the same.

## What a visitor sees: `/pricing`

Open to anyone, with no session. The page reads the public list (`GET /plans`, API key only) and draws one card per plan:
name, description, the final price in US dollars, how often it renews, limits, credits and features, and the free trial.

- **The selector of the way of paying.** Every price on sale can be found: the options are the ways of paying your plans really have, in this
  order: Monthly, Yearly, Every 3 months (and the like), 3 months at once, One-time payment. It appears only when some plan can be paid in
  two ways or more; with more than three options it is a list. A plan that does not have the chosen way shows its own price. The free days,
  the seats and the button of a card are always the ones of the price it shows. The same selector is in **Choose a plan** and in the preview
  of the editor.

  | You sell                                     | What the selector offers            |
  | -------------------------------------------- | ----------------------------------- |
  | Pro monthly and yearly                       | Monthly · Yearly                    |
  | Pro monthly and for life                     | Monthly · One-time payment          |
  | Pro monthly and yearly, Agency only for life | Monthly · Yearly · One-time payment |
  | Every plan with one price                    | No selector                         |

  Two active prices of one plan with the same period (two monthly ones) are the same option, and only the first one is shown: archive the
  old one.

- **The card that stands out ("Most chosen").** The backend has no such flag, so the web follows the usual layout of a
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
2. **New plan** opens a full page. Fill: **name**, **code** (lower case letters, digits, `-` or `_`; it never changes
   after the plan is created), description, whether it is **shown on the price page**, whether it is **the plan
   everybody starts with**, **limits** (what is limited, how much, per day, week, month or in total), **features**
   (type a name, press Enter) and, if the credits module is on, **credits** per period. With the module `ai`, the
   section **Artificial intelligence** sets what the plan brings of the AI and checks that it cannot lose money: see
   [AI](ai.md).
3. At the right, the **preview** is the same card as `/pricing`, with its selector when the plan has several prices, so you see what visitors will see while you type.
4. Optionally type the **first price**. Leave the amount empty to make a free plan.
5. **Create plan.** The plan is on the price page right away if it is public.

On a phone the sections fold under their titles and the save bar stays at the bottom.

## Price types: which one do I pick?

Amounts are typed in dollars with decimals (`19.99`); the web converts them once to the whole number the backend keeps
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

## Charging per seat (per person)

**A seat is the place of one person. If a company buys 5 seats, 5 people come in.** When you create a price, the option
**Charged** has two answers:

- **Per company.** One price, however many people it has. How many fit is said by the limit of the plan.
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

The backend gives no stable code for these, so the web names the case from what you were doing and writes its own text
(the message of the backend never reaches the screen).
