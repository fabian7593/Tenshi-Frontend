# Ask and search with the AI in Ctrl+K

Ctrl+K (Cmd+K on a Mac) opens the search of the app. With the AI on, it does two more things with what you write: it can
**ask the AI**, and it finds what you have about it **in your sources and in your conversations**, even when they say it with
other words.

It needs the module **ai** of the backend and the permissions `ai.create` (to ask) and `ai.get_all` (to search). Without them the
palette is the one of always: the screens.

> **Is this how the others do it?** Yes. Raycast offers «Ask AI» over the results of its launcher, and Notion and Linear mix the pages
> with what they find by meaning. As in them, the commands answer at once and the rest comes after.

## A small example

The owner of a bakery that uses your SaaS wonders how much they charge for shipping. Somebody uploaded the file `shipping.pdf` weeks ago.

1. She presses **Ctrl+K** and writes «how much do we charge for delivery».
2. No screen is called like that, so the first line is **Ask the AI: “how much do we charge for delivery”**, with «With your sources,
   about 2 credits» under it.
3. Half a second later, under it, **By meaning, in your sources** shows `shipping.pdf` with a line of its text. The file never says
   «delivery»: it was found because it means the same.
4. She presses the file and reads it right there. It cost nothing.

If the file were long, she would press **Ask the AI** instead: the chat opens with her question already written, and she sends it when
she wants.

## What you see, from top to bottom

| Part                                                     | What it is                                                                                     | When it appears                                    |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| **Ask the AI: “…”**                                      | Opens the chat with the question written. Nothing is sent nor charged until you send it there  | On top, with three letters or more                 |
| The screens                                              | The ones of always, and the actions (language, sign out)                                       | At once, with or without connection to the AI      |
| **By meaning, in your sources** (or **In your sources**) | The files you may read, up to five, with a line of the text. Pressing one opens it to read     | After a short wait, with three letters or more     |
| **In your conversations**                                | Your conversations and the ones shared with you, up to five, with the line that talks about it | After a short wait, with three letters or more     |
| The line at the bottom                                   | «Looking…», that there is nothing about it, or that there were too many searches in a minute   | While it looks, and when there is something to say |

**Nothing moves under your finger.** What arrives later goes under the screens, and the line that is lit stays lit. Enter opens the
first screen that matches, not **Ask the AI**: writing «members» and pressing Enter opens **Members**, always, even if the search is
still on its way. When no screen matches, Enter asks the AI.

**In Chinese and Japanese** two characters are enough to search: a word is shorter.

## What it costs

| What you do                         | Credits                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------ |
| Search in sources and conversations | None, always                                                             |
| Open a file or a conversation       | None                                                                     |
| Ask the AI                          | The answer, as any question of the chat. The line says «about 2 credits» |

The «about 2» is what your own latest questions in the chat usually cost (the one in the middle, so one very long answer does not
change it). Who has asked nothing yet reads «The answer uses credits», without a number: the app does not invent one. In an app
without credits, the line says nothing of them.

## Which one do I choose?

| You want                                      | Use                                                                           |
| --------------------------------------------- | ----------------------------------------------------------------------------- |
| To go to a screen                             | Ctrl+K and its name                                                           |
| To find the file or the conversation          | Ctrl+K and what it is about, in your words                                    |
| The answer, already written, with its source  | **Ask the AI** in Ctrl+K, or the [chat](ai.md)                                |
| To find a row of a table (a client, an order) | The search box of that table: Ctrl+K does not look inside the data of the app |

**And for your SaaS: by meaning or by words?**

| You choose    | What happens                                                                                          | Good for                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| By meaning    | The backend needs the module `embeddings` on. «delivery» finds «shipping»                             | Anybody who uploads documents. It is the usual one        |
| Only by words | The module `embeddings` off. It finds the words as they are, and the heading says **In your sources** | To begin without an embeddings model, or very exact texts |

Combining both, as the backend does with `embeddings` on, is the standard of the industry: it is called **hybrid search**.

## What the template lets you turn off

| You want                               | Change                                    | What the person sees                                     |
| -------------------------------------- | ----------------------------------------- | -------------------------------------------------------- |
| No search in sources and conversations | `AI.FEATURES.SEARCH: false`               | Only the screens and **Ask the AI**                      |
| Sell it with a plan                    | `search` in `AI.PLAN_FEATURES`            | One line that says so, only when no screen matches       |
| No chat                                | `AI.FEATURES.CHAT: false`                 | No **Ask the AI** and no conversations: only the sources |
| No files                               | The module `rag` off                      | Only the conversations                                   |
| No palette at all                      | `LAYOUT.COMMAND_PALETTE: false` (the web) | No Ctrl+K                                                |

## What protects you

- **Only yours.** The backend decides what each person may find: their files, the ones of the company they are in, their
  conversations and the ones shared with them. The web shows what it gets and adds nothing.
- **The tab of another company finds nothing.** If you changed company in another tab, the search of the old one is refused: it
  never mixes the files of two companies.
- **What you write stays out of the address.** The search travels in the body of the request, so it is not left in the history of
  the browser nor in the logs of a proxy.
- **The texts found are shown as texts.** A file that has code in it runs nothing.

## Where to look in the code

| What                                                         | Where                                                                             |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| When to search, how many letters, what the question costs    | `src/features/ai-search/rules.ts`                                                 |
| The wait, stopping the old search, the answers already known | `src/features/ai-search/use-ai-search.ts`                                         |
| The rows of the palette                                      | `src/features/ai-search/components/ai-search.tsx`                                 |
| The call to the backend (`GET /ai/search`) and its route     | `src/features/ai-search/dal/search.ts`, `src/app/(shell)/ai/search/route.ts`      |
| The palette, and how any feature adds rows to it             | `src/components/ui/command-palette.tsx`, `src/components/shell/palette-search.ts` |
| The question that arrives written in the chat                | `src/features/ai/offered-question.ts`                                             |
| The tests in the browser                                     | `e2e/ai-search.spec.ts`, with `e2e/mock-backend/ai-search.ts`                     |

To add your own results to Ctrl+K (the clients of your app, for example) wrap the shell with `PaletteSearchProvider` and give it
`onQuery` (what to do with what is written) and `found` (the rows), as `<AiSearch>` does in `src/app/(shell)/layout.tsx`.
