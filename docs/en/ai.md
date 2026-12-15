# AI: chat, levels, plans and monthly caps

How much AI a company may use, what each plan brings of it, and who in the company spends it. This page grows with
phase 3 (the usage comes next). Everything here is **optional**: an app without
the module `ai` shows none of it, with no empty menu and no dead address.

| Switch (backend)                     | What it turns on                                                       | Menu and screens                                               |
| ------------------------------------ | ---------------------------------------------------------------------- | -------------------------------------------------------------- |
| module `ai` off                      | nothing of the AI                                                      | no **AI** tab, `/org/ai` is a 404, no AI section in plans      |
| module `ai` on, `credits` off        | the AI without credits (free models, no caps)                          | the AI section of the plan editor without credits or the check |
| modules `ai` and `credits` on        | credits per plan, monthly caps, the check "Can this plan lose money?"  | tab **AI** (Company area) and the full AI section of a plan    |
| `CREDITS.CAPS.ENABLED` = `false`     | no monthly caps: a company spends its credits freely                   | the **AI** tab says the caps are off                           |
| `AI.PLAN_FEATURES` (list)            | the pieces of the AI sold by plan (`agents`, `complete`, `share`, ...) | one switch per piece in the plan editor                        |
| `AI.FREE_PLAN_PAID_MODELS` = `packs` | a free plan may use the paid models only with bought credits           | —                                                              |
| `AI.FREE_PLAN_PAID_MODELS` = `never` | a free plan uses only the models that cost nothing                     | —                                                              |
| `AI.MARGIN.PLAN_MAX_PERCENT` (35)    | the most of the price of a plan its AI may cost in the worst case      | the limit of the check in the plan editor                      |
| `AI.FEATURES.CHAT` = `false`         | no chat                                                                | no **Chat** in the menu, `/ai/chat` is a 404                   |
| `AI.FEATURES.FEEDBACK` = `false`     | no votes on the answers                                                | no **Useful / Not useful** in the chat                         |
| module `rag` on                      | the files of a company the AI reads (its sources)                      | menu **Sources**, with the files                               |
| `AI.FEATURES.INSTRUCTIONS` = `false` | no instructions for the AI                                             | **Sources** without the instructions                           |
| `AI.FEATURES.ATTACHMENTS` = `false`  | no files attached to a conversation                                    | no **Attach a file** in the chat                               |
| `AI.RULES.CHECK.ENABLED` = `false`   | the rules check only words and competitors, not the topic              | the card **Rules of the AI** says so                           |

The web does not read these from its own settings: it asks `GET /ai/features`, `GET /ai/tiers` and `GET /me/context`, and
the backend wins. The tab **AI** needs companies (`TENANCY.MODE=multi`).

> **Is this standard?** Yes. Credits included per plan with rollover and paid overage is how OpenAI, Anthropic, GitHub
> Copilot and Cursor sell AI to teams; a cap per workspace and per member is in ChatGPT Enterprise, Notion AI and Slack AI;
> a standard and an advanced model by plan is the usual split.

## The chat: `/ai/chat`

Menu **Chat** (Workspace area), for whoever may use the AI (`ai.create`). With companies it is the chat of the company
entered: the conversations are yours, inside that company.

| Piece               | What it does                                                                                                                                                                                                                                                                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conversations       | **New conversation**, the ones of **Today** and **Earlier**. Each one is renamed or deleted for good from its menu (⋯). On a phone they open from **Conversations**.                                                                                                                                                                                        |
| Live answer         | The answer is written as it comes, at an even pace (a few words at a time, never far behind what came), and the page follows its end; scrolling up to read stops that, and **Go to the end** (↓) comes back. **Stop** ends it: what was written stays, marked **Stopped**, and only that is charged.                                                        |
| Cost of each answer | Under each answer, the credits it took ("4 credits") and **Why it cost this** (i): the tokens the model read (the question, the earlier part of the conversation and the instructions) and wrote, with a link to **How the AI charges** on `/credits`. Under the box, the credits left; the chip of the top bar reads them again when an answer is charged. |
| Another answer      | Only on the last answer: the same question again, and the new answer takes the place of the old one. Both are charged; the old one is no longer shown.                                                                                                                                                                                                      |
| Copy                | Copies the answer as it was written (Markdown).                                                                                                                                                                                                                                                                                                             |
| Useful / Not useful | **Not useful** asks why (the reasons of `AI.FEEDBACK.REASONS`) and an optional comment. Pressing the vote again takes it back.                                                                                                                                                                                                                              |
| Citations           | When the answer used the sources or an attached file: small numbers (`[1]`) in the text and, under it, the list of sources. Each one opens the passage the AI read (see below).                                                                                                                                                                             |
| Context             | A ring next to the level says how full the conversation is for the model (see below).                                                                                                                                                                                                                                                                       |
| Level of AI         | **Standard AI**, or a choice with **Advanced AI** when the plan has it.                                                                                                                                                                                                                                                                                     |

How it works: the browser asks the web (`POST /ai/chat/stream`); the web asks the backend with the token of the session
and passes the answer on as it comes (Server-Sent Events), so the token never reaches the browser. A new conversation
takes its address (`/ai/chat/<id>`) with the first words of the answer, so a reload keeps it. A conversation shared with
you is read only (it comes with sharing, step 5).

The even pace is `revealStep` in `chat-rules.ts` (at least 2 characters a frame, all that came within about a third of a
second, cut at the end of a word); with "reduce motion" in the system the text shows as it comes. Following the end is
`useStickToBottom`: the page scrolls, not a box inside it, so the end of the page is where the box of the question sits
under the last answer. The tokens of each answer come from the backend (`usage` of each message, backend 3.1.16).

### The sources and files in the chat

With the module `rag`, over the box of the question:

| Piece                   | What it does                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Uses: …**             | What the question uses: **Our files** (the sources of the company, cited), **General knowledge** (what the model knows) and **Web** (a search of the web, cited with its link). It opens three switches; see [What the AI uses](#what-the-ai-uses).                                                                                                                                                                            |
| A citation opened       | A number (`[1]`) or a source of the list opens a window with the file and the passage the AI read there, so the answer can be checked. A file of the agency or an attached one says so; a file of the sources links to **Sources**.                                                                                                                                                                                            |
| Nothing in the sources  | With **Only the files**, when the sources have nothing about the question the model is not called: nothing is charged nor stored. The chat says so and offers **Answer with what it knows** (the same question with the general knowledge; not when the company keeps it off) and **Add a file** (`/ai/sources`).                                                                                                              |
| **Attach a file**       | A PDF, Word, TXT or Markdown file for this conversation only (it does not fill the sources nor count in the plan). The first file of a new chat starts the conversation, named after it. It shows **Waiting**, then **Reading**, then it is ready; the attached files are always read, whatever the chat uses. If preparing it costs credits, the chat asks first. A conversation keeps at most `AI.CHAT.MAX_ATTACHMENTS` (5). |
| **Save in the sources** | On a ready attachment, for who may fill the sources (`rag.manage` in a company, with `rag.create`): it leaves the conversation and the whole company reads it, inside the limits of the plan.                                                                                                                                                                                                                                  |
| Remove (×)              | Removes an attached file for good (the conversation keeps its answers).                                                                                                                                                                                                                                                                                                                                                        |

A PDF or Word file goes up through the web (`POST /ai/chat/attachments`, the same checks as **Sources**: the token never
reaches the browser) and its text is read by the queue before it is attached.

**Which one do I choose? (where a file goes)**

| The file                                         | Put it                  | Example                                |
| ------------------------------------------------ | ----------------------- | -------------------------------------- |
| Matters to the whole team for months             | **Sources**             | the price list, the returns policy     |
| Matters for one conversation                     | **Attach a file**       | a supplier's contract you review today |
| Was attached and turned out useful for everybody | **Save in the sources** | the contract, now that it was signed   |

> **Is this standard?** Yes. Citations that open the passage are how Perplexity, NotebookLM and Copilot show where an
> answer came from; files attached to one chat are the paperclip of ChatGPT, Claude and Gemini.

### What the AI uses

**Uses: Files first** over the box opens three switches. Each kind is one of three things, decided by the company in
[`/org/ai`](#the-ai-of-a-company-orgai): off, on, or the choice of each person (with what it starts with). A kind the
company decides shows a lock and **Set by your company**; a kind the platform or the plan does not have (the web without
a search set up) is not offered. The last kind on cannot be turned off. The choice is kept on this device.

**Which one do I pick?**

| Uses                      | Our files | General | The answer                                                                  | For                         |
| ------------------------- | --------- | ------- | --------------------------------------------------------------------------- | --------------------------- |
| **Files first** (default) | on        | on      | from the files that fit, cited; the rest from the model, which says so      | the daily work of a team    |
| **Only the files**        | on        | off     | only the files; nothing found → the model is not called and nothing is paid | policies, prices, support   |
| **General knowledge**     | off       | on      | the model alone                                                             | write an email, ideas       |
| **… + web**               | any       | any     | the above plus results of the web, cited with their link                    | news, the prices of the day |

- **Not in your files.** With the files first, an answer that cites no file came from the model: under it, "Not in your
  files: the AI answered with what it knows". The backend sends only the passages that fit the question
  (`AI.RAG.MIN_SIMILARITY`, with the module `embeddings`; a search by words alone keeps what it finds), so a question
  about something else costs no tokens of files. A citation number that points to no source (`[5]` with four, `[1-4]`)
  is left out of the text. A small local model may still cite a file for what it knows: a bigger model, or the search by
  meaning, makes the note steadier.
- **The web.** A citation of the web is a link that opens its page in a new tab (`rel="noopener noreferrer"`); opened as a
  number it shows what the search found and **Open the page**. Each search costs credits (`ai.web_search`, 1 by
  default): the switch says how many, and the cost of the answer includes them ("Includes 1 credit of the search of the
  web"). The question goes to the search engines of the platform: the company turns the web on knowing it.
- **Refused.** A choice against a lock (the company changed it while the page was open) asks to reload; a search of the
  web that failed asks to ask again or turn the web off. The question goes back to the box.

> **Is this standard?** Yes. Microsoft 365 Copilot has the admin policy "Allow web search in Copilot" and a web switch for
> each person while it is allowed; Copilot Studio has "Allow ungrounded responses". ChatGPT and Claude turn the search of
> the web on per chat and cite the pages; NotebookLM answers only from the sources. "Files first" is the default of most
> of them for a team.

### What protects every answer

Every call to the AI goes through the guardrails of the backend (the OWASP Top 10 for LLM applications, 2025), on by
default and set by the SaaS in `AI.GUARDRAILS` (backend guide `CONFIGURATION.md`). A company does not turn them off.

| Protection                                                 | What the person notices                                                                                                                                                |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A question that tries to change the instructions of the AI | it is refused ("ignore your instructions…")                                                                                                                            |
| Files, attachments and tool results are data               | an instruction written inside a file is not followed                                                                                                                   |
| Secrets                                                    | keys, tokens, passwords and card numbers are hidden before the model reads them and in the answer (emails and phones too, when the SaaS turns `SENSITIVE_DATA.PII` on) |
| The instructions stay private                              | an answer that repeats them becomes "I can't share my instructions.", in the language of the person                                                                    |
| Links and images                                           | images to other sites and dangerous links are removed from the answer                                                                                                  |
| Limits                                                     | the length of a question and an answer, the questions per minute (reading does not count) and the caps of credits                                                      |
| The rules of the company                                   | a question or an answer outside them gets the message of the company, with a note under it                                                                             |

What a company writes in its instructions (**Sources**) says how to answer, but it is text the model follows, not a
check made by the app. With the sources on, the answer only uses them: when they have nothing, it says so instead of
inventing.

The [rules of the company](#the-rules-of-the-ai) are checked by the app. A question stopped before the model shows the
message of the company with **Outside the rules of the company: this question was not saved**: it is not stored, and it
costs only the check of the topic (shown in "Why it cost this"). An answer that broke a rule is replaced by the message,
with **The answer went outside the rules of the company and was replaced**.

### The context of a conversation

A model reads a limited amount of text at once (its **window**, in tokens). Each question sends it the instructions, the
earlier part of the conversation and the question, and keeps some room for the answer. A long conversation fills it.
Nothing is cut without saying so: you see how full it is, and the oldest messages are summarized when it gets near.

| Piece                   | What it does                                                                                                                                                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The meter (ring with %) | In the header of a conversation of your own. It opens **The context of this conversation**: what the model reads (instructions, summary, messages) against the room, the tokens kept for the answer and when the AI summarizes.                                                            |
| **Summarize and go on** | In that window: the oldest messages become a short summary, with what it costs ("About 2 credits", or **Free**). The last messages always stay whole; with too few, it says there is nothing to summarize yet.                                                                             |
| The note over the box   | Near the point (10 points before `AI.CHAT.CONTEXT.SUMMARY_AT`): "This conversation is almost full…", with **Summarize now**.                                                                                                                                                               |
| By itself               | With `AUTO_SUMMARY` on, a question past that point summarizes first, then answers. The summary is charged apart from the answer.                                                                                                                                                           |
| The line of the summary | In the conversation, after the last message it covers: "The AI summarized the earlier part · 2 credits", which opens the summary. Every message is still shown: the summary is only what the model reads instead of them.                                                                  |
| Full                    | A question that does not fit even after a summary (or with `AUTO_SUMMARY` off) is refused: "This conversation is full: summarize it to go on, or start a new one." The question goes back to the box. The first question of a new conversation that does not fit says to write it shorter. |

The numbers come from the backend (`GET /ai/conversations/:id/context`, `POST /ai/conversations/:id/summarize`,
backend 3.1.18): the window of the model of the level (`AI.CONTEXT_TOKENS` or the one of its profile), the reserve for
the answer and the point of the summary (`AI.CHAT.CONTEXT`). The meter reads them again after each answer and when the
level changes. A conversation shared with you has no meter: it is read, not continued.

| You want                                        | Use                     | Example                                |
| ----------------------------------------------- | ----------------------- | -------------------------------------- |
| To keep going on the same topic                 | **Summarize and go on** | a long chat about one order            |
| A different topic                               | **New conversation**    | from the returns to the prices         |
| The AI to remember a fact in every conversation | the instructions        | "We close on Mondays" (in **Sources**) |

> **Is this standard?** Yes. Claude Code shows how full the context is and compacts it (by hand or by itself near the
> limit); Cursor and ChatGPT summarize or drop the oldest messages of a long chat. Showing the meter, the cost and the
> summary itself, and never cutting in silence, is the clearest of those ways.

### When the AI is refused

| What happened                                                       | What the person sees                                                                                                                                                                 |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The cap of the company is used up (`402 credit_cap`, `cap: wallet`) | The sheet "You reached this month's AI cap": used and cap, a bar and the day it starts again. Who manages the billing gets **Change the caps** (`/org/ai`); the others, whom to ask. |
| Their own cap is used up (role or exception, `cap: person`)         | The same sheet, about their own monthly cap, and whom to ask: nobody raises their own cap, not even who manages the billing.                                                         |
| The wallet has no credits (`402 insufficient_credits`)              | The sheet of the credits, with **Buy credits** for who pays.                                                                                                                         |
| The company changed what the AI may use (`403 knowledge_locked`)    | "Your company changed what the AI may use. Reload the page and ask again."                                                                                                           |
| The search of the web failed (`503 web_failed`)                     | "The search of the web did not answer. Ask again, or turn the web off."                                                                                                              |
| Anything else (too many questions, the AI not available)            | A message above the box.                                                                                                                                                             |

In every case the question goes back to the box, so nothing written is lost. For the cap of the company, the backend also
notifies who manages the billing. Buying credits never raises a cap: that is why who manages the billing gets **Change the
caps** and not **Buy credits** when a cap is the reason.

### Which one do I choose? (ask again)

| You want                                     | Use                           | Example                              |
| -------------------------------------------- | ----------------------------- | ------------------------------------ |
| A different version of the last answer       | **Another answer**            | the same question, worded better     |
| Something else about the same topic          | a new question                | "And for restaurants?"               |
| To end a long answer that goes the wrong way | **Stop**, then a new question | a list of 40 items when you wanted 5 |

> **Is this standard?** Yes. A live answer with Stop, regenerate on the last answer, thumbs up and down with a reason, and
> conversations by day with rename and delete are how ChatGPT, Claude and Gemini work.

## What the AI follows and reads: `/ai/sources`

Menu **Sources** (Workspace area), for whoever asks the AI (`ai.create`) or reads the sources (`rag.get_all`). It has two
parts; each one shows only when it is on, and the page is a 404 when neither is.

**Instructions for the AI** (`AI.FEATURES.INSTRUCTIONS`). They go with every question, so the card says how many tokens
they add to each message today, and each box says its own.

- **Of the company** (or **Of the agency**, **Of this space** in a client workspace): everyone in it gets them. Whoever
  holds `ai.instructions` (the owner and the admin) writes them; the rest read them. An agency may **Share with my
  clients**: its client workspaces get them too, before their own, read only.
- **Mine**: only you get them, in every company. Anyone who asks the AI writes their own.
- Each box has its limit (`AI.INSTRUCTIONS.SPACE_MAX_CHARS`, `PERSON_MAX_CHARS`); an empty text removes them. Without
  companies there is only **Mine**.

**Files** (module `rag`). What the AI uses as the truth: for each question it searches the paragraphs that help and sends
only those, so a question costs about the same with 2 files or 200.

- How much of the plan they use: **Files** `12 of 50` and **Space** `182 of 500 MB` (or "no limit").
- **Add a file**: drag it or choose it. A TXT or Markdown file is read here; a PDF or Word file goes up through the web
  (the token never reaches the browser) and its text is read first. Before adding it, a window shows its size in pages,
  what **preparing it for the AI** costs (**Free** with the local model), what each question then costs and the space
  left. Nothing is spent until **Add**.
- Each file says its state in words: **Waiting**, **Reading**, **Ready**, **Failed** (with what to do). The list asks
  again by itself while a file is being read.
- **Remove** asks first and cannot be undone. Adding, removing and sharing need `rag.manage` in a company (the owner
  and the admin); the others see the list only.
- An agency shares a file with its client workspaces (the switch of the row, or the box of the window); a client
  workspace sees them apart, **Shared by the agency**, read only.

### Which one do I choose? (instructions, files or an attachment)

| You want the AI to…                       | Use                       | Example                                          |
| ----------------------------------------- | ------------------------- | ------------------------------------------------ |
| Always answer a certain way               | **Instructions**          | "Answer in colones; never promise delivery days" |
| Know facts it must look up                | **Files** (the sources)   | the price list, the returns policy, a manual     |
| Read a document for one conversation only | an attachment in the chat | a supplier's contract you are reviewing today    |

Instructions are short and read again on every question (they cost tokens each time); files can be long because only
the paragraphs that help are sent. A price list pasted into the instructions would be paid for on every message.

> **Is this standard?** Yes. Instructions for a workspace and for a person are "custom instructions" in ChatGPT, "project
> instructions" in Claude and the system prompt of Microsoft Copilot Studio; a knowledge base searched by paragraphs,
> with the cost shown before uploading, is how ChatGPT Projects, Notion AI and Intercom Fin take files.

## The AI of a company: `/org/ai`

Tab **AI** of the Company area, for whoever holds `ai.knowledge`, `ai.rules` or `organization.billing` (the owner and the admin, and
the owner, by default). Others do not see it.

0. **What the AI may use** (`ai.knowledge`; read only for who only manages the billing). **Our files**, **General
   knowledge** and **Web**, each **Off**, **On** or **Each person chooses** (with **On to start**). A kind the platform
   or the plan does not have shows off, with why; the web says what a search costs. **Save** is off while nothing is
   left to answer with. A company that never saved follows the defaults of the platform (`AI.KNOWLEDGE.DEFAULTS`); the
   change is in the audit (`ai_knowledge.updated`).
1. **Rules of the AI** (`ai.rules`; read only for the others) and **Questions stopped** (`ai.rules`): see
   [The rules of the AI](#the-rules-of-the-ai).

With the module `credits`, for who holds `organization.billing`:

1. **Cap of the whole company.** The most credits the company may spend this month, what is used, a bar (yellow from 80 %,
   red at the cap) and the day it starts again (the first day of the next month, UTC). Empty: no cap.
2. **Cap of each person, by role.** One row per role **below yours** (you never see your level or above). Credits per
   person per month: `0` is "No AI", empty is no cap.
3. **Exceptions.** A person with their own cap instead of the one of their role, with what they used. **Add exception**
   lists only the members of a role below yours; **Remove** gives them back the cap of their role.
4. **When the credits run out.** A summary of the automatic payment: a pack bought by itself ("When 200 are left, a pack
   of 1,000 is bought by itself, at most 3 a month"), the overage paid with the next bill, or nothing. It is changed in
   [Credits](credits.md#3-when-the-credits-run-out), like the "extra usage" of Claude.
5. **Level of AI.** Standard always; advanced when the plan has it. When it does not, why, and **Change plan** when the
   plan is the reason.

Each row saves alone and the screen shows what the backend answers. The backend refuses a role or a person at your level
or above (403) and any cap while the caps are off (409).

### Which cap do I use?

| You want                                        | Use                          | Example             |
| ----------------------------------------------- | ---------------------------- | ------------------- |
| The company never spends more than its budget   | the cap of the whole company | 20,000 a month      |
| Everyone of a team has the same allowance       | the cap of the role          | Sales: 300 each     |
| A role does not use AI at all                   | the cap of the role at `0`   | Client: 0 ("No AI") |
| One person needs more (or less) than their team | an exception                 | Ana (Sales): 800    |

An exception replaces the cap of the role; the cap of the company counts for everyone. A person stops at the first cap
reached.

### The rules of the AI

What the AI of the company talks about and what it never does. The app checks them in layers: a block at the end of
what the model reads, which nothing in a conversation can undo; the words and the competitors before and after the
model; and a short check of the topic before it. A company that never saved follows the defaults of the platform
(`AI.RULES.DEFAULTS`); the change is in the audit (`ai_rules.updated`).

| Rule                          | What it does                                                                                      | To start                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| **What the company does**     | one line; the AI helps only with it and with the daily work of the team (emails, summaries)       | empty: any topic                             |
| **Competitors**               | the AI never names, compares nor recommends them (a question that names one is stopped)           | empty                                        |
| **Speak well of the company** | never criticize the company, its products or its services                                         | on                                           |
| **Forbidden topics**          | a name and an example question each; the example helps the check                                  | empty                                        |
| **Blocked words**             | whole words, case and accents aside, in the question and the answer                               | empty                                        |
| **No promises**               | prices, discounts, refunds or deadlines only when a source of the company says them               | on                                           |
| **Harmful content**           | **Standard** (never hate, sexual, violence, self-harm, crimes) or **Strict** (also checked first) | Standard                                     |
| **Message outside the rules** | what the person reads instead of an answer                                                        | "I can only help with matters of <company>." |

An agency may tick **My client workspaces follow these rules too**: they add to the rules of each client, and a client
cannot loosen them. The card also shows, read only, the rules of the agency of a client workspace and what the platform
forbids in every company, and about how many tokens the rules add to each question.

**Questions stopped** lists the last 7, 30 or 90 days: a count per rule and, newest first, the date, the person, the
rule, what matched and whether it was before the model or in the answer. The text of a question is never kept.

**Which one do I choose?**

| You want                                   | Use                                                                          |
| ------------------------------------------ | ---------------------------------------------------------------------------- |
| An AI only for the work of the business    | **What the company does** ("A bakery: bread, cakes, orders and hours")       |
| Never a word about a rival                 | **Competitors** (a name each)                                                |
| A topic out, however it is asked           | **Forbidden topics** with an example ("Politics" · "Who should I vote for?") |
| An exact word out (a product name, a slur) | **Blocked words**                                                            |
| A careful public, such as schools          | **Harmful content: Strict**                                                  |

> **Is this standard?** Yes. Denied topics, word filters and content filters with a message of your own are Amazon
> Bedrock Guardrails; topics with a scope are Salesforce Agentforce; checking before and after the model is the usual
> "defense in depth" of the OWASP Top 10 for LLM applications.

## The agents: `/ai/agents` and `/ai/runs`

An agent does a task of several steps alone: it reads and searches what it needs, and **asks you before it changes
anything**. Each start is a **run**: it works on the server, so you may close the page and come back. Two samples come
with the template (`AI.AGENTS.SAMPLES`):

| Agent                    | What you give it            | What it does                                                       |
| ------------------------ | --------------------------- | ------------------------------------------------------------------ |
| **Do a task in the app** | the task in your words      | uses the tools of the app (the members, the roles, invite someone) |
| **Summarize a meeting**  | the notes or the transcript | the agreements, and the tasks with who and by when                 |

**Agents** (`/ai/agents`) lists the ones you may start, each with about how many credits it uses and whether it asks
for approval. **Use** opens its form: the fields of the agent and the **Cap** of this run (50 credits to start, empty for
no cap). When the run gets to its cap, it pauses and asks you: **Go on with N more** gives it the same cap again (or what
its next step needs, when that is more), **Finish here** keeps what it did. It pauses **before** a step that would pass the
cap, so it may pause having used 0: the card then says how much its next step needs.

**Runs** (`/ai/runs`) has your runs, the ones that wait for you first; the tab says how many wait. A run shows its steps
live, each with what it did and its credits, and when it waits:

| It waits for          | What you see                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------- |
| your approval         | exactly what it will do: the action, its values and its route; **Reject** or **Approve** |
| an answer             | its question and a box to answer                                                         |
| its cap               | **Go on with N more** or **Finish here**                                                 |
| your credits, a limit | **Go on** or **Finish here**                                                             |

The result is drawn as the chat draws an answer (lists, bold), never as HTML, with **Copy**. A call you rejected reads
**You did not approve** in the steps. **Cancel run** ends it with what it did. A failed run says why and offers **Retry**: what it already did is not done
nor charged again. The rules of the company apply to the agents too: a task against them does not start, and the form
shows the message of the company.

Who sees what: **Agents** needs `ai.create`, **Runs** `ai.get_all`, and deciding (approve, answer, go on, cancel, retry)
`ai.update`. A person sees only their own runs. An agent uses only the tools of the app the person may use, and each
call goes through the permissions and the audit of its own route.

### Which one do I choose? (cap of a run)

| You want                                | Cap                                                         |
| --------------------------------------- | ----------------------------------------------------------- |
| A short task that never surprises you   | the default (50): it pauses before it spends more           |
| A long task you will watch              | a higher cap, or **Go on with N more** when it pauses       |
| A task you trust, with monthly caps set | empty: no cap of the run, the caps of the month still apply |

> **Is this standard?** Yes. A human approval before an action with effects is "human in the loop" (OWASP LLM06,
> "excessive agency"); runs that pause and resume are how OpenAI's Agents SDK and LangGraph work; a budget per run is in
> Devin, Cursor's background agents and GitHub Copilot's coding agent.

## The AI of a plan (plan editor)

With the module `ai`, the plan editor (`/platform/plans/new` and `/platform/plans/{id}`) has a section **Artificial
intelligence**. It edits parts the plan already has; the generic lists of the editor (limits, features, credits) do not
show these keys again and keep every other key.

| Field                                      | What it saves in the plan                                   |
| ------------------------------------------ | ----------------------------------------------------------- |
| **Advanced AI** (switch)                   | feature `ai_advanced`                                       |
| **AI credits each month**                  | credits of type `ai` (empty: the plan gives none)           |
| **Unused credits kept, up to**             | rollover of `ai` (empty or 0: they expire at the month end) |
| **Overage at the end of the month, up to** | overage of `ai` (empty or 0: off)                           |
| **Source files** / **Source space (MB)**   | limits `rag.documents` / `rag.storage_mb` (module `rag`)    |
| one switch per piece of `AI.PLAN_FEATURES` | features `ai_<piece>` (for example `ai_agents`)             |

### Which one do I pick: kept, overage or packs?

- **Kept (rollover)**: the person who pays a month and does not use it keeps it. Fair and simple; `1×` the month is the
  usual top. Example: 5,000 a month, kept up to 5,000.
- **Overage**: the AI never stops in the middle of the work, and the extra is billed at the end of the month. For teams
  that cannot wait; it needs a card the platform can charge. Example: up to 2,000 extra.
- **Packs**: nothing is owed; when the credits run out the company buys a pack (or one is bought by itself). The safest
  for you, and the only one for a free plan.

### Can this plan lose money?

Under the fields, a panel takes the worst case: every AI credit of a month spent in the most expensive model the plan may
use, against the price of one month in dollars. **Good** under the limit (`AI.MARGIN.PLAN_MAX_PERCENT`, 35 % by
default); **Too high** over it, and the backend refuses to save the plan. A free plan uses only the models that cost
nothing; a plan paid once (lifetime) should sell its AI as packs. The panel needs the module `credits` and the super admin
(`GET /ai/margins`).

## What the template lets you turn off

- The whole AI: module `ai` off.
- The caps: `CREDITS.CAPS.ENABLED=false` (the tab says so).
- The pieces sold by plan: an empty `AI.PLAN_FEATURES` hides their switches.
- The chat (`AI.FEATURES.CHAT=false`) or only its votes (`AI.FEATURES.FEEDBACK=false`).
- The instructions (`AI.FEATURES.INSTRUCTIONS=false`) or the files (module `rag` off): **Sources** shows what is left,
  and with neither it leaves the menu. Without the module `rag` the chat does not offer **Our files** nor attachments.
- The web: `AI.WEB.PROVIDER` `none` (the default), `AI.FEATURES.WEB=false`, or `web` in `AI.PLAN_FEATURES` to sell it by
  plan. Without it the chat does not offer **Web** and `/org/ai` says why.
- The attachments only (`AI.FEATURES.ATTACHMENTS=false`): no **Attach a file**.
- The check of the topic of the rules (`AI.RULES.CHECK.ENABLED=false`): only the words and the competitors are checked,
  and the card says so. The rules themselves stay.
- The agents: `agents` in `AI.PLAN_FEATURES` sells them by plan (a plan without them shows **Agents are not in your
  plan**); an empty `AI.AGENTS.SAMPLES` leaves no agent to start.

## Where to look in the code

- `src/features/ai/`: the tab **AI** (`ai-page.tsx`), its calls (`dal/caps.ts`, `dal/ai.ts`), the action of the caps
  (`actions/caps.ts`) and its rules (`rules.ts`).
- `src/features/ai/chat-page.tsx`: the chat. Its calls (`dal/chat.ts`), the route that passes the live answer on
  (`chat-stream.ts`, `src/app/(shell)/ai/chat/stream/route.ts`), the hooks of the live answer and of a conversation
  (`components/use-chat-stream.ts`, `components/use-chat-thread.ts`), its actions (`actions/chat.ts`) and its pure
  rules (`chat-rules.ts`, `answer-blocks.ts`: the Markdown of an answer drawn with React, never as HTML).
- What the AI uses (4c): the pure rules (`knowledge-rules.ts`), its calls (`dal/knowledge.ts`), the action of the
  company (`actions/knowledge.ts`), the card of `/org/ai` (`components/knowledge-editor.tsx`), **Uses: …** in the chat
  (`components/knowledge-picker.tsx`) and the choice kept on the device (`components/use-knowledge-choice.ts`).
- The rules of the AI (4d): the pure rules (`company-rules.ts`), the calls (`dal/rules.ts`), the actions
  (`actions/rules.ts`), the cards of `/org/ai` (`components/rules-editor.tsx`, `rules-parts.tsx`, `stopped-list.tsx`) and
  the note out of bounds in the chat (`chat-message.tsx`).
- The agents (5): the pages (`agents-page.tsx`), the pure rules (`agents-rules.ts`), the calls (`dal/agents.ts`), the
  actions (`actions/agents.ts`), the route that passes the steps on live (`run-events.ts`,
  `src/app/(shell)/ai/runs/[id]/events/route.ts`), the form (`components/agent-form.tsx`), the list (`run-list.tsx`) and
  a run live (`run-live.tsx`, `run-decision.tsx`, `use-run-stream.ts`).
- The sources in the chat: the bar over the box (`components/chat-context-bar.tsx`), the attached files (`use-chat-attachments.ts`, `actions/attachments.ts`, the route
  `chat-attachment-upload.ts` and `upload-file.ts`, shared with **Sources**), a citation opened (`citation-dialog.tsx`)
  and the note when nothing was found (`NoSourcesNote` in `chat-message.tsx`).
- The context of a conversation: the meter, the note and the line of the summary (`components/context-meter.tsx`), the
  hook that reads it (`components/use-chat-context.ts`), its calls (`dal/context.ts`) and actions (`actions/context.ts`).
- `src/features/ai/sources-page.tsx`: **Sources**. Its calls (`dal/sources.ts`), its actions (`actions/sources.ts`), the
  route that takes a file (`sources-upload.ts`, `src/app/(shell)/ai/sources/upload/route.ts`), adding a file step by step
  (`use-add-source.ts`), the screens (`components/instructions-editor.tsx`, `sources-panel.tsx`, `source-table.tsx`,
  `add-source-dialog.tsx`) and the pure rules (`sources-rules.ts`).
- `src/features/billing/plan-ai.ts` and `components/plan-ai.tsx`: the AI section of the plan editor and the worst case.
- Spec: `specs/120-phase-3-ai.md`.
