# StudyVault

Croatian-language platform where students share and download school materials, earning and spending in-app coins to unlock content.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server
- `pnpm --filter @workspace/study-vault run dev` — run the StudyVault web app
- `pnpm --filter @workspace/study-vault run typecheck` — typecheck the web app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite (`artifacts/study-vault`)
- API: Express 5 (`artifacts/api-server`)
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)

## Where things live

- `artifacts/study-vault/src/App.tsx` — entire web UI (pages + components)
- `artifacts/study-vault/src/api.ts` — fetch-based API service layer (absolute `/api` paths)
- `artifacts/api-server/src/routes/*` — API route handlers (auth, materials, reports, subjects, settings, users)
- `artifacts/api-server/src/lib/store.ts` — economy constants, `toCurrentUser`, settings helpers
- `lib/api-spec/openapi.yaml` — API contract (source of truth; regenerate after editing)
- `lib/db/src/schema.ts` — Drizzle DB schema (source of truth for tables)

## Architecture decisions

- All persistent data (users, materials + their files, reports, subjects, settings) lives in PostgreSQL via the REST API. The browser keeps only `sv_session` (the logged-in nickname) and a cosmetic local coin-history log in localStorage.
- The economy (coin balances, upload/unlock rewards) is computed server-side; the client treats returned user objects as the source of truth and only mirrors them in UI state.
- Uploaded files are stored base64-encoded in the DB and fetched on demand per material (not bundled into the material list).
- Auth is nickname-based with no tokens; admin is gated solely by `nickname === "studyvault"` checks in route handlers. This is a deliberate (insecure) trust model carried over from the original localStorage app.
- The web app calls the API via absolute `/api/...` paths; the shared proxy routes these regardless of the study-vault base path.

## Product

- Register/login (admin: `studyvault` / `admin123`); coins awarded for registration and uploads.
- Browse, search, and filter materials by subject; unlock with coins, like, download, and report.
- Leaderboard ranks users by coins; profile shows stats, achievements, coin history, and account settings (change nickname/password).
- Admin panel: manage users, content (delete, set prices), subjects, platform settings (default price, school year), and review/dismiss reports.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- After editing `lib/api-spec/openapi.yaml`, run `pnpm --filter @workspace/api-spec run codegen` so generated Zod schemas/hooks stay in sync.
- Verify the web app with `pnpm --filter @workspace/study-vault run typecheck`, not `build` (build needs workflow-provided env vars).

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
