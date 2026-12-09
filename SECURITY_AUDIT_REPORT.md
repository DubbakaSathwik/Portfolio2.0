# Security audit report

Date 2026-12-09 · scope: this repository (`main` @ 7b7b294 + fixes below) on a local MongoDB 7 + Firebase Auth emulator + production build. Method and evidence: `ATTACK_SURFACE.md`, `SECURITY_TEST_RESULTS.md`. No production system, real credential or real user data was touched. Nothing was committed, pushed or deployed.

## 1. Verdict
**CONDITIONALLY SAFE.** No known Critical or High vulnerability remains in the code, and every code finding was reproduced, fixed and re-tested. Infrastructure checks (Atlas, Netlify, Firebase console, GitHub branch rules) could not be verified from here, and one confirmed configuration weakness (SEC-004) is open and needs your action. A clean result means no known significant vulnerability was found in the tested scope, not that none exists.

## 2. Counts (confirmed findings)
| Critical | High | Medium | Low | Informational | Total |
|---|---|---|---|---|---|
| 0 | 0 | 3 | 3 | 4 | 10 |

Fixed: 3 (SEC-001, 002, 003). Open: 7 (SEC-004 to SEC-010). Unverified items are listed separately in section 6 and are not counted as vulnerabilities.

## 3. Findings
| ID | Severity | Status | Finding | Evidence |
|---|---|---|---|---|
| SEC-001 | Medium | **Fixed** | **Alert flooding.** Anyone could invent visitor ids and trigger one Telegram/push message each ("genuine visitor"); the only limit was 120 beacons/min per client. Many clients (or one, 60/min) could spam the owner and exhaust Telegram's rate limit so real alerts (messages, security) are delayed. | SEC-ABUSE-01: 60 messages before, 13 after |
| SEC-002 | Medium | **Fixed** | **Revoked sessions still worked on sensitive routes.** Only publish, discard, restore, import and deletes asked Firebase whether the token was revoked. After the owner revoked a stolen session, the thief could still, for up to an hour, export the full backup (messages, visitor IPs), register their own phone for all future alerts, run backups and change alert settings. | SEC-SESS-01…08: `checkRevoked` was not requested on all 8 routes |
| SEC-003 | Low | **Fixed** | **Email header injection.** The visitor's name went into the mail subject with CR/LF intact. Resend's JSON API likely neutralises it, which was not verifiable, so rated Low. | SEC-INJ-05: CR/LF present before, absent after |
| SEC-004 | Medium | **Open (needs you)** | **`main` is unprotected and CI no longer gates deploys.** GitHub reports "Branch not protected". Since PR #25, Netlify builds and deploys `main` itself (running production migrations), independent of CI results. A direct push, a stolen GitHub token or a mistaken merge goes live and migrates the database with no review or test gate. The earlier design ("a broken commit can never go live") no longer holds. | `gh api …/branches/main/protection` → 404; `netlify.toml`, `ci.yml` |
| SEC-005 | Low | Open | Dependabot alerts and security updates are disabled (a version-update config exists). Known-vulnerable dependencies would not be flagged between weekly audits. | Repo settings |
| SEC-006 | Low | Open (accepted, see SECURITY.md) | The anonymous beacon creates visitor/session records for any random id within 120/min per client. A distributed sender can grow the database (180-day TTL, free-tier size). Path/field allow-lists keep each record small. | Code review (`services/visits.ts`) |
| SEC-007 | Info | Open | `clientIp()` falls back to the first `X-Forwarded-For` value when Netlify's header is absent. Safe on Netlify (tested: spoofing ignored when the platform header exists) but forgeable on any other host. | SEC-RL-01 |
| SEC-008 | Info | **Not verified** | The repository is **public**. If Netlify gives deploy-preview/branch-deploy builds the production environment variables, a pull request or branch could run build code with production secrets. Netlify's default for fork PRs is safer but was not checked. | GitHub visibility; `netlify.toml` defines preview contexts |
| SEC-009 | Info | Open | `DEPLOYMENT.md` now tells production to use database `portfolio2_dev`, and `npm run migrate` runs on every production build. Naming/isolation between dev and prod data is unclear. | `DEPLOYMENT.md`, `netlify.toml` |
| SEC-010 | Info | Accepted | CSP allows inline scripts (static pages); mitigated by never rendering content as HTML. The emulator host is added to the CSP when the build has the emulator variable set (never in production: env validation forbids it). | `csp.ts`, existing risk table |

## 4. Areas checked with no vulnerability found
Authentication and authorization on all 45 admin handlers (existing matrix test + new tests); forged/`alg:none` tokens; non-admin and claim escalation; NoSQL/operator injection, regex injection, mass assignment, prototype pollution; XSS (static review: no raw HTML sinks except two pre-paint scripts and JSON-LD with `<` escaped; browser tests with hostile contact text and User-Agent); SSRF in the link checker; CSRF (no cookies; Bearer header only); CORS (no cross-origin headers); upload type/size/traversal; internal cron endpoints; rate-limit atomicity under 40 parallel requests; AI request boundary (no secrets, no tools, strict history); security headers; source maps; debug endpoints; client bundles and git history for secrets; npm audit (0).

Not applicable: SQL injection, payments/coupons/refunds/webhooks, price or inventory logic, user registration and password reset, OTP, multi-tenancy, WebSockets, XML/XXE, templates (SSTI), subprocess execution, deserialization, containers, RAG/vector stores, agent tools.

## 5. AI assessment limits
The website AI has no tools, no memory across visitors and no access to unpublished content. Tests prove what the server sends to a model and how it handles hostile output. They do **not** prove how a real model responds to prompt injection; the prompt instruction is a defence in depth, not a guarantee. Cost abuse is bounded by App Check, 10/hour and 20/day per client and a global daily cap.

## 6. Infrastructure checks not verified
Atlas (network list, users and roles, backups, dev/prod separation); Netlify (variable scoping per context, preview/branch deploys, deploy permissions); Firebase (sign-in providers, authorised domains, App Check enforcement); real provider behaviour; hosted CI (gitleaks, CodeQL); GitHub code-scanning/secret-scanning alert lists.

## 7. Production configuration risks
SEC-004 (no branch protection, deploy not gated by CI), SEC-008, SEC-009, plus any Atlas network rule of `0.0.0.0/0` (the docs ask for it because Netlify has no fixed IPs; the database password is then the only barrier).

## 8. Manual actions required (none were performed)
1. **GitHub → Settings → Branches → protect `main`:** require a pull request and the CI checks (quality, test, e2e, secrets-scan) before merge; block force pushes; include administrators if you can.
2. **Netlify → Site configuration → Environment variables:** scope secrets to the *Production* context only; keep deploy previews from forks off or secret-free; confirm which `MONGODB_DB` production uses.
3. **GitHub → Settings → Code security:** enable Dependabot alerts and security updates.
4. **Atlas:** confirm the database user has `readWrite` on one database only, backups are on, and the IP list is as intended; consider a separate cluster/user for previews.
5. **Firebase console:** confirm Google is the only sign-in provider, authorised domains list only your domains, and App Check enforcement is on.
6. After merging, run the new browser check once on CI: `npx playwright test -c security-tests/playwright.security.config.ts` (the Vitest security tests already run inside `npx vitest run`).
7. Rotate no credentials: none were found exposed.

## 9. Remaining attack paths and limitations
A compromised owner Google account (mitigated only by Google's own protections and revocation checks); a compromised GitHub account or token while `main` is unprotected (SEC-004); a distributed flood against the beacon growing the database (SEC-006); real-model prompt injection that only affects what the visitor sees. Everything marked "not verified" in section 6.
