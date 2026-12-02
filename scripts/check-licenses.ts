import { readFileSync, writeFileSync } from "node:fs";
import { checkLicenses, directDependencies, renderNotices, type LockPackage } from "./lib/licenses";

const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as {
  packages: Record<string, LockPackage>;
};
const manifest = JSON.parse(readFileSync("package.json", "utf8")) as Parameters<
  typeof directDependencies
>[0];

const problems = checkLicenses(lock.packages);
for (const problem of problems)
  console.error(`LICENSE  ${problem.name}: ${problem.license} (${problem.reason})`);

const notices = renderNotices(directDependencies(manifest, lock.packages));
if (process.argv.includes("--notices")) {
  writeFileSync("THIRD_PARTY_NOTICES.md", notices, "utf8");
  console.log("THIRD_PARTY_NOTICES.md written.");
} else if (readFileSync("THIRD_PARTY_NOTICES.md", "utf8") !== notices) {
  console.error("THIRD_PARTY_NOTICES.md is out of date: run npm run licenses -- --notices");
  process.exitCode = 1;
}
if (problems.length > 0) process.exitCode = 1;
else
  console.log(`Licenses checked: ${Object.keys(lock.packages).length - 1} packages, all allowed.`);
