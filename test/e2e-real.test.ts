import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import contract from "../contract/openapi.json";
import { loadRealSetup, parseEnvFile } from "../e2e/real/config";
import { assertMatchesContract, validate, type OpenApi } from "../e2e/real/schema";

const spec: OpenApi = {
  paths: {
    "/thing": {
      get: {
        responses: {
          "200": {
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/Thing" } },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      Thing: {
        type: "object",
        required: ["id", "active"],
        properties: {
          id: { type: "integer" },
          active: { type: "boolean" },
          note: { type: ["string", "null"] },
          kind: { type: "string", enum: ["a", "b"] },
          tags: { type: "array", items: { type: "string" } },
          owner: { $ref: "#/components/schemas/Owner" },
        },
      },
      Owner: { type: "object", required: ["name"], properties: { name: { type: "string" } } },
    },
  },
};

describe("the validator of the contract", () => {
  const thing = { id: 1, active: true, note: null, kind: "a", tags: ["x"], owner: { name: "Ana" } };

  it("accepts an answer that fits", () => {
    expect(validate(spec, spec.components?.schemas?.Thing ?? {}, thing)).toEqual([]);
  });

  it("refuses 0 and 1 where the contract says boolean", () => {
    const found = validate(spec, spec.components?.schemas?.Thing ?? {}, { ...thing, active: 1 });
    expect(found).toEqual([{ path: "$.active", message: "expected boolean, got integer 1" }]);
  });

  it("names the missing field, the wrong value of an enum, an item and a nested field", () => {
    const found = validate(spec, spec.components?.schemas?.Thing ?? {}, {
      active: false,
      kind: "z",
      tags: ["x", 2],
      owner: {},
    });
    expect(found.map((item) => item.path).sort()).toEqual(
      ["$.id", "$.kind", "$.owner.name", "$.tags[1]"].sort(),
    );
  });

  it("reads anyOf, nullable and allOf", () => {
    const either = { anyOf: [{ type: "string" }, { type: "integer" }] };
    expect(validate(spec, either, 3)).toEqual([]);
    expect(validate(spec, either, true)).not.toEqual([]);
    expect(validate(spec, { type: "string", nullable: true }, null)).toEqual([]);
    const both = {
      allOf: [{ type: "object", required: ["a"] }, { properties: { b: { type: "integer" } } }],
    };
    expect(validate(spec, both, { a: 1, b: "x" })).toEqual([
      { path: "$.b", message: 'expected integer, got string "x"' },
    ]);
  });

  it("throws one error that says where, and fails on a route the contract does not know", () => {
    expect(() => {
      assertMatchesContract(spec, { path: "/thing" }, { id: "1", active: true });
    }).toThrow(/GET \/thing \(200\) does not match the contract[\s\S]*\$\.id: expected integer/);
    expect(() => {
      assertMatchesContract(spec, { path: "/nothing" }, {});
    }).toThrow(/no GET \/nothing/);
  });

  it("works on the real contract of the project", () => {
    const real = contract as unknown as OpenApi;
    const bad = { status: { id: 1, message: "ok", http_code: 200 }, data: { tenancy: 7 } };
    expect(() => {
      assertMatchesContract(real, { path: "/me/context" }, bad);
    }).toThrow(/does not match the contract/);
  });
});

describe("the settings of the real end-to-end run", () => {
  it("reads a KEY=value file without printing anything", () => {
    expect(parseEnvFile('# a comment\nA=1\n\nB = "two words"\nC=\nbad line\nD=x=y\n')).toEqual({
      A: "1",
      B: "two words",
      C: "",
      D: "x=y",
    });
  });

  it("says what is missing and does not fail", () => {
    const setup = loadRealSetup({});
    expect(setup.ready).toBe(false);
    if (!setup.ready) {
      expect(setup.missing).toHaveLength(2);
      expect(setup.message).toContain("TENSHI_BACKEND_DIR");
      expect(setup.message).toContain("TENSHI_E2E_REAL_ENV");
    }
  });

  it("is ready with a backend folder and a complete file, and the code sets the return addresses", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tenshi-real-"));
    try {
      writeFileSync(path.join(dir, "package.json"), "{}");
      const file = path.join(dir, "real.env");
      const values = [
        "TENSHI_PORT=4999",
        "TENSHI_SECRET_API_KEY=k".padEnd(40, "k"),
        "TENSHI_FRONTEND_SESSION_KEYS=e1:abc",
        "TENSHI_SUPER_ADMIN_EMAIL=admin@example.com",
        "TENSHI_SUPER_ADMIN_PASSWORD=not-a-real-password",
        "TENSHI__EMAIL__OUTBOX_DIR=./outbox",
        "TENSHI__COMPANY__FRONT_END_HOST=http://localhost:3999",
        "TENSHI__PAYMENTS__RETURN_URL=http://elsewhere.example/return",
        "TENSHI_TRUSTED_PROXY_KEY=".padEnd(60, "p"),
      ];
      writeFileSync(file, values.join("\n"));
      const setup = loadRealSetup({ TENSHI_BACKEND_DIR: dir, TENSHI_E2E_REAL_ENV: file });
      expect(setup.ready).toBe(true);
      if (setup.ready) {
        expect(setup.apiUrl).toBe("http://localhost:4999");
        expect(setup.webPort).toBe(3999);
        expect(setup.backendEnv.TENSHI__PAYMENTS__RETURN_URL).toBe(
          "http://localhost:3999/billing/return",
        );
        expect(setup.backendEnv.TENSHI__PAYMENTS__CANCEL_URL).toBe(
          "http://localhost:3999/billing/plans?canceled=1",
        );
        expect(setup.backendEnv.TENSHI__SERVER__RATE_LIMIT__MAX_REQUESTS).toBe("100000");
        // The renewals run every minute, and the records of the test domains come from a file next to the outbox
        expect(setup.backendEnv.TENSHI__PLANS__MAINTENANCE_INTERVAL_MINUTES).toBe("1");
        expect(setup.backendEnv.E2E_DNS_RECORDS).toBe(
          path.join(path.resolve(dir), "outbox", "dns-records.json"),
        );
        expect(setup.backendEnv.NODE_OPTIONS).toMatch(/^--require ".*\/dns-preload\.cjs"$/);
        expect(setup.outboxDir).toBe(path.join(path.resolve(dir), "outbox"));
        expect(setup.webEnv.TENSHI_API_URL).toBe("http://localhost:4999");
        // The key of the file goes to the web under the name the web reads
        expect(setup.trustedProxyKey).toBe("p".repeat(35));
        expect(setup.webEnv.TENSHI_FRONTEND_TRUSTED_PROXY_KEY).toBe("p".repeat(35));
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("runs without the proxy key when the file has none", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tenshi-real-"));
    try {
      writeFileSync(path.join(dir, "package.json"), "{}");
      const file = path.join(dir, "real.env");
      writeFileSync(
        file,
        [
          "TENSHI_PORT=4998",
          "TENSHI_SECRET_API_KEY=x",
          "TENSHI_FRONTEND_SESSION_KEYS=e1:abc",
          "TENSHI_SUPER_ADMIN_EMAIL=a@example.com",
          "TENSHI_SUPER_ADMIN_PASSWORD=p",
          "TENSHI__EMAIL__OUTBOX_DIR=./o",
        ].join("\n"),
      );
      const setup = loadRealSetup({ TENSHI_BACKEND_DIR: dir, TENSHI_E2E_REAL_ENV: file });
      expect(setup.ready && setup.trustedProxyKey).toBeNull();
      expect(setup.ready && "TENSHI_FRONTEND_TRUSTED_PROXY_KEY" in setup.webEnv).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses a port that belongs to another project", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tenshi-real-"));
    try {
      writeFileSync(path.join(dir, "package.json"), "{}");
      const file = path.join(dir, "real.env");
      writeFileSync(
        file,
        [
          "TENSHI_PORT=3300",
          "TENSHI_SECRET_API_KEY=x",
          "TENSHI_FRONTEND_SESSION_KEYS=e1:abc",
          "TENSHI_SUPER_ADMIN_EMAIL=a@example.com",
          "TENSHI_SUPER_ADMIN_PASSWORD=p",
          "TENSHI__EMAIL__OUTBOX_DIR=./o",
        ].join("\n"),
      );
      const setup = loadRealSetup({ TENSHI_BACKEND_DIR: dir, TENSHI_E2E_REAL_ENV: file });
      expect(setup.ready).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
