import { describe, expect, it } from "vitest";
import {
  groupNotices,
  nameToWords,
  pageOfNotices,
  typesOf,
  type NoticeListRow,
} from "./notice-list";
import { notificationWire } from "./schemas.generated";
import type { VersionSource } from "./versions";

const row = (values: Record<string, unknown>, variables: VersionSource["variables"] = null) => ({
  ...notificationWire.parse({ id: 1, code: "A", type: "GENERAL", subject: "A", ...values }),
  variables,
});
const state = (values: object = {}) => ({
  page: 1,
  size: 25,
  sort: "title",
  order: "asc" as const,
  q: "",
  filters: {},
  hidden: [],
  ...values,
});

describe("groupNotices", () => {
  it("has one row per notification, in the language of who looks, with its title as a person reads it", () => {
    const title = (example: string) => [{ name: "title", example }];
    const rows = groupNotices(
      [
        row(
          {
            id: 1,
            code: "PAID",
            language: "en",
            subject: "{title}",
            is_system: true,
            customized: false,
          },
          title("Your Pro plan is active"),
        ),
        row(
          {
            id: 2,
            code: "PAID",
            language: "es",
            subject: "{title}",
            is_system: true,
            customized: false,
          },
          title("Tu plan Pro está activo"),
        ),
        row({ id: 3, code: "ORDER", language: "en", subject: "Your order is ready" }),
      ],
      "es",
      "en",
    );
    expect(rows).toEqual([
      {
        id: "2",
        title: "Tu plan Pro está activo",
        type: "GENERAL",
        origin: "original",
        byEmail: false,
      },
      // Nobody wrote it in Spanish: the one of the default language, not a hole in the list
      { id: "3", title: "Your order is ready", type: "GENERAL", origin: "own", byEmail: false },
    ]);
  });

  it("leaves out what the platform cannot send with what it has turned on", () => {
    const rows = [
      { ...row({ id: 1, code: "DOMAIN", language: "en", is_system: true }), in_use: false },
      { ...row({ id: 2, code: "PAID", language: "en", is_system: true }), in_use: true },
      row({ id: 3, code: "ORDER", language: "en" }),
    ];
    expect(groupNotices(rows, "en", "en").map((found) => found.id)).toEqual(["2", "3"]);
  });

  it("says a text was changed when it was changed in any language", () => {
    const [found] = groupNotices(
      [
        row({ id: 1, language: "en", is_system: true, customized: true }),
        row({ id: 2, language: "es", is_system: true, customized: false }),
      ],
      "es",
      "en",
    );
    expect(found?.origin).toBe("customized");
  });
});

describe("pageOfNotices", () => {
  const list: NoticeListRow[] = [
    {
      id: "1",
      title: "Tu suscripción terminó",
      type: "BILLING",
      origin: "original",
      byEmail: true,
    },
    { id: "2", title: "Álbum nuevo", type: "GENERAL", origin: "own", byEmail: false },
    {
      id: "3",
      title: "Te damos la bienvenida",
      type: "SYSTEM",
      origin: "customized",
      byEmail: false,
    },
  ];

  it("orders by what is read, searches without accents and filters", () => {
    expect(pageOfNotices(list, state(), "es").rows.map((item) => item.id)).toEqual(["2", "3", "1"]);
    expect(pageOfNotices(list, state({ q: "suscripcion" }), "es").rows).toHaveLength(1);
    expect(pageOfNotices(list, state({ filters: { origin: "own" } }), "es").rows[0]?.id).toBe("2");
    expect(pageOfNotices(list, state({ filters: { type: "SYSTEM" } }), "es").total).toBe(1);
  });

  it("gives the page that was asked and how many there are", () => {
    const page = pageOfNotices(list, state({ page: 2, size: 2 }), "es");
    expect(page.rows.map((item) => item.id)).toEqual(["1"]);
    expect(page.total).toBe(3);
  });
});

it("lists the types there are and reads the ones of a project", () => {
  expect(typesOf([])).toEqual([]);
  expect(nameToWords("ORDER_UPDATES")).toBe("Order updates");
  expect(nameToWords("notificationEmail")).toBe("Notification email");
});
