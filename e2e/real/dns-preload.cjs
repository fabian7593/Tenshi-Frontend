"use strict";
/**
 * The DNS of the end-to-end tests, loaded into the backend process before its code (`NODE_OPTIONS`, see `config.ts`).
 * A company proves its own domain with two records, and the tests cannot create real ones: the names under `example.com`
 * (reserved, they belong to nobody) are answered from a file that the test writes, and every other name goes to the real
 * DNS. The backend checks the records with its own code: only the answer of the network is replaced.
 */
// A preload of Node runs before any loader of modules, so it is CommonJS
/* eslint-disable @typescript-eslint/no-require-imports */
const { promises } = require("node:dns");
const { readFileSync } = require("node:fs");
/* eslint-enable @typescript-eslint/no-require-imports */

const file = process.env.E2E_DNS_RECORDS;

/** `{ "TXT _tenshi-verify.app.example.com": ["token"] }`; a name that is not there has no records. */
function valuesOf(type, name) {
  let records = {};
  try {
    records = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    // No test wrote a record yet
  }
  const values = records[`${type} ${name}`];
  if (!Array.isArray(values))
    throw Object.assign(new Error(`query${type} ENOTFOUND ${name}`), { code: "ENOTFOUND" });
  return values;
}

if (file) {
  const { prototype } = promises.Resolver;
  const { resolveTxt, resolveCname } = prototype;
  prototype.resolveTxt = async function (name) {
    if (!name.endsWith(".example.com")) return resolveTxt.call(this, name);
    return valuesOf("TXT", name).map((value) => [value]);
  };
  prototype.resolveCname = async function (name) {
    if (!name.endsWith(".example.com")) return resolveCname.call(this, name);
    return valuesOf("CNAME", name);
  };
}
