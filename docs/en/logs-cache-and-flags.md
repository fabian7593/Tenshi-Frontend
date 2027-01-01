# Logs, cache and feature flags

Three screens of the super admin, in the platform menu under **Operations**. They answer three everyday questions of
whoever runs a SaaS: _what went wrong?_ (**Logs**), _why is this old data still showing?_ (**Cache**), and _who has the
new feature?_ (**Feature flags**). Each one exists only where the backend has its module on (**logs**, **cache**,
**preferences**).

## Who sees what

| Role                                | Logs | Cache                                           | Feature flags  |
| ----------------------------------- | ---- | ----------------------------------------------- | -------------- |
| **Super admin** (runs the platform) | Yes  | Yes, and **Clear** with the permission to clear | Yes, read only |
| **Owner or admin of a company**     | No   | No                                              | No             |
| **Member** or **client**            | No   | No                                              | No             |

The admin of a company never reads the logs of the platform, nor those of another company: the backend refuses it, not
only the menu. A log line can carry the email of any person and the address they came from, so it stays with the
people who run the platform, as in Vercel or Supabase.

**Logs or audit?** The audit answers _who changed what_ (a role given, a plan changed), and the logs answer _what
happened in the server_ (an error, a refused call). Both are of the platform; the logs are for the super admin only.

## Logs

_Example._ The owner of a shop writes to support: "I cannot pay". The super admin opens **Logs**, writes the owner's
email in **Person**, chooses yesterday in **From**, and finds the line **Error · The payment provider did not answer**
at 15:20. The provider was down; nothing to fix in the platform.

Each row says, in words: **when**, the **level**, **what happened** and **who** (or "Nobody signed in"). You search by:

- **Level**: **Error** (something failed and somebody saw it fail), **Warning** (a refusal: a wrong password, a page
  that does not exist, too many requests), **Info** (everything else).
- **Text**, in the search box: the words you see on the screen, or the ones of the server.
- **From** and **To**: whole days, in the time zone of the app.
- **Person**: the name or the email, or a part of them, and the magnifying glass. In the menu of a row, **See only this
  person** does the same.
- **Automatic tasks**: the ones that went well are left out, because they run every minute and would hide the rest; this
  filter brings them. One that failed is always there.

What happens every day is said in your language ("Signed in", "Tried to sign in with a wrong password"). The rest shows as
the server wrote it, in English, and its details say so.

The newest lines come first. **See details** opens the line on the side; the function, the part of the server, the
answer code, the address and the device are folded under **Technical details**, for when your developer asks for them.

**How long are logs kept?** As long as your backend keeps them: the screen only reads, and the backend does not
delete old lines by itself. Your developer chooses what is recorded (the `LOG` settings of the backend) and schedules a
cleanup.

## Cache

The cache is data the server keeps at hand so pages load faster: what each role may do, the lists of the forms, the
numbers of the metrics, the answers of the AI. The screen shows each part in plain words, what it holds, and how often
the answer was ready ("Ready 92 % of the time"). It also says where the cache lives: in the memory of this server, or in
Redis, shared by every server.

**Clear** empties one part. It is safe: nothing is lost and it fills again by itself. Before clearing, it says what will
be slower for a moment, for example "each page reads the permissions of the person again".

**When do I clear it?** Almost never: the platform empties what changes by itself. Clear a part when your developer
changed data straight in the database (a role, a list of options) and the screens still show the old one. Clearing **AI
answers** makes repeated questions cost again.

## Feature flags

A flag turns a feature on step by step: first for your team, then for some people, then for everyone. Big products do
it all the time (GitHub, Vercel and Linear launch most features this way).

The screen lists every flag of your project, **read only**, each one described in words:

- **On for everyone.** / **Off for everyone.**
- **On for the role Administrator, 2 people chosen by hand, or 20 % of people.**

What a plan gives is not here: it is seen and changed in the plan ([Plans and prices](plans-and-prices.md)).

It never shows who the chosen people are, only how many. The features the plans sell have a name in five languages; the ones of
your project take the name and the description you write in `FEATURE_FLAGS` (`NAME`, `DESCRIPTION`), one text or one per language.

**Why can't I switch them here?** Flags live in the configuration of the project (`FEATURE_FLAGS` of the backend), so
each change is reviewed like code and nobody turns on half a feature by mistake. Ask your developer to change one; the
screen shows the new state as soon as the backend reads it.

**Which one do I choose? A flag or a plan.**

- **A flag** for a feature that is _not ready for everyone yet_: you watch how it goes with a few people before turning
  it on for all.
- **A plan** for a feature that is _ready_ and that only some customers pay for. A flag can say "only in the plan Pro"
  while you try it, and later the plan includes it for good.
