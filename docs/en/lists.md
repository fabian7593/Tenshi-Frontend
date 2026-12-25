# The lists of options, `/platform/lists`

A form often asks to choose: the kind of a pet, the reason of a visit, the source of a customer. When it is whoever runs
the SaaS who decides those options, they live in a **list**. This screen edits the lists, without a new version of the app
and without a programmer.

## Which one do I choose?

A field with options can be three things. Ask **who changes the options**:

| Who decides                                                                 | What it is                          | Example                                    | Where it changes                           |
| --------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------ | ------------------------------------------ |
| **The program**: it does something different with each value                | A fixed list (`options`)            | The state of an order: pending, paid, sent | In the code, with a new version            |
| **Whoever runs the SaaS**: it only classifies, and it is the same for all   | A list of this screen (`list`)      | Kinds of pet: dog, cat, bird               | **Platform › Lists**, and it shows at once |
| **Each company**: every one has its own, and nobody sees the ones of others | A table of its own (`--belongs-to`) | The services of a barbershop, its branches | In the screen of that table                |

_Example._ An app for veterinary clinics. "Waiting, in the room, finished" is fixed: the app sends the notice when a visit
is finished. "Dog, cat, bird" is a list: the day a clinic asks for rabbits, you add **Rabbit** here and every clinic has it.
The veterinarians are a table: each clinic writes its own.

Not sure? Start with a list. It takes a minute to change, and nobody has to publish anything.

How a developer writes each one is in the documentation of the backend, "Dates, and fields with a fixed set of values". How
the screens draw them is in [What each field becomes](generator.md#what-each-field-becomes).

## Who sees it

Only the **super admin** (the person who runs the platform), in **Platform › Operations › Lists**, where the backend has
the module **udc** on. The owner, the admin and the members of a company never see this screen: they only choose the options
in their forms. A role of the platform with the permission to read the lists sees them, and each button (add, edit, remove)
needs its own permission.

## The lists

Each card says the name of the list, how many options it has, and **No form uses it** when that is so: it stays because a
person wrote options in it, or because a form that used it is gone. The lists come from the modules of the app: this
screen edits what is in them, it does not make new ones.

## The options of a list

Open a list and its options show in the order people see them in a form.

| What you do             | How                                                             | What happens                                                                                                                                           |
| ----------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Add one**             | **Add option**, and write its name. The rest is optional        | It goes at the end, and forms offer it at once                                                                                                         |
| **Say it in languages** | The tabs under the name, one for each language of the platform  | Each person reads it in their language. Without a translation they read the original name                                                              |
| **Change its name**     | **Edit**                                                        | What already has it shows the new name too                                                                                                             |
| **Move it**             | The arrows of its row, with the mouse, a finger or the keyboard | It is saved at once; a save that fails puts the old order back and says it                                                                             |
| **Remove it**           | **Remove**. It asks first                                       | Forms stop offering it. **What already has it keeps it and still shows its name**, and can be saved again with it. Adding the same name brings it back |

- Two options of a list cannot have the same name: nobody could tell them apart.
- The description is a note for you. People who fill in the forms do not see it.
- Nobody writes or sees a code. The app makes one for each option and it never changes, which is why a name can.

## What people see in a form

- A list with the active options, in your order. An optional field also offers **None**.
- A record with an option you removed keeps it in its form, in the list, in the detail and in the filter, by its name.
- A list without options says that the person who runs the platform adds them.
- If the module is off or the options do not arrive, the screen still opens and says it. The records that have an option say
  **Name not available** and lose nothing.

## For developers

- The screen is `src/features/lists`. What a form, a list and a detail need is `src/lib/lists` (`nameIn`, `filterOptions`),
  `fieldLists()` of `@/features/lists/server` and `ListSelect` of `src/components/ui`. The generator writes them for you.
- A screen made by hand uses the same three pieces:

  ```tsx
  const lists = await fieldLists(access, { kind: "PET_KIND" }, [pet]); // on the server, with what is on the screen
  <ListSelect
    {...control}
    name="kind"
    label={t("kind")}
    value={kind}
    onValueChange={setKind}
    list={lists.kind}
  />; // in the form
  nameIn(lists.kind, pet.kind); // where the name is read
  ```

- The options are asked once for each list and page, in the language of the reader (`GET /udc/options?type=`), and any person
  with a session can read the ones a form uses.
