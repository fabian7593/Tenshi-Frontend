import { describe, expect, it } from "vitest";
import { fakeIo } from "./helpers";
import { galleryHash, GALLERY_SOURCES, MANIFEST, runDocs } from "./docs";
import { previewEnvironment, runPreview } from "./preview";

describe("preview", () => {
  it("turns the flags into TENSHI_FRONTEND__* variables and starts the dev server on its own build folder", () => {
    const calls: { file: string; args: readonly string[]; env: Record<string, string> }[] = [];
    const { io, out } = fakeIo(
      {},
      {
        run: (file, args, env) => {
          calls.push({ file, args, env: { ...env } });
          return 0;
        },
      },
    );
    expect(runPreview(["--template=halo", "--mobile-navigation=drawer"], io)).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args).toEqual(["scripts/dev.mjs"]);
    expect(calls[0]?.env).toMatchObject({
      PORT: "3401",
      TENSHI_FRONTEND_DIST_DIR: ".next-preview",
      TENSHI_FRONTEND__BRAND__TEMPLATE: "halo",
      TENSHI_FRONTEND__LAYOUT__MOBILE_NAVIGATION: "drawer",
    });
    expect(out.join("\n")).toContain("template halo, mobile navigation drawer");
  });

  it("stops on a combination that is not valid, a bad port and the ports of other services", () => {
    const { io, err } = fakeIo({}, { run: () => 0 });
    expect(runPreview(["--template=neonx"], io)).toBe(1);
    expect(err.join("\n")).toContain("BRAND.TEMPLATE");
    expect(runPreview(["--port=abc"], io)).toBe(2);
    expect(runPreview(["--port=3300"], io)).toBe(2);
    expect(runPreview(["--port=3001"], io)).toBe(2);
    expect(runPreview([], fakeIo().io)).toBe(1);
    expect(runPreview([], fakeIo({ "/project/tenshi-frontend-config.json": "{" }).io)).toBe(1);
  });

  it("builds the environment from the flags that were given", () => {
    expect(previewEnvironment(["--radius=full", "--port=3333", "--name=Acme"])).toEqual({
      PORT: "3333",
      TENSHI_FRONTEND_DIST_DIR: ".next-preview",
      TENSHI_FRONTEND__BRAND__RADIUS: "full",
      TENSHI_FRONTEND__BRAND__NAME: "Acme",
    });
  });
});

describe("docs screenshots", () => {
  const sources = Object.fromEntries(
    GALLERY_SOURCES.map((file) => [`/project/${file}`, `content of ${file}`]),
  );

  it("is up to date when the manifest has the hash of the sources, and stale otherwise", () => {
    const base = fakeIo(sources);
    const hash = galleryHash(base.io);
    const fresh = fakeIo({ ...sources, [`/project/${MANIFEST}`]: JSON.stringify({ hash }) });
    expect(runDocs(["screenshots", "--check"], fresh.io)).toBe(0);
    const changed = fakeIo({
      ...sources,
      "/project/src/styles/tokens.css": "other",
      [`/project/${MANIFEST}`]: JSON.stringify({ hash }),
    });
    expect(runDocs(["screenshots", "--check"], changed.io)).toBe(1);
    expect(changed.err.join("\n")).toContain("older than the templates");
    expect(runDocs(["screenshots", "--check"], base.io)).toBe(1);
    const broken = fakeIo({ ...sources, [`/project/${MANIFEST}`]: "{" });
    expect(runDocs(["screenshots", "--check"], broken.io)).toBe(1);
  });

  it("ignores line endings and runs the script without --check", () => {
    const lf = fakeIo({ "/project/src/styles/tokens.css": "a\nb" });
    const crlf = fakeIo({ "/project/src/styles/tokens.css": "a\r\nb" });
    expect(galleryHash(lf.io)).toBe(galleryHash(crlf.io));
    const calls: string[][] = [];
    const { io } = fakeIo(
      {},
      {
        run: (_file, args) => {
          calls.push([...args]);
          return 0;
        },
      },
    );
    expect(runDocs(["screenshots"], io)).toBe(0);
    expect(calls[0]).toContain("scripts/docs-screenshots.ts");
    expect(calls[0]).not.toContain("--compare");
    // `--compare` takes the screenshots to a temporary folder: the script gets the flag, the repository is not touched
    expect(runDocs(["screenshots", "--compare"], io)).toBe(0);
    expect(calls[1]).toContain("--compare");
    expect(runDocs(["screenshots"], fakeIo().io)).toBe(1);
    expect(runDocs(["other"], io)).toBe(2);
  });
});
