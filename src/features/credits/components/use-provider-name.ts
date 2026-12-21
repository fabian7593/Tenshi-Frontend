import { useTranslations } from "next-intl";

/**
 * The name of an AI provider as people know it ("OpenAI", "Google Gemini", "A server compatible with OpenAI"); a provider
 * the messages do not name keeps the name the app gave it.
 */
export function useProviderName(): (provider: string) => string {
  const t = useTranslations("credits.platform.rates.providers");
  return (provider) => (t.has(provider) ? t(provider) : provider);
}
