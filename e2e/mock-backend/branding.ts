import { randomBytes } from "node:crypto";
import { forbidden, invalid, ok, refuse, type CompaniesMock, type CompanyCall } from "./companies";
import type { Call, Reply } from "./platform";
import { levelOf, tenancyState } from "./tenancy-state";

/**
 * The branding of a company in the mock, answering like backend 2.1l.1: read and change (`GET`, `PUT
 * /organization/branding`), the logo from a finished upload, the public read by slug and the logo file. The rules are
 * the real ones: the switch and the plan together decide the level, the contrast of the accent is judged on both
 * themes (`400 low_contrast` with the detail of each), a slug is unique and a slug given up waits 90 days. A minimal
 * tus server (`/uploads/files`) lets the web upload a logo. Test-only; the state is rebuilt by `reset`.
 */

const MAX_BYTES = 512 * 1024;
const MIN_PIXELS = 64;
const MAX_PIXELS = 2048;
const WAIT_DAYS = 90;
const RESERVED = new Set(["admin", "api", "app", "www", "login"]);
const BACKGROUNDS = { light: "#ffffff", dark: "#17131f" } as const;

interface Logo {
  file: string;
  type: string;
  width: number;
  height: number;
  bytes: Buffer;
}
interface Brand {
  displayName: string | null;
  accent: string | null;
  hidePoweredBy: boolean;
  slug: string | null;
  logo: Logo | null;
}
interface Upload {
  id: string;
  owner: string;
  length: number;
  name: string;
  bytes: Buffer;
  complete: boolean;
}

// ---- the contrast of WCAG 2.x, as the backend works it out ----
const channel = (value: number): number => {
  const unit = value / 255;
  return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
};
const rgbOf = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const luminance = (hex: string): number => {
  const [r, g, b] = rgbOf(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
const ratio = (a: string, b: string): number => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
};
const round2 = (value: number): number => Math.round(value * 100) / 100;

const normalize = (text: unknown): string | null => {
  if (typeof text !== "string") return null;
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (match === null) return null;
  const hex = (match[1] ?? "").toLowerCase();
  return `#${hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex}`;
};

const contrastOf = (accent: string) => {
  const themes = (["light", "dark"] as const).map((theme) => {
    const value = ratio(accent, BACKGROUNDS[theme]);
    const passes = value >= 3;
    return {
      theme,
      background: BACKGROUNDS[theme],
      ratio: round2(value),
      required: 3,
      ok: passes,
      reason: passes ? null : theme === "light" ? "too_light" : "too_dark",
    };
  });
  const black = ratio(accent, "#000000");
  const white = ratio(accent, "#ffffff");
  const on = {
    color: black >= white ? "#000000" : "#ffffff",
    ratio: round2(Math.max(black, white)),
    required: 4.5,
    ok: Math.max(black, white) >= 4.5,
  };
  return { themes, on, ok: themes.every((item) => item.ok) && on.ok };
};

/** The size of a PNG from its header, the width and height of a picture the mock cannot read: 100 by 100. */
const imageOf = (
  bytes: Buffer,
): { type: string; ext: string; width: number; height: number } | null => {
  if (
    bytes.length > 24 &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return {
      type: "image/png",
      ext: "png",
      width: bytes.readUInt32BE(16),
      height: bytes.readUInt32BE(20),
    };
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return { type: "image/jpeg", ext: "jpg", width: 100, height: 100 };
  if (
    bytes.length > 12 &&
    bytes.subarray(0, 4).toString() === "RIFF" &&
    bytes.subarray(8, 12).toString() === "WEBP"
  )
    return { type: "image/webp", ext: "webp", width: 100, height: 100 };
  return null;
};

const slugify = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

export function createBrandingMock(
  companies: CompaniesMock,
  /** `custom_domain` of the page of the brand (the mock of the domains). */
  customDomain: (id: string) => unknown = () => null,
) {
  let brands = new Map<string, Brand>();
  let uploads = new Map<string, Upload>();
  /** Slugs given up: the slug, who had it and when. */
  let retired: { slug: string; organizationId: string; at: number }[] = [];
  const store = companies.store;

  const reset = () => {
    brands = new Map();
    uploads = new Map();
    retired = [];
  };

  /** The branding a company saved; a company gets its slug from its name the first time it is read. */
  const brandOf = (id: string): Brand => {
    let brand = brands.get(id);
    if (brand === undefined) {
      const name = store.company(id)?.name ?? id;
      let slug = slugify(name);
      const taken = (value: string) =>
        [...brands.entries()].some(([other, item]) => other !== id && item.slug === value);
      if (slug.length < 3 || taken(slug)) slug = `${slug}-${id.slice(-4)}`.replace(/^-/, "");
      brand = { displayName: null, accent: null, hidePoweredBy: false, slug, logo: null };
      brands.set(id, brand);
    }
    return brand;
  };

  const logoUrl = (logo: Logo | null): string | null =>
    logo === null ? null : `/organization/branding/logo_file/${logo.file}`;

  const switchOn = (): boolean => tenancyState.branding !== "off";

  /** What the brand of a company says for `/me/context`; a workspace the agency covers wears the agency's brand. */
  const appliedOf = (id: string | null) => {
    if (id === null || !switchOn()) return null;
    const company = store.company(id);
    if (company === undefined) return null;
    const parent = company.parentId ?? null;
    const source =
      parent !== null &&
      company.transferred !== true &&
      tenancyState.subAccounts &&
      levelOf(parent) === "white_label"
        ? parent
        : id;
    const level = levelOf(source);
    if (level === "none") return null;
    const brand = brandOf(source);
    return {
      display_name: brand.displayName ?? store.company(source)?.name ?? "",
      logo_url: logoUrl(brand.logo),
      accent_color: brand.accent,
      hide_powered_by: level === "white_label" && brand.hidePoweredBy,
    };
  };

  const view = (id: string) => {
    const company = store.company(id);
    const brand = brandOf(id);
    const level = levelOf(id);
    const plan = tenancyState.plan[id] ?? tenancyState.defaultPlan;
    return {
      mode: tenancyState.branding === "white_label" ? "white_label" : "basic",
      level,
      applied: level !== "none",
      plan: company?.planName.toLowerCase() ?? null,
      plan_name: company?.planName ?? null,
      features: { branding: plan !== "none", white_label: plan === "white_label" },
      name: company?.name ?? "",
      display_name: brand.displayName,
      accent_color: brand.accent,
      hide_powered_by: brand.hidePoweredBy,
      slug: tenancyState.branding === "white_label" ? brand.slug : null,
      logo:
        brand.logo === null
          ? null
          : {
              url: logoUrl(brand.logo),
              content_type: brand.logo.type,
              width: brand.logo.width,
              height: brand.logo.height,
            },
      on_accent:
        brand.accent === null
          ? null
          : { color: contrastOf(brand.accent).on.color, ratio: contrastOf(brand.accent).on.ratio },
      limits: {
        logo: {
          max_bytes: MAX_BYTES,
          min_pixels: MIN_PIXELS,
          max_pixels: MAX_PIXELS,
          content_types: ["image/png", "image/jpeg", "image/webp"],
        },
        slug: { min_length: 3, max_length: 40, wait_days: WAIT_DAYS },
        accent: {
          min_contrast: 3,
          on_accent_min_contrast: 4.5,
          light_background: BACKGROUNDS.light,
          dark_background: BACKGROUNDS.dark,
        },
      },
      logo_uploads_available: tenancyState.uploads,
      custom_domain: customDomain(id),
    };
  };

  /** What a visitor sees of a white label company, before signing in. */
  const visitorView = (id: string) => {
    const brand = brandOf(id);
    return {
      display_name: brand.displayName ?? store.company(id)?.name ?? "",
      logo_url: logoUrl(brand.logo),
      accent_color: brand.accent,
      hide_powered_by: brand.hidePoweredBy,
    };
  };

  const noFeature = (id: string, feature: "branding" | "white_label"): Reply =>
    refuse(402, "feature_not_in_plan", {
      feature,
      plan: store.company(id)?.planName.toLowerCase() ?? null,
      plan_name: store.company(id)?.planName ?? null,
      upgrade_available: true,
    });

  /** The slug checks of a change: the format, the reserved words, another company's slug and a slug given up. */
  const slugProblem = (id: string, slug: string): Reply | null => {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slug.length > 40)
      return invalid("slug", "format");
    if (RESERVED.has(slug)) {
      return {
        status: 400,
        body: {
          status: { id: 400, message: "Bad Request", http_code: 400 },
          data: { errors: [{ field: "slug", code: "invalid", params: { reason: "reserved" } }] },
          info: null,
        },
      };
    }
    for (const [other, brand] of brands) {
      if (other !== id && brand.slug === slug) {
        return {
          status: 409,
          body: {
            status: { id: 409, message: "Conflict", http_code: 409 },
            data: { reason: "slug_taken", errors: [{ field: "slug", code: "duplicate" }] },
            info: "INTERNAL-ONLY uq_slug",
          },
        };
      }
    }
    const waiting = retired.find((item) => item.slug === slug && item.organizationId !== id);
    if (waiting !== undefined) {
      const free = waiting.at + WAIT_DAYS * 86_400_000;
      if (free > Date.now()) {
        return {
          status: 409,
          body: {
            status: { id: 409, message: "Conflict", http_code: 409 },
            data: {
              reason: "slug_retired",
              available_at: new Date(free).toISOString(),
              errors: [{ field: "slug", code: "duplicate", params: { reason: "retired" } }],
            },
            info: "INTERNAL-ONLY retired",
          },
        };
      }
    }
    return null;
  };

  const change = (id: string, body: Record<string, unknown>): Reply => {
    const keys = ["display_name", "accent_color", "hide_powered_by", "slug"].filter(
      (key) => key in body,
    );
    if (keys.length === 0) return invalid("display_name", "required");
    const plan = tenancyState.plan[id] ?? tenancyState.defaultPlan;
    // The plan feature comes first: a company below its plan saves nothing
    if (plan === "none") return noFeature(id, "branding");
    const brand = brandOf(id);
    const next = { ...brand };
    if ("display_name" in body) {
      if (body.display_name === null) next.displayName = null;
      else if (typeof body.display_name !== "string" || body.display_name.trim() === "")
        return invalid("display_name", "required");
      else if (body.display_name.trim().length > 80)
        return invalid("display_name", "too_long", { max: 80 });
      else next.displayName = body.display_name.trim();
    }
    if ("accent_color" in body) {
      if (body.accent_color === null) next.accent = null;
      else {
        const accent = normalize(body.accent_color);
        if (accent === null) return invalid("accent_color", "format");
        const verdict = contrastOf(accent);
        if (!verdict.ok) {
          return {
            status: 400,
            body: {
              status: { id: 400, message: "Bad Request", http_code: 400 },
              data: {
                reason: "low_contrast",
                field: "accent_color",
                errors: [
                  { field: "accent_color", code: "invalid", params: { reason: "low_contrast" } },
                ],
                details: verdict.themes,
                on_accent: verdict.on,
              },
              info: "INTERNAL-ONLY WCAG",
            },
          };
        }
        next.accent = accent;
      }
    }
    const whiteLabelFields = "hide_powered_by" in body || "slug" in body;
    if (whiteLabelFields) {
      if (tenancyState.branding !== "white_label") return refuse(404, "white_label_off");
      if (plan !== "white_label") return noFeature(id, "white_label");
      if ("hide_powered_by" in body) next.hidePoweredBy = body.hide_powered_by === true;
      if ("slug" in body) {
        if (typeof body.slug !== "string") return invalid("slug", "required");
        const slug = body.slug.trim();
        if (slug !== brand.slug) {
          const problem = slugProblem(id, slug);
          if (problem !== null) return problem;
          if (brand.slug !== null)
            retired.push({ slug: brand.slug, organizationId: id, at: Date.now() });
          next.slug = slug;
        }
      }
    }
    brands.set(id, next);
    return ok(view(id), "Change the branding");
  };

  const setLogo = (id: string, who: CompanyCall, body: Record<string, unknown>): Reply => {
    if (!tenancyState.uploads) return refuse(404, "uploads_off");
    if (levelOf(id) === "none") return noFeature(id, "branding");
    const upload = typeof body.upload_id === "string" ? uploads.get(body.upload_id) : undefined;
    const problem = (reason: string, params: Record<string, number> = {}): Reply => ({
      status: 400,
      body: {
        status: { id: 400, message: "Bad Request", http_code: 400 },
        data: {
          errors: [
            {
              field: "upload_id",
              code:
                reason === "not_complete" || reason === "unsupported_type"
                  ? "invalid"
                  : "out_of_range",
              params: { reason, ...params },
            },
          ],
        },
        info: "INTERNAL-ONLY upload",
      },
    });
    if (upload === undefined || upload.owner !== who.user.email)
      return invalid("upload_id", "not_found");
    if (!upload.complete) return problem("not_complete");
    if (upload.bytes.length > MAX_BYTES) return problem("file_size", { max: MAX_BYTES });
    const image = imageOf(upload.bytes);
    if (image === null) return problem("unsupported_type");
    if (
      image.width < MIN_PIXELS ||
      image.height < MIN_PIXELS ||
      image.width > MAX_PIXELS ||
      image.height > MAX_PIXELS
    )
      return problem("dimensions", { min: MIN_PIXELS, max: MAX_PIXELS });
    const brand = brandOf(id);
    brands.set(id, {
      ...brand,
      logo: {
        file: `${randomBytes(12).toString("hex")}.${image.ext}`,
        type: image.type,
        width: image.width,
        height: image.height,
        bytes: upload.bytes,
      },
    });
    return ok(view(id), "Set the logo");
  };

  return {
    reset,
    appliedOf,
    /** The seeded state a test may read. */
    slugOf: (id: string): string | null => brandOf(id).slug,
    /** A finished upload of [owner] by its tus id (the extraction of the text of a source reads it), or null. */
    finishedUpload: (id: string, owner: string): { name: string } | null => {
      const upload = uploads.get(id);
      return upload?.complete === true && upload.owner === owner ? { name: upload.name } : null;
    },

    /** The routes of the branding of the company of the token. */
    route(call: Call, who: CompanyCall): Reply | null {
      const { method, path, body } = call;
      if (path.startsWith("/uploads/files")) return tus(call, who);
      if (!path.startsWith("/organization/branding")) return null;
      if (
        path === "/organization/branding/public" ||
        path.startsWith("/organization/branding/logo_file/")
      )
        return null;
      // The switch is off, or the company is a platform visit with no company: the route does not exist
      if (!switchOn()) return refuse(404, "branding_off");
      const id = who.organizationId;
      if (id === null) return forbidden();
      const holds = companies.effective(who.user, id, who.support === true).permissions[
        "organization.update"
      ];
      if (holds === undefined) return forbidden();
      if (method === "GET" && path === "/organization/branding")
        return ok(view(id), "Get the branding");
      if (method === "PUT" && path === "/organization/branding") return change(id, body);
      if (method === "POST" && path === "/organization/branding/logo")
        return setLogo(id, who, body);
      if (method === "DELETE" && path === "/organization/branding/logo") {
        if (levelOf(id) === "none") return noFeature(id, "branding");
        brands.set(id, { ...brandOf(id), logo: null });
        return ok(view(id), "Remove the logo");
      }
      return null;
    },

    /** `GET /organization/branding/public?slug=`: the same 404 for everything that is not a white label company. */
    publicRoute(call: Call): Reply | null {
      if (call.method !== "GET" || call.path !== "/organization/branding/public") return null;
      const slug = (call.query.get("slug") ?? "").toLowerCase();
      const found = [...brands.entries()].find(([, brand]) => brand.slug === slug);
      const id = found?.[0];
      const company = id === undefined ? undefined : store.company(id);
      if (
        found === undefined ||
        id === undefined ||
        company === undefined ||
        company.status === "closed" ||
        tenancyState.branding !== "white_label" ||
        levelOf(id) !== "white_label"
      )
        return refuse(404, "not_found");
      return ok(visitorView(id), "The public branding");
    },
    view,
    visitorView,

    /** `GET /organization/branding/logo_file/:file`: the image, with no key and no token. */
    logoFile(path: string): Reply | null {
      const file = /^\/organization\/branding\/logo_file\/([^/]+)$/.exec(path)?.[1];
      if (file === undefined) return null;
      for (const [id, brand] of brands) {
        if (brand.logo?.file === file && levelOf(id) !== "none")
          return {
            status: 200,
            body: null,
            raw: { type: brand.logo.type, bytes: brand.logo.bytes },
          };
      }
      return refuse(404, "not_found");
    },
  };

  /** A tus server just big enough for one logo: create an upload, send the bytes in one part. */
  function tus(call: Call, who: CompanyCall): Reply | null {
    const { method, path, headers = {} } = call;
    if (method === "POST" && path === "/uploads/files") {
      const length = Number(headers["upload-length"]);
      if (!Number.isInteger(length) || length < 0) return refuse(400, "invalid");
      const id = randomBytes(16).toString("hex");
      const meta = headers["upload-metadata"] ?? "";
      const name = /filename ([A-Za-z0-9+/=]+)/.exec(meta)?.[1];
      uploads.set(id, {
        id,
        owner: who.user.email,
        length,
        name: name === undefined ? "file" : Buffer.from(name, "base64").toString("utf8"),
        bytes: Buffer.alloc(0),
        complete: false,
      });
      return {
        status: 201,
        body: null,
        headers: { location: `/uploads/files/${id}`, "tus-resumable": "1.0.0" },
      };
    }
    const part = /^\/uploads\/files\/([a-f0-9]{32})$/.exec(path)?.[1];
    if (method === "PATCH" && part !== undefined) {
      const upload = uploads.get(part);
      if (upload === undefined || upload.owner !== who.user.email) return refuse(404, "not_found");
      if (Number(headers["upload-offset"]) !== upload.bytes.length)
        return refuse(409, "offset_conflict");
      upload.bytes = Buffer.concat([upload.bytes, call.raw ?? Buffer.alloc(0)]);
      upload.complete = upload.bytes.length >= upload.length;
      return {
        status: 204,
        body: null,
        headers: { "upload-offset": String(upload.bytes.length), "tus-resumable": "1.0.0" },
      };
    }
    return null;
  }
}

export type BrandingMock = ReturnType<typeof createBrandingMock>;
