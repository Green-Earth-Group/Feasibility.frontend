# Feasibility.Earth web

The Feasibility.Earth frontend as a Next.js (App Router, TypeScript) app. It replaces the pages the FastAPI
backend ([feasibility-earth-app](https://github.com/Green-Earth-Group)) serves from `templates/` and `static/`, and
must look and behave the same: same markup classes, same stylesheets, same breakpoints.

Feasibility.Earth is a product of Green Earth Group NV.

## How it talks to the backend

The browser only talks to this app. `/api/*` and `/version` are proxied to `BACKEND_URL` (`next.config.ts`), so the
backend's sign-in cookie and its Origin checks keep working. Add this app's origin to the backend's
`SECURITY_TRUSTED_ORIGINS`, e.g. `SECURITY_TRUSTED_ORIGINS=http://localhost:8000,http://localhost:3000`, or every
sign-in answers 403.

## Run it

```bash
cp .env.example .env.local     # point BACKEND_URL at a running backend
npm install
npm run dev                    # http://localhost:3000
```

## Checks

| Command | What |
|---|---|
| `npm test` | Unit and component tests (Vitest + Testing Library) |
| `npm run e2e` | End-to-end, API health and visual parity tests (Playwright). Needs the backend running |
| `npm run lint` / `npm run typecheck` | ESLint, TypeScript |

CI runs lint, typecheck, unit tests and the build on every pull request. The e2e suite needs the backend and its
database, so it runs locally until CI has them.

## Data

This repository is public. Never commit personal data, database dumps, real credentials or screenshots of real
projects. Tests use fake data and the `E2E_*` variables from your own `.env.local`.
