# Plans and prices

How to sell with Tenshi Frontend: the public price page, and the screens where the platform creates plans and prices.
They exist only when the backend has the module **billing** (`billing` in `GET /app/capabilities`). Without it there is no
`/pricing`, no **Plans** entry in the menu and no link to either: both addresses answer 404. `single` and `multi`
tenancy behave the same.

## What a visitor sees: `/pricing`

Open to anyone, with no session. The page reads the public list (`GET /plans`, API key only) and draws one card per plan:
name, description, the final price in US dollars, how often it renews, limits, credits and features, and the free trial.

- **Monthly / yearly selector.** It appears only when some plan sells both a monthly and a yearly price; with only one of
  them, there is nothing to switch and no selector. A plan that has no price of the chosen period shows the price it has.
- **The card that stands out ("Most chosen").** The backend has no such flag, so the web follows the usual layout of a
  price page: with three plans, the one in the middle; with two, the one that is not the plan everybody starts with;
  otherwise none. Industry standard: yes, highlighting one tier is how most price pages guide the choice.
- **The free trial.** Its text follows the setting `billing.trial_payment_method` of the whole app:
  - `end`: "14 days free, no card needed". The card is asked when the trial ends.
  - `start`: "14 days free. We ask for your card now and charge nothing until December 20." The card is asked at the start
    and the first charge is on the day the trial ends.
- **The button.** Signed out, it goes to `/register?plan=<code>&price=<id>`. Signed in, it goes to `/billing/plans?plan=<code>&price=<id>`,
  the screen that chooses or changes the plan (see [The subscription](subscriptions.md)).
- **No plans on sale.** A short message says prices are not published yet. There is never a "coming soon" page.

The list is kept for a short time (30 seconds by default, `TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS`), so a busy page does
not call the backend on every visit; a change made in the plan screens shows at once.

### The plan travels through the sign-up

The chosen plan rides in the address (`?plan=&price=`), in two hidden fields of the register form, and then in a small
cookie of the web (`tenshi_plan`, httpOnly, 7 days, only two ids) so it survives the email confirmation, which may be
opened later. The sign-in link after the confirmation carries it too. A plan that is not on the price page is dropped.
Limits: opening the confirmation link on another device loses the cookie (the backend cannot carry the plan inside the
email). A social sign-up carries it too, and after signing in the person lands on `/billing/plans` with the plan pointed out.

## Creating a plan (platform, **Plans**)

Needs the permissions of the plan routes; the menu entry shows for who can read or change plans, and every action asks
again on the server.

1. **Plans** lists every plan with its status (on sale or archived), whether it is shown on the price page, the default
   one, the cheapest price and the subscribers (with how many are in trial). Search by name or code; filter by status or
   by "shown on the price page".
2. **New plan** opens a full page. Fill: **name**, **code** (lower case letters, digits, `-` or `_`; it never changes
   after the plan is created), description, whether it is **shown on the price page**, whether it is **the plan
   everybody starts with**, **limits** (what is limited, how much, per day, week, month or in total), **features**
   (type a name, press Enter) and, if the credits module is on, **credits** per period.
3. At the right, the **preview** is the same card as `/pricing`, so you see what visitors will see while you type.
4. Optionally type the **first price**. Leave the amount empty to make a free plan.
5. **Create plan.** The plan is on the price page right away if it is public.

On a phone the sections fold under their titles and the save bar stays at the bottom.

## Price types: which one do I pick?

Amounts are typed in dollars with decimals (`19.99`); the web converts them once to the whole number the backend keeps
(`1999`) and shows "It will be saved as $19.99" before saving. The price is final: it is what the person pays. More
decimals than the currency has are refused, never rounded.

| Type                | What it is                                                             | Pick it when                                   | Example                            |
| ------------------- | ---------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------- |
| **Renews**          | Charged again every period until the person cancels. Can have a trial. | It is a subscription: the usual choice.        | Pro, $19 every month, 14 days free |
| **Paid in advance** | One payment covers several periods, then it ends.                      | You want the money up front for a fixed term.  | Season pass, $99 for 6 months      |
| **Paid once**       | One payment, never expires, nothing is charged again.                  | The access is for life, or a one-off purchase. | Lifetime licence, $299 once        |

Industry standard: recurring prices (monthly and yearly) are the norm for SaaS; a yearly price a bit under twelve monthly
ones is a common way to keep customers longer; lifetime deals are a known tactic but rarer, because they stop income.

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

## What is not here yet

A plan that needs a payment has no button on the screen that chooses a plan until the payment phase exists. The free trial,
changes that charge nothing, canceling and resuming already work: see [The subscription](subscriptions.md).
