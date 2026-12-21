# What the AI remembers (memory across conversations)

The AI can remember a few short facts about a person from one conversation to the next: "prefers short answers", "works in
sales", "writes in Spanish". The person sees all of it, can change or delete any of it, and nobody else ever sees it. It
needs the module `ai` of the backend and `AI.MEMORY.MODE` other than `off`.

> **Is this standard?** Yes. ChatGPT has a memory the person can see and delete, and a temporary chat that uses none; Claude
> and Gemini have the same idea. Tenshi keeps it simple: a short list per person, with a switch.

## It works with any model

The memory is **text that Tenshi keeps in its own table** and adds to the instructions of each question. The model does not
keep anything: Groq (or any OpenAI-compatible provider), Ollama, Anthropic or Gemini all read the same few lines. Changing the
model or the provider does not lose or change the memory.

## Where it shows

| Screen                                 | Who sees it                                                                         | What they do there                                                                                                              |
| -------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Account › What the AI remembers**    | everybody who holds `ai.memory` (members and owners), only their own                | turn it on or off for themselves, see the list, **Add**, **Change**, **Delete**, **Delete everything** (asks first)             |
| **Chat**, beside a question            | the same person, while the memory is on for them                                    | **Remember this**: a window with the text of the question, shortened to the fact worth keeping                                  |
| **Chat**, under an answer              | the same person                                                                     | "Remembered: …" with **Undo**; or why it was not kept ("It looks like private data", "The memory is full"…)                     |
| **Chat**, over the box of the question | the same person                                                                     | **Do not use the memory in this chat**: a private chat, which neither reads nor keeps anything (also before its first question) |
| **Company › AI**                       | who decides what the AI may use (`ai.knowledge`: the owner, and the roles given it) | **Let people use the memory**: one switch for the whole company                                                                 |

The tab of the account opens at `/account/memory`. When the memory is off for the platform, none of this shows (the backend
answers 404 and the pages answer it).

## Which one do I choose? (`AI.MEMORY.MODE`, in the backend)

| Mode                 | What it keeps                                                                                                                      | Costs                    | Choose it when                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ----------------------------------------------------------------- |
| `off`                | nothing; no screen shows                                                                                                           | nothing                  | the product has no chat, or you do not want any memory            |
| `explicit` (default) | only what the person asks: "Remember that I prefer short answers" (in 5 languages, without calling the model) or **Remember this** | nothing                  | almost always: the person is in control and nothing is a surprise |
| `automatic`          | also, after an answer, up to three short facts the AI noticed; the chat says each one with **Undo**                                | a small call, in credits | a product where people chat every day and want it to "just know"  |

Example: a support SaaS for small shops picks `explicit`; a writing assistant used daily may pick `automatic`.

## What the chat answers

A message that only asks to remember is answered by the code, in the language of the message, without the model and without credits:

- "Remember that I buy bread on Mondays" → "Done, I will remember it: I buy bread on Mondays." with **Undo** under it.
- With a question in the same message, the fact is kept and only the question is answered, with "Remembered: …" under the answer.
- With the memory of the person off, the chat says so and has the button **Turn the memory on and remember it** right there. When the
  company turned it off, the chat says that and offers no button: the person cannot change it.

## What it never keeps

- Passwords, keys, card, account or identity numbers, emails and phones.
- Health, religion, politics and sex life.
- A forbidden topic, a blocked word or a competitor of the rules of the company.

The backend refuses them (in the list, in **Remember this** and in the chat) and the screen says why. A memory never
changes the rules, the instructions of the company nor what the sources say: it only helps with how to answer.

## What each role sees

| Role                                       | What they do with the memory                                                                  |
| ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| **Super admin** (who runs the platform)    | decides whether it exists, and how (`AI.MEMORY.MODE`); never sees the memory of anybody       |
| **Owner** of a company                     | their own memory; turns it on or off for the whole company; never sees the memory of the team |
| **Admin** or **member** of a company       | their own memory; the switch of the company only when their role holds `ai.knowledge`         |
| **Client** (the customer of your customer) | their own memory, the same way; nobody of the company they buy from sees it                   |

Example, a B2B SaaS like a CRM: the owner of a bakery turns the memory on for the bakery; each seller keeps "I handle the
wholesale accounts"; the owner never reads it. A B2C app like a study helper has no companies: each student has one memory.

A person who works in two companies has **two separate memories**: what they keep in one never reaches the other. Without
companies (one tenancy), the memory is of the account.

### The three switches

1. **The platform** (`AI.MEMORY.MODE`): off, explicit or automatic for everybody. The super admin decides it.
2. **The company** (Company › AI): on by default. Off, the AI neither reads nor keeps anything of anyone in the company; what
   each person kept stays theirs until they delete it.
3. **The person** (Account › What the AI remembers): **off by default**. Nobody's memory starts without them turning it on.

And one more for a single chat: **Do not use the memory in this chat**.

## Limits

`AI.MEMORY.MAX_ITEMS` (50 per person and company), `MAX_CHARS_PER_ITEM` (300) and `MAX_CHARS_IN_PROMPT` (2,000 with each
question: the most used first, or the most related when the module `embeddings` is on). The screen counts "3 of 50" and
refuses a text over the limit before sending it.

## Where to look in the code

- `src/features/ai-memory/memory-rules.ts`: the views, the `memory` of an answer of the chat, the draft of **Remember this**.
  Pure, with tests.
- `dal/memory.ts` and `actions.ts`: `/ai/memory` and its routes (`switch`, `company`, `chats/:id`, `answers/:id`, `:id`).
- `components/memory-manager.tsx` (the tab), `chat-memory.tsx` (the private chat), `remember-this.tsx`,
  `remembered-line.tsx` (the line under an answer; in the automatic mode it asks `answers/:id` until it is done),
  `company-memory-card.tsx`.
- `pages.tsx`: the page, and what the chat and the page of the AI of the company read.

Tests: `memory-rules.test.ts`, `components/*.test.tsx` and `e2e/ai-memory.spec.ts` (with the mock `e2e/mock-backend/ai-memory.ts`,
turned on by `POST /__memory`).
