import { projectLanguages } from "./lib/languages";
import { UNTRANSLATED_FILE, checkMessages, untranslatedTexts } from "./lib/messages";

const languages = projectLanguages();
const problems = checkMessages(process.cwd(), languages);
const untranslated = untranslatedTexts(process.cwd(), languages);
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
  console.log(`Messages complete in ${languages.join(", ")}.`);
}
