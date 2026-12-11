import type { Metadata } from "next";
import type { Site } from "./resolve";

/** Where this web serves the icon of the tab and the one of the home screen of a phone. */
export const TAB_ICON_PATH = "/brand/icon";
export const TOUCH_ICON_PATH = "/apple-icon";

/** What the tab of the browser shows: a name after every title, and the icons. */
export interface SiteIdentity {
  /** `null`: the page names nobody (an address that is not connected). */
  name: string | null;
  icon: string | null;
  /** The icon of the home screen; `null`: the phone draws its own. */
  touchIcon: string | null;
}

/**
 * A brand as it is shown at the own domain of a company: without a logo its place is for the first letter of the name on
 * its color (the same drawing as the icon of the tab), never for the mark of the SaaS.
 */
export const brandAtCompany = <T extends { logoSrc: string | null }>(brand: T): T => ({
  ...brand,
  logoSrc: brand.logoSrc ?? TAB_ICON_PATH,
});

/** The title of a page with the name of whose app it is: "Members · Acme". */
export const signedTitle = (name: string) => ({ default: name, template: `%s · ${name}` });

/**
 * What a page that search engines may show says of itself: the public ones of the main address (the prices, the legal
 * texts, the sign-up and the sign-in). Every other page is `noindex` (`src/app/layout.tsx`).
 */
export const publicPage = (title: string, description: string): Metadata => ({
  title,
  description,
  robots: { index: true, follow: true },
});

/** The name and the icons of a site: at the own domain of a company nothing shows the name nor the mark of the SaaS. */
export function identityOf(site: Site, appName: string): SiteIdentity {
  if (site.kind === "main")
    return { name: appName, icon: TAB_ICON_PATH, touchIcon: TOUCH_ICON_PATH };
  if (site.kind === "company")
    return {
      name: site.brand.displayName,
      icon: site.brand.logoSrc ?? TAB_ICON_PATH,
      touchIcon: site.brand.logoSrc,
    };
  return { name: null, icon: null, touchIcon: null };
}
