# Company brand and the agency with client spaces

How a company puts its own face on the app (logo, color, name, its own sign-in address) and how an agency runs the
spaces of its clients. Both are **optional** and each is a switch of the backend (`TENANCY`): an app that does not need
them shows none of it, with no empty menu and no dead address.

| Switch (backend)                           | What it turns on                                                       | Menu and screens                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `ORG_BRANDING` = `off`                     | nothing: the app has one face                                          | no **Brand** tab, `/org/brand` is a 404                                 |
| `ORG_BRANDING` = `basic`                   | logo, display name and accent color of each company                    | tab **Brand** (Company area)                                            |
| `ORG_BRANDING` = `white_label`             | the above, plus own sign-in address and hiding "powered by"            | **Brand** with the address, and `/o/{address}/sign-in`                  |
| `CUSTOM_DOMAINS` = `true`                  | with `white_label`, the whole app at a domain of the company           | card **Your own domain** in **Brand**                                   |
| `SUB_ACCOUNTS` = `true`                    | client spaces under an agency                                          | tabs **Clients** and **Team access**, a section in the company switcher |
| `SUB_ACCOUNT_BILLING` = `parent` (default) | the agency pays for its client spaces (plan limit `client_workspaces`) | "Covered by {agency}" in each client billing                            |
| `SUB_ACCOUNT_BILLING` = `each`             | every client space has its own plan and pays for itself                | no "covered"; the limit sheet still opens at the limit of the agency    |

The web does not read these from its own settings: it asks `GET /app/capabilities` and `GET /me/context`, and the backend
wins. A plan also has to **include** the feature (`branding`, `white_label`, `custom_domain`) for a company to get it: the
switch says what the app offers, the plan says what each company gets. Everything below needs `TENANCY.MODE=multi`.

> **Is this standard?** Yes. A logo and accent color per workspace is what Slack, Notion and Linear do; a branded sign-in
> address per customer ("white label") is the standard of B2B tools sold to agencies (HubSpot, Zendesk, Intercom, Mailchimp).
> Client workspaces under an agency account, with the agency's team entering them, is the model of Google Ads and Meta
> Business managers, HubSpot partner portals and Shopify Collaborator accounts.

## The brand: `/org/brand`

Tab **Brand** of the Company area, for whoever holds `organization.update` (the owner by default). Others do not see it.

1. **Logo.** PNG, JPEG or WebP, up to the size the backend says (512 KB today), between 64 and 2048 pixels per side. The
   file goes up through the web (the token never reaches the browser) with the standard resumable upload of the backend
   (tus), and the backend then attaches it to the company. **Remove logo** takes it off.
2. **Display name.** Shown in the bar instead of the company name, and in the title of every tab of the session («Subscription ·»
   and the display name). Empty means the company name.
3. **Accent color.** Buttons, links and the active menu item. Eight colors with a name, a picker for any other one and, folded, a field to
   write the code. Under them, **Is it readable?** says in words what the backend will judge (WCAG 2.x, the usual accessibility rule):
   - the color needs a contrast of **3 to 1** against the background of each theme (light and dark), because it is drawn as
     a button, an icon or a border;
   - the text on it, black or white (the one with more contrast), needs **4.5 to 1**, because it is read.
4. **Preview.** Two small copies of the app, light and dark, repainted while you type: menu with its active item, a button,
   a link, the logo and the "powered by" line. What you see is what the shell will wear.
5. **Sign-in address** and **Hide "powered by"** (only with `white_label`): see below.

The web warns, and the backend decides again on every save. A color that fails comes back as `400 low_contrast` and shows
**on the color field**, with the ratio of each theme.

| What happens                                              | What the person sees                                                                                                        |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| The plan has no brand feature (`402 feature_not_in_plan`) | A block "Your plan does not include your own brand" with **Change plan**. What was saved is kept and returns with the plan. |
| The address is used (`409 slug_taken`)                    | "That address is already used by another company." on the address field.                                                    |
| The address was given up (`409 slug_retired`)             | "...is on hold until {date}." An address you give up waits 90 days before anyone else may take it.                          |
| Uploads are off (`404 uploads_off`)                       | The logo button is not offered and a line says why; name and color still work.                                              |
| Branding is off (`404 branding_off`)                      | No tab at all.                                                                                                              |

### Which brand do I choose? `basic` or `white_label`

|                       | `basic`                                     | `white_label`                                                    |
| --------------------- | ------------------------------------------- | ---------------------------------------------------------------- |
| Logo, name and color  | yes                                         | yes                                                              |
| App name "powered by" | always shown                                | can be hidden                                                    |
| Own sign-in address   | no                                          | `/o/{address}/sign-in`                                           |
| Own domain            | no                                          | yes, if the plan has `custom_domain`                             |
| Fits                  | teams that want the app to feel like theirs | agencies and resellers whose customers must never see your brand |
| Price tip             | middle plan                                 | top plan                                                         |

Start with `basic`. Choose `white_label` when your customers are agencies or resellers who put the app in front of **their
own** customers: that is the case where hiding the brand is worth money.

## The sign-in page of a company: `/o/{address}/sign-in`

With `white_label`, each company gets a sign-in page at its own address. It is the normal sign-in with the logo, name and
color of the company on the left panel and, unless hidden, "Powered by {app}". Details that matter:

- **A wrong address is not an error.** `/o/anything/sign-in` shows the normal sign-in of the app. The backend answers the
  same 404 for a company that does not exist, one that has no white label, and one that closed, so the page cannot be
  used to find out which companies exist.
- **The logo goes through the web** (`/brand/logo/{file}`), never from the backend, so the page keeps its strict
  Content-Security-Policy (`img-src 'self'`).
- The accent color is applied with a style that carries the nonce of the policy; no inline style is allowed. Signing in, signing out
  and switching company load a whole new page, so nothing of the company before stays on the screen
  ([why](security.md#two-tabs-of-the-same-browser)).
- The page only changes how the form looks. Signing in works exactly like the normal page, and the account still decides
  which company it enters.

## Your own domain

With its own domain, a company opens **the whole app** at an address of its own, for example `app.acme.com`: the sign-in, the
app and the links of its invitations, with its logo, its color and its name in the tab of the browser. It is in **Company >
Brand**, under the sign-in address, for whoever can change the brand.

> **Is this standard?** Yes. A subdomain with two DNS records is how Vercel, Shopify and HighLevel do it. If you connected a
> domain to a shop or a landing page once, this is the same.

### Connect it in three steps

1. **Write your domain**, like `app.acme.com`, and press **Continue**.
2. **Create two records.** The page shows them with a copy button. They go in the DNS of your domain, which is where you
   bought it (GoDaddy, Namecheap, Cloudflare...):

   | Type  | Name (example)                | Value                   | What it is for                     |
   | ----- | ----------------------------- | ----------------------- | ---------------------------------- |
   | CNAME | `app.acme.com`                | the address of the app  | It brings the visits to the app    |
   | TXT   | `_tenshi-verify.app.acme.com` | a long code, only yours | It proves that the domain is yours |

   Some providers ask only for the first part of the name (`app` and `_tenshi-verify.app`). On Cloudflare leave the cloud
   grey ("DNS only").

3. **Check.** The page says what it found in each record, in words: ready, not there yet, or it has another value and which
   one. While the page is open it looks again by itself for a few minutes. When the TXT record is there, the card says
   **Your app opens at app.acme.com** and there is nothing else to do: the padlock of the browser comes by itself on the
   first visit, which can take a few seconds.

**How long does it take?** A few minutes most of the time, up to 48 hours with some providers. It does not depend on the
app: the DNS of the world takes that long to learn a new record.

**Do not delete the two records later.** They are checked every day. If the TXT record is missing for three days in a row,
the app stops opening there (somebody else could own the domain by then) and the card says so. Create it again, press
**Check**, and it works again.

### What is possible and what is not

| Question                                                  | Answer                                                                                                                                                                                                                                                         |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Can I use `acme.com`, without anything before it?         | No: the rules of the DNS do not allow a CNAME there. Use `app.acme.com`, and if you want, make `acme.com` redirect to it at your provider.                                                                                                                     |
| Do the emails leave from my domain?                       | No, they leave from the address of the SaaS, with the name of your company. The links of your invitations open your domain. The emails of the account (confirm it, change the password) open the main address, because an account can be in several companies. |
| Can my people sign in with Google, GitHub or LinkedIn?    | Not there: those services send people back only to the main address. At your domain they sign in with email and password, with the same account.                                                                                                               |
| If I signed in at the main address, am I signed in there? | No. A browser keeps the session of each address apart, so you sign in once in each one. Signing out of one does not close the other.                                                                                                                           |
| If I pay from my domain, where do I come back?            | To your domain, with your session open.                                                                                                                                                                                                                        |
| Can somebody create an account there?                     | Only with an invitation. Opening an account by yourself is for the main address.                                                                                                                                                                               |
| Can I change it?                                          | Yes. Before it is checked, **Write another domain**. Once it works, remove it and connect the new one.                                                                                                                                                         |
| What happens when I remove it?                            | It stops opening at once. Your people sign in at `/o/{address}/sign-in` or at the main address. No data is lost.                                                                                                                                               |
| And if my plan stops including it?                        | The domain is kept and stops opening. When the plan includes it again, it opens again.                                                                                                                                                                         |

### What people see at the domain of a company

- **Only that company.** The switcher shows the company (and, for an agency, its client spaces), never the other companies of
  the person, and nobody creates a company there. **My account > Companies** is the same.
- **Only its people.** Somebody of another company who signs in there reads "Your account has no access to {company}. Ask them
  for an invitation. If they already sent you one, open the link in that email.", and no session stays open.
- **The clients of an agency** sign in at the domain of their agency and land in their own space. They see the brand of the
  agency, and nothing else tells them that there is one.
- **Nothing of the SaaS.** The prices, the public site and the platform are not there (they answer "page not found"), and
  neither is the name of the SaaS, except "Powered by" if the company did not hide it. A company that has not uploaded a logo
  shows the first letter of its name on its color (on the color of the app if it has not chosen one), never the mark of the
  SaaS. The **terms and the privacy page** are those of
  the SaaS, so the links of the consents open the ones of the main address.
- **An address that points to the app and belongs to nobody** says "This address is not ready yet" and nothing more, also
  while a domain is waiting for its records.

### Which one do I choose? `/o/{address}` or your own domain

|                    | `/o/{address}/sign-in`                  | Your own domain                                                    |
| ------------------ | --------------------------------------- | ------------------------------------------------------------------ |
| What has the brand | the sign-in page, and the app inside    | everything, also the address, the tab and its icon                 |
| Address            | the one of the SaaS                     | yours                                                              |
| To start           | nothing: it is there with `white_label` | two DNS records                                                    |
| Google and others  | yes                                     | no                                                                 |
| Good for           | your own team                           | agencies and resellers whose customers must never see another name |

Start with `/o/{address}`: it works at once. Connect a domain when **your customers** are the ones who open the app. Both can
be on at the same time: the address `/o/{address}` keeps working.

### For whoever runs the SaaS

Three things turn it on in the backend: `TENANCY.ORG_BRANDING: "white_label"`, `TENANCY.CUSTOM_DOMAINS: true` with
`TENANCY.CUSTOM_DOMAIN_TARGET` (the name your customers point to), and the feature `custom_domain` in the plans that include
it. Then the padlock of the domains, which is two lines of `.env`: [The padlock of your domain](deployment.md#the-padlock-of-your-domain).
With the switch off, the card is not there and nothing is asked to anybody.

## The agency

An **agency** is a company that runs **client spaces** (client workspaces): each client is a company of its own, with its
own people, plan, data and billing, created under the agency. Use it when your customer is not one team but a business
that serves many: a social media agency with a space per brand, an accountant with a space per client.

The backend calls a company an agency (`kind: agency`) once it has its first client. Until then it is a normal company, and
it still sees **Clients** so that it can create the first one; **Team access** appears with that first client. A client space
itself has none of the two tabs.

> **Who do I invite where?** Clients and Team access carry a small line with an (i) that answers it. **Your team**: invite
> them to the agency; they reach the clients by the rules of Team access. **Your client's people**: invite them inside
> their space (enter the client, then go to Members).

### Clients: `/org/clients`

Numbers over all clients (how many, active, suspended, people in all spaces, by plan), then the list with **Enter** on each
row and **New client** for whoever holds `organization.client_manage`. Search and filters (status, handed over) look in
**all** the clients, whatever page you are on.

- **New client** asks only for a name. The space starts **empty**: the rules of the team access decide who of the agency
  gets in.
- The plan limit `client_workspaces` of the agency caps the spaces it still owns, **with `parent` and with `each`** (a
  plan without that limit allows none; a space that pays for itself is still one more space of the agency). At the limit
  the "Change plan" sheet opens by itself (`402 client_workspaces_limit`). Without the billing module the cap is
  `TENANCY.MAX_CLIENT_WORKSPACES` of the backend (`0` = none). A space handed over to its client no longer counts.

### Pausing and resuming a client

A client that stops working with you for a while does not have to be closed: **pause** it. The row menu of the list and
the page of the client offer **Pause** (and **Resume** once it is paused) to whoever holds `organization.client_manage`.

- **Pause** asks first, in one short sentence with the name of the client. For a bakery: «Pause the bakery? Nobody will be
  able to enter until you resume it. Nothing is deleted.» The people inside are signed out on their next page, with a notice that says why. A paused space
  shows **Paused** with an (i), does not count against `client_workspaces`, and the numbers at the top add **Paused**
  (**Active** counts only the spaces that work, never a paused one).
- **Resume** needs room in the plan. With room it works at once («The bakery works again.»). Without room
  (`402 client_workspaces_limit`) the plan sheet of the app opens with **Change plan**, the same sheet as when a new
  client does not fit. Pausing another client first also makes room.
- The backend also pauses spaces by itself when the agency moves to a plan with fewer client spaces (the newest first;
  see [Back to Free](subscriptions.md#back-to-free)). Those say so in their (i) and come back by themselves on a bigger
  plan.
- A paused space can still be **handed over** (the hand-over resumes it for its new owner) or **closed**: its page shows
  **Close this space**, with the name typed to confirm. Nobody can enter a paused space, so the agency closes it from
  outside; nothing is deleted.

Which one do I choose? Pause, hand over or close: **pause** when the client may come back (nothing changes for them and
they stop counting), **hand over** when the client wants to keep the space without you, **close** when the work is over
for good. Pausing instead of deleting is the industry standard for seats and projects that are not used (Slack deactivates
members, Vercel pauses projects, Atlassian suspends access); the data waits.

### The kind of a company: «Agency» and «Client of {agency}»

The company switcher (and its sheet on a phone) and **My account > Companies** put a small mark next to each name:
**Agency** for a company that runs client spaces, **Client of {agency}** for a client space. A normal company has no mark.
The name of the agency shows only when the backend sends it; without it the mark just says **Client** (the web never
guesses an agency). A paused client space is grey there, says **Paused** with the reason, and cannot be entered; someone
who tries from an old page lands on **My account > Companies** with a notice.

### Team access: `/org/team-access`

One row per role of the agency: **which role it gets inside the client spaces**, and **where**.

- **All clients**: everybody with that agency role enters every client.
- **Assigned clients only**: only the people you assign to a client enter it (**Clients > a client > Assigned people**).
- **No access**: the role does not enter any client (the default).

You can only give roles **below your own** (`403 forbidden_level` otherwise), and a change **closes the open sessions** of
those people in the client spaces at once, which the page says before you save. The agency owner needs a rule for the
owner role to enter the spaces too.

The roles offered in the "role in the spaces" select are the roles of the agency itself (the same ladder of levels).

#### Which scope do I choose? `all` or `assigned`

| Scope      | Use it for                                                      | Cost                                                        |
| ---------- | --------------------------------------------------------------- | ----------------------------------------------------------- |
| `all`      | owners and managers who must see every client                   | a new client is open to them at once                        |
| `assigned` | account managers and editors who work on their own clients only | you assign each person to each client (and can remove them) |

Rule of thumb: **managers `all`, the rest `assigned`**. It is the standard "least privilege" choice: nobody sees a client
they do not work for. Removing an assignment ends that person's sessions in that client at once.

### Entering a client and coming back

The company switcher has a section **Clients of {agency}** with the spaces you may enter. Entering swaps the session to the
client space (the same mechanism as switching company); it shows while you are inside the agency or one of its clients, and the space you are in is marked there (✓), never repeated under your companies. Inside, a strip says **You are in {client}, of {agency}** with
**Back to the agency**. If you were un-assigned in the meantime, the answer is "You are not assigned to this client."

The strip is the **only** place a client space names the agency, and it shows only to the agency's own people.
**The people of the client never see the agency**: for them the space is a normal company, with the normal menu.

### Billing inside a client: "Covered by {agency}"

With `parent` billing a client space has no subscription of its own. Its billing page shows **Covered by {agency}** with
no buy, change or cancel buttons (an attempt answers `409 covered_by_agency`). The people of the client, who must not know
about an agency, read "Covered by the account that manages this space" instead. In the **agency's** own usage page the
bar **client spaces** shows how many of the limit are used.

With `each` billing a client pays for itself like any company, and nothing says "covered".

### Handing a client over: **Transfer**

When the work ends or the client wants its space, the agency **hands it over**. The order is deliberate:

1. **Invite first.** Enter the client space and invite the person from **Invitations**. Wait until they accept.
2. In the agency, open the client and **choose the person** in the list: it only has the people of the client who already
   entered the space (`GET /organization/clients/{id}/possible_owners`). With nobody yet, the card says so and takes you to
   invite them.
3. **Type the name of the space** to confirm. Only the owner of the agency can do it.

The person becomes the **owner** of the space. The agency loses access at once and its people's sessions end. The client
space leaves the count of `client_workspaces` and, with a white-label agency, stops inheriting its brand. The cards the
agency saved in the space are taken out and never charged again: the window says so before you confirm. When the space had
its own plan, it goes on until the day it is already paid for, and from then on its new owner pays it (they get a notice).

> **Why "invite first, then choose"?** The space must have a real owner before it leaves the agency, or it would
> be left with nobody. The backend refuses anyone who is not a member (it never invents an owner). The typed name is the
> usual guard for something that cannot be undone from the agency.

### The client decides about the agency

After a hand-over, the new owner sees a card **Your agency** in **Company > Settings**, with two choices:

- **Keep as a collaborator**: the agency stays with a role the client picks. It is never the owner.
- **Remove the agency**: the agency and its people lose access for good (typed name to confirm).

Until the client decides, the agency has no access.

#### Which hand-over do I choose? Transfer or keep

| You do this                             | Result                                                                             | Choose it when                                     |
| --------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------- |
| Keep the space (no transfer)            | The agency owns it, pays for it (`parent`) and its team works in it                | You deliver a service and keep running the account |
| Transfer, the client keeps the agency   | The client owns and pays; the agency is a collaborator with a role the client sets | You sell the account but still help                |
| Transfer, the client removes the agency | The client owns it and the agency is out                                           | The relationship ends                              |

## End-to-end example: a social media agency with two clients

A social media agency uses your SaaS. The app runs with `TENANCY.SUB_ACCOUNTS=true`, `ORG_BRANDING=white_label`,
`SUB_ACCOUNT_BILLING=parent`, and the plan **Agency** (features `branding`, `white_label`; limit `client_workspaces: 5`).
Its clients are a bakery and a cafe.

1. **Brand.** The owner of the agency opens **Brand**, uploads the logo, picks `#2563eb`, checks both previews, sets the
   address `my-agency` and hides "powered by". Her team now signs in at `/o/my-agency/sign-in`.
2. **First client.** In **Clients**, **New client**: the bakery. Then the cafe. The sheet "Change plan" would open at the
   sixth.
3. **Team access.** The owner sets: role **Manager** gets **Manager** in the spaces, **All clients**; role **Member** gets
   **Editor**, **Assigned clients only**; her own **Owner** role gets **Manager**, **All clients** so she can enter too.
4. **Assignments.** In the bakery, she assigns a member. The member enters only the bakery; the cafe never shows in their
   switcher.
5. **Work.** The member chooses the bakery in **Clients of** the agency. The strip reads "You are in the bakery, of the
   agency". Billing says "Covered by the agency": nothing to pay. The member presses **Back to the agency** when done.
6. **Hand-over.** A year later the bakery wants its own space. The owner of the agency enters it, invites the baker from
   **Invitations**, and he accepts. In **Clients >** the bakery she writes the baker's email and types the name of the
   bakery.
7. **The client decides.** The baker opens **Company > Settings** and sees that the agency handed this space over to him.
   He keeps the agency as a **Support** collaborator. The agency's count of client spaces drops to one; the bakery now
   chooses its own plan.

Throughout, the baker and his staff never see the name of the agency anywhere except in that card (their own settings,
where they decide), and the member never sees the cafe.

## Limits of the first version

- The list of clients filters the page you see, not all pages (the backend has no search on `/organization/clients` yet).
  The state filter has **Paused** as its own choice, so **Active** means active and not paused.
- The roles offered for a rule are those of the agency itself; a role that exists only in the client spaces cannot be
  mapped from here.
- The logo goes through the web in one request (up to a few hundred KB), not as a resumable upload from the browser.
