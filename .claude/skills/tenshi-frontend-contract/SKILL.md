---
name: tenshi-frontend-contract
description: Sync the backend contract (openapi.json) into Tenshi Frontend after a backend change and list what broke. Use when the backend changed, a new module or endpoint appeared, or `contract:check` fails.
---

# Contract

1. Sync: `npm run tf -- contract sync --from=<backend folder>` (or `--url=<backend>/openapi.json` for a running backend).
2. See what changed: `git diff contract/` (types, zod schemas, `VERSION`).
3. Find what broke: `npm run typecheck`, then `npm run test`. A removed or renamed field fails in a DAL or a generated schema.
4. For modules built with the generator, regenerate from their spec: `npx tsx scripts/tf.ts generate feature <module> --spec=.tenshi-frontend/specs/<module>.json`.
5. `npm run tf -- map` and `npm run tf -- check`. Report to the person what changed and which screens were touched.
