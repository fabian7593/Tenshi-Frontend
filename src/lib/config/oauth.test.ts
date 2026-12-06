import { describe, expect, it } from "vitest";
import {
  capitalizeProvider,
  isOAuthProviderName,
  OAUTH_ERROR_CODES,
  OAUTH_RETURN_PATHS,
  oauthErrorCode,
  oauthReturnPath,
  resolveOAuthProviders,
} from "./oauth";

describe("the name of a provider", () => {
  it("follows the pattern of the backend: 2 to 30 of a-z, 0-9, _ and -, starting with a letter or digit", () => {
    for (const good of ["google", "keycloak", "my-sso", "acme_id", "a1", "9lives", "x".repeat(30)])
      expect(isOAuthProviderName(good), good).toBe(true);
    for (const bad of [
      "a",
      "x".repeat(31),
      "-acme",
      "_acme",
      "Google",
      "acme sso",
      "a/b",
      "../x",
      "",
    ])
      expect(isOAuthProviderName(bad), bad).toBe(false);
  });

  it("refuses the names the backend keeps for its routes", () => {
    for (const reserved of [
      "identities",
      "exchange",
      "link",
      "start",
      "callback",
      "confirm",
      "unlink",
    ])
      expect(isOAuthProviderName(reserved), reserved).toBe(false);
  });

  it("writes a label with a capital letter", () => {
    expect(capitalizeProvider("keycloak")).toBe("Keycloak");
    expect(capitalizeProvider("")).toBe("");
  });
});

describe("the list of providers to show", () => {
  it("is what the backend offers, valid names only, each once", () => {
    expect(resolveOAuthProviders(["github", "keycloak", "github", "No Good"], null)).toEqual([
      "github",
      "keycloak",
    ]);
  });

  it("is narrowed by the list of the environment, never widened", () => {
    expect(resolveOAuthProviders(["github", "google", "keycloak"], ["google", "linkedin"])).toEqual(
      ["google"],
    );
    expect(resolveOAuthProviders(["github"], [])).toEqual([]);
  });

  it("falls back to the list of the environment only when the backend said nothing", () => {
    expect(resolveOAuthProviders(undefined, ["google", "BAD"])).toEqual(["google"]);
    expect(resolveOAuthProviders(undefined, null)).toEqual([]);
    expect(resolveOAuthProviders([], ["google"])).toEqual([]);
  });
});

describe("the closed lists", () => {
  it("lets back only the pages of the list, never a path that came from the browser", () => {
    for (const path of OAUTH_RETURN_PATHS) expect(oauthReturnPath(path)).toBe(path);
    for (const bad of [
      "/app",
      "//evil.example",
      "https://evil.example",
      "/welcome/../x",
      "/welcome?x=1",
      "/Welcome",
      "",
      null,
      undefined,
    ])
      expect(oauthReturnPath(bad), String(bad)).toBeNull();
  });

  it("knows each code of the list and turns any other into the generic one", () => {
    for (const code of OAUTH_ERROR_CODES) expect(oauthErrorCode(code)).toBe(code);
    for (const other of [
      "provider_error",
      "invalid_state",
      "<script>",
      "failed",
      "",
      null,
      undefined,
    ])
      expect(oauthErrorCode(other), String(other)).toBe("generic");
  });
});
