# Connect your AI: `/account/connect-ai`

**MCP (Model Context Protocol)** is the common language AI assistants such as Claude, ChatGPT and Cursor use to work with
other apps: with it, a person's own assistant can read and do things in your SaaS for them.

«What is still pending this week?» asked in Claude, answered from your app. «Create a task for tomorrow» typed in Cursor,
done in your app. Each person makes a **key** for their assistant, copies it once, pastes it, and can revoke it at any time.

The screens exist only where the module **mcp** of the backend is on (it is off by default). The backend side, with every
route and rule: `docs/en/modules/mcp.md` of the backend.

> **Is this how the others do it?** Yes. GitHub, Notion and Linear give each person "personal access tokens" for their
> tools, and Slack lets the admin of a workspace block outside apps. The difference here: the key of a person never does
> more than that person may, and only in the company where it was made.

## Who is who

| Role                                               | Where                                               | What they do                                                                                        |
| -------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Any person** (member, admin, owner, or a client) | Account → **Connect your AI**                       | Makes a key, copies it once, pastes it into their assistant, sees where it was used, revokes it     |
| **Owner or admin of a company** (B2B SaaS)         | Company → **Connect your AI** (in its Integrations) | Decides whether the people of that company may connect their own AI at all                          |
| **Super admin** (who runs the SaaS)                | Platform → Integrations → **AI tools**              | The opposite direction: which outside tools the agents of the app may use ([AI tools](ai-tools.md)) |

This is "the customer of your customer": you sell the SaaS to a company, the company lets its people use it, and each
person brings their own assistant. Nobody gets more than their role.

### Who decides, from the top

1. **Whoever installs the SaaS** turns the module on: `MODULES.mcp: true` in `tenshi-config.json`. Off, nothing here shows.
2. **The super admin** sets the limits for everybody: how many days a key may live (`MCP.SERVER.TOKEN_DAYS`, 90) and how
   many keys a person may have (`MCP.SERVER.MAX_TOKENS_PER_USER`, 10). It also says which roles have `mcp.connect`.
3. **The owner or an admin of a company** turns it on or off for the whole company (`mcp.organization`).
4. **Each person** makes and revokes their own keys.

**B2B or B2C?** In a SaaS with companies (B2B, for example a CRM sold to agencies), a key belongs to the company the person
is working in when they make it, and the company has its switch. In a SaaS without companies (B2C, for example a personal
budget app), keys belong only to the person and there is no switch.

## A small example

A salesperson of a company wants Claude to tell them which clients they called this week.

1. Account → **Connect your AI** → **Connect an AI**.
2. **Name**: «Claude on my laptop». **Stops working on**: it comes with a month from today; a shorter date is safer.
3. **Make the key**. The window shows **Your key** with **Copy**, and under it a tab for each assistant.
4. In the tab **Claude Desktop**, **Copy the block**, and follow the three steps of the tab.
5. **I copied it, done**. The list shows the key as **Working**, «Ends on …» and «Not used yet».
6. In Claude: «Which clients did I call this week?». Claude asks the app, and the list now says «Last used 1 minute ago in
   Claude».

## The screen

With no keys, the page says what it is for, with an example, and one button: **Connect an AI**.

| Field                | (i) says                                                                     |
| -------------------- | ---------------------------------------------------------------------------- |
| **Name**             | Only for you, to know where this key is used. Example: «Claude on my laptop» |
| **Stops working on** | After this day the key stops by itself. At most 90 days from today           |

- **The key is shown once.** The window can only be closed with **I copied it, done**, so a click outside does not lose it.
  The app keeps only a fingerprint of it: nobody can show it again, not even the super admin. Lost it? Revoke it and make
  another one.
- **The list** shows for each key: its name, **Working**, **Ended** or **Revoked**, the day it ends, and where it was last
  used (the assistant that connected: Claude, Cursor, ChatGPT…). The key itself never appears again.
- **«3 of 10 keys in use»** counts the keys that work, in every company of the person. At the limit, the button is off and
  the page says to revoke one first.
- **Technical details**, folded at the end: the address of the app for assistants, with **Copy**.

## Step by step for each assistant

The window gives each block with the key and the address already inside: copy, paste, save.

| Assistant          | Steps                                                                                                                                                                                                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Claude Desktop** | Settings → Developer → **Edit Config**. Paste the block (if the file already has `mcpServers`, add only the part inside). Save and open Claude again. It starts a small helper (`mcp-remote`), so the computer needs Node.js installed |
| **Cursor**         | Settings → MCP → **Add new global MCP server**. Paste the block in the file that opens and save. A green dot means connected                                                                                                           |
| **ChatGPT**        | The ChatGPT app connects only to apps that offer a sign-in with OAuth, which is not offered yet: the tab says so and suggests Claude Desktop or Cursor. A developer who uses the OpenAI API gets a block for its MCP tool              |

The block of Claude Desktop looks like this (`acme` is the short name of the app, taken from its address):

```json
{
  "mcpServers": {
    "acme": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://api.acme.com/mcp",
        "--header",
        "Authorization:${AUTH_HEADER}"
      ],
      "env": { "AUTH_HEADER": "Bearer tmcp_…" }
    }
  }
}
```

## What the AI may and may not do

- **It may** do what the person may do, through the tools the modules of the app offer (ask the AI of the app, read the
  conversations of that person, search the documents they can see, run a report…). Each call is checked again, as if the
  person did it in the screen.
- **It may not** do more than the person: a member's assistant never sees the audit trail or the billing, because the
  member does not. It never sees the password. It never works in another company: a key made in company A reads and
  changes nothing of company B (the backend has a test for it).
- **Everything is recorded** in the audit trail: which tool, when, and with which key (never the values sent).

## How a key stops

| What happens                                          | When it stops | Comes back?                         |
| ----------------------------------------------------- | ------------- | ----------------------------------- |
| The person presses **Revoke** (it asks first)         | At once       | No: make another                    |
| Its end date passes                                   | That moment   | No: make another                    |
| The company turns **Connect your AI** off             | At once       | Yes, when it is turned on again     |
| The person leaves the company, or loses `mcp.connect` | At once       | Only if they are given access again |
| The person signs out on every device                  | At once       | No: make another                    |

## The switch of a company

Company → **Connect your AI** (only the owner and the admins see it, in the Integrations of the company):

- **Let people connect their own AI** (on by default). The (i) says: «Off: nobody of the company can make new keys, and the
  keys already made stop at once. On again, they work again.»
- Turning it off asks first: «Stop every AI of the company?». Turning it on does not ask.
- With it off, each person sees on their page «_The company_ turned this off: your keys there do not work now», and the button
  to make a key is gone. Their assistant gets the same sentence.

## For developers

- **The address** the blocks use comes from `MCP.SERVER.PUBLIC_URL` of the backend (for example
  `https://api.example.com/mcp`). Empty, the web uses its own `TENSHI_API_URL` + `/mcp`, which is right in development but
  may be an internal address in production: set it there.
- **Routes:** `GET /mcp/connect`, `GET/POST /mcp/tokens` (`expires_at`), `DELETE /mcp/tokens/:id`, `GET/PUT /mcp/organization`.
- **Code:** `src/features/mcp` (rules in `rules.ts`, the calls in `dal/mcp.ts`). The account and company pages are tabs
  (`parent: "account.home"` and `"org.home"`).
- **Tests:** `src/features/mcp/rules.test.ts`; `e2e/mcp.spec.ts` with the mock control `POST /__mcp { "on": true }`
  (`used` and `client` say a key was used).
