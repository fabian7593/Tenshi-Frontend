import type { FeatureMock, FeatureMockCall } from "./feature-mocks";
import type { Reply } from "./platform";
import { languageOf, mergeTranslations, type Translations } from "./texts";

/**
 * The lists of options (module `udc`, backend 2.2) in the mock backend. `POST /__lists` turns them on for a test (`{ on }`)
 * and answers what each list has now, by name. Off by default. Any person with a session reads the options of a list that a
 * form uses; only the super admin holds the `unit_dynamic_central` permissions. Test-only.
 */

interface Option {
  id: number;
  type: string;
  code: string;
  name: string;
  description: string | null;
  translations: Translations;
  position: number;
  removed: boolean;
}

interface List {
  type: string;
  used: boolean;
  names: Record<string, string>;
}

const LANGUAGES = ["en", "es", "pt-BR", "zh-CN", "ja"];
const FIELDS = ["name", "description"] as const;
const LISTS: List[] = [
  {
    type: "PET_KIND",
    used: true,
    names: {
      en: "Kinds of pet",
      es: "Tipos de mascota",
      "pt-BR": "Tipos de animal",
      "zh-CN": "宠物种类",
      ja: "ペットの種類",
    },
  },
  {
    type: "PET_COLOR",
    used: true,
    names: { en: "Colors", es: "Colores", "pt-BR": "Cores", "zh-CN": "颜色", ja: "色" },
  },
  {
    type: "OLD_REASON",
    used: false,
    names: { en: "Reasons", es: "Motivos", "pt-BR": "Motivos", "zh-CN": "原因", ja: "理由" },
  },
];

const option = (id: number, type: string, name: string, more: Partial<Option> = {}): Option => ({
  id,
  type,
  code: `${type}_${name.toUpperCase().replace(/\W+/g, "_")}`,
  name,
  description: null,
  translations: {},
  position: id,
  removed: false,
  ...more,
});
const seed = (): Option[] => [
  option(1, "PET_KIND", "Dog", {
    description: "Includes puppies",
    translations: {
      es: { name: "Perro" },
      "pt-BR": { name: "Cachorro" },
      "zh-CN": { name: "狗" },
      ja: { name: "犬" },
    },
  }),
  option(2, "PET_KIND", "Cat", {
    translations: {
      es: { name: "Gato" },
      "pt-BR": { name: "Gato" },
      "zh-CN": { name: "猫" },
      ja: { name: "猫" },
    },
  }),
  option(3, "PET_KIND", "Bird"),
  option(4, "PET_KIND", "Ferret", { removed: true }),
  option(5, "OLD_REASON", "Moved away"),
];

const KEYS = ["create", "update", "delete", "get_by_id", "get_all"].map(
  (action) => `unit_dynamic_central.${action}`,
);

const envelope = (status: number, data: unknown, extra = {}): Reply => ({
  status,
  body: {
    status: {
      id: status === 200 ? 1 : status,
      message: status === 200 ? "Success" : "Error",
      http_code: status,
    },
    data,
    info: null,
    ...extra,
  },
});
const ok = (data: unknown, extra = {}) => envelope(200, data, extra);
const wrong = (field: string, code: string) => envelope(400, { errors: [{ field, code }] });
/** The language of the person who reads. */
const readerOf = (call: FeatureMockCall) =>
  languageOf(
    { headers: { "accept-language": String(call.headers["accept-language"] ?? "") } },
    LANGUAGES,
  );
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function createListsMock(): FeatureMock {
  let on = false;
  let rows = seed();

  const optionsOf = (type: string, removed = false) =>
    rows
      .filter((row) => row.type === type && (removed || !row.removed))
      .sort((a, b) => a.position - b.position);
  const textsOf = (body: Record<string, unknown>) => ({
    ...(typeof body.name === "string" ? { name: body.name.trim() } : {}),
    ...(body.description === undefined
      ? {}
      : { description: body.description === null ? null : String(body.description) }),
  });

  const reading = (call: FeatureMockCall, can: (key: string) => boolean): Reply | null => {
    const type = call.query.get("type") ?? "";
    if (call.path === "/udc/options") {
      if (!LISTS.some((list) => list.type === type && list.used)) return envelope(404, null);
      const language = readerOf(call);
      return ok(
        optionsOf(type, true).map((row) => ({
          code: row.code,
          name: row.translations[language]?.name ?? row.name,
          is_active: !row.removed,
        })),
      );
    }
    if (!can("unit_dynamic_central.get_all")) return envelope(403, null);
    if (call.path === "/udc/lists") {
      const language = readerOf(call);
      return ok(
        LISTS.map((list) => ({
          type: list.type,
          name: list.names[language] ?? list.names.en,
          description: null,
          items: optionsOf(list.type).length,
          used: list.used,
        })),
      );
    }
    if (call.path !== "/udc/get_all") return null;
    const page = Math.max(1, Number(call.query.get("page") ?? 1));
    const size = Math.max(1, Number(call.query.get("size") ?? 10));
    const found = optionsOf(type);
    return ok(found.slice((page - 1) * size, page * size), {
      pagination: {
        total: found.length,
        page,
        size,
        total_pages: Math.max(1, Math.ceil(found.length / size)),
      },
    });
  };

  const add = (body: Record<string, unknown>): Reply => {
    const type = String(body.type ?? "");
    const name = String(body.name ?? "").trim();
    if (name === "") return wrong("name", "required");
    const position = Math.max(0, ...optionsOf(type, true).map((row) => row.position)) + 1;
    const merged = mergeTranslations({}, body.translations, FIELDS, LANGUAGES);
    if ("refused" in merged) return merged.refused;
    const { translations } = merged;
    const removed = rows.find((row) => row.type === type && row.removed && same(row.name, name));
    if (removed !== undefined) {
      Object.assign(removed, textsOf(body), { translations, position, removed: false });
      return ok(removed);
    }
    const id = Math.max(0, ...rows.map((row) => row.id)) + 1;
    const row = option(id, type, name, { ...textsOf(body), translations, position });
    rows.push(row);
    return ok(row);
  };

  const order = (body: Record<string, unknown>): Reply => {
    const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [];
    const list = optionsOf(String(body.type ?? ""));
    if (new Set(ids).size !== ids.length || ids.some((id) => !list.some((row) => row.id === id)))
      return wrong("ids", "invalid");
    const rest = list.filter((row) => !ids.includes(row.id)).map((row) => row.id);
    for (const row of list) row.position = [...ids, ...rest].indexOf(row.id) + 1;
    return ok({ ordered: ids.length });
  };

  const writing = (call: FeatureMockCall, can: (key: string) => boolean): Reply | null => {
    const { path, body } = call;
    const allowed = (action: string) => can(`unit_dynamic_central.${action}`);
    if (path === "/udc/add") return allowed("create") ? add(body) : envelope(403, null);
    if (path === "/udc/order") return allowed("update") ? order(body) : envelope(403, null);
    const row = rows.find((item) => item.id === Number(call.query.get("id")) && !item.removed);
    if (path === "/udc/edit") {
      if (!allowed("update")) return envelope(403, null);
      if (row === undefined) return envelope(404, null);
      const merged = mergeTranslations(row.translations, body.translations, FIELDS, LANGUAGES);
      if ("refused" in merged) return merged.refused;
      return ok(Object.assign(row, textsOf(body), merged));
    }
    if (path !== "/udc/delete") return null;
    if (!allowed("delete")) return envelope(403, null);
    if (row === undefined) return envelope(404, null);
    row.removed = true;
    return ok({ id: row.id });
  };

  return {
    control: "lists",
    setup: (body) => {
      if (typeof body.on === "boolean") on = body.on;
      return {
        on,
        lists: Object.fromEntries(
          LISTS.map((list) => [list.type, optionsOf(list.type).map((row) => row.name)]),
        ),
      };
    },
    reset: () => {
      on = false;
      rows = seed();
    },
    modules: () => (on ? ["udc"] : []),
    permissions: (user) =>
      on && user.role.system_key === "super_admin"
        ? KEYS.map((key) => ({ key, scope: "all" as const }))
        : [],
    route: (call, context) => {
      if (!on || !call.path.startsWith("/udc/")) return null;
      const can = (key: string) =>
        context.user.role.system_key === "super_admin" && KEYS.includes(key);
      return call.method === "GET" ? reading(call, can) : writing(call, can);
    },
  };
}
