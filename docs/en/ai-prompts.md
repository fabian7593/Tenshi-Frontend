# The prompts of the AI and the search by meaning

A **prompt** is what the AI is told to do: "answer in two sentences", "use only the files", "say when you do not know". Each part of
the AI has its own. From here you change them **without touching the code**, in versions: you write, you try it with a few people, you
look at the numbers, and you publish it or go back.

The second screen is the **search by meaning**, what lets the AI find the right part of a file even when the question uses other words.

| Screen                | What it is for                                                                  | Where                                             |
| --------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------- |
| **AI prompts**        | the list: which version answers, which one is on trial, what changed            | Platform, **AI of the platform**, tab **Prompts** |
| **One prompt**        | its versions, what changes in each one, how they do, publish, go back           | the name of the prompt in that list               |
| **Search by meaning** | the model that prepares the texts, how many pieces are ready, rebuild the index | Platform, **AI of the platform**, tab **Search**  |

They are only for the super admin: a prompt is of the whole app, never of one company. Each screen exists only where its module
(`prompts` and `embeddings` of the backend) is on.

> **Is this how the others do it?** Yes. The numbered versions, the comparison line by line and the numbers of each version are like
> Langfuse. Giving a version to a percent of the people, stopping it and going back in one step, with a question that says who is
> affected, are like LaunchDarkly. The test with two versions at once is called **A/B test** everywhere.

## A small example

Lucía Mora runs the platform. Her customers say that the answers of the chat are too long.

1. **Prompts** → **Chat, basic**. At the top it says: "v4 answers everybody."
2. **New version from v4**. She changes "five lines" for "two lines" and writes what she changed: "Shorter answers". **Save the draft**:
   it is v5, and nobody gets it yet.
3. In **Changes** she sees the line that went (−) and the one that came (+). In **Preview** she fills in a question and sees the text
   the AI would get.
4. **Test it** → 20%. Of every 100 people, 20 get v5. The rest keep v4.
5. A week later, v5 has 91% of useful answers and spends 2 credits per answer; v4 has 82% and spends 3. She presses **Publish v5
   for everybody**.
6. If somebody complains, **Back to v4** and it is as before.

## What each version is

| State              | What it means                                             | Can it change?                      |
| ------------------ | --------------------------------------------------------- | ----------------------------------- |
| **Draft**          | It is being written. Nobody gets it                       | Yes, as often as you want           |
| **On trial**       | A part of the people get it                               | No: the results must be of one text |
| **Active**         | It answers everybody, or everybody who is not in the test | No: write a new version from it     |
| **In the history** | It was published before. You can publish it again         | No                                  |

In the history, each version says who published it and when ("Published by Sofía Núñez, Dec 12"), and a draft says who wrote it. The
ones that came with the app have no name.

## Which one do I choose?

| You want                                     | Use                          | Who notices it                                                |
| -------------------------------------------- | ---------------------------- | ------------------------------------------------------------- |
| To see how a text looks, without risk        | **Preview**                  | Nobody. It asks no model and spends nothing                   |
| To know if a version is better               | **Test it**, with 10% or 20% | Only that part. Each person always gets the same version      |
| To correct an error that everybody is seeing | **Publish for everybody**    | Everybody, at that moment                                     |
| To undo what you have just published         | **Back to** the one before   | Everybody, at that moment. The other one stays in the history |
| To end a test that did not go well           | **Stop the test**            | Only the people who had it: they go back to the active one    |

When in doubt, test first. The last three always ask, and the question says who is affected.

## How to read the results

They are of the last 30 days, for the version that answers and for the one on trial. Under each version it says what part of the people
it has and how many answers it gave.

| Column                 | What it says                                                                                    | Example          |
| ---------------------- | ----------------------------------------------------------------------------------------------- | ---------------- |
| **Useful**             | Of the people who voted with the thumbs of the chat, how many said that the answer was useful   | 82% of 140 votes |
| **Credits per answer** | What one answer spends on average. Only where the app has credits                               | 3                |
| **Time**               | How long one answer takes on average, without the ones that failed. "—" when there are none yet | 1 second         |

With fewer than 30 votes in a version, the screen says it is still early: with few votes the difference may be luck.

## What you write

- **What goes between two braces is filled in by the app.** In "The question: {{question}}", each time the app puts the question of the
  person there. The screen says which ones it found.
- **If you add a new one, the developer must connect it first.** Without that the AI stops answering, so the screen warns you before
  you test it or publish it.
- **Creativity** goes from 0 to 2. With 0 it answers almost the same each time (to take a date out of a text); with more, it varies
  (to write an ad). Empty uses the usual one.
- **Nothing you write is lost.** It stays in the tab of the browser until you save it: if saving fails, if you reload or if you close
  the editor, it is there when you come back.
- If another person changed which version answers while you were deciding, nothing is done and the screen tells you.

## The search by meaning

When somebody adds a file, the app cuts it into **pieces** of a few paragraphs, and a small model writes down what each one means. So
"how many days off do I have?" finds the paragraph that says "annual leave".

| Card                                     | What it says                                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Model that prepares the texts**        | Its name, and if it runs on your server, free, or is of a provider that charges and gets the texts |
| **Pieces ready** (of the whole platform) | How many are found by their meaning                                                                |
| **Pending**                              | How many wait for their turn. Meanwhile they are found by their exact words                        |

New files enter by themselves. **Rebuild the index** only when the developer changes the model, or when the AI does not find something
that is in a file. It goes over every piece and prepares the missing ones; it deletes no file, and everybody can keep searching. It goes
on in the background even if you close the page, and the bar says how far it is and about how many minutes are left.

## For who develops

- A prompt of your project: create it here or leave its file in `src/prompts/` of the backend, and ask for it by its identifier
  ("support.reply"). On the list it is read as "Support reply" with the description you wrote. The ones that come with Tenshi have
  their name in every language (`known` in `messages/*.json`, with the list in `rules.ts`).
- The permissions: `ai_prompt.get_all` and `ai_prompt.get_by_id` to read, `ai_prompt.create` and `ai_prompt.update` to write,
  `prompts.publish` to decide which one answers; `embeddings.read` and `embeddings.reindex` for the search. The server checks them
  again in each action.
- The feature is `src/features/ai-prompts/`: the pure rules (`rules.ts`, `text-rules.ts`, `diff.ts`, `results-rules.ts`,
  `search-rules.ts`), the calls (`dal/`), the actions (`actions/`) and the screens (`components/`).
- A new version keeps the model and the shape of the answer of the one it comes from: those are changed in the code.
- In the tests, `/__prompts` with `{ "on": true }` turns both modules on in the mock backend (`e2e/mock-backend/ai-prompts.ts`).
- How the registry works inside: `docs/en/modules/prompts-and-evals.md` of the backend. The index: `docs/en/modules/embeddings-and-rag.md`.
- What the AI spends and what it leaves: [The use and the cost of the AI](ai-usage.md).
