# Feasibility.Earth web

The Feasibility.Earth frontend as a Next.js (App Router, TypeScript) app. It replaces the pages the FastAPI
backend ([feasibility-earth-app](https://github.com/Green-Earth-Group)) serves from `templates/` and `static/`, and
must look and behave the same: same markup classes, same stylesheets, same breakpoints.

Feasibility.Earth is a product of Green Earth Group NV.

## How it talks to the backend

The browser only talks to this app. `/api/*` and `/version` are proxied to `BACKEND_URL` (`next.config.ts`), so the
backend's sign-in cookie and its Origin checks keep working. Add this app's origin to the backend's
`SECURITY_TRUSTED_ORIGINS`, e.g. `SECURITY_TRUSTED_ORIGINS=http://localhost:8000,http://localhost:3100`, or every
sign-in answers 403.

## Run it

```bash
cp .env.example .env.local     # point BACKEND_URL at a running backend
npm install
npm run dev                    # http://localhost:3100
```

## Checks

| Command | What |
|---|---|
| `npm test` | Unit and component tests (Vitest + Testing Library) |
| `npm run e2e` | End-to-end, API health and visual parity tests (Playwright). Needs the backend running |
| `npm run lint` / `npm run typecheck` | ESLint, TypeScript |

The e2e suite needs the backend and its
database, so it runs locally until CI has them.

## Releases and deployment

- Pull request titles are Conventional Commits (`feat:`, `fix:` …; `.github/workflows/pr-title.yml`): the squash
  commit is what the release notes are made from.
- `release.yml`: release-please keeps a release pull request open (`CHANGELOG.md`, `package.json`,
  `.release-please-manifest.json`). The organisation stops Actions from opening pull requests, so the first time it is
  opened by hand; the run's summary gives the command.
- `deploy.yml`: merging the release pull request tags `vX.Y.Z`, publishes the GitHub release, builds and publishes
  `ghcr.io/green-earth-group/feasibility-earth-web:vX.Y.Z`, and deploys it to production. GitHub signs in to AWS with
  OIDC as a role that may only run the `FeasibilityDeployFrontend` command document on the production server
  (feasibility-earth-app `deployment-scripts/production/frontends/`): it pulls that image, restarts this app alone,
  waits for its health check and puts the previous version back if the check fails. Then the workflow checks that
  `https://app.feasibility.earth/login` is served by this app.
- The beta: until the new UI goes live for everyone, app.feasibility.earth shows this app only to a browser that opened
  `https://app.feasibility.earth/newui` (cookie `fe_ui=new`; `/oldui` switches back). Everyone else gets the
  backend's classic pages. The post-deploy check sends that cookie.
- Rollback: Actions > Deploy > Run workflow with an earlier version (e.g. `v0.2.0`).
- `image.yml` still builds every pull request and publishes `main` builds by commit.

The GitHub environment `production` (deployments from `main` only) holds the variables `AWS_DEPLOY_ROLE_ARN` and
`PROD_INSTANCE_ID`. There is no deploy secret: the server pulls the image with the job's own `GITHUB_TOKEN`, which
GitHub revokes when the job ends.

## Data

This repository is public. Never commit personal data, database dumps, real credentials or screenshots of real
projects. Tests use fake data and the `E2E_*` variables from your own `.env.local`.
