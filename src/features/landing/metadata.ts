import "server-only";
import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { getConfig } from "@/lib/config/server";
import { canonicalAddress } from "@/lib/i18n/address";
import { TOUCH_ICON_PATH } from "@/lib/site";
import { frontendConfig, publicConfig } from "../../../tenshi-web.config";
import { showsLanding } from "./request";
import { loadLandingWords, type LandingWords } from "./words";

/** `pt-BR` as Open Graph writes it: `pt_BR`. A language without a region goes alone. */
const openGraphLocale = (language: string): string => language.replace("-", "_");

/** The title, the description, the addresses of each language and the shared link, from the words of the project. Pure. */
export function landingMetadata(
  words: LandingWords,
  { origin, name, image }: { origin: string; name: string; image: string | undefined },
): Metadata {
  const { title, description } = words.texts.seo;
  const url = canonicalAddress(words.language);
  const others = words.languages.filter((language) => language !== words.language);
  return {
    metadataBase: new URL(origin),
    title: { absolute: title },
    description,
    // The samples are not the words of this SaaS: a search engine must not list them
    robots: words.isSample ? { index: false, follow: false } : { index: true, follow: true },
    alternates: {
      canonical: url,
      ...(words.languages.length < 2
        ? {}
        : {
            languages: {
              ...Object.fromEntries(
                words.languages.map((language) => [language, canonicalAddress(language)]),
              ),
              "x-default": "/",
            },
          }),
    },
    openGraph: {
      type: "website",
      siteName: name,
      title,
      description,
      url,
      locale: openGraphLocale(words.language),
      ...(others.length === 0 ? {} : { alternateLocale: others.map(openGraphLocale) }),
      images: [image ?? TOUCH_ICON_PATH],
    },
    twitter: { card: image === undefined ? "summary" : "summary_large_image" },
  };
}

/** The metadata of `/`: the one of the landing when it is shown, nothing of its own when it only redirects. */
export async function landingPageMetadata(): Promise<Metadata> {
  if (!(await showsLanding())) return {};
  return landingMetadata(await loadLandingWords(await getLocale()), {
    origin: getConfig().origin,
    name: publicConfig.appName,
    image: frontendConfig.LANDING.IMAGE,
  });
}
