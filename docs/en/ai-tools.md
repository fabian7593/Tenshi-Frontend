# AI tools: `/platform/ai-tools`

The opposite direction of [Connect your AI](connect-your-ai.md): here the **agents of your app** use the tools of **other
systems**, through their MCP servers. For example, the server of the documents of the company: the agents may search them,
and must ask a person before they write a page.

Only the **super admin** sees it (permission `mcp.manage`), in Platform → Integrations, and only with the module **mcp** on.
The servers are of the whole platform, not of one company. The backend side: `docs/en/modules/mcp.md` of the backend
(part B).

> **Is this how the others do it?** Yes. The admins of ChatGPT Enterprise, Claude for Work and Microsoft Copilot choose
> which connectors the assistants of the organization may use. The difference here: the choice is per tool, and a tool that
> changes something outside can ask a person before each call.

## A small example

The super admin wants the agents to search the documents of the company.

1. **AI tools** → **Add a server**.
2. **Name**: «Our docs» (it is saved as `our_docs`). **Address**: the one the documentation of that system gives, for
   example `https://docs.example.com/mcp`. **What it is for**: «The documents of the company».
3. **How it asks for its key** → **A key in Authorization (Bearer)**, and the **Key** the system gave.
4. **Add and check its tools**. The app asks the server what it offers, and the choice opens.
5. **search** on, with **Ask a person first** off (it only reads). **create_page** on, with **Ask a person first** on (it
   changes something outside). **Save**.
6. The card says «2 tools reach the agents of 2 offered». An agent that searches does it alone; one that writes a page
   stops and waits for a person.

## The screen

With no servers, the page says what it is for, with an example, and one button: **Add a server**. Each server is a card with
its name, **On** or **Off**, what it is for, how many tools reach the agents, and when it was last checked.

| Field                       | (i) says                                                                                                 |
| --------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Name**                    | A short name. The agents see its tools with it in front (`our_docs__search`), and it cannot change later |
| **Address**                 | The address of the MCP server, from the documentation of the system you connect                          |
| **What it is for**          | A few words on what the server does. The agents read them to know when to use it                         |
| **How it asks for its key** | No key, a key in Authorization (Bearer), or a key in a header of its own (then **Name of the header**)   |
| **Key**                     | It is kept encrypted and never shown again. When changing a server, empty means «keep the one there is»  |

- **Choose tools** lists every tool the server offered. A new one starts with **Ask a person first** on: the safe start.
  A tool whose description tries to give orders to the AI is **Blocked** and cannot be chosen; its reason is under
  **Technical details**. A tool chosen before that the server no longer offers says **No longer offered**.
- **Check again** asks the server its tools again. Only chosen tools that the last check saw reach the agents: if the server
  changes a tool, nothing changes for the agents until a new check.
- **The switch** of each card turns the server off for the agents without losing anything.
- **Remove** asks first: the agents stop using its tools at once and its key is deleted.
- **Technical details**, folded: the address, how the agents see a tool, where the key goes, and how long it waits for an
  answer.
- A server that does not answer is said in words («The server did not answer. Check its address and its key»). It is kept,
  and **Check again** tries later.

## For developers

- **Routes:** `GET/POST /mcp/servers`, `PUT/DELETE /mcp/servers/:id`, `POST /mcp/servers/:id/sync`. A server may be added
  without tools; every answer brings `offered`, the tools of the last check with `allowed` and `refused`.
- **Who may use the tools in a run:** the permission `mcp.use_tools` (admin by default), see the backend doc.
- **Code:** `src/features/mcp` (`components/ai-tools.tsx`, `rules.ts`). **Tests:** `e2e/mcp.spec.ts` with
  `POST /__mcp { "on": true }` (`serverDown: true` makes the checks fail).
