# Phase 2: SaaS (organizations, plans, subscription, payments, credits)

Status: **proposal for the owner gate**. Nothing in this file is built yet. The visual options live in the sketches
(`bocetos-fase2/index.html`, outside the repository); the owner picks one option per key screen before 2a starts.

Read first: [000-constitution.md](000-constitution.md), [030-roles-and-navigation.md](030-roles-and-navigation.md),
[040-design-system.md](040-design-system.md), [070-roadmap.md](070-roadmap.md) (phase 2) and
[080-backend-2.1.md](080-backend-2.1.md). Backend guides: `billing`, `payments`, `credits`, `multi-tenant`,
`roles-and-permissions`, `platform`.

## 1. Goal and non-goals

Goal: a SaaS owner can run a company on the web: customers sign up, a company is created, people are invited, a plan is
chosen and paid, credits are bought and spent, and the owner sees and manages every company, plan and payment.

Non-goals of phase 2: AI screens (phase 3), webhooks/jobs/logs screens (phase 4), invoices as PDF (not in the backend,
see section 8), tax handling, multi-currency conversion, a customer-facing billing portal hosted by a provider.

Rules inherited and never relaxed: money is an **integer in minor units** (`price`, `amount`; `*_display` is only for
showing); every operation that creates a payment sends a fresh `Idempotency-Key` (a UUID made once per operation and
reused on retry); the amount never comes from the browser; the card never touches our server (the provider's SDK makes
the `payment_method_token`); hiding a button is comfort, the server action checks again.

## 2. Scope by role

| Role                                  | Area         | Can do in phase 2                                                                                                                                                                           |
| ------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Visitor** (no session)              | public       | See the price page (`GET /plans`, API key only), start sign-up with a plan chosen. Nothing else.                                                                                            |
| **Member** (`client` or custom role)  | Workspace, Account | See own company name and plan, own usage and limits (`/me/usage`), credits balance (`/me/credits`) if the role allows, redeem a coupon. Cannot see billing, members or payments.   |
| **Admin of the company** (`admin` in multi mode) | Organization | Members, invitations, roles inside the company, subscription, payments of the company, credits, coupons redeem, company settings. Never sees another company.                       |
| **Owner of the company** (`org_owner`) | Organization | Everything the admin does, plus transfer ownership, manage admins, close (delete) the company. Exactly one per company.                                                                      |
| **Super admin** (SaaS owner)          | Platform     | Every company (list, open, suspend by closing), plans and prices, coupons, credit packs and rates, every payment (approve, reject, refund), credit adjustments, subscriptions of any user.    |
| **Admin (single mode)**               | Platform     | Same as super admin except roles (spec 030). In single mode there is no organization switcher; "company" screens are hidden and the subscription belongs to the user.                       |

Ownership of the subscription: in multi mode the **organization** pays and owns the wallet (`owner.type = organization`);
in single mode the **user** does. The screens are the same; only the label ("Your company" / "Your account") and the
owner type change. Capabilities (`GET /app/capabilities`) and `/me/context` decide what exists: modules `billing`,
`payments`, `credits`, `multi_tenant` hide whole areas when off.

## 3. Navigation

New entries come from each feature's `nav.ts` (spec 030 section 4), never hard-coded in the shell.

| Entry                 | Area         | Requires (anyOf)                                         | Mobile |
| --------------------- | ------------ | -------------------------------------------------------- | ------ |
| Company (switcher)    | top bar      | multi mode and at least one organization                  | top bar |
| Members               | Organization | `organization.member_read`                               | tab    |
| Invitations           | Organization | `organization.invite`                                    | more   |
| Subscription          | Organization (single: Account) | module `billing` and subscription read | tab    |
| Payments              | Organization | module `payments` (own payments)                          | more   |
| Credits               | Organization (single: Account) | module `credits`                       | tab    |
| Company settings      | Organization | `organization.update`                                     | more   |
| Companies             | Platform     | `organization.get_all`                                    | more   |
| Plans                 | Platform     | `plan.update`                                             | more   |
| Coupons               | Platform     | `coupon.update`                                           | more   |
| Credit packs and rates | Platform    | `credit_pack.update`, `ai_credit_rate.update`             | more   |
| Payments (all)        | Platform     | module `payments`, permission to list `/payments`         | more   |
| Subscriptions (all)   | Platform     | `subscription.update`                                     | more   |
| Prices (public)       | public `/pricing` | none                                                | n/a    |

Credits in the menu: see open question Q3. A badge on Subscription shows "payment failed" or "ends in N days".

## 4. Screens

Common to all: loading uses skeletons of the final shape (no spinner pages); empty states say what the thing is and
offer the one next action; errors show the web's own text for the error code (never the backend `info`, see spec 110
section 11) and a retry; the `402` of any call
opens the "buy credits or change plan" sheet; a `403` shows the no-access state. Phone (390 px): lists become cards,
tables keep at most 2 columns plus a detail sheet, forms are one column with sticky primary action, destructive
confirmations are full-screen sheets.

"Generated" means `tf generate feature <module>` (list, form, detail from the contract). "Hand" means written by hand
because it is a flow, not CRUD.

### 4.1 Companies (organizations)

| Screen | Endpoints | Permission | Generated / hand | Notes |
| ------ | --------- | ---------- | ---------------- | ----- |
| Company switcher (top bar) | `GET /me/organizations`, `POST /me/organization` | any signed-in user | hand | Switch replaces the sealed session and reloads context (spec 030 section 5). Super admin also gets "All companies". |
| Create company | `POST /organization/add` | `organization.create` | hand (wizard of one step: name, slug) | Creator becomes owner. After create: switch into it and go to subscription. |
| Company settings | `PUT /organization/edit`, `GET /me/context` | `organization.update` | generated form | Name and the fields of `OrganizationInput`. |
| Transfer ownership | `POST /organization_member/{id}/transfer_ownership` | `organization.transfer` (owner) | hand | Typed confirmation of the company name; the old owner becomes admin. |
| Close company | `DELETE /organization/delete` | `organization.close` (owner) | hand | Typed confirmation; explains what is lost (members, wallet). Active subscription must be canceled first (check in 2a with the backend, see Q8 and request B7). |
| Companies (platform) | `GET /organization/get_all` | `organization.get_all` | hand list + hand detail (2a.4) | Search, status filter, plan, members, detail with rename, suspend and reactivate (with a reason), close and undo, and **Enter as support** (`POST /organization/support_session`, a banner and a visits section; `TENANCY.SUPPORT_ACCESS`). See spec 110 section 16. |

States: empty (no company yet: create one), error (slug taken: field error from the backend), loading (switcher shows a
skeleton chip). Phone: switcher is a bottom sheet from the top bar chip.

### 4.2 Members and invitations

| Screen | Endpoints | Permission | G / H | Notes |
| ------ | --------- | ---------- | ----- | ----- |
| Members | `GET /organization_member/get_all`, `PUT /organization_member/edit`, `DELETE /organization_member/delete` | `organization.member_read`, `organization.member_manage` | generated | Role select limited to roles with `is_org_assignable` and level below the actor. The owner row has no remove. Search (`q`), order (name, email, member since), role filter and pages are done by the backend. |
| Add member (existing user) | `POST /organization_member/add` | `organization.member_manage` | — | **Not built** (decision of 2026-12-06): the route is off by default in the backend and only for apps where the company owns the accounts; see spec 110 §14. |
| Invitations | `GET /organization_invitation/get_all`, `POST .../add`, `DELETE .../delete`, `GET .../get` | `organization.invite` | generated + hand "copy link" | States: pending, accepted, expired. Resend = delete + add (see request B3). |
| Accept invitation (public page) | `POST /organization_invitation/accept` | token in link, session required | hand | If signed out: sign in or register, then accept and switch into the company. Invalid/expired token has its own state. |

Empty: "Only you are here. Invite your team" with the invite form inline. Phone: member card with role chip and a menu.

### 4.3 Plans and prices

| Screen | Endpoints | Permission | G / H | Notes |
| ------ | --------- | ---------- | ----- | ----- |
| Public price page `/pricing` | `GET /plans` (API key, no JWT) | none | hand | Server-rendered with revalidation; shows plans, intervals toggle, limits, features, trial. CTA: sign up with `?plan=code`. See Q2. |
| Plans list (platform) | `GET /plan/get_all`, `POST /plan/archive` | `plan.update` | generated | Status, public flag, default plan, subscribers count (needs request B5). |
| Plan editor | `POST /plan/add`, `PUT /plan/edit`, `GET /plan/get`, `DELETE /plan/delete` | `plan.update` | hand | Name, code (immutable after create), description, public, default, limits (metric, limit, period), features (chips), credits per period. Live preview of the price card. |
| Prices of a plan | `POST /plan_price/add`, `PUT /plan_price/edit`, `POST /plan_price/archive`, `DELETE /plan_price/delete` | `plan.update` | hand (inside editor) | Types recurring / prepaid / lifetime, amount in minor units entered as a decimal and converted once, trial days. A price in use can only be archived, never edited (warn). |

Empty: only the default plan exists. Error: code taken, price in use. Phone: editor is a stack of collapsible sections.

### 4.4 Subscription

| Screen | Endpoints | Permission | G / H | Notes |
| ------ | --------- | ---------- | ----- | ----- |
| My subscription | `GET /me/subscription`, `GET /me/usage` | billing read | hand | Plan, status, period, renewal date, payment method summary, usage bars per metric, next charge. Banners: past due (`past_due_since`), ends soon (`cancel_at_period_end`). |
| Choose plan / change plan | `GET /plans`, `POST /me/subscription`, `POST /me/subscription/change` | billing manage | hand | Upgrade and downgrade rules in Q1. Shows the exact amount and date before confirming. |
| Free trial | `POST /me/subscription` with a price that has `trial_days` | billing manage | hand | Once per account; the screen says so and shows the end date; no card needed. |
| Cancel and resume | `POST /me/subscription/cancel`, `POST /me/subscription` (resume, see B2) | billing manage | hand | Cancel = at period end by default, with a reason (optional) and a clear "you keep access until DATE". |
| Periods | `GET /me/subscription` fields `current_period_*` | read | hand | Month, year and prepaid (N periods) shown as "paid until". |
| Subscriptions of everyone (platform) | `GET /subscriptions`, `POST /subscriptions`, `PUT /subscriptions/{id}` | `subscription.update` | generated list + hand edit | Grant a plan without payment (gift), extend, change status. Every change is audited by the backend. |

### 4.5 Checkout and payments

Providers come from `GET /plans` `data.payment_providers` (name + flows). The checkout renders by **flow**, never by
provider name: `direct` (token from the provider SDK), `redirect` (go to `next_action.url`, return page polls the
payment), `embedded` (widget), `manual` (bank transfer: instructions + upload proof). `next_action.type` drives what the
screen does next: `none`, `authenticate` (3-D Secure), `redirect`, `embedded`, `manual_instructions`.

| Screen | Endpoints | Permission | G / H | Notes |
| ------ | --------- | ---------- | ----- | ----- |
| Checkout | `POST /me/subscription` or `POST /me/credits/packs/{id}/purchase` | billing manage | hand | Order summary, coupon field, method picker, one primary button, idempotency key per attempt. Result states: succeeded, requires action, pending (manual), failed (reason shown, retry). |
| Payment return page | `GET /me/payments/{id}`, `POST /me/payments/{id}/confirm` | owner of payment | hand | Polls with backoff up to a limit, then "we are confirming, you can leave this page"; never marks success on the redirect alone. |
| Manual proof upload | `POST /me/payments/{id}/proof`, `GET /me/payments/{id}/proofs/{proofId}/file` | owner of payment | hand | Image or PDF, size limit from capabilities, status of review. |
| Cancel a pending payment | `POST /me/payments/{id}/cancel` | owner | hand | Only pending or manual. |
| My payments | `GET /me/payments`, `GET /me/payments/{id}` | own | generated list + hand detail | Reference `PAY-...`, amount, status, provider, refunds. |
| Payments (platform) | `GET /payments`, `GET /payments/{id}` | payments admin | generated list + hand detail | Filters by status, provider, date (needs list conventions, 080 item 5). |
| Approve / reject manual payment | `POST /payments/{id}/approve`, `POST /payments/{id}/reject` | payments admin | hand | Shows the proof beside the form; reject needs a reason. |
| Refund | `POST /payments/{id}/refund`, `POST /payments/{id}/refunds/{refundId}/resolve` | payments admin | hand | Full or partial, amount limited to `amount - amount_refunded`, reason; pending refunds are resolved here. Typed confirmation above a threshold. |
| Payment methods (2l.1) | `GET/POST /me/payment_methods`, `POST /me/payment_methods/{id}/confirm`, `PATCH`/`DELETE /me/payment_methods/{id}` | billing manage | hand | Backend 2.1x, only with `billing.payment_methods`. Principal (what the renewals charge) and an optional backup (tried once when the principal is declined). Add through the provider (Stripe Payment Element in setup mode with the wallets of `billing.wallets`, or the provider's page; its way back goes on as `return`, known keys only); never edit a card; the principal of a plan that renews by itself cannot be removed (`409 principal_in_use`, `last_method_in_use`) and the menu says why first. |

The provider webhook (`POST /payments/webhooks/{provider}`) is server to server and is **not** a screen.

### 4.6 Coupons

| Screen | Endpoints | Permission | G / H |
| ------ | --------- | ---------- | ----- |
| Redeem (member/admin) | `GET /me/coupons`, `POST /me/coupons/redeem` | billing manage | hand (a field in checkout plus a list) |
| Coupons (platform) | `GET /coupon/get_all`, `POST /coupon/add`, `PUT /coupon/edit`, `POST /coupon/archive`, `DELETE /coupon/delete` | `coupon.update` | generated |

Empty: "No coupons yet". Error: invalid, expired, already used (backend `info`). Previewing the discounted total before
paying needs request B4.

### 4.7 Credits

| Screen | Endpoints | Permission | G / H | Notes |
| ------ | --------- | ---------- | ----- | ----- |
| Wallet | `GET /me/credits`, `GET /me/credits/history` | credits read | hand | Balance, reserved, available, expiring soon, ledger with type chips (adjust, reserve, release, consume, grant, purchase, expire) and a clear explanation that reserved credits are on hold for running AI calls. 2l.1: the ledger shows signed **Credits** and the money **Paid** of a purchase (`payment` of the row, backend 2.1x); a row opens its detail with the method, the state, the reference and the receipt (page and PDF). |
| Packs and purchase | `GET /me/credits/packs`, `POST /me/credits/packs/{id}/purchase` | credits buy | hand | Opens the same checkout (4.5). |
| Credit packs (platform) | `GET /credit_pack/get_all`, `POST /credit_pack/add`, `PUT /credit_pack/edit`, `DELETE /credit_pack/delete` | `credit_pack.update` | generated |
| Rates (platform) | `GET /ai_credit_rate/get_all`, `POST .../add`, `PUT .../edit`, `DELETE .../delete` | `ai_credit_rate.update` | generated | Cost per model/operation; shown here, used in phase 3. |
| Adjust a wallet (platform) | `GET /credits/wallets/{ownerType}/{ownerId}`, `POST .../adjust` | `credits.read`, `credits.adjust` | hand | Amount signed, reason required, idempotency key, shows resulting balance. |

### 4.8 Limits, usage and notices

- Usage bars come from `GET /me/usage` (metric, limit, used, remaining, `resets_at`). A bar turns warning at 80 % and
  danger at 100 %; at 100 % the action that is blocked says which limit and offers "change plan".
- Notices (top-of-page banner, plus the notification feature that already exists): payment failed / past due,
  subscription ends in 7 days, trial ends in 3 days, credits below 10 % of the last pack, manual payment approved or
  rejected. The first version derives them from `GET /me/subscription`, `/me/credits` and `/me/payments` on load; push
  or email notices are the backend's (`notifications-and-email`) and appear in the existing notification list.

## 5. Generated or by hand: summary

Generated with `tf generate feature` (then adjusted with a spec file): members, invitations, plans list, coupons,
credit packs, rates, companies list, my payments list, platform payments list, subscriptions list. By hand: switcher,
company wizard, ownership transfer and close, accept invitation, price page, plan and price editor, subscription
screen, change plan, checkout and its return page, proof upload, approve/reject/refund, wallet and ledger, usage bars,
banners. Rule: a hand screen uses only the design system components and the generated DAL; no raw `fetch`.

## 6. Subphases

| Subphase | Content | Backend needed |
| -------- | ------- | -------------- |
| **2a. Companies and members** | switcher, create, settings, members, invitations, accept page, transfer and close, platform companies list | 080 item 4 (admin as organization role), item 5 (lists), item 3 (`/me/context`) |
| **2b. Plans and subscription** | `/pricing`, plan and price editor, my subscription, usage, choose/change/cancel/resume, trial, platform subscriptions | requests B1, B2 |
| **2c. Payments and checkout** | checkout by flow, return page, proof upload, my payments, platform payments, approve/reject/refund, coupons | requests B4 |
| **2d. Credits and notices** | wallet, ledger, packs, purchase, platform packs/rates/adjust, banners and usage warnings | none beyond the above |

Each subphase ends in the owner gate of the roadmap: summary, how it works, the app running locally, approval.

### Acceptance criteria

- **2a**: a new user creates a company, invites a second user, who accepts from the link, appears in members with the
  chosen role, and cannot open Organization screens that need `member_manage`. Switching company changes the menu and the
  data without a reload loop. The owner cannot be removed; transfer needs the typed name. Platform company list shows all
  companies only to the super admin. Phone: every screen usable at 390 px without horizontal scroll.
- **2b**: visitor sees prices without a session; choosing a plan goes through sign-up and lands on checkout with the plan
  chosen. Admin changes plan according to the rule chosen in Q1 and the new limits show immediately. Cancel keeps access
  until the period end; resume undoes it. Trial starts without payment once per account. Super admin creates a plan with a
  price and it appears on `/pricing` after revalidation.
- **2c**: each flow (direct success, 3-D Secure, decline, timeout-unknown, manual with proof) ends in the right state and
  never shows success before the backend says `succeeded`; double click or retry makes one charge (same idempotency key);
  super admin approves a manual payment and the subscription starts; partial refund updates `amount_refunded`; coupon
  errors are readable.
- **2d**: wallet numbers equal the backend; the ledger paginates and explains reserve/release/consume; buying a pack adds
  credits after the payment succeeds; a `402` anywhere opens the buy/upgrade sheet; admin adjust is idempotent.
- Every subphase: `check`, typecheck, unit tests, a11y check at 390 and 1366 in both themes, no raw colors, i18n keys in
  every locale, contract check clean.

### E2E plan (fake backend that answers like the real one)

The mock backend is built from the **examples of the OpenAPI document** (080 item 7) and from recorded real answers of
the fake payment provider; a contract test fails when a mock answer does not validate against the schema. It must
reproduce: the envelope (`status`, `data`, `info`), pagination shape, `402/403/422`, the mandatory `Idempotency-Key`
(400 without, same key + same body = same answer, same key + other body = 422), the fake tokens (`fake_tok_success`,
`_3ds`, `_decline`, `_timeout`, `_unreachable`), `next_action` types, webhook delayed confirmation, token rotation, and
role/permission differences between super admin, owner, admin and member.

| Suite | Journeys |
| ----- | -------- |
| 2a | create company; invite; accept as new user; role change; remove member; transfer ownership; close; super admin sees all; member gets no-access |
| 2b | visitor to sign-up with plan; trial; upgrade; downgrade; cancel; resume; editor creates plan and price; limit reached message |
| 2c | success; decline then retry with new key; 3-D Secure; unknown then reconcile; manual proof, approve and reject; refund full and partial; coupon valid and invalid; double submit |
| 2d | wallet empty; buy pack; ledger pages; 402 sheet; adjust |
| all | phone viewport pass at 390; light and dark; keyboard-only path of the main journey |

## 7. Open questions for the owner

Each has options and a recommendation; the answers are recorded here before 2a starts.

1. **Plan change billing.** (a) Prorated charge now; (b) change at next renewal, no refund; (c) upgrade now with
   proration, downgrade at renewal. Recommendation: **(c)**, the usual expectation; needs backend support (B1).
2. **Price page.** (a) Public `/pricing` plus an in-app plans screen; (b) only inside the app. Recommendation: **(a)**,
   it is the front door and costs one server-rendered page.
3. **Credits in the menu.** (a) Always a menu entry; (b) a balance chip in the top bar, entry in Organization; (c) only
   in Organization. Recommendation: **(b)** while AI features are the main use, hidden when the module is off.
4. **Who can pay.** (a) Only the company owner; (b) owner and admins. Recommendation: **(b)** with the permission
   configurable, because owners are rarely the buyer.
5. **Manual payments.** (a) Offered to everyone; (b) only above a minimum amount or by request; (c) off. Recommendation:
   **(a)** if the market uses transfers (LATAM), with a review SLA text.
6. **Trial.** (a) Free trial without card; (b) with card. Recommendation: **(a)**, matches the backend (no payment is
   created) and converts better at low price points.
7. **Invitations.** (a) Link to copy only; (b) email sent by the backend. Recommendation: **(b)** with the link also
   copyable, since email is already a module.
8. **Closing a company with an active subscription.** (a) Blocked until canceled; (b) cancels at period end; (c)
   immediate. Recommendation: **(a)**, the safest and the simplest to explain.
9. **Visual option** for price page, subscription and wallet (A, B or C of the sketches). Recommendation is written
   beside each option in the sketch file.
10. **Currencies and tax.** One currency per plan price and no tax lines in phase 2. Recommendation: accept, and revisit
    with the first customer outside the home market.

### Owner answers (2026-12-04)

Visual options: company and members **B** (tabs), pricing **A** (three cards), subscription and payments **C**
(tabs), wallet **B** (ring and packs).

1. **(c)** accepted. The backend already does it (`Proration.ts`: upgrade now with credit for unused time, downgrade at
   period end); only the quote before confirming is missing (B1).
2. **(a)** accepted. 3. **(b)** accepted.
4. **(b)** accepted. Already in the backend: permission `organization.billing` (admin and owner roles), sent in
   `/me/context` with the other permissions and assignable to other roles. Request B10 is dropped.
5. Card (credit and debit) is the **main** method, then PayPal, then manual bank transfer; which methods exist is
   configurable per project, and renewals are charged automatically. The backend already has `stripe`, `paypal`,
   `tilopay`, `manual` and `fake`, and the job `tenshi:subscriptions` renews with a saved payment method. The checkout
   lists card first. Each real provider is tried in its sandbox with the owner's own test account at the end of 2c.
6. Trial **with or without card is configurable per project** (one switch for the whole SaaS, not per price), both
   modes supported: card at the start (the method is saved, a reminder goes out days before the first charge, the
   charge happens when the trial ends, cancel is one click) or card at the end (the trial ends and asks for a method,
   with reminders before). A change applies only to trials started after it (request B11).
7. **(b)** plus: the person inviting chooses to **send the email** or **share the link** (native share sheet on the
   phone, copy on the desktop).
8. **(a)** accepted: a company cannot be closed while a recurring charge is active; the close screen offers to cancel it
   in place (request B7).
9. Answered by the visual options above.
10. No tax lines; prices are shown as final (tax included). **USD only** (2026-12-04): the backend keeps its
    `currency` field (default `USD`) and nothing new is built for currencies; the web shows prices in USD and does not
    show converted amounts in phase 2. A project that wants another currency can add it in its own front later.

Closing a company (answer to B7, 2026-12-04): with a paid period left, the closing is **scheduled for the last paid
day**: charges stop at once, access stays until that day, the owner can undo it before, members are notified, and
leftover credits are lost (clear warning before confirming). Without a paid period it closes at once. Data is never
deleted (status `closed`).

Standing rule from the owner: **every option chosen at the start can change at any time** without breaking the app or
the data. A change applies to what happens next and never rewrites what already happened (a payment keeps its amount,
currency and rate; a subscription keeps its price; the backend already archives a used price instead of editing it).

Backend work continues as **2.1** sub-phases (nobody uses it yet), not as 2.2.

## 8. Requests to backend 2.2 (now 2.1 sub-phases; see the answers above)

Updated after the owner's answers (2026-12-04, all authorized):
- B3 is "resend" (`status` and `expires_at` already exist).
- B5 counts are always returned; the web lets each admin show or hide those columns.
- B6 covers **every** response the web uses, not only billing.
- B7 follows the closing rule above.
- B10 stays: confirm `organization.billing` reaches the super admin, shows in the roles screen with a clear name, can be
  given to any role, and is in `/me/context`; tests for each.
- B11 is the trial in both modes, one switch per project.
- B12 (currencies) is dropped: USD only.
- The maintenance job `tenshi:subscriptions` runs every **60 minutes** by default (was 10), configurable; every action
  is due-date based and idempotent (owner, 2026-12-04: hourly is the industry norm).
- **B13, roles per company** (owner, 2026-12-04): the company owner is the super admin of their own company. They can
  do everything inside it and can give or take permissions from the admin and from other roles there, since an admin
  is not always equal to the owner. Today roles are global templates (`multi-tenant` guide, "future improvement"). The
  framework must support both kinds of product: one with fixed default roles, and one where each company edits or
  creates its roles. Proposed design: global roles stay as templates; when a company edits one, it gets its own copy
  for that company only (copy on write), or it creates a new one. Limits:
  - only organization permissions, never platform ones;
  - anti-escalation as today: nobody gives what they lack, and the owner role is not editable;
  - one switch per project, `TENANCY.ORG_CUSTOM_ROLES`, off by default.
- **The full design of B13 is in [110-saas-shapes-and-roles.md](110-saas-shapes-and-roles.md)**, which supersedes the
  B13 lines above. It covers SaaS shapes (personal, team, agency later), the role ladder, roles per company, seats
  (B13), and branding / white label (B14).
- Order (section 9 of spec 110):
  1. **2.1i:** B3, B10, B7, B5, B6 (organization, members, invitations, context), B2, B1, B9, B6 (billing) and the job
     interval.
  2. **2.1j:** shapes, roles per company and seats.
  3. **Web 2a.**
  4. **2.1k:** B11, B4, B8, B6 (payments, credits, coupons and the rest).
  5. **Web 2b–2d.**
  6. **2.1l + web 2e:** branding.

Minimum needed, with the reason. None of them blocks 2a.

| # | Request | Why | Needed by |
| - | ------- | --- | --------- |
| B1 | **Preview and proration for plan change**: `POST /me/subscription/change` with `dry_run` (or a `GET` quote) that returns amount due now, new period dates and credit for the unused time | The screen must show the exact amount before the user confirms (Q1) | 2b |
| B2 | **Explicit resume**: `POST /me/subscription/resume` (clear `cancel_at_period_end`) instead of re-posting a subscription | Clear semantics, no accidental new payment | 2b |
| B3 | **Resend invitation** and an `expires_at` and `status` field on invitations | Resend today is delete plus add, which changes the link | 2a |
| B4 | **Coupon quote**: validate a code against a plan or pack and return the discounted total without redeeming | Show the final price before paying | 2c |
| B5 | **Aggregates for platform screens**: subscribers count per plan, members count and wallet balance per organization in the list answers | Avoid N+1 calls from the web | 2a, 2b |
| B6 | **Typed response schemas in OpenAPI** for billing, payments, credits, organization and invitation (today only a few schemas exist) | The generator and the mock backend need real types, not examples only | 2a |
| B7 | **Documented rule for closing a company** with an active subscription or wallet balance | The delete screen must explain the consequences | 2a |
| B8 | **Receipts**: a read-only receipt (JSON, optionally PDF) per succeeded payment | Customers ask for proof of payment | 2c |
| B9 | **Past-due and trial-ending fields or events** with dates (`trial_ends_at`, `next_retry_at`) | Notices without guessing | 2d |
| B10 | **Permission keys for billing screens** (`billing.read`, `billing.manage`, `payment.read_own`) exposed in `/me/context` | Menu and guards for who can pay (Q4) | 2b |

## 9. Risks

- Real providers differ from the fake one: only the fake and manual providers are testable locally; real provider
  sandboxes are tried at the end of 2c with the owner, with test keys only, never real cards.
- Prorations (Q1) change money: no release without the B1 quote and its tests.
- A redirect return is not a payment confirmation: the return page trusts only the backend status.
- Context size: the contract carries few typed responses (B6); until it does, generated screens use the examples and
  the contract check is the safety net.

## Status notes

- **2a.2 (2026-12-05):** members, invitations, seats meter and company hand-over are built under `/org`; see section 14
  of spec 110 for the decisions and the backend request (names and emails in member rows). Suite 2a of section 6 is
  covered by `e2e/members.spec.ts` (invite, accept as a new user, role change, remove, transfer, seats cap, permissions,
  phone width).
- **2a.2b (2026-12-06):** the member list is searched, ordered and paged by the backend, with first name, last name and
  email in each row, and invitations show who invited (`invited_by_name`); see section 14 of spec 110.
- **2b.1 (2026-12-06):** the public price page `/pricing` and the plan screens of the platform (`/platform/plans`, a full-page
  editor with a live preview and the prices inside it) are built in `src/features/billing`; the guide is
  `docs/en/plans-and-prices.md`. Decisions to approve:
  - The "featured" card does not exist in the backend: three plans mark the middle one, two mark the one that is not the
    default, otherwise none (`featuredCode`).
  - The menu entry asks `plan.get_all` or `plan.update` (the table of 4.3 said `plan.update`); each action asks again.
  - The plan routes send no stable `reason` for "code taken" (409), "price in use" (409) and "default plan" (400): the web
    names the case from the operation (`plan-errors.ts`) and writes its own text.
  - The price list is cached with `unstable_cache` (30 s, `TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS`, tag `plans`); every
    plan or price action invalidates it. A stale copy is served once while a new one is read (stale-while-revalidate).
  - The plan chosen on `/pricing` travels as `?plan=&price=` through register, sign-in and the confirmation page, and waits
    in the httpOnly cookie `tenshi_plan` (7 days, `code` or `code:price`). Limits of 2b.1 (another device loses it; social
    sign-up does not carry it): lifted in 2b.3, where the choice lives on the server (`plan_intent`) and the cookie is only
    a fallback.
  - A signed-in visitor's button goes to `/app` (`TODO(2b.2)` in `pricing-grid.tsx`): the screen that chooses the plan
    belongs to 2b.2.
  - The mock backend answers `GET /plans`, `/plan/*` and `/plan_price/*`, and has `/__billing` (`on`, `trial`, `empty`,
    `noYearly`).

- **2b.2 (2026-12-07):** everything of the subscription that does not charge money, in `src/features/billing`; the guide is
  `docs/en/subscriptions.md`. Screens: `/billing` (tabs Plan and Usage), `/billing/usage`, `/billing/plans` (the chooser),
  `/platform/subscriptions` and a Plan card in the detail of a company. Decisions to approve:
  - The menu entry "Subscription" sits in the `app` area (module billing; in a single-company app always, in a multi-company
    app only inside a company), not under Organization or Account.
  - Who changes the subscription: `canManageBilling` = a single-company app, or `organization.billing`. Everybody else reads.
  - The rule (c) is shown from the backend quote (`GET /me/subscription/change/quote`): up applies now with a prorated
    charge, down at the end of the period, a trial changes now and charges nothing. The confirm button exists only when the
    quote charges nothing; a change that charges is refused by the web (`payment_needed`) and shows "Close" only. These
    places carried `TODO(2b.3)` (quote that charges, trial with the card at the start, paying a late or manual period,
    adding a payment method); 2b.3 replaced every one with the checkout.
  - The trial is started once (`trial_available`); the card of the plan then says it was used. With `trial_payment_method`
    `start` there was no button yet (it needs the card): 2b.3 opens the checkout from it.
  - The plan chosen on the price page now also survives a social sign-up (`oauth-handlers.ts` writes the cookie) and lands
    the person on `/billing/plans`; `/billing` joined the allowed `returnTo` paths. The chooser keeps the choice from its first
    render because using up the cookie draws the page again without it.
  - Quota failures: a 402 offers "Change plan"; a 429 with `quota_exceeded` (or a metric) only says when the count starts
    again; a plain 429 stays a rate limit (`quota.ts`).
  - Every action that changes a subscription sends an `Idempotency-Key` (`crypto.randomUUID()` per attempt, reused on retry).
    The API client got an `idempotencyKey` option for it.
  - Errors show web texts keyed by the code (`errors.reason.*`), never the `info` of the backend.
  - Platform: the menu entry asks `subscription.get_all` or `subscription.update`; give, change, extend, cancel at the end and
    end now (typing the name) each ask again. The day to extend to must come after today in UTC (`periodEndIssue`).
  - A session whose company was suspended or closed lands on `/sign-in?support=suspended|closed` with a notice: the refresh
    answers 401 with `data.reason` `organization_suspended|organization_closed` and the proxy redirects (303).
  - The mock backend answers `/me/subscription*`, `/me/usage` (the seats of the company and the limits of the plan, together)
    and `/subscriptions`, and `/__billing` takes `sub` (scenario), `owner`, `trialAvailable` and `usage`. The mock gives
    `organization.billing` to the owner role only.
  - Tests: `e2e/subscription.spec.ts` and `e2e/platform-subscriptions.spec.ts` (and vitest next to each rule).

- **2b.3 (2026-12-07):** paying. Everything that charges money goes through one screen, `/billing/checkout`
  (`kind=buy|change|renew|trial`), and the way back from a hosted page is `/billing/return?payment=<reference>`; the guide
  is `docs/en/checkout.md` (`docs/es/checkout.md`). Also in this phase: the terms at sign-up, the gate of terms, the public
  legal pages and the plan chosen on the server. Contract synced from backend 2.1k.4. Decisions to approve:
  - The amount is never computed by the web: the summary shows the price, the quote or the price now paid; the backend takes
    the amount from the plan. The only success is `status: succeeded` from the backend (`payment-rules.ts`,
    `return-rules.ts`).
  - Methods come from `GET /plans` `payment_providers`: cards first (Stripe, Tilopay), then PayPal, then the rest. Only a
    provider with a `redirect` flow is offered (hosted page: the smallest PCI scope), plus the `fake` provider with test
    cards (`fake_tok_success|decline|timeout|unreachable`) when the backend has it. The other flows were opened in 2c.1
    (below).
  - One `Idempotency-Key` per attempt (`crypto.randomUUID()`); the same key is reused only when no answer came back
    (network, timeout, 5xx); any real answer (paid, refused, failed) ends the attempt and the next one gets a new key. A
    second click while a call is running is ignored.
  - `unknown` and the `409` without a code say "Estamos confirmando tu pago; no vuelvas a pagar" and block nothing else.
  - The return page sends only the five Tilopay keys (`token`, `code`, `brand`, `crd`, `last-digits`) to
    `POST /me/payments/:id/confirm`, polls `GET /me/payments/:id` with growing waits (1 s x 1.6, up to 8 s) for
    `TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS` (new variable, default 60, 3 to 600) and then says it keeps confirming.
    `PAYMENTS.RETURN_URL` = `<origin>/billing/return`; `PAYMENTS.CANCEL_URL` = `<origin>/billing/plans?canceled=1`.
  - CONTRACT GAP: there is no lookup of a payment by its reference; the return page uses `GET /me/payments?q=<reference>`
    and takes the exact match. A `GET /me/payments/by_reference/{reference}` would be cleaner.
  - Every `TODO(2b.3)` button is now a link to the checkout (paid price, upgrade with `charge_now > 0`, "Pagar ahora" for a
    manual or late renewal via `POST /me/subscription/renew`, "Elegir cómo pagar" at the end of a no-card trial, the trial
    with a card at the start). The trial is requested with `trial: true`; `409 trial_not_available` says the trial was
    used and refreshes. A canceled or expired subscription now offers a purchase.
  - Terms: `required_consents` of the capabilities gives one checkbox per text, each linked to its page; the web sends the
    versions the backend published. `consents_missing` of `/me/context` puts one gate in front of the app pages (not the
    account area) and posts `POST /privacy/consents/batch`. `/terms` and `/privacy` are configurable (`LEGAL`: a markdown
    file per language in `content/legal`, or an https link); the default is an example template, marked as an example.
  - The plan chosen lives on the server: register sends `plan_intent`, a social sign-up with the cookie does
    `PUT /me/plan_intent`, sign-in on any device lands on `/billing/plans` with it (after "create your company" in multi
    mode) and it is forgotten (`DELETE`) when the person subscribes or starts the trial. The cookie is a fallback.
  - Template configurability (principle XIII): without billing or payments there is no checkout (404) and no links; `single`
    and `multi`, trial `end` and `start`, automatic and manual renewal, no `required_consents` and no fake provider all work.
  - The mock backend gained payments (`e2e/mock-backend/payments.ts`: mandatory `Idempotency-Key`, 422 on a reused key with
    another request, `pending` to `succeeded` after N queries, `confirm`, the 409) and consents and plan intents
    (`intents.ts`, `/__intents`); `/__billing` takes `providers`, `pollsToSucceed`, `redirectOutcome`, `forced`, `blocked`.
  - Tests: `e2e/checkout.spec.ts`, `e2e/consents.spec.ts` and vitest next to each rule.

- **2c.1 (2026-12-07):** everything the customer pays. Guide: `docs/en/checkout.md` (`docs/es/checkout.md`). Contract synced
  from backend e321053. Decisions to approve:
  - The flows (`authenticate`, `embedded`, `manual`) are chosen in one table, `provider-adapters.ts`, the only file with
    provider names. PayPal and Tilopay stay `redirect`; Stripe uses `embedded` (Payment Element) only with the public key
    and not for a trial with the card; a card-token `direct` flow is not offered (the Payment Element covers it).
  - An SDK opens only with a `client_secret` AND a public key (from the answer or `public_config` of `GET /plans`); without
    both the `url` of the answer is followed, else "could not be opened". The result is always the return page asking the
    backend. The CSP of `/billing/checkout` and `/billing/return` opens the domains of the providers the backend offers
    (`GET /plans`, 30 s in the proxy); the test provider's frame is the API origin, and its pages need
    `COMPANY.BACKEND_HOST`.
  - Transfer: instructions, copy buttons, receipt upload through a web route (origin, session, permission and size checked)
    with progress, "in review" with `PAYMENTS.MANUAL_REVIEW_HOURS`, cancel while it waits. The backend default method is
    used (`manual_method` is not sent).
  - Coupons: the quote is the backend's (buy and renew; on a renewal only the discount is shown); `PAYMENTS.COUPONS` turns
    them off. My payments (search, state filter, detail), receipts (newest 100, PDF streamed by the web) and billing
    details (owner or admin edits) are tabs that exist only with a way to pay and `organization.billing`.
  - The subscription shows `next_charge`; a scheduled downgrade whose next period is paid cannot be undone
    (`409 next_period_paid`). Review fixes of 2b.4: roles nav needs `role.manage`, an unlisted role code is monospace,
    the duplicate Back on mobile is gone.
  - Tests: `e2e/payments.spec.ts` (mock), `e2e/real/billing-money.spec.ts` (real), vitest next to each rule. The mock
    backend gained coupons, receipts, billing details, 3DS, embedded and manual flows.

- **2c.2 (2026-12-08):** the payments of the platform and the sandbox guide; with it, **phase 2c is closed** (the owner tries the
  real providers with the guide). Guides: `docs/en/platform-payments.md`, `docs/en/payments-sandbox.md` (and `docs/es`).
  Contract synced from backend 2972c4d. Decisions to approve:
  - `/platform/payments` (list with filters in the address, search by `PAY-...`, columns menu; detail with receipts viewed
    through a route of the web, receipt and PDF, refunds, webhooks), approve and reject of a manual payment (reject asks for a
    reason the customer reads and can pay again), refunds (total or partial, the maximum comes from the backend, the amount is
    typed back, a refund the provider leaves open stays visible with **Resolve**) and `/platform/coupons` (CRUD; a used coupon
    is archived, never deleted, and what moves money is frozen). Permissions `payment.get_all` / `payment.update` and
    `coupon.get_all` / `coupon.update`, checked again in every Server Action. Each money action carries its own
    `Idempotency-Key`.
  - The customer sees the rejection reason in My payments with **Pay again**, and a refund in the payment and the receipt.
  - Configurable (XIII): no billing or payments, 404 and no links; no manual provider, no approve or reject; `PAYMENTS.COUPONS`
    off, no coupons screen; `single` and `multi` (the column of the company is the account).
  - Tests: `e2e/platform-payments.spec.ts` (mock), `e2e/real/platform-payments.spec.ts` (real), vitest next to each rule.
    The mock backend answers like the real one (`e2e/mock-backend/payments-admin.ts`, controls in `/__billing`).
  - Closing of 2c: everything that pays (2c.1) and everything the platform does with the payments (2c.2) is done. What cannot
    be proved without accounts (Stripe public key and Payment Element, PayPal, Tilopay, the manual provider with real data, the
    frame of the test provider with the real `COMPANY.BACKEND_HOST`) is the owner's checklist in `payments-sandbox.md`.

- **2d (2026-12-08):** credits, notices, the sheet of the 402 and the business panel; with it, **SaaS phase 2 is closed** (web).
  Guides: `docs/en/credits.md`, `docs/en/notices.md`, `docs/en/business-metrics.md` (and `docs/es`). Contract synced from
  backend 694e608 (2.1.0). Decisions to approve:
  - The wallet lives at `/credits` in the app area (module `credits`; a multi-company user needs to have entered a company).
    The balance chip is in the top bar and the phone bar, and is hidden without the module or the wallet. A pack is bought through
    the same checkout (`/billing/checkout?kind=pack&price=<pack id>`) and counts only when the payment is `succeeded`; buying
    needs the billing module too, because it uses the billing checkout and its providers.
  - Platform: `/platform/credit-packs`, `/platform/credit-rates` (the screen says that the rates are used in phase 3) and the
    **Adjust credits** section in the detail of a company (or of a user in `single`): a signed amount, a mandatory reason, one
    `Idempotency-Key` per attempt, the balance the backend answers. The pack screens were written by hand: `/credit_pack/*` and
    `/ai_credit_rate/*` have no typed schema in the contract, so `tf generate` refuses them (backend gap, below).
  - Notices: one banner at a time by priority (failed payment, pay due, ending, trial ending, low credits, decided transfer);
    only the failed payment cannot be dismissed; a dismissal lasts the session. They are read once per load, not by polling. A
    decided manual payment is news for 14 days. The last pack is the newest `purchase` row of the history. The banner is not
    shown on `/billing/*` (those pages say it in full).
  - The sheet of the 402: one place (the client of the API leaves a short cookie `tenshi_need` from a Server Action, the browser
    opens the sheet). `402` with `insufficient_credits` offers **Buy credits**, any other `402` offers **Change plan**, a `429`
    `quota_exceeded` only says when the count starts again. A page that is only being drawn cannot write the cookie, so it keeps
    its own error. The module moved to `src/lib/need` so the features can use it without importing `lib/tenshi`.
  - Business panel `/platform/metrics` (permission `subscription.metrics_read`): money by currency, never summed; the grace-days
    switch (`mrr_past_due`, on by default); new paying customers = `new_subscriptions` + `trials_converted`; every churn reason
    with an English and Spanish text; info icon with the definition of the backend on every card; range 30 days, 90 days, 12
    months or custom (366 days at most); CSV made on the web server. **Charts are hand-written SVG and CSS with a data table,
    no charting library** (three simple bar charts; a library would add weight and its accessibility would still be ours).
  - The cancel form reads `billing.cancel_reasons` from `GET /app/capabilities` and the mock does the same.
  - Configurable (XIII): no credits means no wallet, chip, packs, rates, adjust or credit notices; no billing means no
    subscription notices, no plan-change sheet and no panel; `single` and `multi`; both values of `trial_payment_method`.
  - Backend gaps found and closed: (1) `/credit_pack/*` and `/ai_credit_rate/*` were not typed in `openapi.json` (typed in
    2.1m); (2) the `402` of an AI call without credits and the quota `402`/`429` had no stable `data.reason` (2.1m.2: every 402
    and every quota or rate-limit 429 carries one, the quota ones with `metric`, `limit` and `resets_at`; the web reads only
    the reason, never the text). Still true: no built-in route spends a quota or credits (the app's own routes do, from phase
    3), so the only real `402` that test data provokes is `feature_not_in_plan` (branding of a company).
  - Tests: vitest next to each rule (the ring, the history chips, notice priority, the 80 and 100 thresholds, the 402 from the
    client, the adjust key per attempt, the metrics format and the CSV); `e2e/credits.spec.ts`, `e2e/notices.spec.ts` and
    `e2e/platform-metrics.spec.ts` (mock); `e2e/real/credits.spec.ts` and `e2e/real/metrics.spec.ts` (real). The mock backend
    answers like the real one (`e2e/mock-backend/credits.ts` and `metrics.ts`, controls `/__credits` and `/__metrics`).
  - Closing of phase 2: the customer sees and pays everything (2b, 2c, 2d) and the platform manages plans, subscriptions,
    payments, coupons, credits and the business numbers. Phase 3 (AI calls that spend the credits) starts from the rates and
    the sheet that are already here.

- **2g.3 (2026-12-09):** complimentary plans, the price of each action, the billing notices and the versions of a notification by
  language. The notes are in spec 110, "Notes of phase 2g.3". It changes two lines above: credits are already spent today by the
  actions of the app (`spendCredits` of the backend), not only from phase 3, and the sheet of their `402` says the price and the
  balance.
