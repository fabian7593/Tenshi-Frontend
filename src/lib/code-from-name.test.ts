import { describe, expect, it } from "vitest";
import { codeFromName } from "./code-from-name";

describe("codeFromName", () => {
  it("makes a code from the words a person writes", () => {
    expect(codeFromName("Atención al cliente", "role")).toBe("atencion_al_cliente");
    expect(codeFromName("  Ventas — Norte 2 ", "role")).toBe("ventas_norte_2");
  });
  it("uses the fallback for a name without letters or digits, and numbers the taken ones", () => {
    expect(codeFromName("営業", "role")).toBe("role");
    expect(codeFromName("営業", "role", 3)).toBe("role_3");
    expect(codeFromName("Soporte", "role", 2)).toBe("soporte_2");
  });
  it("never passes the maximum, with the number too", () => {
    expect(codeFromName("a".repeat(100), "role", 12)).toHaveLength(60);
  });
});
