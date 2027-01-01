# Email and announcements

The **Email** screen (`/platform/email`, in the platform menu under **Operations**) answers two questions of the super
admin: _do my emails go out?_ and _how do I tell my customers about something new?_ It exists only where the backend has
the module **email** on, and only the super admin opens it.

_Example._ A SaaS for small shops launches weekly reports for its Pro plan. The super admin opens **Email**, sees
**Working**, writes an announcement to the people of the Pro plan in English and Spanish, checks that 240 people get it,
and sends it. Each owner reads it in their own language; whoever unsubscribed from news gets nothing.

## Who sees what

| Role                                | What they see                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------ |
| **Super admin** (runs the platform) | The whole screen: whether email works, the test email, and the announcements.              |
| **Owner or admin of a company**     | Nothing. The entry is not in their menu and the address answers "You don't have access".   |
| **Member** (works inside a company) | Nothing here. They receive the announcements, and choose which notices also come by email. |
| **Client** (a person in a B2C SaaS) | The same as a member: they receive announcements and choose their notices.                 |

The admin of a company never reads the email settings of the platform, nor its announcements, nor those of another
company: the backend refuses it, not only the menu. Stripe and Intercom work the same way: the account owner writes to
customers; customers only receive.

## Does email work?

The first card says it in words, with a colored badge:

| Badge                    | What it means                                                                       | What to do                                          |
| ------------------------ | ----------------------------------------------------------------------------------- | --------------------------------------------------- |
| **Working**              | Emails go out through your provider.                                                | Nothing.                                            |
| **Not set up**           | The provider is missing its server or its key, so nothing goes out.                 | Ask your developer to fill it in the configuration. |
| **Off on purpose**       | Emails are only written to the log of the server. Useful while you build.           | Nothing while you develop; never in production.     |
| **Not sent, only saved** | Emails are saved as files on the server so you can open them. Only for development. | The same.                                           |

Below, each line has an **(i)**: who sends (your mail server, Brevo, Resend), the sender address people see, whether
emails go out in the background (and are tried again when the provider fails for a moment), whether bounces are followed,
and who may get announcements. Two cards count what this server sent since it started, and how many people get your news
and how many addresses do not (unsubscribed, bounced, marked as spam). Those addresses still get what they must get: a password reset, a receipt.

**Send a test email** sends one email, now, to **your own** address. It is the quickest way to know that the sender,
the domain and the provider are right. It never goes to anybody else.

## Announcements

An announcement is news for the people of your platform: a new feature, a change of prices, a maintenance window. It is
**not** a marketing tool with campaigns and opens (for that, use Mailchimp or Brevo); it is the "What's new" email that
Linear or Notion send to their users.

### Step by step

1. **Email → New announcement.**
2. **Who gets it.** One of three:
   - **Everyone**: every person of the platform.
   - **The people of some plans**: who pays for those plans, and their teams. Mark one or more plans.
   - **The people of some companies**: find each company by name and mark it. The chosen ones show as chips you can
     remove.
3. **What it says.** One tab for each language of your platform, each with a **Subject** and a **Message** (plain
   text; a blank line starts a paragraph). Write the languages you want; an empty language is skipped. Each person reads
   their language; when it is missing, the main language of the platform, or the first one you wrote.
4. **Check and send.** Before anything goes out you see:
   - how many people get it, and how many in each language;
   - how many are left out because they unsubscribed from news or their address bounced, and, when your project asks
     for it, because they did not agree to receive announcements;
   - the email as it goes out, in each language.
5. **Send announcement** asks once more with the number of people ("Send to 240 people"). Once it goes out it cannot be
   taken back.

The emails leave in the background, in batches, and are tried again when the provider fails. The list of the Email
screen shows each announcement with its state (**Waiting to go out**, **Going out**, **Sent**, **Paused, it will try
again**) and "Sent to 238 of 240 people".

**Which one do I choose? Everyone, some plans, or some companies.**

- **Everyone** for what changes the platform for all: a maintenance window, new terms, a new price list.
- **Some plans** for what only those plans have: "Weekly reports are now in Pro".
- **Some companies** for a few accounts: the beta testers of a feature, or the companies on an old server you are
  moving.

## The newsletter: news only for who says yes

Announcements always respect "unsubscribe" and every one carries a button to do it. In many countries that is not enough:
the law asks for an explicit yes before a commercial email (the GDPR in Europe, for example). Your developer turns it on with
one line in the backend, and the web does the rest:

```bash
npm run tenshi config set -- EMAIL.NEWSLETTER.ENABLED=true
```

| Who                                                        | What they see                                                                                                                                                                       |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Who creates an account**                                 | The box "I want to get news and offers by email", apart from the terms. It starts empty and nobody needs it to sign up                                                              |
| **Who came in with Google, or had an account from before** | One line above the page, **once**: "Do you want to get our news and offers by email?". Yes and no are both an answer. If they still have terms to accept, the box is on that screen |
| **Anybody, later**                                         | The switch **Receive news** in Account → Preferences. Account → Privacy leads to it, and the button of each email changes the same thing                                            |
| **Super admin**                                            | How many people are **Subscribed** in the Email screen, and, when writing, "152 people get your announcements today"                                                                |

_Example._ A language school turns it on with 400 customers. That day it says "Nobody gets your announcements today", and that
is right: nobody has said yes yet. During the week 152 people answer the question, and the next announcement goes to them.

**Which one do I choose?** On, when you sell to people of several countries or you are going to write offers. Off, for an
internal tool. Turned on with customers already there, you start from zero, and that is the point: a yes that nobody gave is
not worth anything.

People who visit a company at [its own domain](security.md#the-domain-of-a-company) are not asked: the news are yours, not
of that company. The details (the proof of each yes, how to ask for a different consent) are in the guide of the backend,
"The newsletter".

## Which notices also come by email

Each person chooses it in **Account → Preferences → What to receive**: a switch for **Email** and one for **In the app**
for each subject. A few say **Always** and cannot be turned off; the **(i)** next to them says why (security, money,
access). See [Notifications](notifications.md).
