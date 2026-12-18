import type { Conversation } from "./ai-chat";
import type { Call, Reply } from "./platform";
import { USERS } from "./users";

/**
 * Sharing a conversation inside the company in the mock backend (phase 3, step 7), answered as the real one does: who
 * reads one of mine (`GET`/`PUT /ai/conversations/:id/share`, saved only for active members; stopping needs neither the
 * piece nor the plan), the people to choose from (`GET /ai/conversations/people`, only names), the ones shared with me
 * (`GET /ai/conversations/shared`), reading one (`read_only`, with its owner and without its runs nor its charts) and my
 * own copy (`POST /ai/conversations/:id/copy`, free). The real one sends nothing of an attached file nor of the cost to
 * who receives it (3.2.3); this one does on purpose, to prove that the web does not show it either. `share` of `/__ai`
 * turns the piece `on`, `off` or `not_in_plan`; `team: true` gives the AI to every member of the company, to read what is
 * shared with them; `nameless: true` says no owner, as with a person of the agency in a client. Test-only.
 */

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY sharing rule",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const notFound: Reply = { status: 404, body: envelope(404, "Not Found", null) };
const badPeople = (code: string): Reply => ({
  status: 400,
  body: envelope(400, "Bad Request", { errors: [{ field: "user_ids", code }] }),
});

/** What a member needs to use the chat of the AI. */
const TEAM = ["ai.create", "ai.get_all", "ai.get_by_id", "ai.update", "ai.delete"];

/** How many people are found at once. */
const PEOPLE_FOUND = 20;

type Piece = "on" | "off" | "not_in_plan";
interface Share {
  audience: "organization" | "people";
  people: string[];
  date: string;
}
/** The conversations of the chat: where they are, how they are read and how one is copied. */
export interface SharedChat {
  all: () => Conversation[];
  find: (id: string) => Conversation | undefined;
  row: (item: Conversation) => Record<string, unknown>;
  shown: (item: Conversation) => Record<string, unknown>;
  copy: (item: Conversation, owner: string) => Conversation;
}

const nameOf = (email: string) => USERS.find((user) => user.email === email)?.name ?? email;
const personOf = (email: string) => ({ id: email, name: nameOf(email) });

export function createAiSharingMock(chat: SharedChat) {
  let piece: Piece = "on";
  let team = false;
  let nameless = false;
  const shares = new Map<string, Share>();

  const reset = () => {
    piece = "on";
    team = false;
    nameless = false;
    shares.clear();
  };

  /** The company and the person of `<company>:<email>`, how the chat says whose a conversation is. */
  const split = (owner: string) => {
    const at = owner.indexOf(":");
    return { company: owner.slice(0, at), email: owner.slice(at + 1) };
  };
  const ownerOf = (item: Conversation) =>
    nameless ? { id: null, name: null } : personOf(split(item.owner).email);
  const reads = (item: Conversation, reader: string): boolean => {
    const share = shares.get(item.id);
    const [from, to] = [split(item.owner), split(reader)];
    if (piece === "off" || share === undefined) return false;
    if (item.owner === reader || from.company !== to.company) return false;
    return share.audience === "organization" || share.people.includes(to.email);
  };
  const stateOf = (id: string) => {
    const share = shares.get(id);
    return {
      conversation_id: id,
      audience: share?.audience ?? "none",
      people: (share?.people ?? []).map(personOf),
      shared_date: share?.date ?? null,
    };
  };

  const put = (
    item: Conversation,
    body: Record<string, unknown>,
    isMember: (email: string) => boolean,
  ): Reply => {
    const date = new Date().toISOString();
    if (body.audience === "people") {
      const ids: unknown[] = Array.isArray(body.user_ids) ? body.user_ids : [];
      const people = ids.map(String).filter((email) => email !== split(item.owner).email);
      if (people.length === 0) return badPeople("required");
      if (!people.every(isMember)) return badPeople("invalid");
      shares.set(item.id, { audience: "people", people, date });
    } else if (body.user_ids !== undefined) return badPeople("invalid");
    else if (body.audience === "organization")
      shares.set(item.id, { audience: "organization", people: [], date });
    else shares.delete(item.id);
    return ok({ ...stateOf(item.id), changed: true });
  };

  /** The people of the company but me whose name has every word of [q], by name. */
  const people = (q: string, me: string, isMember: (email: string) => boolean): Reply => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const found = USERS.filter(
      (user) =>
        user.email !== me &&
        isMember(user.email) &&
        words.every((word) => user.name.toLowerCase().includes(word)),
    );
    found.sort((a, b) => a.name.localeCompare(b.name));
    return ok(found.slice(0, PEOPLE_FOUND).map((user) => personOf(user.email)));
  };

  /** [owner]: `<company>:<email>` of who asks. Null: it is not of the sharing. */
  const route = (
    { method, path, body, query }: Call,
    owner: string,
    isMember: (email: string) => boolean,
  ): Reply | null => {
    const one = /^\/ai\/conversations\/([^/]+)(\/share|\/copy)?$/.exec(path);
    if (one === null) return null;
    const [, id = "", rest] = one;
    if (id !== "shared" && id !== "people" && rest === undefined) {
      const item = chat.find(id);
      return method === "GET" && item !== undefined && reads(item, owner)
        ? ok({
            ...chat.shown(item),
            read_only: true,
            owner: ownerOf(item),
            runs: [],
          })
        : null;
    }
    const stops = rest === "/share" && method === "PUT" && body.audience === "none";
    if (piece === "off" && !stops) return notFound;
    if (piece === "not_in_plan" && !stops)
      return {
        status: 403,
        body: envelope(403, "Forbidden", { reason: "not_in_plan", feature: "share" }),
      };
    if (id === "people") return people(query.get("q") ?? "", split(owner).email, isMember);
    if (id === "shared") {
      const rows = chat
        .all()
        .filter((item) => reads(item, owner))
        .sort((a, b) => (shares.get(b.id)?.date ?? "").localeCompare(shares.get(a.id)?.date ?? ""));
      return {
        status: 200,
        body: {
          ...envelope(
            200,
            "Success",
            rows.map((item) => ({ ...chat.row(item), owner: ownerOf(item) })),
          ),
          pagination: { total: rows.length, page: 1, size: 20, total_pages: 1 },
        },
      };
    }
    const item = chat.find(id);
    if (item === undefined) return notFound;
    if (rest === "/copy")
      return method === "POST" && (item.owner === owner || reads(item, owner))
        ? ok({ ...chat.row(chat.copy(item, owner)), copied_from: item.id })
        : notFound;
    if (item.owner !== owner) return notFound;
    return method === "PUT" ? put(item, body, isMember) : ok(stateOf(item.id));
  };

  const control = (body: Record<string, unknown>) => {
    if (body.share === "on" || body.share === "off" || body.share === "not_in_plan")
      piece = body.share;
    if (typeof body.team === "boolean") team = body.team;
    if (typeof body.nameless === "boolean") nameless = body.nameless;
    return { share: piece, team, nameless };
  };

  return {
    reset,
    route,
    control,
    piece: () => piece,
    audienceOf: (id: string) => shares.get(id)?.audience ?? "none",
    forget: (id: string) => {
      shares.delete(id);
    },
    /** What `team` adds to a member of a company. */
    given: (): string[] => (team ? TEAM : []),
  };
}
