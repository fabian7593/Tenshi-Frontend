# Paying: the checkout, the return page and the terms

How a customer pays in the web, step by step, and what you have to set up so it works. It exists only where the backend
has the modules **billing** and **payments** with at least one provider on. Without them there is no
`/billing/checkout`: the address answers 404 and no screen links to it. Single-company (`single`) and multi-company
(`multi`) apps behave the same; the only difference is who pays (the user, or the owner or an admin of the company).

> Every way the backend can ask for is open: the hosted page (`redirect`), 3-D Secure (`authenticate`), a form of the provider
> inside the page (`embedded`) and bank transfer (`manual_instructions`). Anything else the backend might invent says «This
> way of paying is not available here» and is never shown as paid.

## The one screen: `/billing/checkout`

Five things end up on the same screen, so the customer learns it once:

| What the customer does                                 | Address                                                | What the summary shows (all numbers come from the backend)                                                                                   |
| ------------------------------------------------------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Buys a plan                                            | `/billing/checkout?kind=buy&plan=pro&price=2`          | The plan, the period, what the coupon and the balance take off, and the total                                                                |
| Buys a plan that is paid per person                    | `/billing/checkout?kind=buy&plan=team&price=5&seats=5` | The seats and what each one costs: «5 seats × $7», and the total                                                                             |
| Adds [seats](subscriptions.md#the-seats) to their plan | `/billing/checkout?kind=seats&seats=5`                 | How many are added and until when they are paid, what is charged today and what comes after                                                  |
| Changes to a dearer plan (pays the difference)         | `/billing/checkout?kind=change&price=3`                | The price, the credit for the unused time and the amount due today                                                                           |
| Pays the next period by hand, or a late one            | `/billing/checkout?kind=renew`                         | What the next period costs (`subscription.next_charge`), never the first price of the plan: a yearly subscription shows and charges the year |
| Starts a free trial with the card at the start         | `/billing/checkout?kind=trial&plan=pro&price=1`        | «Charged today: $0», the day of the first charge and how much it will be                                                                     |

You never type these addresses: the buttons of **Choose a plan**, **Change plan**, **Pay now** and **Choose how to pay**
lead there. **The web works nothing out: every amount is asked to the backend before anybody pays**, and it is the one that will be
charged. A first purchase is quoted too (`GET /me/subscription/quote`), with its seats, its coupon, the balance and its dates, and so is a
[pack of credits](credits.md#2-the-packs) (`GET /me/credits/packs/:id/quote`).

### What the order says before paying

| Line                    | When it appears                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Price**               | Only when something is taken off                                                                                    |
| **Coupon SAVE10** − $10 | A coupon applies: one the account [redeemed before](#coupons), or the one typed here                                |
| **Your balance** − $5   | The company has [money in its favor](subscriptions.md#the-balance). It comes off by itself                          |
| **Period**              | From when to when the plan is paid; «One payment, with no end» for a price that is for life                         |
| **Charged on…**         | Only in a free trial: the day of the first charge and its amount, with the coupon and the balance already taken off |
| **Total today**         | What is charged when the button is pressed. The button says the same amount                                         |

When the purchase takes the place of a plan the account has, one sentence under the total says what happens to that plan
([which one, and when](subscriptions.md#a-plan-that-is-prepaid-or-paid-once-for-life)).

**When the total is 0, no card is asked.** The balance or a coupon covers it all (or the trial needs no card): the page says «There is
nothing to pay today, so we do not ask how to pay», and the button says **Activate my plan** or **Start the free
trial**. If the amount changed meanwhile, the backend refuses it and the page says «Nothing was charged».

**When there is nothing to pay** (the plan was just bought, or it renews by itself) there is no button: the page says it and
leads to the subscription.

Who has a [complimentary plan](subscriptions.md#giving-a-plan-the-complimentary-plan) buys like a new customer, with one line more
in the summary: «When you pay, this plan replaces the free one you have now».

The screen has the summary, the way to pay and **one** button. The ways to pay come from `GET /plans`
(`payment_providers`): cards (Stripe, Tilopay) first, then PayPal, and the test provider (`fake`) only when the backend
has it on. Each way says whether it renews by itself or whether the customer pays each period.

Who may pay: the owner and anyone with `organization.billing` (in a single-company app, the user). The others see a line saying
whom to ask, with no button. Hiding the button is comfort: every action asks the permission
again and the backend decides.

## What happens when the customer presses the button

1. The web sends the request to the backend with a header `Idempotency-Key` made for this attempt.
2. The backend answers with the payment and what to do next (`next_action`). The web follows it:

| The backend says                             | The web does                                                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `next_action: none` and `succeeded`          | Shows «Payment confirmed» (the only success there is)                                                                      |
| A subscription and **no** payment (`null`)   | Also done: nothing was to be charged (a change at no cost). It is never read as a failed payment                           |
| `refunded` or `partially_refunded`           | A neutral «This payment was refunded». Never a success: the money went back                                                |
| `redirect`                                   | Goes to the payment page of the provider (only to `https`, or `http` on this machine for development)                      |
| `authenticate`                               | The bank asks to confirm (3-D Secure), then the return page asks the backend                                               |
| `embedded`                                   | The card form of the provider inside the page, then the return page asks the backend                                       |
| `manual_instructions`                        | The details of the transfer and the upload of the receipt; the payment stays `pending` until approved                      |
| Anything else                                | «Not available here». Never a success                                                                                      |
| `failed`                                     | Says why (the code of the backend, in the customer's language) and offers **Try again**                                    |
| `unknown`                                    | «We are confirming your payment. Do not pay again.»                                                                        |
| `409` with `reason: payment_being_verified`  | The same text as `unknown`: another payment of the person has an unknown result                                            |
| Any other `409` (no `reason`)                | An ordinary error: the payment cannot make that step. After a cancel, the web reads the payment to say how it really ended |
| `502` with `reason: provider_refused`        | The provider said no: «Nothing was charged. Try another way of paying». The attempt is over                                |
| `503` with `reason: provider_not_configured` | That way of paying has no keys yet: «Nothing was charged: choose another one»                                              |
| No answer (network, timeout, any other 5xx)  | «We got no answer, and the previous payment may have gone through.» The same attempt can be repeated                       |

### Why there is one key per attempt

A payment must happen **once** even if the customer double clicks, the connection drops after the card was charged, or
the browser retries. The key is the proof: the backend remembers the answer of a key, so the same key returns the first
result instead of charging again. The rule of the web:

- A click while the first call is still running is ignored (one payment per double click).
- The key is kept **together with the data of the attempt** (the way of paying, the test card) in the tab
  (`sessionStorage`, one place per checkout address). The backend answers `422` to the same key with other data, so a
  repeat must send **exactly** the same key and the same data.
- When **no answer came back** (no network between the browser and the web, a timeout, a 5xx that does not say that nothing was charged) the key stays. The page says
  the previous payment may have gone through, the pickers of the way of paying are locked, and pressing again sends the
  **same** key with the **same** data: nothing is charged twice. A reload or a step back finds the attempt again.
- When the backend **did answer** (paid, refused, failed, unknown, `409`, or a `502` or `503` that says that nothing was charged), the attempt is over and the key is forgotten.
  The next try uses a **new** key, because a new try after a failure is a new payment. Another plan has its own place, so
  choosing another plan on purpose never reuses the key of the first one.
- When the web **refuses the call at its door** because another tab changed the company (the window «This page is out of
  date»), the call reached nothing and nothing was charged: the attempt is over too, and the next try uses a new key.
- The calls that pay have their own deadline, `TENSHI_API_PAYMENT_TIMEOUT_MS` (30 seconds by default): longer than the 15
  seconds the backend waits for the provider (`PAYMENTS.TIMEOUT_MS`), so the web never gives up before the backend answers.
- Another request with an old key is refused by the backend with `422`.

This is the industry standard for payments (Stripe, PayPal and Tilopay all work with keys of this kind).

## The way back: `/billing/return`

After paying on the page of the provider the customer comes back to `/billing/return?payment=PAY-…`. **Coming back is
not a confirmation**: anybody can type that address. The page only believes the backend, which learned the result from the
provider (a signed webhook, or reading the payment from the provider).

What the page does:

1. **Always, once, on arrival**, it asks `POST /me/payments/:id/confirm`: the backend reads the payment from the provider
   right then. So a payment of Stripe whose webhook is late or badly set up does not stay pending. If the address has the
   keys Tilopay adds after saving a card (`token`, `code`, `brand`, `crd`, `last-digits`) they go along as `return`; only
   those five keys are sent, as short texts, and anything else in the address is dropped. Without them the call carries no
   `return`.
2. It asks `GET /me/payments/:id` with growing waits (1 s, 1.6 s, 2.6 s… up to 8 s) until the payment is settled or the time
   is over. The time is `TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS` (60 by default) and counts **once, from the arrival**: the
   arrival is kept in the tab, so a new render or a reload does not start the count again.
3. Before giving up it asks `confirm` one last time.
4. It shows «Payment confirmed» **only** when the backend says `succeeded`. A refunded payment has its own neutral view.
   Failed payments show the reason and a link to choose again. `unknown` says not to pay again. When the time is over: «We
   keep confirming your payment. You can leave this page, we will notify you.»
5. **A refused try is not the end** while the page of the provider is still open: the payment comes as `pending` or
   `requires_action` with a `failure_reason`. The page says «The last try did not go through» with the reason, and **Try again** leads to
   the same payment, where the customer continues with another card. Nothing is bought twice.
6. **A payment can arrive too late to change the plan** (the company already has another one). The money is not lost: it is
   [balance](subscriptions.md#the-balance), and the page says it beside «Payment confirmed»: «You have $49 in your balance».

The return page is also open while the gate of the terms is up (see below): a payment left half way must be able to be
confirmed.

### What to put in `PAYMENTS.RETURN_URL` and `PAYMENTS.CANCEL_URL` (backend)

These two addresses are in the configuration of the **backend** (`PAYMENTS`). The provider sends the customer to them.

| Setting               | Value                                   | Why                                                                                 |
| --------------------- | --------------------------------------- | ----------------------------------------------------------------------------------- |
| `PAYMENTS.RETURN_URL` | `<web origin>/billing/return`           | The backend adds `?payment=<reference>`. This is the page that follows the payment  |
| `PAYMENTS.CANCEL_URL` | `<web origin>/billing/plans?canceled=1` | The customer left without paying: they land on the plans with «Nothing was charged» |

`<web origin>` is the same address as `TENSHI_FRONTEND_ORIGIN`, with `https` in production. Providers such as PayPal and
Tilopay ask you to register these addresses on their side too.

## Which way of paying? (for the person who builds the app)

| Way           | What the customer sees                                     | Card data touches your servers   | Fits                                                    | Industry standard |
| ------------- | ---------------------------------------------------------- | -------------------------------- | ------------------------------------------------------- | ----------------- |
| **Redirect**  | The page of the provider, then back to your web            | No                               | Almost every project; the least work and the least risk | Yes               |
| Embedded form | The card form inside your page (an iframe of the provider) | No (it is the provider's iframe) | When the brand of the page matters a lot                | Yes               |
| 3-D Secure    | The bank's confirmation, in the provider's frame           | No                               | Any card payment where the bank asks                    | Yes (SCA/PSD2)    |
| Bank transfer | Details to pay outside the web and a receipt to upload     | No                               | Markets where cards are rare                            | Yes               |

The hosted page (redirect) is the choice that keeps your **PCI** scope the smallest: the number of the card is typed on the
provider's site and your web and your backend never see it. The embedded form is **SAQ A** too, because the iframe is the
provider's. That is why the web has no field for a card number.

### Test payments (development)

The `fake` provider of the backend charges nothing. When it is on, the screen shows a **Test card** selector:

| Test card                        | Token                  | What the backend answers                                                               |
| -------------------------------- | ---------------------- | -------------------------------------------------------------------------------------- |
| Hosted page of the test provider | (redirect)             | The same flow as a real provider                                                       |
| Card that works                  | `fake_tok_success`     | `succeeded` at once                                                                    |
| Card that is declined            | `fake_tok_decline`     | `failed` with `card_declined`                                                          |
| Charged, but the answer is lost  | `fake_tok_timeout`     | `unknown`                                                                              |
| The request never arrives        | `fake_tok_unreachable` | `200` with `unknown`; then new payments are refused with `409 payment_being_verified`  |
| Card that asks for confirmation  | `fake_tok_3ds`         | `requires_action` with `authenticate` and the `url` of a bank page with Approve / Fail |
| Test page inside this page       | (embedded)             | `embedded` with the `iframe_url` of a page of the backend                              |

Without the `fake` provider there is no selector. The selector is never shown to anyone in production unless the backend
has the test provider on there.

Two things to know about the test provider:

- **The hosted page** option goes to a page the backend serves (`COMPANY.BACKEND_HOST` + `/payments/fake/checkout`, or
  `PAYMENTS.PROVIDERS.FAKE.CHECKOUT_URL` when set) with the buttons **Pay and save the card**, **Pay once**, **Decline** and
  **Cancel**. Each button sends the customer back to `/billing/return`, which asks the backend. «Pay once» does not save the
  card, so the subscription is then renewed by hand.
- «The request never arrives» is a case of the **backend** (its provider cannot be reached): the answer is `unknown` and the
  customer is told not to pay again. The case where the call never reaches the web (the network falls between the browser
  and the web) is a different one: it is tested by cutting the call, and it ends in «We got no answer» with the same key.

## Paying inside the page: 3-D Secure and the card form

The backend says which way each payment goes (`next_action`). Besides the hosted page (`redirect`) the web opens three more:

| `next_action`         | What the customer sees                                                                                                          | Who draws the card form         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `authenticate`        | The bank asks to confirm the payment (3-D Secure): the provider's own frame opens, or the page of the bank when it has an `url` | The provider (its SDK/frame)    |
| `embedded`            | The card form of the provider inside the checkout (Stripe Payment Element). The customer presses **Pay now** in the page        | The provider (iframe)           |
| `manual_instructions` | The details of a bank transfer and a place to upload the receipt (see below)                                                    | Nobody: the money moves outside |

The rules that keep it safe, the same for every provider:

- The SDK of a provider is opened only when the backend gives a `client_secret` **and** a public key (the answer carries it,
  or `GET /plans` gives it in `payment_providers[].public_config.publishable_key`). Without both, the web follows the `url`
  of the answer (a page of the provider) and, when there is none either, says «This way of paying could not be opened» and
  offers another way. It is never shown as paid.
- The result is never taken from the SDK or from a message of a frame. When the bank or the form ends, the customer goes to
  `/billing/return`, which asks the backend, and only `succeeded` is a success.
- The card number is typed in the provider's iframe: it never reaches your web or your backend (**PCI SAQ A**, the lowest
  level). The web has no card field.
- The code of the SDK is loaded **only** on the checkout and the return page, and the Content-Security-Policy of those two
  pages is the only one that opens the domains of the providers (below). Everything else keeps the strict policy.
- A change of mind is clean: **Pay another way** cancels the payment that waits (`POST /me/payments/:id/cancel`) before the
  customer chooses again, so nothing is left pending. The backend asks the provider first, so the cancel may find out that the payment
  **was already charged** (`succeeded`) or that nobody knows yet (`unknown`). Then the form never comes back: the web opens the page that
  follows that payment and says «Do not pay again».
- The key of the attempt and its data (way of paying, coupon) stay together, as above.

### Which provider uses which flow (decisions you can change in `provider-adapters.ts`)

This is the only file that knows provider names; the rest of the web speaks of flows.

| Provider      | Flow the web asks for                                                                                               | Why                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Stripe        | `embedded` (Payment Element) when the public key is known and it is not a trial with the card; otherwise `redirect` | Industry standard; the card never touches you |
| PayPal        | `redirect`                                                                                                          | Its own approval page                         |
| Tilopay       | `redirect`                                                                                                          | Its own page                                  |
| Test (`fake`) | `redirect` (hosted page), `embedded` (a frame), or a test card (`direct`)                                           | Development only                              |
| Manual        | `manual` (transfer with receipt)                                                                                    | Markets where cards are rare                  |

**Which one do I choose?** If your customers have cards: Stripe `embedded` keeps them on your page; if you want the least
work, leave `redirect`. PayPal and Tilopay need nothing from you in the web. A card-token flow typed in your own field is
not offered on purpose: it would put the card number on your page.

### Content-Security-Policy and the domains of the providers

The checkout and the return page ask the backend which providers it offers (`GET /plans`, kept 30 seconds in the proxy) and
open **only** the domains of those providers in their policy: Stripe (`js.stripe.com`, `api.stripe.com`, `hooks.stripe.com`,
`m.stripe.network` for scripts and frames), PayPal and Tilopay only as the destination of the form. The test provider's
frame is the origin of the backend's API.

The policy belongs to the page the browser **loaded**, not to the address it shows. That is why whoever arrives at the checkout always
gets a whole new page, also with the back and forward arrows: without it, the form of Stripe would stay blank until somebody pressed
F5. For your own buttons use `CheckoutLink` (`features/billing`), the only way to write that address; and if a page arrives some
other way, the server asks the browser to load it again.

> **The test provider's pages.** The backend serves them at `COMPANY.BACKEND_HOST` (or at
> `PAYMENTS.PROVIDERS.FAKE.CHECKOUT_URL` when it is set). In development set `COMPANY.BACKEND_HOST` to the address of the
> backend (for example `http://localhost:4020`) so the hosted, embedded and 3-D Secure test pages open, and so that the
> frame is allowed by the policy.

## Paying by bank transfer

When the backend has the **manual** provider (`PAYMENTS.PROVIDERS.MANUAL`), the checkout offers it as a way to pay. Pressing
the button creates a payment that waits (`pending`) and the screen changes to the transfer:

1. The **details** the backend gives: amount, the **reference** the customer writes in the concept, and the bank or SINPE data
   (every field with its own **Copy** button). The first enabled method of the backend is used.
2. The customer **uploads the receipt** (PNG, JPG, WEBP or PDF, up to 5 MB: the same limit as `PAYMENTS.PROOF_MAX_MB`), with a
   progress bar. The web checks type and size, and the backend checks them again. A receipt that was not accepted can be
   replaced.
3. The payment stays `pending` and the screen says **«Your receipt is in review»** with the hours you promise
   (`PAYMENTS.MANUAL_REVIEW_HOURS` of the web, default 48; `0` promises no time).
4. An administrator **approves** or **rejects** it in the platform. Approved: the payment is `succeeded`, the plan starts and
   the customer is notified. Rejected: the payment is `failed` with «The receipt was not accepted» and the customer starts
   again. Until then the customer follows the payment in **My payments**.
5. While the payment waits for the receipt, **Cancel this payment** closes it.

How the administrator reviews it is in [Payments of the platform](platform-payments.md#approve-or-reject-a-transfer). To try every way of paying with the test keys of the providers: [sandbox guide](payments-sandbox.md).

The upload goes through a route of the web (`/billing/payments/:id/proof`) that checks the origin, the session, the
permission and the size before sending it to the backend with the API key, which the browser never sees.

## Coupons

A coupon is a code the project gives (an offer). The web **never works out a discount**: it asks the backend and writes what it
answers.

| Where                                | What happens with the code                                                                                                   |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| **Buying a plan** («Have a coupon?») | The order is quoted again with the coupon (`&coupon=` in the address), and the payment redeems it. Until then it is not used |
| **Paying the next period**           | It is redeemed when it is applied: it stays in the account and lowers this payment                                           |
| **My payments**, card **Coupons**    | It is redeemed (`POST /me/coupons/redeem`) and waits for the next payments                                                   |

- **One coupon per payment**, and the ones of the account go first. That is why «Have a coupon?» does not appear when a coupon of the
  account already lowers the order.
- **Some coupons are only for some plans.** The card **Coupons** says it: «Only for Pro and Team». Those take nothing off a pack of credits.
- The reasons a code is refused are said in the customer's language: it does not exist, it expired, it has no uses left, it
  is not valid for this plan.
- **When the provider charges the plan by itself** (Stripe, PayPal «automatic»), it charges its full price. If a coupon lowers the next
  charge, the provider stops charging and the customer pays the lower amount when the notice comes. The card **Coupons** says so before
  anybody redeems.
- With `PAYMENTS.COUPONS` off (`tenshi-frontend-config.json`) none of this is shown; the backend still decides.

## My payments, receipts and billing details

Three more tabs next to **Usage** (they appear only when there is a way to pay and the person manages billing; the others see
nothing and the addresses answer 404):

| Tab                 | Address                                      | What it has                                                                                                                                                                                                |
| ------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Payments**        | `/billing/payments`, `/billing/payments/:id` | Every payment with its state; search by reference and filter by state. The detail has the lines, the failure reason, **Continue to the payment page** or **Cancel** while it waits, and the transfer panel |
| **Receipts**        | `/billing/receipts`, `/billing/receipts/:id` | The newest 100 receipts (the backend does not filter them); the detail has the lines, the discount and the credit, and **Download PDF** (streamed by the web, no key in the browser)                       |
| **Billing details** | `/billing/details`                           | Legal name, tax ID and address that go on the **next** receipts (the country is chosen by its name). A receipt already issued never changes. Only the owner or an admin edits; the others read             |

The state of a payment is always the backend's: a payment is **Paid** only when it says `succeeded`.

## Payment methods: `/billing/payment-methods`

A fourth money tab, **Payment methods**, lists the cards and wallets the renewals are charged to (backend 2.1,
`/me/payment_methods`). It appears where some active provider can save a method (`GET /app/capabilities`
`billing.payment_methods`); with bank transfer only there is nothing to save, and the tab is not there.

| What                          | How it works                                                                                                                                                                                                                                                                                                               |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Principal**                 | The one the renewals are charged to. The first method saved becomes the principal, and so does a card a checkout saves. Only one.                                                                                                                                                                                          |
| **Backup**                    | Optional, at most one. When the bank declines the principal, the backup is tried **once** in the same attempt, so the service is not interrupted.                                                                                                                                                                          |
| **Add**                       | **Add payment method** opens the provider's own form (Stripe's Payment Element in setup mode, Tilopay's page). Nothing is charged; the bank may ask to approve it. The same card again is not saved twice: the page says **That card was already saved**.                                                                  |
| **Edit**                      | A card is never edited: its number is never stored. The person adds the new one and removes the old one, as every large SaaS does.                                                                                                                                                                                         |
| **Remove**                    | A plain method or the backup can always go. The principal of a subscription that renews by itself stays until another one is the principal (`409 principal_in_use`), or, when it is the only one, until another is added or the renewal is canceled (`409 last_method_in_use`). The menu says why before the person tries. |
| **The company changes hands** | The cards of whoever leaves are taken out and never charged again. The plan goes on until the day it is already paid for, and from then on the new owner pays it (they get a notice). A card they had already saved becomes the principal.                                                                                 |
| **Expired, expires soon**     | A badge on the card (30 days before). An expired card cannot become the principal or the backup. When the principal has expired, the next charge of **My subscription** says so too.                                                                                                                                       |
| **What a card shows**         | The brand, the last 4 digits, the expiry and the wallet (Apple Pay, Google Pay), as the provider tells them. The token stays between the backend and the provider: no one needs to see it, and no large SaaS shows it. A card the provider never described reads **Saved card**.                                           |

**Which one do I choose? Principal only, or principal and backup.** A principal alone is what most apps ask for and is
enough for most customers. A backup is worth it for a business that cannot be cut off by one declined card (a company card
that hits its limit): the renewal is tried with the backup at once, instead of waiting for the next retry.

The card data never reaches the web or the backend: it is typed in the provider's frame and only a token comes back (the
standard way to stay in PCI SAQ A). PayPal and the bank transfer have no list here: PayPal keeps its own methods, and a
transfer needs none.

## Apple Pay and Google Pay

They are not providers of their own: they are wallets that **Stripe** shows inside its card form, on the devices that have
them (Apple Pay in Safari on an Apple device, Google Pay in Chrome with a card saved in Google). The backend says which ones are
on (`billing.wallets` of `GET /app/capabilities`, from `PAYMENTS.PROVIDERS.STRIPE.WALLETS`), and the checkout then calls the card option
**Card, Apple Pay · Google Pay (Stripe)**. A payment or a method saved with a wallet shows as **Apple Pay** or **Google Pay** in
the subscription, the receipts and the credit history.

To turn them on: enable Apple Pay and Google Pay in the Stripe dashboard (Settings › Payment methods), and register each
domain the app is served from for Apple Pay (`npm run tenshi -- payments stripe-domain <host>` in the backend). Both need
HTTPS. **Which one do I choose?** Both: they cost the same as a card at Stripe, and the person sees only the one their device
has. For local tests Google Pay works in Chrome with Stripe's test cards; Apple Pay needs Safari and a real domain.

## What a renewal charges

The subscription says its **Next charge** in one sentence (`subscription.next_charge`): how much, when, and who makes it. See
[the next charge](subscriptions.md#the-next-charge-by-itself-or-by-hand). **Pay now** appears when the customer pays by hand
(`charged_by: "customer"`), and when the plan is late because the saved card failed (`"saved_method"`); then the bank transfer is not offered
while the card is still tried again. When a **downgrade** waits for the end of the period and the next period is already paid, the change can no
longer be undone (`409 next_period_paid`) and the screen says so.

## The free trial and the card

The backend decides **when** a trial asks for a payment method (`trial_payment_method` in `GET /app/capabilities`):

|                                          | Trial **without** a card at the start (`end`)               | Trial **with** a card at the start (`start`)           |
| ---------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------ |
| The customer                             | Starts it with one click                                    | Saves a card on the checkout; nothing is charged today |
| At the end                               | Chooses how to pay (**Choose how to pay**) or the plan ends | The saved card is charged by itself                    |
| More trials that become paying customers | Fewer: the customer must come back and pay                  | More: the first charge happens by itself               |
| Abuse (several trials per person)        | Easier                                                      | Harder: it needs a card                                |
| Industry standard                        | Yes (freemium, «no card required»)                          | Yes (the usual way of Stripe subscriptions)            |

Which one do I choose? Without a card if you want the lowest barrier and more sign-ups; with a card if you want fewer, better
qualified trials. It is a setting of the backend: the web follows it.

The trial is always requested **explicitly** (`trial: true`). If the person already used their free trial the backend
answers `409 trial_not_available`: the web says «You already used your free trial», refreshes the plans, and nothing is
charged. A trial is never charged: with the card at the start the checkout only saves the card (a payment of 0).

**«Free days» are written only for who can have them.** The card of a plan says «14 days free» when its button starts the trial. Who
already used theirs, or is paying a plan, sees the price and nothing more, also on `/pricing` when they are signed in.

## Terms and privacy

When the backend requires them (`required_consents` in `GET /app/capabilities`), the sign-up shows **one checkbox per
text**, each linked to its page. The form does not send until every box is ticked; the web sends the version the backend
published, never one of its own, and the backend answers `400 consents_required` if one is missing.

### The gate «Accept the terms to continue»

A person can lack a consent at the current version: they signed up with Google or GitHub (no form), or the project published
a new version of its terms. `GET /me/context` lists them in `consents_missing` and the web puts **one screen** in front of
the app pages: «Accept the terms to continue», with the missing boxes and one button. When the person accepts, it posts them
(`POST /privacy/consents/batch`, all or none) and goes on to the page they asked for.

**Where it is decided.** On the server, for **every** request that reaches a page (a first visit and a step made inside the
app alike): while `consents_missing` is not empty, a page of the app does not run, so its data is neither read nor sent in
the HTML, and the person is sent to `/accept-terms?returnTo=…` (the address is checked: only pages of the app). Deciding
it in the browser would hide the page but still send its data. **The pages decide it, never a layout**: each page of the
shell calls `requireContext` (directly or through `openPage`), while the frame (the shell layout, its notices and sheets)
uses `requireFrameContext`, the same session without the gate. A layout is not drawn again when the person moves from page
to page, so a redirect thrown there would stay in the browser's copy of the frame and fire on every step (a loop on
`/accept-terms`). That is the practice Next.js recommends (checks close to the data, not in layouts), and a test reads the
source to keep it so. The gate stays open for: `/accept-terms` itself, the
account area (including privacy and sign out: the law wants the person to be able to see or erase their data without
accepting), `/billing/return` (a payment left half way must be able to be confirmed) and the public pages `/terms` and
`/privacy`.

**It is a gate of the interface, and that is the standard practice.** Large services also ask you to accept the new terms
when you come in, and keep going once you do. The record of **which version each account accepted** is kept by the
backend (`POST /privacy/consents/batch` and `consents_missing`), not by the web; the web only asks, and the backend can
still refuse a request by its own rules.

### The legal pages: `/terms` and `/privacy`

Both are public and configurable in `tenshi-frontend-config.json`:

```json
{
  "LEGAL": {
    "TERMS": { "SOURCE": "file" },
    "PRIVACY": { "SOURCE": "link", "URL": "https://example.com/privacy" }
  }
}
```

| `SOURCE` | What happens                                                                                                                                                                                                                                                                                          |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `file`   | The text is `content/legal/<terms or privacy>.<language>.md` of your project, one per language you want (`terms.pt-BR.md`). A language without its file gets the one of the default language. Without any, an **example** template is shown, marked as an example, so you never publish it by mistake |
| `link`   | The page of your own site (https only). The web links to it (new tab) and has no page of its own                                                                                                                                                                                                      |

The markdown allows headings (`#`, `##`, `###`), paragraphs, lists, **bold**, _italic_ and links; it never produces
HTML, so a text cannot inject a script. The checkout footer, the sign-up boxes and the gate link to these pages. Payment
providers ask for the addresses of both pages, so write real texts before opening to the public.

## The plan chosen before paying

A visitor chooses a plan on the price page and creates an account. The choice must follow the person, not the browser:

- The sign-up sends it (`plan_intent`), and the backend keeps it. Whoever signs in, on any device, lands on
  `/billing/plans` with that plan chosen (in a multi-company app, after «Create your company»).
- After a social sign-up the choice is only in a small cookie of the browser; the first time there is a session the web
  hands it to the server (`PUT /me/plan_intent`) and drops the cookie.
- The plan is forgotten (`DELETE /me/plan_intent`) when it is used: when the person subscribes or starts the trial.
- The cookie is only a fallback while there is no session.

## What the template lets you turn off

Nothing here is forced on a project (principle: everything is configurable):

| If your project…                                        | Then…                                                                                                                                                                                        |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Has no billing or payments module                       | `/billing/checkout` is 404 and no screen links to it                                                                                                                                         |
| Is `single` or `multi`                                  | The same screens; who pays changes                                                                                                                                                           |
| Uses a trial at the `end` or at the `start`             | The trial button changes (one click, or the checkout)                                                                                                                                        |
| Renews by itself or by hand                             | The ways to pay say it; **Pay now** appears for the ones paid by hand (due or late) and when the saved card failed. A late one that the provider retries by itself says so and has no button |
| Has no `required_consents`                              | A plain sign-up and no gate                                                                                                                                                                  |
| Has no `fake` provider                                  | No test-card selector                                                                                                                                                                        |
| Turns `PAYMENTS.COUPONS` off                            | No coupon field in the checkout and no coupons card in My payments                                                                                                                           |
| Has no way to pay or the person does not manage billing | No Payments, Receipts or Billing details tab, and their addresses are 404                                                                                                                    |
| Has no manual provider                                  | No transfer, no receipt upload                                                                                                                                                               |
