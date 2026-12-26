# 160 · PostgreSQL and SQL Server

Status: **done in Tenshi-Backend 2.3.0**. The page for people is `docs/en/DATABASES.md` of the backend, and the reasons are in its ADR 0034.

What changed from the plan below:

- **The migrations were not replaced.** The translator also writes `CREATE TABLE` and `ALTER TABLE`, so a new PostgreSQL or SQL Server runs the same migrations as MariaDB, in order. There is no first migration of its own.
- **Dates keep their milliseconds** on the two new engines (`timestamptz(3)`, `datetime2(3)`): they round to the next second, and a date of "now" would be in the future.
- **The CI runs a short set** (`npm run test:engines`) on the two new engines, and the whole suite on MariaDB.
- **A unit test translates every statement** written in `tenshi/` and `src/` for the two engines.

## What there was before

`DB.TYPE` accepts `mariadb`, `mysql`, `postgres` and `mssql` since the first version of `tenshi-config.json`, and there is an adapter for each one. Only MariaDB and MySQL work. Measured on 24-dic:

| What ties Tenshi to MySQL | How much |
| --- | --- |
| Migrations written for MySQL (`ENGINE=InnoDB`) | 120 |
| Raw queries | about 877 in 162 files |
| `ON DUPLICATE KEY` / `INSERT IGNORE` | 22 / 21 |
| `insertId`, `affectedRows` | 64 in 29 files |
| `GET_LOCK` (one process at a time) | 10 in 5 files |
| `SKIP LOCKED` (the job queue) | 6 in 2 files |
| `VECTOR` (documents of the AI) | 41 in 15 files |
| Codes of MySQL errors (duplicate, deadlock) | 16 in 13 files |

The installer offers only `mariadb` and `mysql` (`automation/Init.ts`, `DB_TYPES`).

## Decision

1. **One dialect, in one place.** The queries stay as they are. A `SqlDialect` (one per engine) sits between the repositories and the connection and translates: the marks of the values (`?` to `$1` or `@p1`), the quotes of the names, `ON DUPLICATE KEY`, `INSERT IGNORE`, `LIMIT`, the dates, the number of rows and the new id. Rewriting 877 queries by hand would break more than it fixes.
2. **What cannot be translated goes behind a method of the dialect:** the lock of a process (`pg_advisory_lock`, `sp_getapplock`), the queue (`FOR UPDATE SKIP LOCKED` in PostgreSQL, `WITH (UPDLOCK, READPAST)` in SQL Server), the search by meaning (`pgvector`; in SQL Server the store in memory until it has its own), and the text of an error.
3. **A new engine starts from today's tables, not from 120 migrations.** Nobody has a PostgreSQL of 2.1. A first migration creates every table from the entities and marks the others as done. From then on, every migration is written with the helpers of `MigrationHelpers.ts`, which know the engine.
4. **A query nobody can translate stops the build,** not the customer: a test sends every query of the integration suite through the three dialects.

## Steps

1. `SqlDialect` with its unit tests, and the connection using it. MariaDB must answer exactly the same: the whole suite passes before anything else.
2. PostgreSQL: first migration, locks, queue, errors, vectors. The integration and end-to-end suites pass against a real one.
3. SQL Server: the same.
4. Installer and skills: `--db-type=postgres|mssql`, its default port, `tenshi-new` and `tenshi-init` ask it, `npm run doctor` checks it.
5. CI: a job per engine. Docs in both languages: which one to choose, with examples.

## Done when

- `npm run tenshi init -- --db-type=postgres` and `--db-type=mssql` give a project that starts, and the same project with its own module passes its tests.
- The three suites of the backend pass on the three families in CI.
- A company never sees the rows of another one on any engine (`TenancyIsolation`).

## Needs from the owner

An engine of each kind to test with. PostgreSQL has a copy that runs from any folder without installing it. SQL Server needs its installer or a server in the cloud.
