import { describe, expect, it } from "vitest";
import {
  TASK_ID,
  blanksOf,
  draftOf,
  draftProblems,
  fillBlanks,
  readTaskValues,
  startCards,
  taskTitle,
  tasksByOrigin,
  unavailableText,
  usedTask,
  type TaskField,
  type TaskView,
} from "./tasks-rules";

/** 5c: the tasks in cards. The blanks are read as the backend does (tenshi/ai/tasks/TaskText.ts). */

const field = (name: string, over: Partial<TaskField> = {}): TaskField => ({
  name,
  label: name,
  placeholder: null,
  kind: "text",
  max: 20,
  choices: null,
  ...over,
});
const task = (id: string, over: Partial<TaskView> = {}): TaskView => ({
  id,
  origin: "app",
  title: `Task ${id}`,
  description: "",
  text: "Do it",
  fields: [],
  uses: null,
  roles: null,
  sharedWithClients: false,
  canEdit: false,
  unavailable: null,
  ...over,
});
const ROLE = field("role", { kind: "choice", choices: [{ value: "member", label: "Member" }] });
const LIMITS = { title: 80, description: 160, text: 4000, blanks: 6 };

describe("the blanks of a task", () => {
  it("are read once, in their order, without citations, marks of a list nor links", () => {
    expect(blanksOf("To [Customer] about [the  topic]. Thank [customer].")).toEqual([
      "Customer",
      "the topic",
    ]);
    expect(blanksOf("See [1] and [us](https://example.com)\n- [ ] a\n- [x] b [顧客]")).toEqual([
      "顧客",
    ]);
  });

  it("take each value as it was written, once", () => {
    expect(fillBlanks("[a] and [B], [c] [1]", { A: "[b]", b: "$& $1" })).toBe(
      "[b] and $& $1, [c] [1]",
    );
  });

  it("are all needed, and each kind is checked", () => {
    const fields = [field("who"), field("email", { kind: "email" }), ROLE, field("long")];
    expect(
      readTaskValues(fields, { email: "no", role: "owner", long: "a".repeat(21) }).problems,
    ).toEqual({ who: "required", email: "email", role: "choice", long: "too_long" });
    expect(
      readTaskValues(fields, { who: " Ana ", email: "ana@example.com", role: "member", long: "x" }),
    ).toEqual({
      values: { who: "Ana", email: "ana@example.com", role: "member", long: "x" },
      problems: {},
    });
  });
});

describe("the tasks on the screens", () => {
  it("a question of a task keeps its title and the values by their labels", () => {
    const invite = task("invite", { title: "Invite", fields: [field("email"), ROLE] });
    const used = usedTask(invite, { email: "ana@example.com", role: "member" });
    expect(used.values.map((item) => item.value)).toEqual(["ana@example.com", "Member"]);
    expect(taskTitle(used)).toBe("Invite: ana@example.com, Member");
    expect(taskTitle({ title: "My team", values: [] })).toBe("My team");
    expect(
      usedTask(task("x", { fields: [field("a")] }), { a: "b".repeat(200) }).values[0]?.value,
    ).toHaveLength(121);
  });

  it("an empty chat shows six that work, and the page groups them by whose they are", () => {
    const many = [
      task("1", { origin: "mine", unavailable: "off" }),
      ...Array.from({ length: 8 }, (_, index) => task(`t${String(index)}`)),
    ];
    expect(startCards(many).map((item) => item.id)).toEqual(["t0", "t1", "t2", "t3", "t4", "t5"]);
    expect(tasksByOrigin([...many, task("2", { origin: "company" })]).map((g) => g.origin)).toEqual(
      ["mine", "company", "app"],
    );
    expect([unavailableText("off"), unavailableText("model_not_fit")]).toEqual(["off", "model"]);
    expect(unavailableText("no_rag")).toBe("missing");
  });

  it("an id is the number of a written one or the name of one of the app, and nothing else", () => {
    expect(["12", "invite-person"].every((id) => TASK_ID.test(id))).toBe(true);
    expect(["0", "../x", "Invite", ""].some((id) => TASK_ID.test(id))).toBe(false);
  });

  it("says what a task still needs before it is saved", () => {
    const draft = draftOf(null, "Write to [customer]");
    expect(draftProblems(draft, LIMITS)).toEqual(["title"]);
    expect(
      draftProblems(
        { ...draft, title: "x", text: "[a1][b][c][d][e][f][g]", uses: { app: false }, roles: [] },
        LIMITS,
      ),
    ).toEqual(["blanks", "uses", "roles"]);
    expect(draftOf(task("3", { origin: "company", roles: ["member"] }))).toMatchObject({
      scope: "space",
      roles: ["member"],
      sharedWithClients: false,
    });
  });
});
