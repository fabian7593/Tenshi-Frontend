# Webhooks: connect your SaaS to anything

A webhook is an automatic notice. When something happens in the app (a payment arrives, someone joins the team, an import
ends), the app sends a short message to an address that someone chose. That address belongs to another tool: a spreadsheet
through Zapier, a chat channel through Make, or your own server. The other tool does the rest.

The person never writes code for the first two. They paste an address, choose what to send, and press **Send a test**.

> **Is this how the others do it?** Yes. Stripe, GitHub, Shopify and Calendly send webhooks the same way: an address, a list
> of events, a secret to sign each notice, retries, and a history of what was sent. It is the industry standard for "tell my
> other tools when something happens here".

The backend side (routes, signature, queue, protections) is in `docs/en/modules/webhooks.md` of the backend. This page is the
web side and how to explain it to a customer.

## Contents

1. [Where it is and who sees it](#1-where-it-is-and-who-sees-it)
2. [Who decides what: four levels](#2-who-decides-what-four-levels)
3. [Which one do I choose?](#3-which-one-do-i-choose)
4. [Example without code: a spreadsheet row when a payment arrives](#4-example-without-code-a-spreadsheet-row-when-a-payment-arrives)
5. [Example without code: a chat message when someone joins the team](#5-example-without-code-a-chat-message-when-someone-joins-the-team)
6. [Example with code: your own server checks the signature](#6-example-with-code-your-own-server-checks-the-signature)
7. [The screens, one by one](#7-the-screens-one-by-one)
8. [What is sent, and the retries](#8-what-is-sent-and-the-retries)
9. [The catalog of events](#9-the-catalog-of-events)
10. [Add an event of your own app](#10-add-an-event-of-your-own-app)
11. [Files and tests](#11-files-and-tests)

## 1. Where it is and who sees it

There are three places, and each one keeps its own destinations. A destination of one place never receives what happens in
another one.

| Your SaaS                                                              | Place on the screen                                           | Who manages it                                                           | What its destinations receive     |
| ---------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------- |
| **With companies** (B2B: a team pays, like Slack, Notion or HubSpot)   | **Company → Integrations → Webhooks** (`/org/webhooks`)       | The owner and the admins of the company                                  | Only what happens in that company |
| **Without companies** (B2C: one person pays, like Spotify or Duolingo) | **Account → Webhooks** (`/account/webhooks`)                  | Each person whose role has `webhook.manage` (admin and owner by default) | Only what is about that person    |
| **Any**                                                                | **Platform → Integrations → Webhooks** (`/platform/webhooks`) | The super admin only                                                     | What happens in **every** company |

**Who is who** (with companies):

| Role               | Who it is                     | What it can do here                                                                                    | What it should do                                                           |
| ------------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Super admin        | You, the owner of the SaaS    | Its own destinations in the platform, which receive every company; decide which plans include webhooks | Send every payment and new subscription to your own accounting sheet or CRM |
| Owner of a company | Your customer, who pays       | The destinations of its company                                                                        | Connect its tools: a spreadsheet, a chat channel, its own server            |
| Admin of a company | A trusted person of that team | The same as the owner                                                                                  | Keep the destinations working; resume one that paused by itself             |
| Member             | A person who uses the product | Nothing: it does not see this page, the addresses or the secrets                                       | Use the product; what it does produces the events                           |

A destination of a company **belongs to the company**, not to the admin who created it: the other admins see it and can change
it, and it keeps working when its creator leaves the team.

Without companies there is no company level. A B2C SaaS that wants each customer to connect their own tools (like a newsletter
tool that sends new subscribers to a spreadsheet) gives `webhook.manage` to the client role in the roles screen.

## 2. Who decides what: four levels

Each level only narrows what the level above allows.

| Level              | Who                                                   | What it decides                                                | Where                                                                                                     |
| ------------------ | ----------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 1. The project     | Whoever builds and runs the SaaS (Tenshi turns it on) | Whether webhooks exist at all, and which events exist          | `MODULES.webhooks` and `WEBHOOKS.EVENTS` in `tenshi-config.json` of the backend                           |
| 2. The super admin | The owner of the SaaS                                 | Which plans include webhooks                                   | The feature **webhooks** of each plan (Platform → Plans), when `WEBHOOKS.BY_PLAN` is on and billing is on |
| 3. A company       | Its owner or an admin                                 | Its destinations, what each one receives, pausing and resuming | Company → Integrations → Webhooks                                                                         |
| 4. A person        | Each one                                              | Without companies, their own destinations                      | Account → Webhooks                                                                                        |

**Off is not the same as "not in the plan".**

- **Off in the project** (level 1): it does not exist. No menu, no page (404), no route.
- **Not in the plan** (level 2): the page opens, says "Webhooks are not in your plan" with **Change plan**, and still lists the
  destinations the company had, so it can see or delete them. Nothing is sent to them until the plan includes webhooks again.
  The destinations of the platform never depend on a plan.

Example: a project-management SaaS sells Basic, Pro and Business. The super admin turns on **webhooks** only in Pro and
Business. A Basic company sees **Change plan**; when it moves to Pro, its destinations start receiving at once.

## 3. Which one do I choose?

| You want                                                                  | Choose                         | Why                                                                               |
| ------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------- |
| A row in Google Sheets or Excel, an email, a card in Trello, with no code | **Zapier**                     | The easiest; thousands of apps; free plan for a few tasks a month                 |
| The same with more steps, filters or branches, and lower cost per task    | **Make**                       | Visual scenarios; more control than Zapier for less money                         |
| Everything on your own server, no monthly fee per task                    | **n8n**                        | Open source; you can host it yourself                                             |
| A message in Slack, Microsoft Teams or Discord                            | Zapier, Make or n8n in between | Chat apps expect their own message format; the tool in between writes the message |
| Update your own database or systems                                       | **Your own server**            | Full control; check the signature (section 6)                                     |

## 4. Example without code: a spreadsheet row when a payment arrives

The owner of a company wants every payment in a Google Sheets spreadsheet.

1. In **Zapier**, create a Zap. Trigger: **Webhooks by Zapier → Catch Hook**. Zapier shows an address like
   `https://hooks.zapier.com/hooks/catch/123/abc`. Copy it.
2. In the app, **Company → Integrations → Webhooks → Add a destination**.
3. **Where**: paste the address. Name: "Sales spreadsheet". **Next**.
4. **What**: uncheck **All events** and check **A payment was made**. **Save and continue**.
5. **Test**: **Send a test**. The window says "The test arrived".
6. Back in Zapier, **Test trigger**: the test notice appears. Add the action **Google Sheets → Create Spreadsheet Row** and
   map the columns: `data.amount`, `data.currency`, `created_at`.
7. Turn the Zap on. From now on, each payment is a new row.

The secret is not needed here: Zapier does not check signatures. Keep it anyway, in case you move to your own server later.

## 5. Example without code: a chat message when someone joins the team

An admin wants a message in the team's Slack channel each time a new person joins the company.

1. In **Make**, create a scenario that starts with **Webhooks → Custom webhook**. Copy its address.
2. In the app, **Add a destination**, paste the address, and in **What** choose **Someone joined the team** (group **Team**).
3. **Send a test**, so Make learns the shape of the notice.
4. In Make, add **Slack → Create a Message**. Channel: `#team`. Text: `Welcome! A new person joined the team.`
5. Turn the scenario on.

Why not paste the Slack address directly? Slack (like Teams and Discord) only accepts messages in its own format. Make, Zapier or
n8n turn the notice into that format.

## 6. Example with code: your own server checks the signature

Anyone who knows the address could send a fake notice to it. The **secret** proves a notice comes from the app: each notice
carries the header `Tenshi-Signature: t=<seconds>,v1=<signature>`, where the signature is the HMAC-SHA256 (hex) of
`"<t>.<raw body>"` with the secret. The check has four rules:

1. Use the **raw body**, exactly as it arrived (not JSON parsed and written again).
2. Compare in **constant time** (so the time of the answer does not reveal the signature).
3. Refuse a `t` older than **5 minutes** (so a copied notice cannot be sent again later).
4. Accept any of the `v1` values (there may be two while a secret is being changed).

Keep the secret out of the code: in an environment variable such as `WEBHOOK_SECRET`.

**Node.js** (Express):

```js
import crypto from "node:crypto";
import express from "express";

const app = express();

function isValid(rawBody, header, secret) {
  const parts = String(header ?? "")
    .split(",")
    .map((part) => part.split("="));
  const timestamp = Number(parts.find(([key]) => key === "t")?.[1]);
  if (!Number.isInteger(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest();
  return parts
    .filter(([key, value]) => key === "v1" && /^[0-9a-f]{64}$/i.test(value ?? ""))
    .some(([, value]) => crypto.timingSafeEqual(Buffer.from(value, "hex"), expected));
}

app.post("/hooks", express.raw({ type: "application/json" }), (req, res) => {
  const raw = req.body.toString("utf8");
  if (!isValid(raw, req.get("Tenshi-Signature"), process.env.WEBHOOK_SECRET)) {
    return res.status(400).send("bad signature");
  }
  const event = JSON.parse(raw); // { id, type, created_at, data }
  // The same event.id can arrive twice: skip it if you already handled it
  res.sendStatus(204);
});
```

**Python** (Flask):

```python
import hashlib
import hmac
import os
import time

from flask import Flask, abort, request

app = Flask(__name__)


def is_valid(raw_body: bytes, header: str | None, secret: str) -> bool:
    parts = [part.split("=", 1) for part in (header or "").split(",") if "=" in part]
    timestamp = next((value for key, value in parts if key == "t"), "")
    if not timestamp.isdigit() or abs(time.time() - int(timestamp)) > 300:
        return False
    expected = hmac.new(secret.encode(), timestamp.encode() + b"." + raw_body, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, value) for key, value in parts if key == "v1")


@app.post("/hooks")
def hooks():
    if not is_valid(request.get_data(), request.headers.get("Tenshi-Signature"), os.environ["WEBHOOK_SECRET"]):
        abort(400)
    event = request.get_json()  # {"id", "type", "created_at", "data"}
    # The same event["id"] can arrive twice: skip it if you already handled it
    return "", 204
```

**PHP**:

```php
<?php
$secret = getenv('WEBHOOK_SECRET');
$raw = file_get_contents('php://input');
$timestamp = '';
$signatures = [];
foreach (explode(',', $_SERVER['HTTP_TENSHI_SIGNATURE'] ?? '') as $part) {
    [$key, $value] = array_pad(explode('=', $part, 2), 2, '');
    if ($key === 't') $timestamp = $value;
    if ($key === 'v1') $signatures[] = $value;
}
$expected = hash_hmac('sha256', $timestamp . '.' . $raw, $secret);
$valid = ctype_digit($timestamp)
    && abs(time() - (int) $timestamp) <= 300
    && count(array_filter($signatures, fn ($given) => hash_equals($expected, $given))) > 0;
if (!$valid) {
    http_response_code(400);
    exit('bad signature');
}
$event = json_decode($raw, true); // ['id', 'type', 'created_at', 'data']
// The same $event['id'] can arrive twice: skip it if you already handled it
http_response_code(204);
```

Answer with a **2xx** status quickly (in less than 10 seconds) and do slow work afterwards. Any other answer counts as "did not
arrive" and is tried again.

## 7. The screens, one by one

Everything technical is folded under **Technical details**. Every field has an (i) that explains it with an example.

**Empty.** One sentence says what a webhook is, with three examples (a spreadsheet with Zapier, Make or n8n; a chat channel
like Slack; your own server) and one button: **Add a destination**.

**Add a destination, in three steps.**

| Step      | What the person does                                                                                        | What the screen checks                                                                                                                                      |
| --------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Where** | Pastes the address the other tool gave, and an optional name                                                | That it is a web address (`https://...`). The server also refuses private addresses (like `localhost`) and says so in words                                 |
| **What**  | Keeps **All events** (also the ones added later) or chooses some, grouped, each with a title and a sentence | At least one event                                                                                                                                          |
| **Test**  | Copies the **secret** (shown only this once) and presses **Send a test**                                    | What the other tool answered, in words: "The test arrived", or "The test did not arrive" with what happened, **What to do** and what a real notice would do |

Editing a destination has the first two steps.

**The list.** Each destination is a card with its name (or the site of its address), its state in words, what it receives, a
switch to pause it, and a menu (**Send a test**, **Edit**, **Change the secret**, **Delete**).

| State                           | When                                                                             | What to do                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Working**                     | The last delivery arrived                                                        | Nothing                                                                          |
| **Not tested**                  | Nothing was sent to it lately                                                    | Send a test: the card has the button                                             |
| **The last one did not arrive** | A test failed                                                                    | Send another test: it says what happened and what to do                          |
| **Failing since** a date        | The last deliveries did not arrive; they are tried again                         | Check the other tool; send a test                                                |
| **Paused**                      | Someone turned the switch off                                                    | Turn it on to send again                                                         |
| **Paused by itself**            | 20 deliveries in a row did not arrive (by default). The admins get a notice once | Fix the address, send a test (a test is sent even while paused), then **Resume** |

**When a test does not arrive.** The window stays open and says it for somebody who never saw a webhook:

| What the other tool did                           | What the window says                                               | Who fixes it                                         |
| ------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------- |
| Answered 404 or 410                               | That address does not exist there                                  | You: copy the address again (**Change the address**) |
| Answered 401 or 403                               | It did not let us in                                               | You: use the address made to receive webhooks        |
| Answered 405, or sent us to another address (3xx) | It is a normal page, or it moved                                   | You: paste the address of the webhook                |
| Answered 429                                      | It is getting too many messages                                    | Nobody: wait some minutes                            |
| Answered another 4xx                              | It did not take the message                                        | The settings of the webhook in the other tool        |
| Answered 5xx                                      | The address is right and that tool failed when it read it          | The other tool                                       |
| Did not answer, or was not found                  | It took too long, it is not on the internet, or nothing runs there | The other tool, or the address                       |

A test is tried once and never counts as a failure; the window says how many times a real notice is tried. The code, the time
and the answer are folded under **Technical details**. **Send another test** repeats it from the same window.

**Deliveries.** A side panel with what was sent, the newest first: when, which event, the result in words and the attempts.
**Send again** sends a delivery that did not arrive (not while the destination is paused). **Technical details** shows the
answer code, the time it took, the event id, what was sent and what the address answered.

**The secret.** Shown once, with **Copy**. **Change the secret** asks first, because the current secret stops working at
once, and shows the new one once.

**Delete** asks first: nothing more is sent to the address and its history is deleted.

**Not in the plan.** "Webhooks are not in your plan" with **Change plan** (to `/billing/plans`, when the app sells plans).

**The limit.** The page says "2 of 10 destinations". At the limit, the button is off and the page says to delete one first.

## 8. What is sent, and the retries

Each notice is a `POST` with JSON:

```json
{
  "id": "evt_h5eVgRe7UHkqaJFOgPQ6eHAK",
  "type": "payment.succeeded",
  "created_at": "2026-12-20T15:04:05.000Z",
  "data": { "paymentId": 812, "amount": 2900, "currency": "USD", "organizationId": "6f1c2b8e-..." }
}
```

`data` carries ids and small facts only, plus `organizationId`: never a secret, a password or a whole record. To know more, the
receiver asks the API with the id. The headers: `Tenshi-Signature` (section 6), `Tenshi-Event` (the type), `Tenshi-Event-Id`
(the same when an event is sent again: use it to skip duplicates) and `Tenshi-Delivery`.

**Retries.** A delivery that does not get a 2xx answer in 10 seconds is tried again, waiting longer each time: up to **6
attempts** by default (`WEBHOOKS.MAX_ATTEMPTS`). An address that is not allowed is not retried. After the last attempt the
delivery says **Did not arrive**, and the person can **Send again** from the deliveries.

**Pause by itself.** After **20** deliveries in a row that did not arrive (`WEBHOOKS.PAUSE_AFTER_FAILURES`; 0 = never), the
destination pauses, and its admins get one notice: the owner and the admins of the company, the person, or the super admin. A
test never counts. Stripe and GitHub do the same with addresses that keep failing.

**Limits.** 10 destinations per company (`WEBHOOKS.MAX_ENDPOINTS_PER_ORGANIZATION`) and 10 per person without companies
(`WEBHOOKS.MAX_ENDPOINTS_PER_USER`). The settings are in `docs/en/CONFIGURATION.md` of the backend.

## 9. The catalog of events

The screen does not have its own list: it reads `GET /webhooks/events`, in the language of the person, so a new event of the
backend appears without changing the web. An event whose module is off is not offered (for example, the imports without
uploads), and the team events exist only with companies.

| Group                      | Event                              | Title on screen                |
| -------------------------- | ---------------------------------- | ------------------------------ |
| Payments                   | `payment.succeeded`                | A payment was made             |
|                            | `payment.failed`                   | A payment failed               |
|                            | `payment.refunded`                 | A payment was refunded         |
| Subscriptions              | `subscription.activated`           | A subscription started         |
|                            | `subscription.renewed`             | A subscription was renewed     |
|                            | `subscription.past_due`            | A subscription is unpaid       |
|                            | `subscription.canceled`            | A subscription was canceled    |
|                            | `subscription.expired`             | A subscription ended           |
| Team (only with companies) | `organization.member_added`        | Someone joined the team        |
|                            | `organization.member_removed`      | Someone left the team          |
|                            | `organization.invitation_accepted` | An invitation was accepted     |
| Imports                    | `import.finished`                  | An import finished             |
|                            | `import.failed`                    | An import failed               |
| AI and schedules           | `ai_run.waiting_approval`          | The AI waits for an approval   |
|                            | `ai_run.finished`                  | An AI task ended               |
|                            | `schedule.finished`                | A scheduled task is ready      |
|                            | `schedule.failed`                  | A scheduled task could not run |
| Chat with your customers   | `customer_chat.message_left`       | A customer left a message      |

## 10. Add an event of your own app

Your app has its own things that happen. Example: a booking SaaS for restaurants wants `reservation.created`. All of it is in
the backend (section 3.3 of `docs/en/modules/webhooks.md`):

1. **Declare it** with its group, its texts in each language and an example (`declareWebhookEvent` and
   `declareWebhookGroup`).
2. **Publish it** on the event bus with `organizationId`, so it reaches only the destinations of that company.
3. **List it** in `WEBHOOKS.EVENTS` of `tenshi-config.json`.

The web needs nothing: the new event appears in **What**, inside its group, with its title and sentence. An event without texts
goes to the group **Other** with its name as title.

## 11. Files and tests

| File                                        | What it has                                                                           |
| ------------------------------------------- | ------------------------------------------------------------------------------------- |
| `src/features/webhooks/rules.ts`            | What the screens decide by themselves: the address check, names, groups, "Send again" |
| `src/features/webhooks/dal/webhooks.ts`     | The calls to the backend, with their shapes checked                                   |
| `src/features/webhooks/actions/webhooks.ts` | The server actions; each one checks who may manage the place                          |
| `src/features/webhooks/components/`         | The board, the card, the three-step window, the deliveries panel                      |
| `src/features/webhooks/page.tsx`            | The page of the three places                                                          |
| `src/features/webhooks/nav.ts`              | The menu entries: Company, Platform → Integrations, Account                           |
| `e2e/mock-backend/webhooks.ts`              | The webhooks of the mock backend (`POST /__webhooks` turns them on)                   |

```bash
npx vitest run src/features/webhooks
npx playwright test e2e/webhooks.spec.ts
```

The Playwright tests cover the empty page, the three steps with the secret and a test, the states, the deliveries and "Send
again", pause and resume, delete, a company that never sees another company's destinations, the member without access, the
account without companies, the platform, the plan without webhooks, accessibility and a phone screen.
