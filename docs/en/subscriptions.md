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

| State                      | When it happens                                                  | What the screen says and offers                                                               |
| -------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **Free plan**              | There is no subscription: the account has the default plan.      | «You are on the free plan». Button **Choose a plan**.                                         |
| **Free trial**             | The trial is running.                                            | When it ends and what happens then (see «The free trial»). **Cancel subscription**.           |
| **Active**                 | The plan is paid and running.                                    | How much, until when and how it renews. **Change plan**, **Cancel subscription**.             |
| **Payment late**           | The last charge failed, or the payment of a manual plan is late. | Until when the access stays, and (only when it is charged by itself) the day of the next try. |
| **Ends soon**              | The subscription was canceled for the end of the period.         | «Your subscription ends on… You keep your access until then». **Resume subscription**.        |
| **Canceled** / **Expired** | It is over.                                                      | The account is back on the default plan. **Choose a plan**.                                   |

### Automatic or manual renewal

Each subscription renews in one of two ways, and the screen never mixes them:

- **By itself.** There is a saved payment method and it is charged on the day the period ends. The text says: «Renews by
  itself on December 27, 2026 with Visa •••• 4242». The card appears only when the payment provider told it; when the
  method is not known the text just says «Renews by itself on December 27, 2026» (the web never invents a card).
- **By hand.** Nothing is charged by itself; the customer pays each period. The text says «You pay each period
  yourself. We remind you on December 20, 2026». When that day arrives the screen shows «It is time to pay» and, if the
  payment is late, «Your payment is late. You keep your access until…», without promising a new try, because there is
  none.

Which one do I choose? (for the person who builds the app): automatic renewal is what customers expect and loses the fewest of
them to forgetfulness; manual renewal fits invoices, bank transfers or markets where cards are rare. Both are industry
standard. You do not choose per screen: it follows the payment method of the subscription.

## Going up and going down (the rule)

The rule is the usual one, and the backend applies it; the web shows what it will do before you confirm:

- **Going up** (a price that costs more per month) applies **now**. The new plan starts today with a new period, and you
  pay only the difference: the price of the new plan minus the credit for the time you did not use of the old one.
- **Going down** applies **at the end of the period you already paid**. Until then you keep your current plan, because
  you paid for it. Nothing is charged and nothing is refunded.
- **During the free trial** every change applies now and nothing is charged.

A worked example. Pro costs $19 a month and Team $49 a month. The current period runs from November 27 to December 27
(30 days) and today is December 7, so 10 days were used and 20 are left.

| You do                   | When it applies  | What you pay now                                      | What happens next                                        |
| ------------------------ | ---------------- | ----------------------------------------------------- | -------------------------------------------------------- |
| Go from Pro up to Team   | December 7 (now) | $49.00 − credit of $12.67 (20/30 of $19) = **$36.33** | New period December 7 to January 6, at $49 from then on. |
| Go from Team down to Pro | December 27      | Nothing                                               | You keep Team until December 27, then Pro at $19.        |

The quote shows exactly these lines (**Charged now**, **Credit for the time you did not use**, **Applies**, **New
period**) before the confirm button, so nobody is surprised by an amount.

Which one do I choose? Going down at the end or now: the screen offers the end of the period, because the customer already paid
for it and gets the most from it; this is the industry standard (Stripe, Paddle and most SaaS do the same). Going down
now with a refund is a business decision that this version does not offer.

Going up: the quote is shown with what it charges now, and the dialog leads to the checkout (**Pay**), where only the
difference is paid and the change applies when the backend says the payment succeeded. Where there is no way to pay, the
dialog says so and only has **Close**; it never changes anything without paying.

### Undoing a downgrade

A downgrade waits, so it can be undone. While it waits, the Plan tab shows «Changes to Pro on December 27, 2026» with
the button **Undo the change**. After the day it applied, it is a normal change.

## Canceling and resuming

**Cancel subscription** asks for confirmation and, if the person wants, a reason (too expensive, it lacks something, not
using it, switching to something else, other) and a comment of up to 500 characters. Both are optional and help the
owner of the app understand why people leave. Industry standard: asking is common, forcing an answer is not, so the
reason can always be skipped.

Canceling never cuts the access: the subscription **ends at the end of the period**. The screen says it: «Subscription
canceled. You keep your access until December 27, 2026». Until then the state is **Ends soon** and the button is
**Resume subscription**. Resuming clears the cancellation and the plan renews as usual; nothing is charged by resuming.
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

- **The plan does not allow more** (the backend answers 402): a better plan exists, so it offers **Change plan**.
- **A count that starts again** (429 for a quota): no plan fixes it now, so it only says when the count starts again. The
  ordinary «too many requests» is not a quota and keeps its own text.

## The platform: `/platform/subscriptions`

For whoever holds the permissions of the subscriptions (read: `subscription.get_all`; give: `subscription.create`;
change: `subscription.update`). The list shows the company (or the user, in a single-company app), its owner, the plan,
the state, the end of the period and how it renews. Search and filters (state, plan) are done by the backend.

The menu of each row, and the card **Plan** of the page of a company, offer:

- **Give a plan.** Search the company (or the user), choose a plan and, if you want, the last day. No payment is
  involved: it is a gift. Without a last day the plan decides how long it lasts.
- **Change plan.** Moves the subscription to another plan with no payment.
- **Extend the end.** Sets the last day of the period. It has to be a day after today.
- **Cancel at the end of the period.** Asks for confirmation; the company keeps the plan until then.
- **End now.** Cancels right away and nothing is refunded. It asks you to type the name of the company (or the email of
  the user) first, because it cannot be undone.

Which one do I choose? To stop a customer: cancel at the end if they are leaving in good terms (they keep what they paid); end
now only for abuse or a mistake. Both are industry standard in billing consoles; typing the name before the destructive
one is a common guard.

Everything asks again on the server, and an error always shows a text written by the web for its code, never the message
of the backend.

## When a company is suspended or closed

When the platform suspends or closes a company, the people who are inside lose their session on the next request. They
land on the sign-in page with a notice: «The company you were in was suspended. You were signed out» (or «closed»). The
notice is shown once, and signing in again works for their other companies.

## Errors you can see

| Situation                                      | What the screen says                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| Resume something that is not set to end        | There is nothing to resume: the subscription is not set to end.                       |
| Undo a change that is no longer scheduled      | There is no change of plan waiting.                                                   |
| A plan that is not sold any more               | That plan or price cannot be chosen now. Pick another one.                            |
| Cancel what is already over                    | That subscription is already over.                                                    |
| A change that would charge, with no way to pay | «This change charges money and there is no way to pay here yet. Nothing was changed.» |
| A plan limit                                   | The notice of limits, with or without **Change plan**.                                |

Each change that is sent carries an idempotency key, so pressing twice, or a retry after a network failure, never does it
twice.
