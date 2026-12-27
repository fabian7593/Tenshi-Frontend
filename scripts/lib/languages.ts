import { loadFrontendConfig } from "../../src/lib/frontend-config/load";
import type { Language } from "../../src/lib/i18n/languages";

/**
 * The languages of the project (`I18N.LOCALES` of `tenshi-frontend-config.json`): only their texts have to be complete. The other
 * ones Tenshi brings are off, and nobody has to translate a new text to them.
 */
export function projectLanguages(root: string = process.cwd()): readonly Language[] {
  const loaded = loadFrontendConfig(root);
  if (!loaded.ok) {
    const [issue] = loaded.issues;
    throw new Error(
      `${issue?.path ?? "tenshi-frontend-config.json"}: ${issue?.problem ?? "invalid"}`,
    );
  }
  return loaded.config.I18N.LOCALES;
}
