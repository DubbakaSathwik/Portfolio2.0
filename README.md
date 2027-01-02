# Dubbaka Sathwik — Portfolio 2.0

[![Home page of dubbakasathwik.in](docs/images/home.jpg)](https://dubbakasathwik.in)

The portfolio site (dubbakasathwik.in) and its private CMS. Built from the final design handoff in `design/handoff/`.

- **Public site:**
  - 12 sections with detail popups, plus pages for every project, event, creative piece, certificate and article;
  - light/dark mode;
  - Wilder, the guide bot (desktop);
  - a contact form that saves to the inbox and sends email + Telegram;
  - resume downloads;
  - discovery files generated from live content: `sitemap.xml`, `robots.txt` and `llms.txt`.
- **CMS at `/cms`:**
  - Google sign-in for the owner only;
  - edit everything, with drafts and autosave; publish with no redeploy;
  - media uploads, Bot studio, notes, inbox, backup and import (including the old site's backup);
  - SEO, Ask AI (Gemini), settings;
  - a **System check** page that tests every key and service and says how to fix each problem.

**Stack:** Next.js 16 (App Router, TypeScript strict) on Netlify · MongoDB Atlas · Firebase Auth · Netlify Blobs · Resend · Telegram · Gemini · Firebase App Check (reCAPTCHA v3).

## Run it locally
Requirements: Node 22, Docker, Java 21 (for the Firebase Auth emulator).

```bash
npm ci
```
```bash
cp .env.example .env.local
```
Set `MONGODB_URI=mongodb://127.0.0.1:27017`, `MONGODB_DB=portfolio2_dev`, `STORAGE_DRIVER=fs`, an `IP_HASH_SECRET` and the two emulator hosts.
```bash
docker run -d --name pf-mongo -p 27017:27017 mongo:7
```
```bash
npm run emulators &
```
```bash
npm run migrate
```
```bash
npm run dev
```
Open <http://localhost:3000>. For the CMS, open `/cms`, use **Emulator sign-in** (it only exists when the emulator is configured), then run `npm run admin:grant -- <that email>` and sign in again.

## Checks
```bash
npx tsc --noEmit && npx eslint . && npx prettier --check .
```
```bash
npx vitest run --coverage
```
Unit tests, plus integration tests on a real MongoDB and the Auth emulator.
```bash
npm run build && npx playwright test --trace off
```
End-to-end and accessibility tests on the production build.
```bash
npm run smoke -- http://localhost:3100
```
Smoke test of any running deployment.

CI (`.github/workflows/ci.yml`) runs all of these on every push, scans for secrets, and deploys from `main` only.

## Documents
| File | What it covers |
|---|---|
| `DEPLOYMENT.md` | Going live, step by step: Atlas, Firebase, keys, Netlify, GitHub secrets, domain, rollback |
| `PROJECT_STATE.md` | Current status, blockers, next action |
| `DECISIONS.md` | Every significant choice and why |
| `ARCHITECTURE.md`, `DATABASE.md` | How it fits together; collections and migrations |
| `SECURITY.md` | Threats handled, how, and known limits |
| `TEST_REPORT.md` | What is tested and the latest results |
| `PROJECT_SPEC.md`, `FEATURE_MATRIX.md` | Requirements and their status |
| `docs/handoffs/PHASE-*.md` | Per-phase handoffs |
