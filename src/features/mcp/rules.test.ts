import { describe, expect, it } from "vitest";
import {
  choicesOf,
  clientLabelOf,
  dayOf,
  defaultEndDay,
  endDayLimits,
  expiresAtOf,
  isHeaderName,
  isServerUrl,
  mcpUrlOf,
  pasteBlocksOf,
  serverLabelOf,
  serverNameOf,
  toolCountOf,
  toolsBodyOf,
  usableCount,
  type ServerView,
  type TokenView,
} from "./rules";

const NOW = new Date(2026, 11, 20, 10, 30, 0);

describe("the end date of a key", () => {
  it("goes from today to the most the app allows, 30 days by default", () => {
    expect(endDayLimits(NOW, 90)).toEqual({ min: "2026-12-20", max: "2027-03-20" });
    expect(defaultEndDay(NOW, 90)).toBe("2027-01-19");
    expect(defaultEndDay(NOW, 7)).toBe("2026-12-27");
  });

  it("ends at the end of the chosen day, never after what the app allows", () => {
    const end = expiresAtOf("2027-01-19", NOW, 90);
    expect(end).toBe(new Date(2027, 0, 19, 23, 59, 59).toISOString());
    // The last day allowed ends a minute before the limit of the backend
    const last = expiresAtOf("2027-03-20", NOW, 90);
    expect(last).toBe(new Date(NOW.getTime() + 90 * 86_400_000 - 60_000).toISOString());
  });

  it("refuses a day that is not one, in the past or too far", () => {
    for (const day of ["", "tomorrow", "2027-02-30", "2026-12-19", "2027-03-21"]) {
      expect(expiresAtOf(day, NOW, 90)).toBeNull();
    }
    expect(expiresAtOf("2026-12-20", NOW, 90)).toBe(
      new Date(2026, 11, 20, 23, 59, 59).toISOString(),
    );
    expect(dayOf(NOW)).toBe("2026-12-20");
  });
});

describe("the blocks to paste", () => {
  it("uses the address the backend says, else the API of the web", () => {
    expect(mcpUrlOf("https://api.example.com/mcp", "http://backend:3000")).toBe(
      "https://api.example.com/mcp",
    );
    expect(mcpUrlOf(null, "http://localhost:3000/")).toBe("http://localhost:3000/mcp");
  });

  it("names the app by its address", () => {
    expect(serverLabelOf("https://api.acme.com/mcp")).toBe("acme");
    expect(serverLabelOf("https://www.my-shop.example/mcp")).toBe("my-shop");
    expect(serverLabelOf("http://localhost:3000/mcp")).toBe("localhost");
    expect(serverLabelOf("http://127.0.0.1:3000/mcp")).toBe("my-app");
    expect(serverLabelOf("not an address")).toBe("my-app");
  });

  it("puts the key where each assistant reads it", () => {
    const blocks = pasteBlocksOf("https://api.acme.com/mcp", "tmcp_secret", "acme");
    expect(JSON.parse(blocks.claude)).toEqual({
      mcpServers: {
        acme: {
          command: "npx",
          args: [
            "-y",
            "mcp-remote",
            "https://api.acme.com/mcp",
            "--header",
            "Authorization:${AUTH_HEADER}",
          ],
          env: { AUTH_HEADER: "Bearer tmcp_secret" },
        },
      },
    });
    expect(JSON.parse(blocks.cursor)).toEqual({
      mcpServers: {
        acme: {
          url: "https://api.acme.com/mcp",
          headers: { Authorization: "Bearer tmcp_secret" },
        },
      },
    });
    expect(JSON.parse(blocks.openai)).toMatchObject({
      type: "mcp",
      server_url: "https://api.acme.com/mcp",
      require_approval: "always",
    });
  });
});

describe("where a key was last used", () => {
  it("says the product when it is a known one, else the name the assistant gave", () => {
    expect(clientLabelOf("claude-ai")).toBe("Claude");
    expect(clientLabelOf("cursor-vscode")).toBe("Cursor");
    expect(clientLabelOf("openai-mcp")).toBe("ChatGPT");
    expect(clientLabelOf("my-own-client")).toBe("my-own-client");
    expect(clientLabelOf(null)).toBeNull();
    expect(clientLabelOf("  ")).toBeNull();
  });

  it("counts only the keys that work", () => {
    const key = (status: TokenView["status"]): TokenView => ({
      id: 1,
      name: "x",
      status,
      expiresAt: "",
      lastUsedAt: null,
      lastClient: null,
      createdAt: "",
    });
    expect(usableCount([key("active"), key("revoked"), key("expired"), key("active")])).toBe(2);
  });
});

describe("the servers of the AI tools", () => {
  it("turns a typed name into a name the backend accepts", () => {
    expect(serverNameOf("Our Docs")).toBe("our_docs");
    expect(serverNameOf("1 Tickets-Desk!")).toBe("tickets_desk");
    expect(serverNameOf("Documentación")).toBe("documentacion");
    expect(serverNameOf("a".repeat(30))).toHaveLength(20);
  });

  it("checks the address and the header of the key", () => {
    expect(isServerUrl("https://docs.example.com/mcp")).toBe(true);
    expect(isServerUrl("ftp://docs.example.com")).toBe(false);
    expect(isServerUrl("https://user:pass@docs.example.com")).toBe(false);
    expect(isServerUrl("docs.example.com")).toBe(false);
    expect(isHeaderName("X-Api-Key")).toBe(true);
    expect(isHeaderName("Content-Type")).toBe(false);
    expect(isHeaderName("bad header")).toBe(false);
  });

  const server: Pick<ServerView, "tools" | "offered"> = {
    tools: [
      { name: "search", approval: false, synced: true, description: "Searches" },
      { name: "old", approval: true, synced: false, description: null },
    ],
    offered: [
      { name: "search", description: "Searches", refused: null, allowed: true },
      { name: "write", description: "Writes", refused: null, allowed: false },
      { name: "bad", description: "x", refused: "instructions for the model", allowed: false },
    ],
  };

  it("offers every tool, keeps the allowed ones the server dropped, and a new one asks a person first", () => {
    const choices = choicesOf(server);
    expect(choices.map((c) => [c.name, c.allowed, c.approval, c.gone])).toEqual([
      ["search", true, false, false],
      ["write", false, true, false],
      ["bad", false, true, false],
      ["old", true, true, true],
    ]);
    const chosen = choices.map((c) =>
      c.name === "write" || c.name === "bad" ? { ...c, allowed: true } : c,
    );
    expect(toolsBodyOf(chosen)).toEqual([
      { name: "search", approval: false },
      { name: "write", approval: true },
      { name: "old", approval: true },
    ]);
    expect(toolCountOf(server)).toEqual({ allowed: 1, offered: 2 });
  });
});
