import { publicConfig } from "../tenshi-web.config";
import { checkMessages } from "./lib/messages";

const problems = checkMessages(process.cwd(), publicConfig.locales);
if (problems.length > 0) {
  console.error(
    `Messages are not complete:\n${problems.map((problem) => ` - ${problem}`).join("\n")}`,
  );
  process.exitCode = 1;
} else {
  console.log(`Messages complete in ${publicConfig.locales.join(", ")}.`);
}
