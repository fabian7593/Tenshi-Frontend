import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import es from "./messages/es.json";
import { actionInWords } from "./words";

describe("actionInWords", () => {
  const t = createTranslator({ locale: "es", messages: es, namespace: "audit" });
  const say = (action: string, entity = "") => actionInWords(t as never, { action, entity });

  it("says each action with its own sentence", () => {
    expect(say("user.logged_in")).toBe("Entró");
    expect(say("user.role_changed")).toBe("Cambió el rol");
  });

  it("joins what was done with the thing, also for the changes of a table", () => {
    expect(say("plan.updated")).toBe("Cambió: plan");
    expect(say("entity.updated", "UserNotification")).toBe("Cambió: aviso");
    expect(say("entity.created", "User")).toBe("Creó: cuenta");
  });

  it("an action of a project without a text reads as words, never as a code", () => {
    expect(say("entity.deleted", "WarehouseShelf")).toBe("Borró: warehouse shelf");
    expect(say("order.shipped_late")).toBe("order shipped late");
  });
});
