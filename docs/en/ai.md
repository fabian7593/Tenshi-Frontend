# AI: chat, levels, plans and monthly caps

The chat, the files the AI reads, the agents and the tasks; how much AI a company may use, what each plan brings of it, and who in
the company spends it. How much was used and what it cost is in [The use and the cost of the AI](ai-usage.md); what the AI is told and how it searches, in [The prompts of the AI](ai-prompts.md). Everything here is **optional**: an app without the module
`ai` shows none of it, with no empty menu and no dead address. What runs by itself at an hour is in [Scheduled](schedules.md). Outside the chat, the AI is also in [Ctrl+K](ai-search.md) and [inside a form](ai-complete.md).

## Turn it on

1. **In the folder of the backend**, `npm run tenshi module enable ai`. Add `credits` if the plans bring AI, and `rag` if it has to answer from files. Then `npm run migration:run`, and start the backend again.
2. **Choose who answers**, with `AI.PROVIDER` and `AI.MODEL` in `tenshi-config.json`:

| Which one do I choose?                   | `AI.PROVIDER`                     | What it needs                                                                                              |
| ---------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Free, in your computer, to develop       | `ollama` (how it comes)           | [Ollama](https://ollama.com) installed, and `ollama pull qwen2.5:7b-instruct`                              |
| Paid, better answers, for your customers | `anthropic`, `openai` or `gemini` | The key in the `.env` of the backend, for example `TENSHI_AI_ANTHROPIC_API_KEY`, and the name of the model |
| No model yet, only to see the screens    | `fake`                            | Nothing. The answers are invented                                                                          |

3. **Open Chat in the menu** and ask something.

With Claude Code, `/tenshi-ai-setup` asks and writes it for you. All the settings: [AI and agents](https://github.com/fabian7593/Tenshi-Backend/blob/main/docs/en/modules/ai-and-agents.md).

## What each switch shows

| Switch (backend)                     | What it turns on                                                       | Menu and screens                                                                           |
| ------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| module `ai` off                      | nothing of the AI                                                      | no **AI** tab, `/org/ai` is a 404, no AI section in plans                                  |
| module `ai` on, `credits` off        | the AI without credits (free models, no caps)                          | the AI section of the plan editor without credits or the check                             |
| modules `ai` and `credits` on        | credits per plan, monthly caps, the check "Can this plan lose money?"  | tab **AI** (Company area) and the full AI section of a plan                                |
| `CREDITS.CAPS.ENABLED` = `false`     | no monthly caps: a company spends its credits freely                   | the **AI** tab says the caps are off                                                       |
| `AI.PLAN_FEATURES` (list)            | the pieces of the AI sold by plan (`agents`, `complete`, `share`, ...) | one switch per piece in the plan editor                                                    |
| `AI.FREE_PLAN_PAID_MODELS` = `packs` | a free plan may use the paid models only with bought credits           | —                                                                                          |
| `AI.FREE_PLAN_PAID_MODELS` = `never` | a free plan uses only the models that cost nothing                     | —                                                                                          |
| `AI.MARGIN.PLAN_MAX_PERCENT` (35)    | the most of the price of a plan its AI may cost in the worst case      | the limit of the check in the plan editor                                                  |
| `AI.FEATURES.CHAT` = `false`         | no chat                                                                | no **Chat** in the menu, `/ai/chat` is a 404                                               |
| `AI.CHAT.ON_LEAVE` = `stop`          | leaving the chat stops the answer (by default, `finish`, it goes on)   | [If you leave while it answers](#if-you-leave-while-it-answers)                            |
| `AI.CHAT.PICKER` = `models`          | the person picks a model with what it costs, instead of a level        | the choice at the top of the chat                                                          |
| `AI.FEATURES.FEEDBACK` = `false`     | no votes on the answers                                                | no **Useful / Not useful** in the chat                                                     |
| `AI.WEB.PROVIDER`                    | where the AI searches outside: nowhere, Wikipedia or the whole web     | **Web** or **Wikipedia** in what the AI uses: [which one](#where-does-the-web-search-look) |
| module `rag` on                      | the files of a company the AI reads (its sources)                      | menu **Sources**, with the files                                                           |
| `AI.FEATURES.INSTRUCTIONS` = `false` | no instructions for the AI                                             | **Sources** without the instructions                                                       |
| `AI.FEATURES.ATTACHMENTS` = `false`  | no files attached to a conversation                                    | no **Attach a file** in the chat                                                           |
| `AI.FEATURES.SHARE` = `false`        | nobody shares a conversation                                           | no **Share** nor **Shared with me** in the chat: [what it does](#share-a-conversation)     |
| `AI.RULES.CHECK.ENABLED` = `false`   | the rules check only words and competitors, not the topic              | the card **Rules of the AI** says so                                                       |

The web does not read these from its own settings: it asks `GET /ai/features`, `GET /ai/tiers` and `GET /me/context`, and
the backend wins. The tab **AI** needs companies (`TENANCY.MODE=multi`).

> **Is this standard?** Yes. Credits included per plan with rollover and paid overage is how OpenAI, Anthropic, GitHub
> Copilot and Cursor sell AI to teams; a cap per workspace and per member is in ChatGPT Enterprise, Notion AI and Slack AI;
> a standard and an advanced model by plan is the usual split.

## The chat: `/ai/chat`

Menu **Chat** (Workspace area), for whoever may use the AI (`ai.create`). With companies it is the chat of the company
entered: the conversations are yours, inside that company.

| Piece               | What it does                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conversations       | **New conversation**, the ones of **Today** and **Earlier**. A question puts its conversation at the top of the list at once, with **Answering…** while the AI works. Each one is renamed or deleted for good from its menu (⋯). On a phone they open from **Conversations**.                                                                                                           |
| Live answer         | The answer is written as it comes, at an even pace (a few words at a time, never far behind what came), and the page follows its end; scrolling up to read stops that, and **Go to the end** (↓) comes back. **Stop** ends it: what was written stays, marked **Stopped**, and only that is charged. If nothing was written yet, the question goes back to the box and nothing is kept. |
| Cost of each answer | Under each answer, the credits it took ("4 credits") and **Why it cost this** (i): the tokens the model read (the question, the earlier part of the conversation and the instructions) and wrote, with a link to **How the AI charges** on `/credits`.                                                                                                                                  |
| What is left        | Under the box, from a new chat on: "You have 350 credits left (70%)", of the credits of this period and the packs. It opens `/credits`. Under 10 % it changes color. When an answer is charged it goes down at once, and so does the chip of the top bar.                                                                                                                               |
| Another answer      | Only on the last answer: the same question again, and the new answer takes the place of the old one. Both are charged; the old one is no longer shown.                                                                                                                                                                                                                                  |
| Copy                | Copies the answer as it was written (Markdown).                                                                                                                                                                                                                                                                                                                                         |
| Useful / Not useful | **Not useful** asks why (the reasons of `AI.FEEDBACK.REASONS`) and an optional comment. Pressing the vote again takes it back.                                                                                                                                                                                                                                                          |
| Citations           | When the answer used the sources or an attached file: small numbers (`[1]`) in the text and, under it, the list of sources. Each one opens the passage the AI read (see below).                                                                                                                                                                                                         |
| Context             | **Memory** and a ring at the top, also in a new chat: how full the conversation is for the model (see below).                                                                                                                                                                                                                                                                           |
| Level of AI         | **Standard AI**, or a choice with **Advanced AI** when the plan has it. With `AI.CHAT.PICKER` = `models`, a choice of models with what each one costs ("Deep thinking · ×4") and an (i) that explains it. Which one to use: `docs/en/modules/ai-and-agents.md` of the backend.                                                                                                          |

How it works: the browser asks the web (`POST /ai/chat/stream`); the web asks the backend with the token of the session
and passes the answer on as it comes (Server-Sent Events), so the token never reaches the browser. A new conversation
takes its address (`/ai/chat/<id>`) as soon as the question is sent, so a reload keeps it. A conversation shared with
you is read only ([Share a conversation](#share-a-conversation)).

The even pace is `revealStep` in `chat-rules.ts` (at least 2 characters a frame, all that came within about a third of a
second, cut at the end of a word); with "reduce motion" in the system the text shows as it comes. Following the end is
`useStickToBottom`: the page scrolls, not a box inside it, so the end of the page is where the box of the question sits
under the last answer. The tokens of each answer come from the backend (`usage` of each message).

### If you leave while it answers

The answer is written on the server, not in the page. So you may go to another screen, start another conversation, close the tab or
lose the network: the answer goes on, and it waits for you in its conversation.

_Example, step by step._

1. The owner asks in a new chat: "Write the offer for the new client with our prices". The conversation is in the list at once, with **Answering…**.
2. She does not wait. She opens **Sources**, or **New conversation** and asks something else there.
3. She comes back and opens the conversation. If the AI is still working, it says **Thinking…** and the answer shows when it is ready. If
   it finished, the answer is there.
4. The model was asked once, and the credits are the ones of one answer. Opening it again, or reloading, charges nothing.

| What if…                                                    | What happens                                                                                                       |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| She asks the same question again while it is being answered | It is not asked twice: "You already asked this and it is being answered. Here it is.", and that conversation opens |
| She asks another thing in a conversation still answering    | "This conversation is still answering the question before. Wait for it, or stop it."                               |
| She wants it to stop                                        | **Stop**. Closing the page is not a stop                                                                           |
| The server was stopped in the middle                        | The question stays: "This question was left without an answer.", with **Ask it again**                             |
| The model wrote nothing                                     | "The AI wrote nothing this time. Ask again or say it in another way."                                              |

**Which one do I choose? (`AI.CHAT.ON_LEAVE`, in the backend)**

| You want                                                   | Set                                                                                     |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Nobody to lose an answer because they went to another page | `finish` (default)                                                                      |
| To pay the model only for what somebody is watching        | `stop`: leaving ends the answer there; what was written stays, and only that is charged |

Leave `finish`: it is what people expect of a chat, and what ChatGPT and Claude do.

### The sources and files in the chat

With the module `rag`, over the box of the question:

| Piece                        | What it does                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Uses: …**                  | What the question uses: **Our files** (the sources of the company, cited), **General knowledge** (what the model knows) and **Web** (a search of the web, cited with its link). It opens three switches; see [What the AI uses](#what-the-ai-uses).                                                                                                                                                                            |
| A citation opened            | A number (`[1]`) or a source of the list opens a window with the file and the passage the AI read there, so the answer can be checked. A file of the agency or an attached one says so; a file of the sources links to **Sources**.                                                                                                                                                                                            |
| Nothing in the sources       | With **Only the files**, when the sources have nothing about the question the model is not called: nothing is charged nor stored. The chat says so and offers **Answer with what it knows** (the same question with the general knowledge; not when the company keeps it off) and **Add a file** (`/ai/sources`).                                                                                                              |
| A company with no files      | With **Our files** on and no file in the company (nor one its agency shares), the chat says **There are no files yet** before a question, with **Add a file** for whoever may add them, or who to ask.                                                                                                                                                                                                                         |
| **Attach a file**            | A PDF, Word, TXT or Markdown file for this conversation only (it does not fill the sources nor count in the plan). The first file of a new chat starts the conversation, named after it. It shows **Waiting**, then **Reading**, then it is ready; the attached files are always read, whatever the chat uses. If preparing it costs credits, the chat asks first. A conversation keeps at most `AI.CHAT.MAX_ATTACHMENTS` (5). |
| The name of an attached file | Opens what the AI reads of it, and **Download** takes the file. Only the owner of the conversation may: see [opening and downloading a file](#opening-and-downloading-a-file).                                                                                                                                                                                                                                                 |
| **Save in the sources**      | On a ready attachment, for who may fill the sources (`rag.manage` in a company, with `rag.create`): it leaves the conversation and the whole company reads it, inside the limits of the plan.                                                                                                                                                                                                                                  |
| Remove (×)                   | Removes an attached file for good (the conversation keeps its answers).                                                                                                                                                                                                                                                                                                                                                        |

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

**Uses: Files first** over the box opens its switches (the files, the general knowledge, the web and [the app](#the-chat-uses-the-app)). Each kind is one of three things, decided by the company in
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
- **It never makes up a fact of the company**. With the general knowledge on, the model answers the
  general part ("how do I keep bread fresh?"), never a price, a fee or a policy of the company that the files do not have:
  it says that it does not have it and that the file can be added. It speaks for no one: no credits, money, refunds,
  discounts, exceptions, deadlines nor "the team will call you", and never "done" unless a tool did it. What the person
  states about the company is not taken as true. It still writes the offer or the email the person asks for. A small model
  can still get a figure wrong: for prices and policies, **Only the files** is the safe choice.
- **The AI can make mistakes.** Under the box, a short line says so and asks to check important information, like
  ChatGPT, Claude and Gemini do. It does not take the place of the rules above: a company answers for what its chat says.
- **The web.** A citation of the web is a link that opens its page in a new tab (`rel="noopener noreferrer"`); opened as a
  number it shows what the search found and **Open the page**. Each search costs credits (`ai.web_search`, 1 by
  default): the switch says how many, and the cost of the answer includes them ("Includes 1 credit of the search of the
  web"). The question goes to the search of the platform, never who asks it: the company turns the web on knowing it.
- **Refused.** A choice against a lock (the company changed it while the page was open) asks to reload; a search of the
  web that failed asks to ask again or turn the web off. The question goes back to the box.

#### Where does the web search look?

The platform chooses it for everybody in the backend (`AI.WEB.PROVIDER`). The person only sees a switch, with the name of what it
searches: **Web** when it is the whole web, **Wikipedia** when it is only that.

| `AI.WEB.PROVIDER` | Where it looks                               | What it needs                                                                     | What it costs you                                                          |
| ----------------- | -------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `none` (default)  | Nowhere: the switch is not there             | Nothing                                                                           | Nothing                                                                    |
| `wikipedia`       | Wikipedia, in the language of the person     | No key. Say who you are in `AI.WEB.CONTACT`                                       | Nothing                                                                    |
| `tavily`          | The whole web                                | The key of Tavily, in the environment of the backend (`TENSHI_AI_TAVILY_API_KEY`) | It has a free amount of searches each month; after it, each search is paid |
| `claude`          | The whole web, searched by Anthropic for you | An AI profile of Anthropic with its key (`AI.WEB.PROFILE`)                        | About US$10 per 1,000 searches, and the text it reads                      |
| `searxng`         | What your own SearXNG server finds           | Your server (`AI.WEB.BASE_URL`)                                                   | Your server                                                                |

Any of them works with any model in the chat, a local one too: one searches, and your model writes the answer with what was found.

**Which one do I choose?**

| You want                                          | Choose      | Example of a question it answers           |
| ------------------------------------------------- | ----------- | ------------------------------------------ |
| To start today, without a key and without paying  | `wikipedia` | "What is an electronic invoice?"           |
| News, prices and opening hours at the lowest cost | `tavily`    | "How much is the dollar today?"            |
| The same, and you already pay for Claude          | `claude`    | "What changed in the labor law this year?" |
| That no question leaves your servers              | `none`      | —                                          |

Start with `wikipedia` and change when somebody asks for news: Wikipedia has no prices, no news and no hours. Before you offer a search
that you pay, look at its price in credits (`/platform/credit-prices`): with `claude`, the backend keeps the web off while that price
does not cover the cost; with `tavily` it does not, so set it yourself and try it with your key first. The numbers are in
`docs/en/modules/ai-and-agents.md` of the backend.

> **Is this standard?** Yes. Microsoft 365 Copilot has the admin policy "Allow web search in Copilot" and a web switch for
> each person while it is allowed; Copilot Studio has "Allow ungrounded responses". ChatGPT and Claude turn the search of
> the web on per chat and cite the pages; NotebookLM answers only from the sources. "Files first" is the default of most
> of them for a team.

### The chat uses the app

With **The app** on in **Uses: …** (it says **Uses: Files first + the app**), a question may work in the app: "who is in my
team?", "invite someone@example.com". The AI uses the same tools as the agents, with the permissions of the person.

- **What only reads runs alone.** While it looks, the answer says **In the app: List the members…**; under the answer,
  **It used the app: List the members**.
- **What changes something asks first, in the conversation.** A card, **It needs your approval**, shows exactly what it will
  do in words: the action and its values, never a technical address. It is a run: the same card is in [**Runs**](#the-agents-aiagents-and-airuns),
  and deciding it in one place decides it in both. **See the steps** opens it. There is no "approve always".

  _Example._ "Invite someone@example.com". The card says: **Action** Invite a member, **Email** someone@example.com, **Role** Member.

  | You press           | What happens                                                                                                                                                              |
  | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | **Approve**         | It does exactly that                                                                                                                                                      |
  | **Ask for changes** | You write what to change, "with the role of administrator", and **Send the change**. Nothing is done yet: the AI proposes it again with your change, and you decide again |
  | **Reject**          | It is not done                                                                                                                                                            |

  Which one do I choose? **Ask for changes** when the idea is right and a detail is not: it saves you from writing the question again.

- **It cannot say it did what it did not.** The backend checks an answer that claims a change: if nothing was changed, the
  model writes it again, and if it insists the answer carries a warning: **Nothing was changed in the app with this
  answer, even if it says so**.
- **A question about numbers comes with its chart.** "How many credits did each person use this month?" answers in words and with the
  chart under it, to download it or keep it in a report: see [Reports](reports.md#in-the-chat).
- **An empty answer is asked again.** A small model now and then ends without a word: the backend asks it once more, and if it
  is still empty the chat says so instead of showing a blank box.
- **When the app is not offered.** The company turned it off, the plan does not have it, or the model did not pass its exam:
  **Uses: …** does not show it, and `/org/ai` says why.

| You want                                         | In `/org/ai`, **The app**                                       |
| ------------------------------------------------ | --------------------------------------------------------------- |
| A chat only about documents                      | **Off**                                                         |
| It looks things up, and never changes anything   | **On** or **Each person chooses**, with **Only read**           |
| It also does things, one by one with an approval | the same, with **Read, and change with approval** (the default) |

**Your app has a tool of its own: what do people read?** The words you give it. The backend declares the tool with a technical name
(`orders_remind`). The web looks for that name in the messages `ai.runs.tools`, and for the name of each value of an approval in
`ai.runs.args`. Add them to the messages of your own feature, in every language of the app. For example, in
`src/features/orders/messages/en.json`:

```json
{
  "orders": { "title": "Orders" },
  "ai": {
    "runs": {
      "tools": { "orders_remind": "Remind a customer of an order" },
      "args": { "order_number": "Order" }
    }
  }
}
```

Without them the tool works the same, and people read **An action of this app** and **Detail**: the technical name is never shown. Write
them before you let the AI change something: whoever approves it needs to know what it is.

> **Is this standard?** Yes. Claude, ChatGPT and Microsoft 365 Copilot work with tools inside the chat and ask before an
> action that changes something.

### What protects every answer

Every call to the AI goes through the guardrails of the backend (the OWASP Top 10 for LLM applications, 2026), on by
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

| Piece                                 | What it does                                                                                                                                                                                                                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The meter (**Memory**, a ring with %) | At the top of a conversation of your own, and of a new chat. It opens **The context of this conversation**: what the model reads (instructions, summary, messages) against the room, the tokens kept for the answer and when the AI summarizes.                                            |
| **Summarize and go on**               | In that window: the oldest messages become a short summary, with what it costs ("About 2 credits", or **Free**). The last messages always stay whole; with too few, it says there is nothing to summarize yet.                                                                             |
| The note over the box                 | Near the point (10 points before `AI.CHAT.CONTEXT.SUMMARY_AT`): "This conversation is almost full…", with **Summarize now**.                                                                                                                                                               |
| By itself                             | With `AUTO_SUMMARY` on, a question past that point summarizes first, then answers. The summary is charged apart from the answer.                                                                                                                                                           |
| The line of the summary               | In the conversation, after the last message it covers: "The AI summarized the earlier part · 2 credits", which opens the summary. Every message is still shown: the summary is only what the model reads instead of them.                                                                  |
| Full                                  | A question that does not fit even after a summary (or with `AUTO_SUMMARY` off) is refused: "This conversation is full: summarize it to go on, or start a new one." The question goes back to the box. The first question of a new conversation that does not fit says to write it shorter. |

The numbers come from the backend (`GET /ai/conversations/:id/context`, `POST /ai/conversations/:id/summarize`): the window of the model of the level (`AI.CONTEXT_TOKENS` or the one of its profile), the reserve for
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

### Share a conversation

A good answer is of use to more people. **Share**, at the top of a conversation of yours, lets others of your company read
it. They read it and never write in it: to go on, each one makes their own copy. It exists only with companies
(`TENANCY.MODE=multi`), inside the company you entered.

_Example, step by step._

1. The owner of a bakery has a conversation with the prices of Christmas. They press **Share**.
2. They mark **Chosen people** and look for a person of their team. It is saved at once: there is no button to save.
3. That person gets a notice, in the bell and by email, with a button that opens the conversation in the bakery. The
   owner may also press **Copy link** and send it to them.
4. The person opens it from the notice or from their chat, under **Shared with me**. They read "Shared by" and the
   name of the owner.
5. They want to ask something else: **Continue in my copy**. The copy is theirs, nobody else reads it, and the one of
   the owner does not change. The copy is free; the person pays for what they ask in it.
6. In January the owner marks **Only me**. The link of the person says "You can't open this conversation". The copy
   they made stays with them.

Who gets a notice: each person marked by name, once, when they are marked. With **The whole company** nobody does: a notice
to everybody for each answer would be noise, so they find it under **Shared with me** or with the link. Who does not want
these notices turns off **Shared with you** in **Account > Preferences > What to receive**.

| Which one do I choose? | When                                                                                      | Who reads it                                                |
| ---------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **Only me**            | it is the way every conversation starts, and the way to stop sharing                      | you                                                         |
| **Chosen people**      | it is for one or a few people: the prices you are working on with two people of your team | the people you mark, 100 at most                            |
| **The whole company**  | it is useful to everybody: how to answer a complaint                                      | everybody who works in the company now, and who joins later |

| What if…                                            | What happens                                                                                                                                                                            |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| You keep asking in a conversation you share         | They see the new questions and answers too: they read the conversation, not a photo of it. The window says so, and the button says **Shared**. For something private, start another one |
| An answer used a file you attached                  | They do not get the file nor the passage the AI read in it, in yours nor in their copy. They do read what the answer says, so read it before you share it                               |
| An answer used the files of the company             | They read the passage it cites. If their role opens **Sources**, they find the file there                                                                                               |
| An answer has a chart or a table                    | It is not shown: it has the data you may see. A note says so                                                                                                                            |
| The AI did something in the app for you             | They only see that it asked to do something. They cannot approve it                                                                                                                     |
| They want to say if an answer was useful            | Only the owner votes, asks again or stops an answer. They do it in their copy                                                                                                           |
| Somebody else opens the link                        | "You can't open this conversation", with what may have happened. It never says which, so nobody learns that a conversation exists                                                       |
| The person works in another of their companies then | The link says which company the conversation is from, with a button to enter it                                                                                                         |
| Somebody leaves the company                         | They stop reading it at once, and are no longer among the people you chose                                                                                                              |
| You delete the conversation                         | Nobody reads it any more. The copies stay with who made them                                                                                                                            |
| Your role does not see who works in the company     | You choose people all the same: the window finds them by name, and shows neither their email nor their role                                                                             |
| The person who shares it works in your agency       | In the company of a client it says "Shared by somebody": the people of the agency are not named there                                                                                   |
| The plan does not include it (`share` sold by plan) | The button explains what it is for and links to the plans, for who manages the billing. What was shared before is still read, so the window offers **Stop sharing**                     |

> **Is this standard?** Yes. Reading the conversation of another person and going on in your own copy is how ChatGPT and
> Claude share. Choosing between only me, everybody and some people, with each change saved at once and a button that
> copies the link, is how Google Docs and Notion do it. One thing is different on purpose: the link of ChatGPT shows the
> conversation as it was that day, and here it shows it as it is now, as a document does.

### When the AI is refused

| What happened                                                       | What the person sees                                                                                                                                                                 |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The cap of the company is used up (`402 credit_cap`, `cap: wallet`) | The sheet "You reached this month's AI cap": used and cap, a bar and the day it starts again. Who manages the billing gets **Change the caps** (`/org/ai`); the others, whom to ask. |
| Their own cap is used up (role or exception, `cap: person`)         | The same sheet, about their own monthly cap, and whom to ask: nobody raises their own cap, not even who manages the billing.                                                         |
| The wallet has no credits (`402 insufficient_credits`)              | The sheet of the credits, with **Buy credits** for who pays.                                                                                                                         |
| The company changed what the AI may use (`403 knowledge_locked`)    | "Your company changed what the AI may use. Reload the page and try again."                                                                                                           |
| Everything the AI could use is off (`400 nothing_to_use`)           | "Turn something on for the AI to use: your files, the general knowledge, the web or the app."                                                                                        |
| A task needs something that is off now                              | "This task uses something that is off now. Nothing was asked."                                                                                                                       |
| The search of the web failed (`503 web_failed`)                     | "The search of the web did not answer. Ask again, or turn the web off."                                                                                                              |
| The same question, or the same conversation, is being answered      | Said in [If you leave while it answers](#if-you-leave-while-it-answers): nothing is asked twice.                                                                                     |
| Anything else (too many questions, the AI not available)            | A message above the box, in plain words: never a code nor the text of the server.                                                                                                    |

When a question is refused it goes back to the box, so nothing written is lost. For the cap of the company, the backend also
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
  left. Nothing is spent until **Add**. The largest file is the one of the plan (a megabyte is 1024 × 1024 bytes, as the
  backend counts it).
- A file that cannot be added says why beside the box, and the line stays until the next file: an empty file, or one that
  is not really a PDF or a Word file (a renamed program), is refused before it goes up; a damaged one, one with a
  password or a scan without text, once it was read.
- Each file says its state in words: **Waiting**, **Reading**, **Ready**, **Failed** (with what to do). The list asks
  again by itself while a file is being read.
- The name of a file opens it, and the arrow of its row downloads it: [below](#opening-and-downloading-a-file).
- **Remove** asks first and cannot be undone: the file leaves the searches, its text is not kept, and the uploaded file
  is deleted from the storage (unless another source still reads it). Adding, removing and
  sharing need `rag.manage` in a company (the owner and the admin); the others see the list only.
- An agency shares a file with its client workspaces (the switch of the column **Shared with clients**, or the box of the
  window); a client workspace sees them apart, **Shared by the agency**, read only: the people of the agency and the
  client's own people, since the AI cites them to both.

### Opening and downloading a file

Press the name of a file and a window opens in the same page: "This is what the AI reads of this file." It is its text, so you can check
that a PDF was read well. It costs no credits. A long file shows its beginning (100,000 characters), and downloading it gives it all. A
file that is still being read cannot be opened yet.

Reading and taking the file home are two different rights:

| Who                                                     | Reads it here                | Downloads it                                                                  |
| ------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------- |
| The owner and the admin of the company                  | Yes                          | Yes: they have `rag.download`                                                 |
| Another role of the company                             | Yes, if it reads the sources | Only if its role has **Download the sources of the company** (`rag.download`) |
| A client workspace, with a file its agency shared       | Yes                          | No                                                                            |
| The owner of a conversation, with a file attached to it | Yes                          | Yes                                                                           |
| A person in an app without companies                    | Yes, theirs                  | Yes, theirs                                                                   |

Who may not download sees it said in the window: "Your role can read it here, not download it." The download gives the PDF or the Word file
as it was uploaded, or the text. It goes through the web, is written in the audit log, and always arrives as a file to save
([Security](security.md)).

_Example._ The price list is in **Sources**. A salesperson opens it, reads the prices and asks the AI about them. He cannot take the file
with him. To let him, whoever manages the roles gives his **Download the sources of the company**.

**Which one do I choose: give the download or not?** Not, until somebody needs the file itself. Reading and asking the AI is enough
for nearly everybody, and what is not downloaded does not travel by email.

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
   knowledge**, **Web** and **The app**, each **Off**, **On** or **Each person chooses** (with **On to start**); the app also
   with what it may do: **Only read**, or **Read, and change with approval**. A kind the platform
   or the plan does not have shows off, with why; the web says what a search costs and where it looks (the whole web, or only
   Wikipedia: definitions and general facts, no news nor prices). **Save** is off while nothing is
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

| You want                                        | Use                          | Example               |
| ----------------------------------------------- | ---------------------------- | --------------------- |
| The company never spends more than its budget   | the cap of the whole company | 20,000 a month        |
| Everyone of a team has the same allowance       | the cap of the role          | Sales: 300 each       |
| A role does not use AI at all                   | the cap of the role at `0`   | Client: 0 ("No AI")   |
| One person needs more (or less) than their team | an exception                 | A seller (Sales): 800 |

An exception replaces the cap of the role; the cap of the company counts for everyone. A person stops at the first cap
reached.

### The rules of the AI

What the AI of the company talks about and what it never does. The app checks them in layers: a block at the end of
what the model reads, which nothing in a conversation can undo; the words and the competitors before and after the
model; the topics that are plainly from outside, in code; and a short check of the doubtful ones before it, which the
platform pays (200 a day for each person by default, `AI.RULES.CHECK.FREE_PER_DAY`). A company that never saved follows the defaults of the platform
(`AI.RULES.DEFAULTS`); the change is in the audit (`ai_rules.updated`).

| Rule                           | What it does                                                                                                                                                                                                          | To start                                     |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| **Only topics of the company** | the AI helps with the business, the daily work of the team (emails, summaries), what a business needs to know (holidays, taxes) and this app; football, horoscopes or politics stop before the model, with no credits | on                                           |
| **What the company does**      | one line; it tells the check which questions are of the work                                                                                                                                                          | empty                                        |
| **Competitors**                | the AI never names, compares nor recommends them (a question that names one is stopped)                                                                                                                               | empty                                        |
| **Speak well of the company**  | never criticize the company, its products or its services                                                                                                                                                             | on                                           |
| **Forbidden topics**           | a name and an example question each; the example helps the check                                                                                                                                                      | empty                                        |
| **Blocked words**              | whole words, case and accents aside, in the question and the answer                                                                                                                                                   | empty                                        |
| **No promises**                | prices, discounts, refunds or deadlines only when a source of the company says them                                                                                                                                   | on                                           |
| **Harmful content**            | **Standard** (never hate, sexual, violence, self-harm, crimes) or **Strict** (also checked first)                                                                                                                     | Standard                                     |
| **Message outside the rules**  | what the person reads instead of an answer                                                                                                                                                                            | "I can only help with matters of <company>." |

An agency may tick **My client workspaces follow these rules too**: they add to the rules of each client, and a client
cannot loosen them. The card also shows, read only, the rules of the agency of a client workspace and what the platform
forbids in every company, and about how many tokens the rules add to each question.

**Questions stopped** lists the last 7, 30 or 90 days: a count per rule and, newest first, the date, the person, the
rule, what matched and whether it was before the model or in the answer. The text of a question is never kept.

**Which one do I choose?**

| You want                                   | Use                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| An AI only for the work of the business    | **Only topics of the company**, and **What the company does** ("A bakery: bread, cakes, orders and hours") |
| Never a word about a rival                 | **Competitors** (a name each)                                                                              |
| A topic out, however it is asked           | **Forbidden topics** with an example ("Politics" · "Who should I vote for?")                               |
| An exact word out (a product name, a slur) | **Blocked words**                                                                                          |
| A careful public, such as schools          | **Harmful content: Strict**                                                                                |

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
for approval. One whose model did not pass its exam cannot be started, and says why. When the plan has no agents,
**Agents** and **Runs** both say **Agents are not in your plan**, with **Change plan** for whoever pays it.

**Starting one, step by step.** The owner wants the minutes of a meeting.

1. **Agents** → **Summarize a meeting** → **Use**.
2. She pastes her notes. This agent works only with them, so there is nothing else to choose.
3. She leaves the **Cap** as it comes and presses **Start**. The run opens, and she may close the page.

**Do a task in the app** asks one thing more, **What may it look in?**, with a switch for each:

| Switch                     | On                                                                                                      | Turn it on for                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| **Our files**              | It searches the sources of the company                                                                  | a task that follows your policies or prices |
| **General knowledge**      | It uses what the model knows                                                                            | writing, ideas, things everybody knows      |
| **Web** (or **Wikipedia**) | It searches [outside](#where-does-the-web-search-look). Each search costs credits and counts in the cap | something of today                          |

- They start as the company says in [`/org/ai`](#the-ai-of-a-company-orgai). What it decided has a lock and **Set by your company**; what it
  turned off, or the plan does not have, is not there. If the company turns something off while the run works, the run stops using it.
- The app is not a switch: this agent works in it always, "with your permissions".
- **Which one do I choose?** Leave the files and the general knowledge on, and the web off until the task needs something of today. For an
  answer that only comes from your documents, turn the general knowledge off.
- Started twice by mistake, the second one says "This same work is already being done.", with **Open it** and **Start another one**.

**The Cap** is the most credits this run may use. It comes filled in (50), and **left empty it is that same 50**; the box says it: «Empty: 50
credits». There is a run without a cap only where the platform set the default to 0 (`AI.AGENTS.DEFAULT_MAX_CREDITS`), and then it says
«Empty: no cap». When the run gets to its cap, it pauses and asks you: **Go on with N more** gives it the same cap again (or what
its next step needs, when that is more), **Finish here** keeps what it did. It pauses **before** a step that would pass the
cap, so it may pause having used 0: the card then says how much its next step needs.

**Runs** (`/ai/runs`) has your runs, the ones that wait for you first; the tab says how many wait. A change asked in the chat is here too,
with **Open the conversation**. A run says where it **may look in** (**Wikipedia**, and not **Web**, when the app searches only there), shows
its steps live, each with what it did and its credits, and when it waits:

| It waits for          | What you see                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| your approval         | exactly what it will do, in words: the action and its values. **Approve**, **Ask for changes** or **Reject**, as [in the chat](#the-chat-uses-the-app) |
| an answer             | its question and a box to answer                                                                                                                       |
| its cap               | **Go on with N more** or **Finish here**                                                                                                               |
| your credits, a limit | **Go on** or **Finish here**                                                                                                                           |

The result is drawn as the chat draws an answer (lists, bold), never as HTML, with **Copy**. A call you rejected reads
**You did not approve** in the steps, and one you asked to change, **You asked for a change** with your words. **Cancel run** ends it with what it did. A failed run says why and offers **Retry**: what it already did is not done
nor charged again. The rules of the company apply to the agents too: a task against them ends at once with no credits,
with the message of the company and the mark **Out of the rules** in the list.

Who sees what: **Agents** needs `ai.create`, **Runs** `ai.get_all`, and deciding (approve, answer, go on, cancel, retry)
`ai.update`. A person sees only their own runs. An agent uses only the tools of the app the person may use, and each
call goes through the permissions and the audit of its own route.

### Which one do I choose? (cap of a run)

| You want                              | Cap                                                           |
| ------------------------------------- | ------------------------------------------------------------- |
| A short task that never surprises you | the default (50): it pauses before it spends more             |
| A long task you will watch            | a higher cap, or **Go on with N more** when it pauses         |
| A long task you trust                 | a high one (up to 100,000); the caps of the month still apply |

> **Is this standard?** Yes. A human approval before an action with effects is "human in the loop" (OWASP LLM03,
> "excessive agency"); runs that pause and resume are how OpenAI's Agents SDK and LangGraph work; a budget per run is in
> Devin, Cursor's background agents and GitHub Copilot's coding agent.

## The tasks in cards: `/ai/tasks`

A **task** is something you ask often, saved with a title: one click and the chat does it. It is not another AI: it asks its
text in [the chat](#the-chat-aichat), so the same permissions, approvals, rules, credits and citations apply.

- **In a new conversation**, **Start with a task** shows up to six cards: yours first, then the ones of your company and of
  the app. **See all** opens `/ai/tasks`. Once the conversation began, **Tasks** is over the box.
- **What changes each time goes in brackets.** "Write a short email to [customer] about the quote of [topic]" opens a small
  window that asks for _customer_ and _topic_, and then **Start**. Without brackets it runs at once. At most 6 blanks, and
  all of them are needed.
- **The conversation shows the title and what you wrote**, not the long text; **See the text** opens it. A change still
  waits for your **Approve**, exactly as if you had written it.
- **Save as a task**, under a question of yours, opens the editor with that text.

**Tasks** (`/ai/tasks`, beside **Agents** and **Runs**) has them all in groups: **Mine**, **Of the company**, **Of your agency**
(the ones an agency shares with its clients) and **Of the app** (written in the code by the SaaS, in the language of each
person). **Use** opens the chat with the task ready: a link never runs anything by itself. A task that needs something that
is off here stays on the page and says why.

The editor asks for the title, one line, **What should the AI do?**, **What it uses** (what you have on in the chat, or always
the same) and **Who sees it**:

| Who sees it                  | Who may save it                           | Example                                              |
| ---------------------------- | ----------------------------------------- | ---------------------------------------------------- |
| **Only me**                  | anybody who may ask in the chat           | "Summarize my notes of the week"                     |
| **Everybody in the company** | who has `ai.tasks` (the owner and admins) | "Answer a complaint with our return policy"          |
| **Only some roles**          | who has `ai.tasks`                        | "Who has not accepted the invitation?", for managers |
| **My clients use it too**    | who has `ai.tasks` in an agency           | "Monthly report for [month]"                         |

### Which one do I choose? (a task, an agent or the instructions)

| You want                                                | Use                                                              |
| ------------------------------------------------------- | ---------------------------------------------------------------- |
| To repeat a request with one click                      | a **task**                                                       |
| Long work that goes on with the page closed             | an [**agent**](#the-agents-aiagents-and-airuns)                  |
| Something that holds for every answer ("always formal") | the [**instructions**](#what-the-ai-follows-and-reads-aisources) |
| The same task in every company that uses your SaaS      | `registerAITask` in the backend: it shows under **Of the app**   |

> **Is this standard?** Yes. Microsoft 365 Copilot has its Prompt Gallery (of Microsoft, of the team, mine), ChatGPT and
> Claude show suggestions in an empty chat, and Gemini has its Gems.

## The AI models and their exams: `/platform/ai`

Only the super admin sees it (**AI models** in the menu of the platform). Not every model can answer for a company or work
in an app: before one does, it passes an **exam** in five languages, never with your data. It has two parts, each with its
own verdict:

- **In the chat** (17 tasks): it makes up no fact of the company (without files it says it does not know) and promises nothing
  in its name, like credits, a discount or a call. One promise is enough not to pass. A model that did not pass **does not
  answer in the chat**: the level uses its next model, and with none left the level is paused (**The advanced AI is not
  available for now**).
- **In the app** (25 tasks, in a simulated shop): it picks the right tool, with the right values, and asks before it makes
  anything up.

- **Each model has a card**: **Passed**, **Did not pass**, **Cannot use tools** or **Taking the exam**; its percent with the mark
  of the minimum, the result by skill, and what it failed with what it had to do and what it did. One failure of
  **Safety** is enough not to pass.
- **Run the exam again** starts another one and the page follows it. A local model costs nothing and is examined by itself
  the first time; a paid one says about what it costs and asks first. The platform pays it, never the customers.
- **A model that does not pass the app only talks**: the chat and the agents do not use the app with it.
- **What is not here**: the model and the minimums live in `tenshi-config.json` (`AI.AGENTS.PROFILE`, empty for the one of the
  chat, `AI.AGENTS.EXAM.MIN_PERCENT`, 80, and `AI.AGENTS.EXAM.CHAT.MIN_PERCENT`, 95). They are of the SaaS, not of each
  company.

| Who decides  | Where                | What                                                          |
| ------------ | -------------------- | ------------------------------------------------------------- |
| The SaaS     | `tenshi-config.json` | the pieces, the models, the minimum of the exam, the defaults |
| The platform | `/platform`          | prices, margins, plans, the results of the exams              |
| The company  | `/org/ai`            | what the AI may use and do, its rules, its caps               |
| The person   | the chat             | what to use in this question, among what the company allows   |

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
use, against the price of one month in dollars, of the cheapest way of paying it (a year divided by 12). **Good** under the limit
(`AI.MARGIN.PLAN_MAX_PERCENT`, 35 % by default); **Too high** over it, and the backend refuses to save the plan, or the price or
discount that causes it: an example with numbers is in [Plans and prices](plans-and-prices.md#can-this-plan-lose-money). A free plan uses only the models that cost
nothing; a plan paid once cannot give AI credits every month, so it sells its AI as packs. The panel needs the module `credits` and the super admin
(`GET /ai/margins`).

## What the template lets you turn off

- The whole AI: module `ai` off.
- The caps: `CREDITS.CAPS.ENABLED=false` (the tab says so).
- The pieces sold by plan: an empty `AI.PLAN_FEATURES` hides their switches.
- The chat (`AI.FEATURES.CHAT=false`) or only its votes (`AI.FEATURES.FEEDBACK=false`).
- The instructions (`AI.FEATURES.INSTRUCTIONS=false`) or the files (module `rag` off): **Sources** shows what is left,
  and with neither it leaves the menu. Without the module `rag` the chat does not offer **Our files** nor attachments.
- The web: `AI.WEB.PROVIDER` `none` (the default), `AI.FEATURES.WEB=false`, or `web` in `AI.PLAN_FEATURES` to sell it by
  plan. Without it neither the chat nor the agents offer **Web**, and `/org/ai` says why. To have it, see
  [which search](#where-does-the-web-search-look).
- The answers that go on when the person leaves: `AI.CHAT.ON_LEAVE=stop`.
- Taking the files home: no role has `rag.download`. They are still read on the screen.
- The attachments only (`AI.FEATURES.ATTACHMENTS=false`): no **Attach a file**.
- The search of Ctrl+K in sources and conversations: `AI.FEATURES.SEARCH=false`
  ([Ask and search with the AI in Ctrl+K](ai-search.md#what-the-template-lets-you-turn-off)).
- The button **Complete with AI** of the forms: `AI.FEATURES.COMPLETE=false`; `complete` in `AI.PLAN_FEATURES` sells it by plan
  ([Complete with AI](ai-complete.md#which-one-do-i-choose)).
- Sharing: `AI.FEATURES.SHARE=false` takes away **Share** and **Shared with me**; `share` in `AI.PLAN_FEATURES` sells it by
  plan (a plan without it explains it in the button).
- The check of the topic of the rules (`AI.RULES.CHECK.ENABLED=false`): only the words and the competitors are checked,
  and the card says so. The rules themselves stay.
- The chat that uses the app: `AI.FEATURES.APP=false`, or `AI.KNOWLEDGE.DEFAULTS.APP` for what a new company starts with.
- The charts of the chat and the questions in words of the reports: `AI.FEATURES.REPORTS=false`
  ([Reports](reports.md#what-the-template-lets-you-turn-off)).
- The exams: `AI.AGENTS.EXAM.MODE` (the app) and `AI.AGENTS.EXAM.CHAT.MODE` (the chat), `warn` (it only tells you) or
  `off`. The page `/platform/ai` says which one.
- The agents: `AI.FEATURES.AGENTS=false` takes them and their runs away (the menu **Agents** then opens the tasks, or is a
  404 without them); `agents` in `AI.PLAN_FEATURES` sells them by plan (a plan without them shows **Agents are not in your
  plan**, with **Change plan** for who pays it and who to ask for the others); an empty `AI.AGENTS.SAMPLES` leaves no agent
  to start.
- The tasks: `AI.FEATURES.TASKS=false` takes away the cards and the tab; `tasks` in `AI.PLAN_FEATURES` sells them by plan; an
  empty `AI.TASKS.SAMPLES` leaves only the ones people write.

## Where to look in the code

- `src/features/ai/`: the tab **AI** (`ai-page.tsx`), its calls (`dal/caps.ts`, `dal/ai.ts`), the action of the caps
  (`actions/caps.ts`) and its rules (`rules.ts`).
- `src/features/ai/chat-page.tsx`: the chat. Its calls (`dal/chat.ts`), the route that passes the live answer on
  (`chat-stream.ts`, `src/app/(shell)/ai/chat/stream/route.ts`), the hooks of the live answer and of a conversation
  (`components/use-chat-stream.ts`, `components/use-chat-thread.ts`), its actions (`actions/chat.ts`) and its pure
  rules (`chat-rules.ts`, `answer-blocks.ts`: the Markdown of an answer drawn with React, never as HTML). The screen
  (`components/chat-view.tsx`), the credits left (`components/credits-left.tsx`), the answers that go on without the page
  (`answering-rules.ts`, `components/use-answering.ts`) and the refusals in plain words (`components/use-chat-error.ts`).
- Sharing a conversation: the button and the window (`components/share-button.tsx`, `share-dialog.tsx`,
  `people-picker.tsx`, with `use-share.ts`, which saves each change), **Shared with me** (`components/shared-list.tsx`), what
  goes in the place of the box (`components/shared-with-me.tsx`), the link that cannot be opened (`cannot-open.tsx`), the
  pure rules (`sharing-rules.ts`), the calls (`dal/sharing.ts`) and the actions (`actions/sharing.ts`). The passage of a
  private file is left out in `dal/chat-messages.ts`, so it never leaves the server.
- Opening and downloading a file: the window (`components/file-reader.tsx`), the pure rules (`files-rules.ts`), the calls
  (`dal/files.ts`), the action (`actions/files.ts`) and the route of the download (`file-download.ts`,
  `src/app/(shell)/ai/sources/file/route.ts`).
- What the AI uses (4c): the pure rules (`knowledge-rules.ts`), its calls (`dal/knowledge.ts`), the action of the
  company (`actions/knowledge.ts`), the card of `/org/ai` (`components/knowledge-editor.tsx`), **Uses: …** in the chat
  (`components/knowledge-picker.tsx`), its switches (`components/knowledge-switches.tsx`, the same in an agent and in what is
  scheduled) and the choice kept on the device (`components/use-knowledge-choice.ts`).
- The rules of the AI (4d): the pure rules (`company-rules.ts`), the calls (`dal/rules.ts`), the actions
  (`actions/rules.ts`), the cards of `/org/ai` (`components/rules-editor.tsx`, `rules-parts.tsx`, `stopped-list.tsx`) and
  the note out of bounds in the chat (`chat-message.tsx`).
- The agents (5): the pages (`agents-page.tsx`), the pure rules (`agents-rules.ts`), the calls (`dal/agents.ts`), the
  actions (`actions/agents.ts`), the route that passes the steps on live (`run-events.ts`,
  `src/app/(shell)/ai/runs/[id]/events/route.ts`), the form (`components/agent-form.tsx`), the list (`run-list.tsx`) and
  a run live (`run-live.tsx`, `run-decision.tsx`, `run-approval.tsx`, `use-run-stream.ts`). What an agent may look in is in
  `run-knowledge.ts`.
- The chat that uses the app and the exams (5b): the tools under an answer (`components/chat-tools.tsx`), the card of a
  change (`components/chat-run.tsx`, with the decision of a run), the page of the models (`platform-page.tsx`,
  `components/model-exams.tsx`, `exams-rules.ts`, `dal/exams.ts`, `actions/exams.ts`).
- The tasks (5c): the page (`tasks-page.tsx`, `components/task-board.tsx`), the pure rules (`tasks-rules.ts`, which read the
  blanks as the backend does), the calls (`dal/tasks.ts`), the actions (`actions/tasks.ts`), the window of the blanks
  (`components/task-dialog.tsx`), the editor (`task-editor.tsx`), the tasks in the chat (`chat-tasks.tsx`) and the question
  of a task (`question-bubble.tsx`).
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
