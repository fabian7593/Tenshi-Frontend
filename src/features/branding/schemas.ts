import { z } from "zod";
import type { ErrorView } from "@/lib/api-error";
import { customDomainWire, type DomainView } from "./domain-rules";

/** The wire shape of `GET /organization/branding` and what the web keeps of it. */

const logoWire = z.object({
  url: z.string().max(300),
  content_type: z.string().max(60),
  width: z.number(),
  height: z.number(),
});

export const brandingWire = z.object({
  mode: z.enum(["basic", "white_label"]),
  level: z.enum(["none", "basic", "white_label"]),
  applied: z.boolean(),
  plan: z.string().max(80).nullish(),
  /** The name of the plan in the language of the person (the code above is never shown). */
  plan_name: z.string().max(120).nullish(),
  features: z.object({ branding: z.boolean(), white_label: z.boolean() }),
  name: z.string().max(200).nullish(),
  display_name: z.string().max(200).nullish(),
  accent_color: z.string().max(9).nullish(),
  hide_powered_by: z.boolean().nullish(),
  slug: z.string().max(60).nullish(),
  logo: logoWire.nullish(),
  limits: z.object({
    logo: z.object({
      max_bytes: z.number(),
      min_pixels: z.number(),
      max_pixels: z.number(),
      content_types: z.array(z.string().max(40)).max(10),
    }),
    slug: z.object({
      min_length: z.number(),
      max_length: z.number(),
      wait_days: z.number(),
    }),
    accent: z
      .object({
        min_contrast: z.number(),
        on_accent_min_contrast: z.number(),
      })
      .partial(),
  }),
  logo_uploads_available: z.boolean().nullish(),
  custom_domain: customDomainWire.nullish(),
});

export type BrandingLevel = "none" | "basic" | "white_label";

/** What the brand page needs: the state, the limits and why a part is not offered. */
export interface BrandingView {
  /** What the project allows (the switch `ORG_BRANDING`). */
  mode: "basic" | "white_label";
  /** What applies now, the switch and the plan together (`none`: the plan has no branding feature). */
  level: BrandingLevel;
  /** The name of the plan, to say it in words (`null`: say "your plan"); never its code. */
  plan: string | null;
  hasFeature: boolean;
  hasWhiteLabel: boolean;
  displayName: string;
  accent: string | null;
  hidePoweredBy: boolean;
  slug: string | null;
  logo: { src: string; width: number; height: number } | null;
  uploadsAvailable: boolean;
  /** The own domain of the company; `null` when the app does not offer one. */
  domain: DomainView | null;
  limits: {
    logoMaxBytes: number;
    logoMinPixels: number;
    logoMaxPixels: number;
    logoTypes: readonly string[];
    slugMin: number;
    slugMax: number;
    slugWaitDays: number;
  };
}

/** Slug of the public sign-in (`/o/{slug}/sign-in`). */
export const SLUG_FORMAT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Result of a brand form: done, or the codes of what failed. */
export interface BrandState {
  ok?: true;
  view?: ErrorView;
}
