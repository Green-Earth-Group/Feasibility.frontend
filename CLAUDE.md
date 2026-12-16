# Feasibility.Earth web (client app)

The Next.js (App Router, TypeScript) client app: the pages customers and clients use. Green Earth staff use a
separate admin app. Each page here is a port of a backend page (feasibility-earth-app `templates/` and
`static/js/`): same texts, same markup classes, same stylesheets. Pages not ported yet are served by the backend
through this app's proxy (`next.config.ts`, fallback rewrite).

## Conventions

- **Backend calls** go through this app's origin: `apiFetch` (`src/lib/api/client.ts`) with a same-origin path.
  The backend answers `{success, code, msg, data}`; show its `msg` (`ApiError.serverMessage`) when it has one.
- **Sign-in** is the backend's httpOnly cookie. Never keep a token in browser storage or read it here; ask
  `GET /api/auth/session` from the server (`src/lib/session.ts`) to know whether a visitor is signed in.
- **Security headers** come from `src/middleware.ts`. Add every new page to its `matcher`. No inline styles:
  stylesheets are files in `public/static/css`, loaded through `src/lib/stylesheets.ts`.
- **Redirect targets** from the query go through `src/lib/safeRedirect.ts`.
- **Forms** keep the backend's field names and messages; public forms carry the `Honeypot`.
- **Tests:** Vitest + Testing Library next to the code (`*.test.ts(x)`), Playwright in `e2e/` (needs the backend).
  A security change comes with a test that fails without it. No test may be skipped.

Checks before a PR: `npm test`, `npm run lint`, `npm run typecheck`.

## Compliance (ISO 27001 / GDPR)

- Never commit personal data, real credentials, database dumps or screenshots of real projects. This repository is
  public. Test data uses example.org / example.com addresses.
- Never log personal data. Never add a third-party service that receives visitors' data (analytics, fonts, CDNs,
  error tracking) without flagging it in the PR: it needs a DPA and a supplier-list entry first.
- Every PR follows `.github/PULL_REQUEST_TEMPLATE.md`: name the ISO 27001:2022 Annex A control(s) a security change
  addresses, the GDPR articles it touches, and list gaps found but not fixed, each with a FET ticket.
