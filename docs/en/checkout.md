# Paying: the checkout, the return page and the terms

How a customer pays in the web, step by step, and what you have to set up so it works. It exists only where the backend
has the modules **billing** and **payments** with at least one provider on. Without them there is no
`/billing/checkout`: the address answers 404 and no screen links to it. Single-company (`single`) and multi-company
(`multi`) apps behave the same; the only difference is who pays (the user, or the owner or an admin of the company).

> What is not open yet (marked `TODO(2c)` in the code): paying with 3-D Secure inside the page (`authenticate`), with a
> form of the provider inside the page (`embedded`) or by bank transfer (`manual_instructions`). If the backend asks for one
> of them the screen says «This way of paying is not available here yet» and never shows a success. Providers that only
> have those ways are not offered. Today every provider is paid on its own page (`redirect`).

## The one screen: `/billing/checkout`

Four things end up on the same screen, so the customer learns it once:

| What the customer does                         | Address                                         | What the summary shows (all numbers come from the backend)                                                                                                                                                                                          |
| ---------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Buys a plan                                    | `/billing/checkout?kind=buy&plan=pro&price=2`   | The plan, the period and the price                                                                                                                                                                                                                  |
| Changes to a dearer plan (pays the difference) | `/billing/checkout?kind=change&price=3`         | The price, the credit for the unused time and the amount due today                                                                                                                                                                                  |
| Pays the next period by hand, or a late one    | `/billing/checkout?kind=renew`                  | The plan and the price the subscription is on (`subscription.price`: a yearly subscription shows and charges the year, even if the plan lists the monthly price first). Without that price there is no amount, and the screen says the plan sets it |
| Starts a free trial with the card at the start | `/billing/checkout?kind=trial&plan=pro&price=1` | «Nothing is charged today» and the day the first charge would happen                                                                                                                                                                                |

You never type these addresses: the buttons of **Choose a plan**, **Change plan**, **Pay now** and **Choose how to pay**
lead there. The page never works money out. It shows the amounts the backend gives (the price of the plan, the quote of a
change, the price now paid) and the backend takes the amount from the plan, never from the request, so a changed address
cannot change what is charged.

The screen has the summary, the way to pay and **one** button. The ways to pay come from `GET /plans`
(`payment_providers`): cards (Stripe, Tilopay) first, then PayPal, and the test provider (`fake`) only when the backend
has it on. Each way says whether it renews by itself or whether the customer pays each period.

Who may pay: the owner and anyone with `organization.billing` (in a single-company app, the user). The others see the
summary and a line saying whom to ask, with no button. Hiding the button is comfort: every action asks the permission
again and the backend decides.

## What happens when the customer presses the button

1. The web sends the request to the backend with a header `Idempotency-Key` made for this attempt.
2. The backend answers with the payment and what to do next (`next_action`). The web follows it:

| The backend says                                  | The web does                                                                                          |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `next_action: none` and `succeeded`               | Shows «Payment confirmed» (the only success there is)                                                 |
| A subscription and **no** payment (`null`)        | Also done: nothing was to be charged (a change at no cost). It is never read as a failed payment      |
| `refunded` or `partially_refunded`                | A neutral «This payment was refunded». Never a success: the money went back                           |
| `redirect`                                        | Goes to the payment page of the provider (only to `https`, or `http` on this machine for development) |
| `authenticate`, `embedded`, `manual_instructions` | «Not available here yet». Never a success. `TODO(2c)`                                                 |
| `failed`                                          | Says why (the code of the backend, in the customer's language) and offers **Try again**               |
| `unknown`                                         | «We are confirming your payment. Do not pay again.»                                                   |
| `409` with `reason: payment_being_verified`       | The same text as `unknown`: another payment of the person has an unknown result                       |
| Any other `409` (no `reason`)                     | An ordinary error: the payment was already canceled, or cannot make that step                         |
| No answer (network, timeout, 5xx)                 | «We got no answer, and the previous payment may have gone through.» The same attempt can be repeated  |

### Why there is one key per attempt

A payment must happen **once** even if the customer double clicks, the connection drops after the card was charged, or
the browser retries. The key is the proof: the backend remembers the answer of a key, so the same key returns the first
result instead of charging again. The rule of the web:

- A click while the first call is still running is ignored (one payment per double click).
- The key is kept **together with the data of the attempt** (the way of paying, the test card) in the tab
  (`sessionStorage`, one place per checkout address). The backend answers `422` to the same key with other data, so a
  repeat must send **exactly** the same key and the same data.
- When **no answer came back** (no network between the browser and the web, a timeout, a 5xx) the key stays. The page says
  the previous payment may have gone through, the pickers of the way of paying are locked, and pressing again sends the
  **same** key with the **same** data: nothing is charged twice. A reload or a step back finds the attempt again.
- When the backend **did answer** (paid, refused, failed, unknown, `409`), the attempt is over and the key is forgotten.
  The next try uses a **new** key, because a new try after a failure is a new payment. Another plan has its own place, so
  choosing another plan on purpose never reuses the key of the first one.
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

| Way                  | What the customer sees                                     | Card data touches your servers   | Fits                                                    | Industry standard |
| -------------------- | ---------------------------------------------------------- | -------------------------------- | ------------------------------------------------------- | ----------------- |
| **Redirect** (today) | The page of the provider, then back to your web            | No                               | Almost every project; the least work and the least risk | Yes               |
| Embedded form        | The card form inside your page (an iframe of the provider) | No (it is the provider's iframe) | When the brand of the page matters a lot                | Yes (`TODO(2c)`)  |
| Bank transfer        | Instructions to pay outside the web                        | No                               | Markets where cards are rare                            | Yes (`TODO(2c)`)  |

The hosted page (redirect) is the choice that keeps your **PCI** scope the smallest: the number of the card is typed on the
provider's site and your web and your backend never see it. That is why the web has no field for a card number.

### Test payments (development)

The `fake` provider of the backend charges nothing. When it is on, the screen shows a **Test card** selector:

| Test card                        | Token                  | What the backend answers                                                              |
| -------------------------------- | ---------------------- | ------------------------------------------------------------------------------------- |
| Hosted page of the test provider | (redirect)             | The same flow as a real provider                                                      |
| Card that works                  | `fake_tok_success`     | `succeeded` at once                                                                   |
| Card that is declined            | `fake_tok_decline`     | `failed` with `card_declined`                                                         |
| Charged, but the answer is lost  | `fake_tok_timeout`     | `unknown`                                                                             |
| The request never arrives        | `fake_tok_unreachable` | `200` with `unknown`; then new payments are refused with `409 payment_being_verified` |

Without the `fake` provider there is no selector. The selector is never shown to anyone in production unless the backend
has the test provider on there.

Two things to know about the test provider:

- **The hosted page** option goes to `https://checkout.fake.invalid` unless the backend has
  `PAYMENTS.PROVIDERS.FAKE.CHECKOUT_URL` set to a page of yours. That payment ends **only** with a signed webhook (or a
  `confirm` that reads it): nobody pays on that page, so use a test card for a quick whole payment.
- «The request never arrives» is a case of the **backend** (its provider cannot be reached): the answer is `unknown` and the
  customer is told not to pay again. The case where the call never reaches the web (the network falls between the browser
  and the web) is a different one: it is tested by cutting the call, and it ends in «We got no answer» with the same key.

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
it in the browser would hide the page but still send its data. The gate stays open for: `/accept-terms` itself, the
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

| `SOURCE` | What happens                                                                                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `file`   | The text is `content/legal/<terms or privacy>.<en or es>.md` of your project. Without the file, an **example** template is shown, marked as an example, so you never publish it by mistake |
| `link`   | The page of your own site (https only). The web links to it (new tab) and has no page of its own                                                                                           |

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

| If your project…                            | Then…                                                                                                                                                                                                  |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Has no billing or payments module           | `/billing/checkout` is 404 and no screen links to it                                                                                                                                                   |
| Is `single` or `multi`                      | The same screens; who pays changes                                                                                                                                                                     |
| Uses a trial at the `end` or at the `start` | The trial button changes (one click, or the checkout)                                                                                                                                                  |
| Renews by itself or by hand                 | The ways to pay say it; **Pay now** appears only for renewals paid by hand (due or late). A late one that the provider retries by itself says so and has no button (changing the card is for phase 2c) |
| Has no `required_consents`                  | A plain sign-up and no gate                                                                                                                                                                            |
| Has no `fake` provider                      | No test-card selector                                                                                                                                                                                  |
