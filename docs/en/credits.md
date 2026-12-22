# Credits: the wallet, the packs, the price of each action, the rates and the adjust

How a customer sees and buys credits, and what the platform does with them. It exists only where the backend has the
module **credits** on (it needs **billing**; buying a pack also needs **payments** with a provider). Without the module
there is no wallet screen, no balance chip, no packs, no prices, no rates, no adjust and no credit notice: the address `/credits`
shows nothing and no menu entry points to it. Single-company (`single`) and multi-company (`multi`) apps work the same;
only the owner of the wallet changes (the account, or the company).

> **What is a credit wallet?** A prepaid balance: the customer buys credits first and spends them later. It is the standard
> way to sell metered work such as AI calls (OpenAI, Anthropic and most AI products charge this way): the customer never
> gets a surprise bill, and you never run a call nobody paid for. Credits are spent in two ways: an **action** of your app
> with a fixed price («Write a product description: 5 credits») and the **AI calls**, such as the chat, priced by tokens.

**What is charged, and what never is.** Credits pay for work of the AI. A price per action is for the AI work your app sells at
a fixed price, the same every time («Write a product description: 5 credits»). Downloading a report (PDF, Excel, PowerPoint or
CSV) or a receipt, and opening a report, are **never charged**: the code writes them without calling the AI. Asking for a
[chart in words](reports.md#a-chart-in-words-or-by-hand) does spend credits, by tokens, because there the AI works.

## The customer's wallet: `/credits`

Menu: **Credits**. One screen, from top to bottom: the ring, the packs, what each action costs and the history.

### 1. The ring

A ring and a legend with the numbers of the backend (`GET /me/credits`). The web never works a balance out:

| Number            | Where it comes from                      | What it means for the customer                                                                        |
| ----------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Available**     | `available` (`balance` minus `reserved`) | What can be spent now. It is the big number in the middle.                                            |
| **Free to use**   | `available` minus what expires soon      | Credits with no near end date.                                                                        |
| **Expiring soon** | `expiring_soon` (the sum of `credits`)   | Part of the available ones that ends in the next days (`CREDITS.EXPIRING_SOON_DAYS`). Use them first. |
| **Reserved**      | `reserved`                               | Held while an AI call or an action runs. What is not used goes back.                                  |

The earliest end date is written under the legend («300 expire on 12 Dec»). The ring has a text alternative with the same
four numbers, and with no credits it says so instead of drawing an empty circle.

### 2. The packs

The packs on sale (`GET /me/credits/packs`, only the active ones, in the order of the platform). Pressing **Buy** opens the
same checkout as a plan (`/billing/checkout?kind=pack&price=<id of the pack>`): the order shows the pack, its credits and what is
charged (`GET /me/credits/packs/:id/quote`), and the customer picks the way to pay and presses one button. Who may buy: the owner and anyone with `organization.billing` (in a
single-company app, the user); the others see a line that says whom to ask.

Example: the owner redeemed a coupon of 20 %. The pack of $5 says «Price $5 · Coupon SUMMER20 − $1 · Total today $4», and $4 is what she pays. A
coupon that is only for some plans takes nothing off a pack, and neither does the [balance](subscriptions.md#the-balance), which is for the
plan.

**The credits count only when the payment is `succeeded`.** A declined card, a payment that is still pending (a bank transfer
waiting for approval) or a refunded one add nothing, and the screen never says «bought» before the backend does. The success
screen of a pack has a link **Go to my credits**. The page asks the backend for the balance again, so what the customer sees
is what the backend holds. As with plans, each attempt carries its own `Idempotency-Key`: pressing the button twice, or the
network failing and the person trying again, buys once.

### 3. When the credits run out

Like the "extra usage" of Claude: you choose what happens when the credits run out, so the AI does not stop in the middle
of the work. The card sits under the packs for whoever may buy (`GET /me/credits/auto-pay`), and only when the platform
offers a way to pay by itself.

| Option                                   | What happens                                                                                                                                                                                                     | The most it charges                                          |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| **Stop the AI**                          | Nothing is charged by itself. When they run out, the AI stops until you buy a pack.                                                                                                                              | Nothing                                                      |
| **Automatic top-up**                     | When fewer credits than the number you type are left, the chosen pack is bought by itself, at most N times a month. You pay before you use.                                                                      | "You spend at most $15 a month (3 × $5)."                    |
| **Use now, pay at the end of the month** | The AI goes on up to a limit of credits, and what was used is charged by packs and when the month ends. Only when the plan has it (`credits_overage`) and the platform turned it on (`CREDITS.OVERAGE.ENABLED`). | "At most $20 when the month ends, at the price of the pack." |

Example: the owner chooses **Automatic top-up** with the Starter pack ($5, 500 credits). The screen offers to buy it when 50 are
left (a tenth of the pack) and at most 3 times a month; she raises it to 4 with **+**, reads "You spend at most $20 a month
(4 × $5)" and presses **Save** (`PUT /me/credits/auto-pay`).

- Both ways charge the **principal card**. Without a card that can be charged by itself, the options stay off and a note
  leads to **Add a card** (`/billing/payment-methods`). With companies, whoever chooses pays, and only who holds
  `organization.billing` may choose.
- Choosing **Stop the AI** and **Save** turns the automatic payment off (`DELETE`); the numbers stay for next time. An
  overage owed is still charged when its month ends.
- **When a charge fails**, the AI is paused: the card says "Paused" and **Charge again**
  (`POST /me/credits/auto-pay/retry`) resumes it once the charge goes through.
- The numbers are checked before calling the backend: a whole number above 0, purchases a month up to the most of the
  platform (`CREDITS.AUTO_TOP_UP.MAX_PER_MONTH`) and the overage limit up to the one of the plan.
- **Save** turns on only when something changed. The **AI** tab of the company shows a summary and leads here
  (`/credits#when-out`).

#### Which one do I choose?

- **Automatic top-up** when the AI should not stop and you always pay in advance. It is the safe one (the platform risks
  nothing) and it comes on by default.
- **Use now, pay at the end of the month** for teams that do not want to think about packs and accept a bill that varies,
  with a cap. The platform lends credits, so it comes off.
- **Stop the AI** when you prefer to decide every purchase by hand.

Is it standard? Yes: Claude ("extra usage" with a monthly limit), OpenAI (auto recharge) and Cursor (usage-based pricing
with a limit) do the same.

### 4. What each action costs

A short list with the name, one line of explanation and the credits of each action that charges today
(`GET /me/credits/prices`): «Write a product description · The AI writes the text of a product for your store · 5 credits». An
action that is free is not in the list, and when no action charges the card does not appear. So nobody has to press a button to
find out its price.

With the module `ai` on, the card **How the AI charges** (`#ai-cost`) follows: the AI charges for the tokens it reads (the
question, the earlier part of the conversation and the instructions) and writes; a long conversation costs more per message;
a little more is reserved before an answer and the rest comes back (**Reserve** and **Release** in the history); and under
each answer of the chat, **Why it cost this** says its tokens. It has no numbers on purpose: the rates are the platform's.

### 5. The history

Every movement of the wallet, newest first (`GET /me/credits/history`, by id, so a purchase and the spend of the same second
keep their order), ten rows a page with **Previous** and **Next**; the page
and the filter live in the address (`?page=2&type=consume`), so a link or the back button works. The chips filter by type, and
the line under the chips explains the type that is chosen:

| Type       | In the screen      | What it is                                                                                 |
| ---------- | ------------------ | ------------------------------------------------------------------------------------------ |
| `grant`    | From your plan     | Credits the plan gives every period, or that were given as a gift.                         |
| `purchase` | Purchase           | Credits bought in a pack.                                                                  |
| `reserve`  | Reserve            | Credits held while an AI call or an action runs. Only with its own filter: they come back. |
| `release`  | Release            | Held credits that were not used and came back. Only with its own filter.                   |
| `consume`  | Use                | Credits spent by an AI call or an action.                                                  |
| `overage`  | Used, to pay later | Credits used before paying them: they are charged at the end of the month.                 |
| `expire`   | Expiry             | Credits that reached their end date.                                                       |
| `refund`   | Refund             | Credits returned, for example after a refunded payment.                                    |
| `adjust`   | Adjustment         | A manual correction made by the platform, always with a reason.                            |

**All** leaves out what was held and came back, because it is noise for a person: a question of 3 credits would be three rows
(`?holds=false`). A type the backend adds later is shown with its own code, never hidden and never as an error. Each row has the
date, the type, the amount (with sign), the balance after it and **what it was for, in words**: «Chat with the AI», «Credits of the
plan», «Pack of credits», or the name of the action (the one of the list of prices, or the one it had when it was charged). What the
backend wrote about it (the model, the internal reason) is in the detail, folded under **Technical details**.

The columns are **Date**, **Type**, **Credits** (signed: green adds, red takes), **Paid** (the money of a purchase, written
in the language of the page; a dash for any other movement), **Balance after** and **Detail**. A row opens its detail on
a click, and its date is a button, so the keyboard reaches it too: the movement with its time, the balance and the
available credits after it, and for a purchase what was paid, with what (**Visa •••• 4242**, **Apple Pay**), the state of the
payment, its reference and the receipt: **See receipt** and **Download receipt (PDF)**, the same PDF as
`/billing/receipts`. Whoever may not read receipts sees the money but not the links. This is how Stripe, OpenAI or Twilio
show a credit purchase: the credits in the ledger, the money and the invoice one click away (backend 2.1x, `payment` of
each purchase row).

### An agency and its clients

An agency that pays the plan of its clients also pays the credits they use (`TENANCY.SUB_ACCOUNT_CREDITS: "shared"` of the
backend, the default). Nobody has to do anything; the screens say it:

| Who                                | What `/credits` shows                                                                                                                                                                                |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The agency** (Agencia Horizonte) | Its wallet, as any other, plus the card **What each client used this month**: its own team, Café Norte, Clínica Sol, and the credits of each one. In the history, each row says which client used it |
| **A client** (Café Norte)          | «Agencia Horizonte pays the credits», how many its team used this month, and the history of what it used. No balance, no packs, no **Buy credits**                                                   |
| **A client with none left**        | The sheet and the page say that there are no credits left and to ask Agencia Horizonte. The agency gets the notice and the email                                                                     |
| **A client that pays for itself**  | Its own wallet, as any company                                                                                                                                                                       |

Example: a member of Café Norte asks the chat and it costs 4 credits. The wallet of Agencia Horizonte goes from 300 to 296; the
agency reads «Chat with the AI · Café Norte» in its history, and the member sees 4 in «credits used this month».

The tab **AI** of a client says that the agency manages the limits and the purchases. In the console, **Adjust** is not offered in
the page of that client: it says to give the credits to its agency, with a link.

### The balance chip

In the top bar (and the phone bar) a small chip shows the available credits and leads to `/credits`. It is hidden without the
module, without a wallet (a multi-company user who has not entered a company) or when the balance cannot be read; a failure of
the chip never breaks the page.

**Which one do I choose? Show the balance chip or not.** Show it (the default) when credits are something the customer spends
all day, like AI calls: seeing the number removes the surprise. Leave it out when credits are a small extra of the product that
people use now and then: the chip would be noise, and the **Credits** menu entry plus the low-credits notice are enough. The
chip is one component in the shell; remove it from `topbar.tsx` and `phone-bar.tsx` to turn it off for the whole app.

## The platform: packs, rates and adjust

Everything here is for the platform role (the super admin or whoever holds the permission) and every action asks the
permission again in the server; the backend decides.

### Credit packs: `/platform/credit-packs`

Needs `credit_pack.get_all` to see and `credit_pack.update` to change. The list shows every pack, the inactive ones too, with
its credits, price, order and state. **New pack** asks for a name, the credits and the price (whole currency units with decimals,
`7.00`, saved as minor units). The price is in the [one currency of the whole project](plans-and-prices.md#one-currency-for-the-whole-project):
the field says it in words ("In US dollars, the currency of the whole project") and nobody chooses another one; a customer whose
card is in another currency buys it too, and their bank converts it. **After a pack exists, its credits and price never
change** (the backend only lets you edit the name, whether it is on sale and the order): if a price changes, deactivate the pack
and create another one, so old receipts keep saying what the customer really bought. A pack that was sold cannot be deleted;
deactivate it. Each field has an **(i)** that says what it is for, with an example when it helps.

**Its name in other languages.** With two or more active languages the form has a tab per language: «Starter» can be «Inicial»
for who reads in Portuguese. Where you leave it empty, people read the original. The rules, and when it is worth it, are the ones
of the [plans](plans-and-prices.md#the-texts-in-other-languages).

### The price of each action: `/platform/credit-prices`

Menu: **Action prices**, next to **Credit packs**. Needs `credit_action_price.get_all` to see and `credit_action_price.update` to
change. One table: the action (in your language, when it has a translation), its price in credits and whether it charges or is free. This is how Clay, Apollo or Midjourney sell: one
balance, and a visible price for each thing you can do with it.

**Who does what:**

- **The code declares the action.** The programmer writes it once in the backend (`declareCreditAction`, with a first price) and
  protects the route that does the work. That is why there is no «New» button here: an action that no code charges would mean
  nothing. The (i) at the top of the screen says it. The price takes the place of the tokens: the programmer says it in
  each AI call of the action (`free: coveredByAction(res)`), or the customer pays twice.
- **The platform changes the price**, the name and the line people read (also [in each language](plans-and-prices.md#the-texts-in-other-languages)),
  or turns it off. The new price is used by the next charge; one that is already running keeps the price it started with. Each
  field has its (i) here too. Set the price above what the AI costs you each time: nothing checks it for the actions
  of your app.
- **The customer sees** the price in the wallet, in the history and in the notice when the balance is short.

An action that is **off** or costs **0** has no price, and the table says «Free». If it uses the AI, what it uses is charged
then by its tokens, like the chat; to give it away for real, the programmer writes `free: true` in its AI call, and the platform
pays the model. A row that says «No longer in the app»
stays only so the old rows of the history keep their name.

**What the customer pays.** The credits are held before the work, charged only if it finished well and given back if it failed:
nobody pays for a description that never arrived.

**Which one do I choose? A price per action or a limit of the plan.**

| You want…                                                             | Use                                                                      | Example                                  |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------- |
| Each use to cost something, and that who uses more pays more          | A **price per action**, here                                             | «Write a product description: 5 credits» |
| A number included in each plan, so people move up when they need more | A **limit of the plan** (Plans, see the plans guide)                     | «Pro: up to 10 people»                   |
| To let people try it freely and charge later                          | The action, with the switch off or at 0, and `free: true` in its AI call | A new tool during its first month        |

When in doubt, start with limits of the plan: they are easier to understand. Add credits when a use costs you real money (AI,
emails, searches in other services). Both at once is fine and common.

### Credit rates: `/platform/credit-rates`

Needs `ai_credit_rate.get_all` / `ai_credit_rate.update`. A rate says how many credits a million tokens cost, per provider and
model (input, output and, optionally, cached input). **Every AI call is charged with the rate of its model.** A change applies to
the next calls; what was already charged does not change, and the screen says so. The default rate (`*` provider, `*` model) always
exists and cannot be deleted: it is what any model without its own rate costs. Each field has an **(i)** that says what it is, with
an example: input is what the AI reads, output what it writes, and cached input what it had already read a moment ago. The
provider and the model of a new rate are chosen from lists (`GET /ai_credit_rate/options`): every provider Tenshi knows, the
ones your AI settings use marked "your app uses it" and first, and for each provider its models; **Every provider** and **Every
model** say the default in words. Only a model the lists do not have yet is written, after choosing **Another model…**. The
providers are named as people know them ("OpenAI", "Google Gemini"), also in the table.

**Which one do I choose?** One rate is enough while you use one cheap model: edit the default one. Add a rate when a model costs you
more than the rest, choosing it from the list; a rate that sells a model for less than it costs you cannot be saved.

### Adjusting a wallet

On the detail of a company (`/platform/organizations/<id>`) in a multi-company app, or on the detail of a user in a single-company
app, a **Credits** section shows the balance, the reserved and the available credits, and the button **Adjust credits** (needs
`credits.adjust`). The dialog asks for:

- **Amount**: a whole number other than 0. Positive adds, negative takes.
- **Reason**: mandatory (up to 250 characters). It is written in the history of the customer and in the audit log.

The web sends the adjust with an **`Idempotency-Key` that belongs to the attempt**: if the connection fails after the backend
applied it and the person presses **Adjust** again, the same key goes again and the backend answers the same result, so the
wallet moves once. A new attempt (the dialog opened again, or another amount or reason) gets a new key. When it works, the screen
shows the **balance that the backend answers** (never one the web worked out) with a written confirmation.

A negative adjust that would leave the balance below zero is refused by the backend (`409 below_zero`) and the screen says so.

**Which one do I choose? Gift credits or adjust.** An adjust is a correction with a reason (a refund by hand, a mistake, goodwill
after an outage). A regular gift (a welcome bonus) belongs in the plan (`credits` of the plan) so it renews and expires by the
backend's rules, not in a person's hand.

## The sheet of a refused call (`402` and `429`)

Any call of any screen that the backend refuses with `402 Payment Required` or with `429 quota_exceeded` opens **one** sheet, from
one place (the client of the API), not one per screen:

| The backend says                                           | The sheet says                                                | Its button                            |
| ---------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------- |
| `402` `insufficient_credits` of an **action**              | This action costs 5 credits and you have 2                    | **Buy credits** (to `/credits`)       |
| `402` `insufficient_credits` of anything else              | You have no credits left                                      | **Buy credits** (to `/credits`)       |
| `402` `insufficient_credits` in a client whose agency pays | {agency} pays the credits of this space: ask them to add more | none, only **Close**                  |
| `402` `seats_limit` in a plan paid per person              | There is no free seat, and what one more costs                | **Buy 1 more seat**                   |
| Any other `402` (a quota, limit or feature of the plan)    | Your plan does not include this                               | **Change plan** (to `/billing/plans`) |
| `429` with `data.reason` `quota_exceeded`                  | You reached a limit for now: it starts again on the date      | none, only **Close**                  |

Details that matter:

- The web decides by the status and `data.reason` only, never by the text of the message (the text can change or be
  translated). Branching on a stable code is the industry standard for API errors.
- The refusal of an action brings its price and what the person has (`data.credits` and `data.available`), so the sheet opens with
  the two numbers. If the second one is missing, it says «and you do not have enough» instead of a number.
- A `429` is **not** an upgrade: no plan raises that limit, so the sheet only says when the count starts again (from
  `data.resets_at`, else `Retry-After`; without both, «later»). A plain rate limit (`429` `rate_limited` or
  `provider_rate_limited`) opens no sheet: the screen shows its own error.
- A person who cannot buy or change a plan (a member of a company) sees the same message with «Ask the owner or an admin»
  and no button.
- How it travels: the client of the API notices the refusal, and the Server Action leaves a short cookie (`tenshi_need`,
  two minutes, only a code with a date or a price, no secret). The browser reads it after the call, clears it and opens the sheet. A page that is
  only being drawn cannot write cookies; it keeps showing its own error.
- The sheet is not shown on the billing and credits screens themselves: they already explain the state and have the buttons.
- The sheet is a normal dialog: it traps the focus, closes with Esc and gives the focus back.

## What the template lets you turn off

| You turn off…                                                         | What disappears                                                                                             |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| module `credits`                                                      | The wallet, the chip, the packs, the action prices, the rates, the adjust and the credit notices            |
| module `billing`                                                      | Everything above that needs a checkout (buying a pack), the plan-change sheet, and the subscription notices |
| module `payments`                                                     | The **Buy** buttons (there is no way to pay); the wallet is still shown                                     |
| `CREDITS.AUTO_TOP_UP.ENABLED` and `CREDITS.OVERAGE.ENABLED` (backend) | The card "When the credits run out"; with only one off, that option is grey                                 |

## Where to look in the code

`src/features/credits` (rules and tests next to the screens), `src/features/notices` (the sheet host), `src/lib/need` (what a
refused call asks), `e2e/mock-backend/credits.ts` and `e2e/mock-backend/auto-pay.ts` (the mocks that answer like the backend), `e2e/credits.spec.ts`, `e2e/auto-pay.spec.ts` and
`e2e/real/credits.spec.ts`.
