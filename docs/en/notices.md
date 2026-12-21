# Notices: the banner, the usage bars and the sheet

What the app tells the customer without being asked: a payment that failed, a subscription that is about to end, credits that
run low. Everything here comes from numbers and dates the backend already gives; the web only chooses what to show. It
exists only where the module that owns the fact is on: no **billing** means no subscription notices, no plan-change sheet and
no usage bars; no **credits** means no credit notice. Single-company and multi-company apps behave the same (in a
multi-company app the notices are about the company the person is in, and a member who cannot pay is told whom to ask). The
bell, which keeps the history of what happened, has its own guide: [Notifications](notifications.md).

> **Is this standard?** Yes. Failed-payment notices with a grace period are what every subscription product does (Stripe
> calls the retry window «smart retries» and `past_due` the state in which the customer is warned but keeps access).
> Warning at 80 % of a quota and blocking at 100 % is the usual pair too.

## The banner of the app

One banner at a time, under the top bar of every screen of the signed-in area. When several things are true, the most
important one is shown first; when the person dismisses it, the next one appears.

| Priority | Notice                                   | When it shows                                                                                                                  | Button              | Can be dismissed                                        |
| -------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------- | ------------------------------------------------------- |
| 1        | **Your last payment failed**             | The subscription is `past_due`. The text says the end of the grace days (`grace_ends_at`).                                     | **Pay now**         | **No**: it stays until it is paid or the grace days end |
| 2        | **Your plan needs a payment**            | A plan that is paid by hand and whose renewal notice date (`renewal_notice_at`) has come                                       | **Pay now**         | Yes                                                     |
| 3        | **Your subscription ends soon**          | The subscription is set to end at the period end and that date is within `billing.renewal_notice_days` days (7 by default)     | **Keep my plan**    | Yes                                                     |
| 4        | **Your free trial ends soon**            | The trial ends within 3 days (`trial_ends_at`)                                                                                 | **See my plan**     | Yes                                                     |
| 5        | **You have no credits left**             | They ran out: the AI is stopped until more come in                                                                             | **Buy credits**     | Yes                                                     |
| 6        | **You are running low on credits**       | 80 % of the credits are used (`low` in `GET /me/credits`, `CREDITS.LOW_NOTICE_PERCENT`). It says how many are left of how many | **Buy credits**     | Yes                                                     |
| 7        | **Your payment was approved / rejected** | A bank transfer (manual payment) was decided in the last 14 days. A rejection is the one with the reason `rejected`            | **See my payments** | Yes                                                     |

How to read the table:

- **Pay now appears only when the customer pays by hand** (`next_charge.charged_by: "customer"`), or when the saved card failed and no try is left.
  While the charge is tried again by itself, the first notice says «We try the charge again by ourselves» and the button is **See my plan**:
  there is nothing to pay twice. What the coupon or the balance covers (`"none"`) has no notice: it renews by itself.
- **Dismissed means dismissed for the session.** It is remembered in the browser tab (`sessionStorage`); closing the tab or
  signing in again brings it back if the situation is still true. The failed payment has no close button.
- **The banner does not repeat what the page already says.** The low-credits notice is hidden on `/credits`, the decision of a
  transfer on the payments tab, and the subscription notices on the billing pages (`/billing/...`), which show the same state in full
  and have their own buttons.
- **The dates are the backend's.** The web never works out when the grace days end; it writes `grace_ends_at`. The notice of a
  trial or of an ending subscription uses the date of the subscription.
- **When few are left is said by the backend**, with the same rule as its notice and email, and it also counts the credits of the
  plan. Who never had credits is not told that they ran out. The people of a client whose agency pays the credits see neither: the
  agency does.
- **A decided payment is news for 14 days.** It is read from the latest ten payments of the person, and it is told only in the
  company it was paid for: an owner of two companies does not read in one that a payment of the other was rejected.
- **Read once per load.** The notices are read when the page is loaded or refreshed, not by polling, so a payment that is
  confirmed does not make the banner vanish by itself until the next page. This is a deliberate choice: it costs two calls per
  page and no timers.
- **Members.** Whoever cannot pay (a member of a company) sees the same banner with «Ask the owner or an admin of the company»
  and no button.
- **A complimentary plan asks for nothing.** Who has a plan the platform gave never sees a payment or an «ends soon» notice of it:
  there is nothing to pay. Its billing page says until when it lasts.
- **Colors.** Danger for the failed payment, warning for the ending ones, info for the trial, success for an approved payment.
  Every banner has an icon and text, never color alone, and it works in the light and the dark theme.

**Which one do I choose? Notices only on the web, or also by email.** The web banner reaches the person who is using the app
now, which is the one who can act. An email reaches people who stopped coming (the usual case for a failed payment and for a
trial that is about to end). The backend sends the renewal and the failed-payment emails itself when the module `notification` is
on; the web adds no emails. It also writes when a transfer is decided, when the credits of a company run out and when bought
credits are about to expire (the list is in [Notifications](notifications.md)). Leave all of them on: who pays is often not who is using the app. The banner of
low credits has no email on purpose: at that moment there is still time. If you want no web banners at all, remove `<AppNotices />` from
`src/app/(shell)/layout.tsx`; the usage bars and the 402 sheet keep working.

## The usage bars

On **Usage** (`/billing/usage`) each limit of the plan has a bar (`GET /me/usage`):

| Share used   | Bar and text                       | What the screen offers                                |
| ------------ | ---------------------------------- | ----------------------------------------------------- |
| Under 80 %   | Normal («Within the limit»)        | nothing                                               |
| 80 % to 99 % | **Warning** («Close to the limit») | nothing yet                                           |
| 100 %        | **Danger** («Limit reached»)       | **Change plan** for who may change it, or whom to ask |

A limit with no cap says «No limit». The page also says when the count starts again (`reset_at`), or that it never does.
The level never relies on color alone: the text and the icon change too.

## The sheet of a refused call

Described with the credits, because it also leads to buying credits: [The sheet of a refused call](credits.md#the-sheet-of-a-refused-call-402-and-429).
In short: any `402` or quota `429` of any call opens one sheet with **Buy credits**, **Change plan**, or only the date when a
quota starts again.

## What the template lets you turn off

| You turn off…     | What disappears                                                 |
| ----------------- | --------------------------------------------------------------- |
| module `billing`  | The subscription notices, the usage bars, the plan-change sheet |
| module `credits`  | The low-credits notice and the **Buy credits** sheet            |
| module `payments` | The **Pay now** buttons; the notices still tell what is wrong   |

## Where to look in the code

`src/features/notices/rules.ts` has the priority and the thresholds (with its tests next to it), `app-notices.tsx` is the
server component that reads the data, and `components/notice-banner.tsx` is the banner. The mock backend scenarios that
produce each notice are in `e2e/mock-backend/subscriptions.ts` (`pastDueAuto`, `payDue`, `endingSoon`, `trialSoon`) and the
controls `/__billing` and `/__credits`; the browser tests are `e2e/notices.spec.ts`.
