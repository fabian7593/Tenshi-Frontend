import { describe, expect, it } from "vitest";
import { fileNameOf } from "./save-file";

describe("the name of a downloaded file", () => {
  it("is the real one with its accents, else the plain one, else the fallback", () => {
    expect(
      fileNameOf(
        "attachment; filename=\"Pol_tica.pdf\"; filename*=UTF-8''Pol%C3%ADtica%20%281%29.pdf",
        "x",
      ),
    ).toBe("Política (1).pdf");
    expect(fileNameOf('attachment; filename="policy.pdf"', "x")).toBe("policy.pdf");
    expect(fileNameOf(null, "file")).toBe("file");
  });

  it("never has a path, nor breaks with a name badly written", () => {
    expect(fileNameOf("attachment; filename*=UTF-8''..%2F..%2Fetc%2Fpasswd", "x")).toBe(
      ".._.._etc_passwd",
    );
    expect(fileNameOf("attachment; filename=\"a.txt\"; filename*=UTF-8''%E0%A4%A", "x")).toBe(
      "a.txt",
    );
  });
});
