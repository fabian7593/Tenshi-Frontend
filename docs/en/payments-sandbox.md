# Testing the whole web against the providers' sandbox

> **Level:** advanced · **For:** the owner of the project, once, before charging real money.

The automated tests use a fake provider: they prove that the web does what the backend says, not that Stripe, PayPal or
Tilopay accept it. This guide runs **the complete web against the backend with the test keys** of each provider. Nothing
here moves real money, and no key goes into this repository.

> The backend has its own guide for the provider calls alone (`npm run test:sandbox`, in its `docs/en/PAYMENTS-SANDBOX.md`).
> Do that one first: if it passes, a failure here is almost surely the web or the configuration.

## 0. What you need

- The backend running with the **test** keys of the provider (section 1) and a database you can throw away.
- This web running against it (`npm run dev`, or `npm run build && npm start`).
- A **tunnel** so the providers can call the backend's webhooks (section 2).
- A notebook, a text file or a spreadsheet to write down what you see (section 5).

## 1. Where each key goes

| Key                                                                                                               | Where                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Secret keys** (Stripe `sk_test_...`, PayPal secret, Tilopay user, password and key) and the **webhook secrets** | A local file of the **backend**, outside git, as its guide says (`TENSHI_PAYMENTS_<NAME>_<KEY>`). Never in this web         |
| **Public keys** (Stripe `pk_test_...`, PayPal client id)                                                          | The same file of the backend. The web **receives** them in `public_config` of `GET /plans`; you do not copy them to the web |
| `COMPANY.BACKEND_HOST`, `PAYMENTS.RETURN_URL`, `PAYMENTS.CANCEL_URL`                                              | The configuration of the web and of the backend (see [Paying](checkout.md))                                                 |

```powershell
# Example: the file with the keys, outside any repository (the folder name is yours)
$env:TENSHI_SANDBOX_ENV_FILE = "$HOME\secrets\tenshi-sandbox.env"
```

Never put a key in a command, in a chat or in a screenshot. If one leaks, **roll it** in the provider's dashboard.

## 2. The tunnel for the webhooks

The provider calls a public address, and your computer has none. A tunnel gives it one.

- **Cloudflare Tunnel** (free, no account for a quick tunnel): `cloudflared tunnel --url http://localhost:<backend port>`.
  It prints an address like `https://something.trycloudflare.com`. This is the one the guide uses.
- **ngrok** is the best-known standard (`ngrok http <backend port>`); its free plan needs an account.
- Stripe also has its own CLI (`stripe listen --forward-to localhost:<backend port>/payments/webhooks/stripe`) that needs no
  tunnel.

The webhook of each provider is `<tunnel address>/payments/webhooks/<provider>` (`stripe`, `paypal`, `tilopay`). Register
that address in the provider's test dashboard (the backend guide lists the events). The free address changes every time
you start the tunnel: update the dashboard when it does.

For the pages that come back to the web, set `PAYMENTS.RETURN_URL` and `PAYMENTS.CANCEL_URL` to the address of the web you are
using (`http://localhost:<web port>/billing/return`, `.../billing/plans?canceled=1`). A provider that cannot reach your
computer does not need the tunnel for this: the **browser** is the one that comes back.

## 3. The checklist, by provider

Use a new test company for each provider. Before each block, confirm in **Platform → Payments** that the provider appears
and that the prices have a currency the provider accepts. After each step the check is the same two screens: the **return
page** (the state is the backend's) and **My payments** (reference, state, amount).

### Stripe (embedded)

Test cards: the official list is [docs.stripe.com/testing](https://docs.stripe.com/testing) (read on the day you test: the
numbers can change). Any future date, any 3 digits, any postal code.

| #   | Do                                                                                           | You must see                                                                                                                          |
| --- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Buy a paid plan with the card that **succeeds** (`4242 4242 4242 4242`)                      | The card form **inside the page** (Payment Element), then the return page «Paid», the plan active                                     |
| 2   | Pay with the card the bank **declines** (the list has several, e.g. insufficient funds)      | A message in our words, no plan change, the payment `failed` in My payments and in **Platform → Payments**                            |
| 3   | Pay with a card that asks for **3-D Secure** (the list marks them «requires authentication») | The provider's challenge window; accept it: «Paid». Fail it: «not paid», the plan unchanged                                           |
| 4   | Change plan upwards, and then downwards                                                      | The first charges only the difference (and says so before); the second is scheduled to the end of the period                          |
| 5   | **Suspend** the company in the platform, then resume it                                      | The subscription is paused (the provider stops collecting) and then it continues on its date, not before                              |
| 6   | In **Platform → Payments** open the payment and give back **part** of it                     | A refund `succeeded`, `amount_refunded` and the state `partially_refunded`; the customer sees the note in the payment and the receipt |
| 7   | Look at the payment                                                                          | The **brand and the last 4 digits** of the card, and in the history the webhook received (`status` processed)                         |

### PayPal (redirect)

PayPal has **no card list for the wallet**: you pay with the **personal sandbox account** of your developer dashboard
(_Testing tools → Sandbox accounts_). For card payments inside PayPal's page the cards are on
[developer.paypal.com/tools/sandbox/card-testing](https://developer.paypal.com/tools/sandbox/card-testing/).

| #   | Do                                                                                                                  | You must see                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1   | Buy a paid plan. The page takes you to PayPal; sign in with the personal test account and approve                   | The way back to **our return page**, which asks the backend, then «Paid»                        |
| 2   | Come back **without** paying (the cancel link)                                                                      | `/billing/plans?canceled=1`, nothing charged, the payment cancelled or pending, never «Paid»    |
| 3   | A payment PayPal declines (use a sandbox account with a funding source that fails, if you have one)                 | «not paid» in our words                                                                         |
| 4   | Change of plan, and **suspend and resume** (needs `PAYMENTS.PROVIDERS.PAYPAL.RENEWAL = "automatic"` in the backend) | The same as Stripe 4 and 5                                                                      |
| 5   | Give back **part** of the payment from the platform                                                                 | A refund and the amounts updated; the webhook `PAYMENT.CAPTURE.REFUNDED` appears in the history |
| 6   | Look at the payment                                                                                                 | The wallet **without digits**, and the webhook received                                         |

PayPal has no 3-D Secure here: the provider does its own verification.

### Tilopay (redirect)

Tilopay does **not publish** its test cards or its sandbox pages: ask your Tilopay contact for a **test merchant** and for the
**test cards** (success, decline and, if they offer it, 3-D Secure). Write down what they give you and the date.

| #   | Do                                                                   | You must see                                                                                   |
| --- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 1   | Buy a paid plan; pay in the Tilopay page with the card that succeeds | The way back to our return page, «Paid», the plan active                                       |
| 2   | Pay with the card that is declined                                   | «not paid» in our words, no plan change                                                        |
| 3   | The 3-D Secure card, if they gave you one                            | The challenge in the provider's page and then the right result                                 |
| 4   | A change of plan                                                     | A charge of the card on file (Tilopay has no subscription: the backend charges it)             |
| 5   | Partial refund from the platform                                     | A refund `succeeded`, or `pending`/`unknown` with **Resolve** if Tilopay does not answer       |
| 6   | The webhook                                                          | It is only a hint: the payment is read again from Tilopay's API; the history shows it received |

### Manual (bank transfer)

No sandbox is needed. Pay by transfer, upload a receipt, approve it from **Platform → Payments**, then reject another with a
reason (the customer must read it and be offered to pay again).

## 4. When something fails

1. **Do not retry blindly.** A second try can charge twice in a real account; here it only confuses the notes.
2. Look at the payment in **Platform → Payments**: its **state**, the **failure reason** and the **history** (the webhooks that
   arrived, and the ones that did not).
3. If the history has no webhook: the tunnel is down or its address changed, or the secret of the webhook is wrong.
4. If the payment is `pending` for a long time: the provider did not answer; use **Resolve** only after you look at the
   provider's dashboard.
5. Compare with the backend guide (`npm run test:sandbox`): if that fails too, it is the keys or the provider's account.

**What to write down** (no keys, no full card numbers): date, provider, the step number, what you did, what you expected, what
you saw, the **payment reference** (`PAY-...`), the exact text of the message shown, and a screenshot of your own
screen with the keys hidden.

## 5. When you finish

- The three providers passed every step, or the failed steps are written down with the data above.
- No test key stayed in a file inside a repository (`npm run secret-scan` in this web and the backend's `git status`).
- The tunnel is closed and the test webhooks are removed from the dashboards.
- Before **real** money: the live keys go only in the production file of the backend, and the first real payment is a small
  one that you refund yourself.
