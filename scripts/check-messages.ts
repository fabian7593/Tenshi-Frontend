import { publicConfig } from "../tenshi-web.config";
import { UNTRANSLATED_FILE, checkMessages, untranslatedTexts } from "./lib/messages";

const problems = checkMessages(process.cwd(), publicConfig.locales);
const untranslated = untranslatedTexts(process.cwd(), publicConfig.locales);
if (untranslated.length > 0) {
  console.warn(
    `WARNING  Texts still in English (listed in ${UNTRANSLATED_FILE}); translate them by hand:\n${untranslated
      .map((line) => ` - ${line}`)
      .join("\n")}`,
  );
}
if (problems.length > 0) {
  console.error(
    `Messages are not complete:\n${problems.map((problem) => ` - ${problem}`).join("\n")}`,
  );
  process.exitCode = 1;
} else {
  console.log(`Messages complete in ${publicConfig.locales.join(", ")}.`);
}
