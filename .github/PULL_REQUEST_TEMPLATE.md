## Summary
<!-- What does this PR do? One sentence. The PR title is a Conventional Commit (fix: / feat: / ci: …). -->

## Ticket
<!-- The PMS ticket: FET-123 -->
Ticket: 

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Refactor
- [ ] Chore / dependency update
- [ ] CI / tooling

## How Was This Tested?
<!-- What you ran and what it showed: npm test, npm run lint, npm run typecheck, and npm run e2e if you ran the
     backend. CI does not run them yet. A security fix gets a test that fails without the fix: say so. -->

## Security Checklist
- [ ] No credentials, API keys or secrets committed, and none in a `NEXT_PUBLIC_*` variable
- [ ] The CSP is unchanged or tightened: no inline styles, scripts only with the nonce, no new origin; new pages are in the middleware `matcher`
- [ ] Backend calls go through `apiFetch` (same origin); no token in browser storage or the URL
- [ ] Redirect targets from the query go through `safeRedirect`
- [ ] No staff pages or APIs served or proxied from this client app
- [ ] Text from the backend, the visitor or a model is never rendered as HTML (`dangerouslySetInnerHTML`)
- [ ] Personal data: none added, or the lawful basis, fields, retention and deletion are stated below (GDPR)
- [ ] No new third-party service or sub-processor (analytics, fonts, CDN, error tracking), or it is flagged below (needs a DPA and a supplier-list entry before it goes live)

**ISO 27001:2022 Annex A control(s) touched:** <!-- e.g. A.8.28 secure coding, A.8.5 secure authentication, A.8.32 change management; "none" if not security-relevant -->

**GDPR articles touched:** <!-- e.g. Art. 5(1)(c) data minimisation, Art. 25, Art. 32; "none" if no personal data involved -->

**Gaps found but not fixed / accepted risks:** <!-- each with its FET ticket, or "none" -->

## Screenshots (if UI change)
<!-- Before/after, with fake data only: this repository is public -->
