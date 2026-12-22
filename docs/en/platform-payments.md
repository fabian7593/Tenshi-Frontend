# The payments and coupons of the platform

> **For:** the people who run the product (the platform side). What your customers see when they pay is in [Paying](checkout.md).

Two screens in the **Platform** area, both generated and adjusted with a spec file, both with the money always decided by the
backend: the web shows what the backend answers and never works out an amount or a state by itself.

| Screen       | Address                                                               | Permission to read | Permission to change |
| ------------ | --------------------------------------------------------------------- | ------------------ | -------------------- |
| **Payments** | `/platform/payments`, `/platform/payments/:id`                        | `payment.get_all`  | `payment.update`     |
| **Coupons**  | `/platform/coupons`, `/platform/coupons/new`, `/platform/coupons/:id` | `coupon.get_all`   | `coupon.update`      |

The super admin has them by default; any other platform role can be given them (see [Roles](saas-and-roles.md)). A person
who only reads sees every screen without the buttons that move money. **Every action of the server checks the permission
again**, so hiding a button is a courtesy, not the protection.

## What turns them off (the template is configurable)

- Without **billing** or without **payments** in the backend: no screen and no links; the addresses answer 404.
- Without the **manual** provider: payments can be read, but there is no **Approve** or **Reject** (the page says so).
- With `PAYMENTS.COUPONS` off: no coupons screen and no link.
- `single` or `multi`: with companies the column is **Company** (the one that paid, with the email of the person who did it under it); without them it is **User**.

## The list of payments

A table like the other lists of the platform: search by reference (`PAY-...`), filters (state, provider, flow, dates, and
**Who paid**: a part of the name or the email of the person, or of the name of the company; nobody types an id), sort, pagination and a menu to **show or hide columns**. Every filter, and the hidden columns, are written in the address, so a
filtered list can be shared as a link.

## One payment

`/platform/payments/:id` shows, top to bottom:

1. The payment: reference, state, amount, **amount refunded** and what is left, provider, flow, brand and last 4 digits when
   the provider gave them, and the failure reason if it failed.
2. Who paid: the company (or the user) and the subscription it paid.
3. The **receipts uploaded** (a transfer): each file opens in a viewer served by a route of the web
   (`/platform/payments/:id/proofs/:proofId`), which checks the session and the permission and sends the file with the API
   key. **The browser never sees the key or a token.**
4. The **receipt** of the payment and its PDF, when it has one.
5. The **refunds**, each with its state and its explanation.
6. The **history**: what the provider told the backend (webhooks), with its result in words (applied, ignored, failed, received
   and not applied yet). The name the provider gave the event and its error are folded under **Technical details**. A payment of
   an account that was deleted says **Deleted account**, never an id; the plan is named in the language of who reads.

## Approve or reject a transfer

Reviewing a bank transfer by hand (looking at the receipt and the bank before releasing the plan) is the **standard** way to
sell with SINPE or a transfer; the providers that charge a card do not need it.

- **Approve** asks for confirmation. When the backend accepts, the payment is `succeeded`, the subscription or the purchase
  starts and the customer is notified.
- **Reject** asks for a **reason**, up to 250 characters. **The customer reads it** in My payments, with a button to pay
  again.
- If someone decided first, the page says **«Someone already approved or rejected this payment»** and shows the new state.
  Nothing is applied twice: each attempt carries its own `Idempotency-Key`.

## Give money back (refund)

The refund goes **to the original payment method through the provider** (Stripe, PayPal, Tilopay). That is the standard of the
industry: money returns the way it came. For a transfer the backend only **records** the refund and the dialog says you must
**send the money back by hand**.

### Which one do I choose: total or partial?

| Choose               | When                                                                                                 | Notes                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| **All that is left** | The customer should get everything back: a mistake, a double charge, a cancelation in the first days | The amount is what the backend still lets you give back   |
| **Part of it**       | A fair adjustment: one month of a longer period, a goodwill gesture                                  | Type the amount; the dialog refuses more than the maximum |

The maximum is `amount - amount_refunded` (what is not refunded yet; an open refund counts as spent). After a partial refund
you can refund again, up to that maximum.

Because it moves money, the dialog asks you to **type the amount back** before the button works. This is a guard against
a mistaken click, not a security measure.

### What the state of a refund means

| State       | Meaning                                                | What you do                                         |
| ----------- | ------------------------------------------------------ | --------------------------------------------------- |
| `succeeded` | The provider gave the money back                       | Nothing                                             |
| `pending`   | The provider has not answered yet                      | Wait, or **Resolve** after checking at the provider |
| `unknown`   | The provider could not be asked or the answer was lost | Check at the provider, then **Resolve**             |
| `failed`    | The refund did not happen; its amount is free again    | You can refund again                                |

A refund that is `pending` or `unknown` stays visible in the payment with **Resolve** and its explanation. **Resolve** asks
whether the money **was given back** or **was not**, and the backend closes it. The amount refunded and the state of the
payment are read again from the backend after every action.

The customer sees the refund in the detail of the payment and in the receipt.

## Coupons

The coupon editor has the code (it is written in capitals and cannot be changed afterwards), the name, the discount (a
**percentage** or an **amount**), how long it lasts (once, a number of periods or forever), the plans it applies to, the last day it is valid, the maximum uses and the maximum uses per
account. The detail shows **how many times it was used**. The list shows the **newest first** (the coupon you just made
is at the top); any column with an arrow sorts it another way.

An **amount** is in the [one currency of the whole project](plans-and-prices.md#one-currency-for-the-whole-project): the
field says it in words ("In US dollars, the currency of the whole project") and nobody chooses a currency. A percentage
works with any price.

What a coupon **takes off** (code, discount, duration) is fixed when it is made, used or not. Afterwards only the name,
the limits, the last day and the plans can change, and those changes count from now on: the payments already made keep
the discount they had.

### Which one do I choose: archive or create another?

A coupon that was **used** cannot be deleted: that would leave old charges without their discount. A change never
rewrites what already happened. So:

- To **stop** an offer: **Archive** it. It disappears from the checkout; payments already made keep it in their record.
- To **change what it takes off** (another percentage, another duration): archive it and **create another** with another
  code.
- To **narrow or widen** it (fewer uses, another last day, other plans): edit it.
- A coupon **nobody used** can also be **deleted for good**.

Archiving instead of deleting data that touches money is the standard of the industry (accounting must be able to explain
every old charge).

## Where the code is

`src/features/billing`: `dal/payments-admin.ts` and `dal/coupons-admin.ts` (read), `actions/payments-admin.ts` and
`actions/coupons-admin.ts` (change; each one checks the permission and sends the `Idempotency-Key`), the rules in
`payments-admin-rules.ts` and `coupon-admin-rules.ts` (pure, with tests), and the receipt viewer in `route-handlers-admin.ts`.
