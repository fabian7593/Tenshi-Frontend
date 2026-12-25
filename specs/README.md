# Tenshi Frontend specifications

Tenshi Frontend is the web application of [Tenshi](https://github.com/fabian7593/Tenshi-Backend): a Next.js front end that
turns every module of the backend into screens, with the same rules (modules, permissions, generated contract).

This folder is the source of truth. **No code is written without an approved spec**, and the code follows the spec,
never the other way around. When they disagree, the spec is fixed first.

## How work flows (spec-driven development)

```
constitution ─► spec (what and why) ─► plan (how) ─► tasks ─► code ─► verification ─► owner approval
```

1. **Spec**: user stories and acceptance criteria, written so each criterion becomes a test.
2. **Plan**: files, components, backend operations used, risks. Lives next to the spec of its phase.
3. **Tasks**: small steps, each one ends green (typecheck, lint, tests).
4. **Verification**: an independent review against the spec and the constitution.
5. **Owner approval**: required for every visual change and every relevant change of behavior. The phase ends with a
   short summary, how it works, and the app running locally so the owner can try it.

## Index

| File                                                           | What it decides                                               |
| -------------------------------------------------------------- | ------------------------------------------------------------- |
| [000-constitution.md](000-constitution.md)                     | The rules that never change without an ADR                    |
| [010-architecture.md](010-architecture.md)                     | Stack, folders, data flow, configuration, deployment          |
| [020-security.md](020-security.md)                             | Session, BFF, CSRF, CSP, CORS, secrets, threat model          |
| [030-roles-and-navigation.md](030-roles-and-navigation.md)     | Platform, organization and client areas; how menus are built  |
| [040-design-system.md](040-design-system.md)                   | Tokens, components, shell, responsive and accessibility rules |
| [050-tooling-and-generation.md](050-tooling-and-generation.md) | CLI, generator from the OpenAPI, map, skills for agents       |
| [060-quality.md](060-quality.md)                               | Tests, CI, definition of done, reviews                        |
| [070-roadmap.md](070-roadmap.md)                               | Phases, deliverables and approval gates                       |
| [080-backend-2.1.md](080-backend-2.1.md)                       | What the web needs from the backend (Tenshi 2.1)              |
| [090-configuration-and-templates.md](090-configuration-and-templates.md) | One config file, templates, the installer, the name Tenshi Frontend |
| [phases/phase-1.md](phases/phase-1.md)                         | Phase 1 in detail: stories and acceptance criteria            |
| [120-phase-3-ai.md](120-phase-3-ai.md)                         | Phase 3: the AI screens, step by step, and how each is turned on |
| [150-landing.md](150-landing.md)                               | The public page of a SaaS: kinds, words, forms, contacts      |
| [160-postgres-and-sql-server.md](160-postgres-and-sql-server.md) | Planned: the other databases, and what is missing           |

## Are the specs part of the product?

People who only run Tenshi Frontend never need them. They stay in the repository because they are the standard that
contributors and AI agents follow (the skills read them), and they explain why things are the way they are. User
documentation lives in `docs/`.

## Status

| Phase                                 | State                                                                   |
| ------------------------------------- | ----------------------------------------------------------------------- |
| 0. Specification and visual direction | Done: direction A with the phone structure of C, approved on 2026-11-30 |
| 1. Foundation and base | Done: 1a to 1d (account, users and roles, configuration and templates, the generator and the skills) |
| 2. SaaS | Done, approved on 2026-12-12 ([100](100-phase-2-saas.md), [110](110-saas-shapes-and-roles.md)) |
| 3. AI | Done, approved on 2026-12-18 ([120](120-phase-3-ai.md)) |
| 4. Platform operations | Done, approved on 2026-12-22 ([130](130-phase-4-operations.md)) |
| 5. Landing and launch | Next: the landing on GitHub Pages, screenshots and videos from the real app, the Claude Code plugin ([070](070-roadmap.md)) |
