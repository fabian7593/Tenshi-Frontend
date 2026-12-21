# The subscription

How a customer sees and manages the plan they pay for, and how the platform manages everyone's. It exists only where the
backend has the module **billing** (`billing` in `GET /app/capabilities`). Without it there is no `/billing`, no
**Subscription** entry in the menu and no link to it: the addresses answer 404. Single-company (`single`) and
multi-company (`multi`) apps behave the same; the only difference is who the subscription belongs to (the user, or the
company).

> Anything that charges money goes through the checkout (see [Paying](checkout.md)): buying a plan, a change that
> charges, paying a period by hand and the trial with the card at the start. Where the backend has no payment provider
> on, those buttons do not appear and the screens say there is no way to pay yet.

## Who can do what

| Person                                                           | Sees the subscription | Changes it |
| ---------------------------------------------------------------- | --------------------- | ---------- |
| Anyone in the company (or any user, in a single-company app)     | Yes                   | No         |
| The owner, and anyone with the permission `organization.billing` | Yes                   | Yes        |
| In a single-company app, the user themselves                     | Yes                   | Yes        |

A person who may not change it sees the same screens without the buttons and a line saying whom to ask. The buttons are
comfort: the backend checks the permission again on every call. Paying is a decision of the owner and the admins, as in
most SaaS (industry standard: whoever pays decides).

## What the customer sees: `/billing`

The menu entry **Subscription** opens `/billing`, with two tabs: **Plan** and **Usage** (the tab of payments is not part of this version).

The **Plan** tab shows the plan and its price, the state, the dates and how the next period is paid, with the actions
that fit the state. The state is a badge:

| State                      | When it happens                                                            | What the screen says and offers                                                                                 |
| -------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Free plan**              | There is no subscription: the account has the default plan.                | «You are on the free plan». Button **Choose a plan**.                                                           |
| **Free trial**             | The trial is running.                                                      | When it ends and what happens then (see «The free trial»). **Cancel subscription**.                             |
| **Active**                 | The plan is paid and running.                                              | How much, until when and the next charge. **Change plan**, **Cancel subscription**.                             |
| **Payment late**           | The last charge failed, or the payment of a manual plan is late.           | Until when the access stays, the day of the next try if there is one, and **Pay now** when it can be paid here. |
| **Ends soon**              | The subscription was canceled for the end of the period.                   | «Your subscription ends on… You keep your access until then». **Resume subscription**.                          |
| **Canceled** / **Expired** | It is over.                                                                | The account is back on the default plan. **Choose a plan**.                                                     |
| **A gift**                 | The platform gave the plan ([how](#giving-a-plan-the-complimentary-plan)). | «You have the Pro plan for free» and until when. **See plans**.                                                 |

### The next charge, by itself or by hand

One sentence says how much, when and who pays it. The screen never mixes the two ways:

| Who charges                                           | What the screen says                                                                            | Is there a button to pay?                         |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| **By itself**: the provider, or the card that is kept | «Charged by itself: $35 on January 9 with Visa •••• 4242»                                       | No: there is nothing to do                        |
| By itself, and its day passed a few hours ago         | «The charge of $35 is on its way»                                                               | No                                                |
| By the provider (Stripe, PayPal), and it failed       | «$35. The charge is tried again by itself», with the day of the next try                        | No: it would be charged twice                     |
| With the card Tenshi keeps, and it failed             | «Your saved card could not be charged. You can pay now another way», and when it is tried again | **Pay now**                                       |
| **By hand**: the customer pays each period            | «$35. You pay it before January 9. We remind you on January 2»                                  | **Pay now**, when the notice arrives              |
| By hand, and late                                     | «$35. You still have to pay it», and until when the access stays                                | **Pay now**                                       |
| The coupon or the balance covers it all               | «Renews by itself on January 9 and you pay nothing»                                             | No: there is nothing to pay, and no card is asked |

**The saved card failed. What does the owner do?** She presses **Pay now** and pays with another card or another way. Her plan is not late any more and
the old card is not tried again for that period. The next periods follow what she paid with: a card its provider keeps is charged by itself; any other way is paid by hand. If she does nothing, the saved card is tried again on the day the page says. The bank transfer is not offered while a
try is left: it takes days, and both would be charged.

The card appears only when the payment provider told it: the web never invents one. When something is taken off the price, the parts are
written under the sentence: «Price $40 · coupon −$4 · balance −$1».

Which one do I choose? (for the person who builds the app): automatic renewal is what customers expect and loses the fewest of
them to forgetfulness; manual renewal fits invoices, bank transfers or markets where cards are rare. Both are industry
standard. You do not choose per screen: it follows the payment method of the subscription.

**The dates are the ones of your billing.** Every date of the web is written in the time zone of the backend (`billing.timezone`), the same
of its emails and receipts: a period never ends on the 8th on the screen and on the 9th in the email.

### The balance

A company can have money in its favor: the time of a plan it paid and did not use. **My subscription** says it when there is any: «You have
$5 in your balance. It comes off your next payment of the plan by itself». It pays plans, not packs of credits, and nobody has to do
anything: it is a line of the order and of the next charge. Each currency has its own balance.

Example: the owner paid $49 for Agency and went to a smaller plan that is prepaid. The $12 she did not use are her balance, and the next
payment says «Your balance − $12».

## Going up and going down (the rule)

The rule is the usual one, and the backend applies it; the web shows what it will do before you confirm:

- **Going up** (a price that costs more per month) applies **now**. The new plan starts today with a new period, and you
  pay only the difference: the price of the new plan minus the credit for the time you did not use of the old one.
- **Going down** applies **at the end of the period you already paid**. Until then you keep your current plan, because
  you paid for it. Nothing is charged and nothing is refunded.
- **During the free trial** every change applies now and nothing is charged.

A worked example. Pro costs $19 a month and Agency $49 a month. The current period runs from November 27 to December 27
(30 days) and today is December 7, so 10 days were used and 20 are left.

| You do                     | When it applies  | What you pay now                                      | What happens next                                        |
| -------------------------- | ---------------- | ----------------------------------------------------- | -------------------------------------------------------- |
| Go from Pro up to Agency   | December 7 (now) | $49.00 − credit of $12.67 (20/30 of $19) = **$36.33** | New period December 7 to January 6, at $49 from then on. |
| Go from Agency down to Pro | December 27      | Nothing                                               | You keep Agency until December 27, then Pro at $19.      |

The quote shows exactly these lines (**Charged now**, **Credit for the time you did not use**, **Applies**, **New
period**) before the confirm button, so nobody is surprised by an amount.

Which one do I choose? Going down at the end or now: the screen offers the end of the period, because the customer already paid
for it and gets the most from it; this is the industry standard (Stripe, Paddle and most SaaS do the same). Going down
now with a refund is a business decision that this version does not offer.

Going up: the quote is shown with what it charges now, and the dialog leads to the checkout (**Pay**), where only the
difference is paid and the change applies when the backend says the payment succeeded. Where there is no way to pay, the
dialog says so and only has **Close**; it never changes anything without paying.

### A plan that is prepaid, or paid once for life

Only a price that renews is changed for another one that renews. The other two ways are **bought**: the card says **Choose Agency**, the
[checkout](checkout.md#what-the-order-says-before-paying) opens, and the plan that is bought takes the place of the one there was.

| What the owner has           | What she buys | What the order says                                                                                            |
| ---------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------- |
| Pro by the month, or prepaid | Pro for life  | «It starts today and takes the place of your current plan. What you have not used of it stays in your balance» |
| Basic for life               | Pro           | «It starts today and takes the place of the plan you have for life. That payment is not given back»            |
| Pro for life                 | Pro           | Nothing to buy: every card of Pro says **Current plan**                                                        |

A plan for life shows **Paid until: No end date**, and a prepaid one the day all that was paid ends. Nothing is charged again for
either, so the checkout does not say who renews it (nor for a [pack of credits](credits.md)).

### Undoing a downgrade

A downgrade waits, so it can be undone. While it waits, the Plan tab shows «Changes to Pro on December 27, 2026» with
the button **Undo the change**. After the day it applied, it is a normal change.

The same plan at another price (Pro by the month to Pro by the year) changes the billing period, not the plan: the dialog
is titled **Change the billing period of Pro** and says «The new billing period starts when the one you already paid ends.
Until then nothing changes.», and while it waits the Plan tab says «From January 21, 2027 you pay $70 for Pro.»

### Going down only when it fits

A smaller paid plan can only be chosen when what the company has today fits in it. Before showing the cards,
`/billing/plans` asks the backend whether each smaller plan fits (`GET /me/subscription/fit`). When one does not, its
card keeps the button **disabled** and shows a notice with one sentence per limit that is over, and a link to the page
where you fix it:

> **Pro does not fit what you have now**
> You have 9 people (counting 2 pending invitations) and Pro allows 8. Remove 1 or choose another plan.
> [Go to Members] [Go to Invitations]

> You have 3 active client workspaces and Pro allows 1. Pause or hand over 2 or choose another plan. [Go to Clients]

Pending invitations count as people, because each one takes a seat the moment it is accepted. Once you removed what is
over, come back to the plans: the button works again.

If something grows between opening the dialog and confirming (someone accepts an invitation in the meantime), the backend
refuses the change with `409 plan_over_limit` and the dialog shows the same notice instead of the confirm button.

Which one do I choose? Blocking a smaller plan until it fits, or letting it through and pausing what is over: for a paid
plan this screen blocks, because the person is choosing and can adjust first; nothing disappears by surprise. This is
the industry standard (Slack, Atlassian and Vercel ask you to remove seats or projects before a smaller paid plan).
Going back to the free plan is the one exception, below.

## The seats

Only in a plan that is [paid per person](plans-and-prices.md#charging-per-seat-per-person). **A seat is the place of one
person**: members and pending invitations use one each. The **Plan** tab has one line, «Seats: 4 of 5 in use», and the button
**Change seats**. It opens a dialog with a − / + control and one sentence that says what is paid, with the numbers of the
backend.

**More seats** are there at once. Only the new ones are paid, for the time that is left, and the billing date does not move.

> Today you pay $7 for 2 more seats, until December 24, 2026. After that, $35 per month. Your billing date does not change.
> [Continue to payment]

**Fewer seats** wait for the end of the period, because the ones of today are already paid.

> From December 24, 2026 you will have 4 seats and pay $28 per month. Nothing changes today. [Confirm]

Until that day the Plan tab says it with an **Undo** button.

| Example: Team, $7 per person a month, 3 seats since day 1 | What is paid                                       |
| --------------------------------------------------------- | -------------------------------------------------- |
| On day 16 it goes to 5 seats                              | 2 seats × $7, for half a month: **$7** today       |
| The last day of the month it adds one more                | **No charge today**: a few cents are not charged   |
| During the free trial it goes to 8                        | **No charge today**: it pays 8 when the trial ends |
| It goes down to 4                                         | Nothing today; **$28** from the next billing date  |

**The control does not go below the people there are now**, and says why. If someone came in while the dialog was open, the
backend refuses it and the dialog says how many are over, with a link to Members. Nobody loses their place by surprise.

**Inviting when all the seats are taken.** Members and Invitations show «All 3 seats are taken» with the price of one more and
the button **Buy 1 more seat** (or **Buy several**): the person pays and comes back to the invitation. Who may not pay reads
whom to ask. In a plan paid per company the same place offers **Change plan**, as always.

**Which one do I choose? Raising the seats, or changing the plan.** More seats when the product is fine and the team grew;
another plan when a limit or a feature is missing. Adding now for the time left, with the same billing date, and lowering at
the end of the period is industry standard: Slack, GitHub, Linear and Notion do the same.

A plan **paid in advance** does not change its seats halfway: they are chosen again when the next one is bought, and the line
says so.

## Back to Free

While a subscription runs, the card of the free plan (the plan marked as default) says **Back to Free** instead of being
hidden. Going back is a cancel at the end of the period, so it is **never blocked**: the customer must always be able to
stop paying. The dialog says when and what happens:

> **Back to Free?**
> You keep Pro until December 27, 2026, the end of the period you already paid. That day your account moves to Free and
> nothing more is charged.
> 2 people will be paused. 1 pending invitation is canceled. You can send them again later.
> Nothing is deleted; they come back by themselves if you move up again.
> [Choose who stays active] [Choose which clients stay active]
>
> [Keep Pro] [Back to Free]

After confirming, the toast says «Done. Your account moves to Free on December 27, 2026.», the card says «Your account
goes back to Free on December 27, 2026.» and the Plan tab offers **Resume subscription** until that day. **Cancel
subscription** on `/billing` shows the same preview of what will be paused.

### What is paused that day, and in which order

When the period ends, the backend makes the company fit the free plan, in this order:

1. **Pending invitations**, the newest first, are canceled.
2. **Members** who joined last are paused (never the owner). They show «Paused by the plan» in Members, with an (i)
   that explains it. They take no seat and keep everything they had.
3. **Client spaces** of an agency, the newest first, are paused. Nobody enters them; nothing inside is deleted.

The people affected get a notice: the owner reads what did not fit (it opens `/billing/plans`), and each paused member
reads that their access is on pause because of the plan (it opens **My account > Companies**).

Everything comes back by itself when the company moves to a plan with room. To bring one person back sooner, open the
menu of their row in Members and choose **Reactivate**: it takes a free seat, and without one the dialog says so and the
plan sheet of the app offers **Change plan**.

Which one do I choose? Letting the backend choose, or choosing yourself: if it matters who stays, remove or pause them
yourself before the day (the links of the dialog go straight there); otherwise let the backend pause the newest. Pausing
instead of deleting, and the newest first, is the industry standard for a downgrade to free (Slack keeps the history,
Atlassian and Vercel ask you to choose or pause the extra).

## Canceling and resuming

**Cancel subscription** asks for confirmation and, if the person wants, a reason (too expensive, it lacks something, not
using it, switching to something else, other) and a comment of up to 500 characters. Both are optional and help the
owner of the app understand why people leave. Industry standard: asking is common, forcing an answer is not, so the
reason can always be skipped.

Canceling never cuts the access: the subscription **ends at the end of the period**. The screen says it: «Subscription
canceled. You keep your access until December 27, 2026». Until then the state is **Ends soon** and the button is
**Resume subscription**. Resuming clears the cancellation and the plan renews as usual; nothing is charged by resuming. If the provider
had already ended it and cannot charge again, the page says it: «Your plan goes on, but it is not charged by itself any more», with **Pay
now**. If the provider does not answer, nothing changes and the page says to try again.
A subscription of a company that is being closed cannot be resumed (the company has to cancel the closing first).

Which one do I choose? Canceling at the end of the period (what this screen does) is the industry standard because the customer
paid for the whole period. Ending right now is something only the platform does, in `/platform/subscriptions`.

## The free trial

`/billing/plans` is the screen that chooses a plan; it opens from **Choose a plan** and **Change plan**, and it is where
the price page sends someone who is signed in (and where a new customer lands after signing up with a plan). It shows
the same cards as `/pricing`, the plan the customer chose there pointed out, and the plan of the account marked
**Current plan**.

The trial follows the setting `billing.trial_payment_method` of the whole app, and the screen reads it from the backend:

| Mode    | When the card is asked        | What the customer does here                                                                                     |
| ------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `end`   | When the trial ends.          | **Start free trial of 14 days** starts it right away, with no card. Before it ends, the screen says what to do. |
| `start` | Now, before the trial starts. | **Start 14 days free with a card** opens the checkout: the card is saved and nothing is charged today.          |

**It is used once.** After someone had a trial of an account, the card of the plan says «You already used your free
trial» and offers no button, even if the subscription ended. This is how every service with a trial avoids repeated
trials (industry standard); the backend decides, the screen only reads `trial_available`.

Which one do I choose? (for the person who builds the app): `end` converts fewer people but starts far more trials; `start` starts
fewer trials and converts better. Both are common; `end` is friendlier for a first product.

## Usage and limits: `/billing/usage`

One bar for each limit of the plan: what was used, what is left and the day the count starts again. A metric without a
limit says **No limit** and has no bar. The bar is calm until 80 %, turns to a warning from 80 % and to danger at 100 %.
At 100 % a notice names the limit and, for someone who may change the plan, offers **Change plan**; for anyone else it
says whom to ask.

The same notice appears where an action fails because of a limit, and it tells two cases apart:

- **The plan does not allow more** (the backend answers 402): a better plan exists, so it offers **Change plan**. When what
  is missing is a seat of a plan paid per person, it offers **Buy 1 more seat** with its price.
- **A count that starts again** (429 for a quota): no plan fixes it now, so it only says when the count starts again. The
  ordinary «too many requests» is not a quota and keeps its own text.

## The platform: `/platform/subscriptions`

For whoever holds the permissions of the subscriptions (read: `subscription.get_all`; give: `subscription.create`;
change: `subscription.update`). The list shows the company (or the user, in a single-company app), its owner, the plan,
the state, the end of the period and how it renews; a plan paid per person also shows its seats. Search and filters (state,
plan) are done by the backend.

The menu of each row, and the card **Plan** of the page of a company, offer:

- **Give a plan.** A **complimentary plan**: the company uses it and pays nothing. See the next section.
- **Change plan.** Only for a complimentary plan: moves it to another plan, or changes how many people fit, with no payment.
  Who pays changes their plan and their seats from their own account (`409 paid_subscription`), because it charges money.
- **Extend the end.** Sets the last day of the period. It has to be a day after today. A complimentary plan with no end
  does not offer it: there is no day to move.
- **Cancel at the end of the period.** Asks for confirmation; the company keeps the plan until then.
- **End now.** Cancels right away and nothing is refunded. It asks you to type the name of the company (or the email of
  the user) first, because it cannot be undone.

Which one do I choose? To stop a customer: cancel at the end if they are leaving in good terms (they keep what they paid); end
now only for abuse or a mistake. Both are industry standard in billing consoles; typing the name before the destructive
one is a common guard.

Everything asks again on the server, and an error always shows a text written by the web for its code, never the message
of the backend.

### Giving a plan: the complimentary plan

Use it when someone should have a plan without paying: your own company, a partner, a customer you want to make it up to, a
tester. The dialog asks for three things: **who**, **which plan** and **how long**. One line says the rest: «Nothing is
charged. If the company buys a plan, the complimentary one ends». The list of plans has every plan on sale, public or
private; an archived plan is never offered, however many there are.

**Which one do I choose?** The three shapes are the ones billing products use (Chargebee calls it a complimentary
subscription; Stripe does it with a 100 % coupon), so it is industry standard:

| Choose…          | What happens                                                               | Good for                                               |
| ---------------- | -------------------------------------------------------------------------- | ------------------------------------------------------ |
| **No end date**  | It renews by itself, free, until you end it. It is the one chosen at first | Your own company, a partner, an ally                   |
| **Until a date** | It ends on the day you choose                                              | A pilot of three months, a prize, a goodwill extension |
| **One period**   | It lasts one period of the plan, for example a month                       | Trying a bigger plan once                              |

**People** is optional: how many fit with the gift, in any plan. With 10, ten people come in; empty, the limit of the plan
counts. It appears only where the app counts the people of a company.

When in doubt between a date and no end: choose a date. You can move it later with **Extend the end**, and nobody forgets a
free plan that lasts for years.

**What you see.** The list and the page of the company show the badge **Complimentary** beside the plan, its end (or «No end
date») and «No charge». In the [business metrics](business-metrics.md) it counts in «Complimentary plans», never in the
income.

**What the person who received it sees.** Their billing page says «You have the Pro plan for free, a gift from the platform»
and until when, with a button to the plans. There is no next payment, no card, and nothing to cancel or resume, because
there is nothing to pay. No banner asks them for anything. They get everything the plan has, its credits of each period too.

**When they buy a plan**, it takes the place of the gift right away: the screen and the order say it before paying. It is a
new purchase, not a change of plan, so there is nothing to credit and the free trial is not offered.

**To take it back:** **End now**, or, for a gift with no end, **Cancel at the end of the period**, which is kinder. A gift with
a date ends by itself that day. Either way the company goes back to the free plan, with the same rules as any other ([what is paused that day](#what-is-paused-that-day-and-in-which-order)).

## When a company is suspended or closed

When the platform suspends or closes a company, the people who are inside lose their session on the next request. They
land on the sign-in page with a notice: «The company you were in was suspended. You were signed out» (or «closed»). The
notice is shown once, and signing in again works for their other companies. When the bell or the wallet finds out
first (they ask the backend on their own), the session ends there and the next sign-in page still says why: the web keeps
the reason five minutes in a small cookie (`tenshi_ended`, httpOnly, only the word).

The same happens inside a client space its agency paused: the next page lands on the sign-in page with «The client space
you were in was paused by its agency, so nobody can enter it for now». Someone who tries to switch into a paused space from an old page goes to **My
account > Companies** with a notice instead. A paused space is listed there grey, with «Paused» and an (i) that says
who resumes it, and it cannot be entered.

## Errors you can see

| Situation                                      | What the screen says                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| Resume something that is not set to end        | There is nothing to resume: the subscription is not set to end.                        |
| Undo a change that is no longer scheduled      | There is no change of plan waiting.                                                    |
| A plan that is not sold any more               | That plan or price cannot be chosen now. Pick another one.                             |
| Cancel what is already over                    | That subscription is already over.                                                     |
| A change that would charge, with no way to pay | «This change charges money and there is no way to pay here yet. Nothing was changed.»  |
| A plan limit                                   | The notice of limits, with or without **Change plan**.                                 |
| A smaller plan that does not fit               | The notice «Pro does not fit what you have now», one sentence per limit, with links.   |
| Reactivate a member with no free seat          | «Your plan has no free seats (5 of 5 in use).» and **Change plan**.                    |
| Fewer seats than people                        | «There is not a seat for everybody», how many are over, and a link to Members.         |
| Change or cancel a plan that was a gift        | Your plan is free, so it is not renewed or changed. Buy another one in the plans page. |

Each change that is sent carries an idempotency key, so pressing twice, or a retry after a network failure, never does it
twice.
