# Deployment

The site runs on **Netlify** (pages and API as Next.js on Netlify Functions, file storage in Netlify Blobs) with **MongoDB Atlas** and **Firebase Auth**.

Netlify builds and deploys from the connected GitHub `main` branch. GitHub Actions runs quality, integration, end-to-end, and security checks; Netlify performs the production build using variables stored in Netlify. The current `dubbakasathwik.in` site stays untouched until you move the domain yourself (step 7).

Publishing content from the CMS never needs a deploy.

## 1. MongoDB Atlas
1. Open your existing cluster at <https://cloud.mongodb.com>. Go to **Database Access** and click **Add New Database User**. Choose a password user with the role *readWrite* on the database `portfolio2_dev`.
2. Under **Network Access**, allow `0.0.0.0/0`. Netlify Functions have no fixed IPs; the database user and its strong password protect the data.
3. Under **Connect** → **Drivers**, copy the connection string (`mongodb+srv://…`).
4. Netlify runs `npm run migrate` before production builds. It creates or updates collections, validators, indexes, and starter content; the command is idempotent. Deploy previews skip migrations so they cannot change production data.

## 2. Firebase (project `dubbakasathwikportfolio`)
1. Go to **Authentication → Sign-in method → Google** and turn it on.
2. Go to **Authentication → Settings → Authorized domains** and add your Netlify domain (`<site>.netlify.app`) and `dubbakasathwik.in`.
3. Go to **Project settings → Your apps → Web app** and copy `apiKey`, `authDomain`, `projectId` and `appId`.
4. Go to **Project settings → Service accounts → Generate new private key** and download the JSON file. Keep it private; it goes into a Netlify variable, never into the repository.

## 3. Other services (each is optional except the spam check; the CMS System check says what is missing)
| Service | Where | Variables |
|---|---|---|
| Spam check: Firebase App Check + Fraud Defense (reCAPTCHA Enterprise) (**required**) | 1) Google Cloud console → project `dubbakasathwikportfolio` → **Security → Fraud Defense (reCAPTCHA)** → **Create key**: platform *Website*, domains `dubbakasathwik.in`, your Netlify domain and `localhost`. 2) Firebase console → **App Check** → Apps → your web app → **Fraud Defense (formerly reCAPTCHA Enterprise)** → paste the **site key** → Save. No secret is involved. (Enforcement can stay off: the server checks every message itself.) | `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` (the same site key). For a classic reCAPTCHA v3 key instead, also set `NEXT_PUBLIC_RECAPTCHA_PROVIDER=v3` and paste its secret in App Check → reCAPTCHA. |
| Resend (email copy of contact messages) | resend.com → Domains (verify `dubbakasathwik.in` DNS) → API Keys | `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_TO` |
| Telegram alerts | Talk to @BotFather → `/newbot` for the token; message your bot, then open `https://api.telegram.org/bot<token>/getUpdates` to find your chat id | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` |
| CMS sign-in codes (Telegram) | Automatic once Telegram alerts work: every CMS sign-in then needs a 6-digit code sent to your Telegram. Emergency switch if Telegram is unreachable: set `ADMIN_OTP=off` and redeploy. `ADMIN_OTP=on` makes codes mandatory (sign-in is refused while Telegram is not set up) | `ADMIN_OTP` (optional: `auto`, `on`, `off`) |
| AI: website chat + CMS assistant (any one is enough) | NVIDIA: build.nvidia.com → API keys. Groq: console.groq.com → API keys. Gemini (optional backup): aistudio.google.com → Get API key. | `NVIDIA_API_KEY` (+ `NVIDIA_MODEL`, `NVIDIA_ROUTER_MODEL`), `GROQ_API_KEY` (+ `GROQ_MODEL`), `GEMINI_API_KEY` (+ `GEMINI_MODEL`). After adding keys, redeploy so the chat button appears; turn it on/off and set the daily cap in CMS → Settings → Website AI. |
| Phone notifications (installed CMS) | Firebase console → **Project settings → Cloud Messaging**: under *Web configuration → Web Push certificates* click **Generate key pair** and copy the public key; copy the **Sender ID** shown on the same page. The Cloud Messaging API is on by default for new projects. | `NEXT_PUBLIC_FIREBASE_VAPID_KEY`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` (both public; they are built into the CMS page) |

## 4. Netlify site
1. Connect this Netlify project to the GitHub repository and keep production builds enabled for `main`. Netlify performs the build in its own environment, where its secrets are available. GitHub Actions runs validation checks; it does not build or deploy. Production builds run migrations before `next build`; preview builds skip migrations.
2. Go to **Site configuration → Environment variables** and add everything below. Every name is explained in `.env.example`.

| Variable | Value |
|---|---|
| `APP_ENV` | `production` |
| `SITE_URL` | `https://<site>.netlify.app` (later `https://dubbakasathwik.in`) |
| `MONGODB_URI` / `MONGODB_DB` | from step 1 / `portfolio2_dev` |
| `FIREBASE_PROJECT_ID` | `dubbakasathwikportfolio` |
| `FIREBASE_SERVICE_ACCOUNT` | the JSON from step 2.4 (raw, or base64) |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID` | from step 2.3 |
| `IP_HASH_SECRET`, `CRON_SECRET` | two different random values: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
| `STORAGE_DRIVER` | `blobs` |
| `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`, Resend, Telegram, AI keys, phone notifications | from step 3 (never set `NEXT_PUBLIC_APPCHECK_DEBUG` on Netlify) |

**Never set** `FIREBASE_AUTH_EMULATOR_HOST` or `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` on Netlify; the app refuses to start in production if either is set. Treat `NEXT_PUBLIC_FIREBASE_*` and `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` as public values, not secrets; Next.js embeds them in browser bundles. Keep database URIs, Firebase service-account JSON, API tokens, `IP_HASH_SECRET`, and `CRON_SECRET` secret.

3. Check Netlify build logs after a push to `main`; the Netlify project settings provide the build environment values.

### Secrets scanning and previews (learned 2026-12-08 and 2026-12-12)
- Netlify scans the repository and the build output for the **values** of your environment variables and fails the build ("Exposed secrets detected") if one appears in a file. Public values (`NEXT_PUBLIC_*`, model names such as `GEMINI_MODEL`) legitimately appear in code, so list them in the variable **`SECRETS_SCAN_OMIT_KEYS`** (comma separated). Never set `SECRETS_SCAN_ENABLED=false`: the scanner is a free safety net.
- A deploy preview uses the **Deploy Previews** value of each variable and its own address (`deploy-preview-N--site.netlify.app`). Firebase sign-in works there only if that address is under **Authentication → Settings → Authorized domains**; add it for a test and remove it afterwards (never a wildcard).
- A preview does not run migrations, so the System check shows "migration not applied" there until production builds.
- Variable changes apply only to deploys built after the change: trigger a new deploy.
- Reading a build failure: Netlify → Deploys → the failed deploy → Deploy log → expand **Building** → the first red lines.

## 5. GitHub Actions
The CI workflow runs validation checks only and needs no Netlify deploy secrets. Netlify reads production configuration from Netlify project settings.



Previously configured GitHub deploy secrets are unused by this workflow; Netlify manages the build and deployment.

## 6. First deploy and checks
1. Merge the reviewed change into `main`. GitHub Actions runs quality, integration, E2E, and secret-scan checks; Netlify then runs the production migration, builds, and deploys from the connected main branch.
2. Open `https://<site>.netlify.app/cms` and sign in with Google once. You'll be told the account is not the owner yet, which is expected. Then run this on your computer, with `FIREBASE_SERVICE_ACCOUNT` set and without the emulator variables:
   ```bash
   npm run admin:grant -- <your-google-email>
   ```
   Sign in again.
3. In the CMS, open **System check → Run all checks**. Fix anything red; each item says exactly how. Use **Send a test notification** to confirm email and Telegram really arrive.
4. Open **Alerts**: choose what reaches Telegram and your phone, and press each **Telegram** test button to see the new message designs. On your phone, open `https://<domain>/cms`, install it (Chrome: ⋮ → *Add to Home screen*; iPhone: Share → *Add to Home Screen*), open the installed app, sign in, then **Alerts → Enable on this device** and press a **Phone** test button.
5. Publish once from the CMS. Then submit `https://<domain>/sitemap.xml` in Google Search Console (CMS → SEO → Google setup has the verification field).
6. Run `npm run smoke -- https://<site>.netlify.app` at any time.

## 7. Go-live checklist (owner, in this order)
Check each box only after you have seen it work.

**A. Confirm the new site is live**
- [ ] Netlify → Deploys: the latest `main` build is **Published** (credits permitting). Open `https://<site>.netlify.app/cms` → System check: 0 problems, "all 7 migrations applied".
- [ ] CMS → Backup & import → **Back up now**, and download the backup file.

**B. Connect `dubbakasathwik.in`**
- [ ] Write down the current DNS records of the old site (a screenshot is enough): they are your way back.
- [ ] Netlify → Domain management → Add a domain `dubbakasathwik.in` (and `www`), follow the DNS steps, wait for the HTTPS certificate.
- [ ] Netlify variables (Production): `SITE_URL=https://dubbakasathwik.in`; trigger a deploy.
- [ ] Firebase → Authentication → Authorized domains: add `dubbakasathwik.in` (and `www`); remove old preview addresses.
- [ ] Firebase → App Check → the Fraud Defense (reCAPTCHA) key: add the domain.
- [ ] CMS → SEO & discovery → Domain: `https://dubbakasathwik.in` (System check "Site address" turns OK).

**C. SEO and Google**
- [ ] Google Search Console: add the property, paste the verification code in CMS → SEO & discovery, submit `https://dubbakasathwik.in/sitemap.xml`.
- [ ] A social share image; screenshots for the pages without an image (CMS → Media).
- [ ] System check "Search & sharing readiness" is OK.

**D. Email (Resend)**
- [ ] resend.com → API Keys (sending access is enough) and Domains → add `dubbakasathwik.in`, add the DNS records, press Verify.
- [ ] Netlify (Production): `RESEND_API_KEY`, `MAIL_FROM` (e.g. `Portfolio <hello@dubbakasathwik.in>`), `MAIL_TO`; redeploy.
- [ ] System check → Email OK; send the test email from the same page.

**E. Retire the old site** (only after the new site has served the domain for a few days)
- [ ] If the old site's page addresses differ, list the important ones and make sure they redirect or are covered.
- [ ] Keep a copy of the old site's files and data, then cancel its hosting.

**F. Full test (also repeat after any big change)**
- [ ] System check: 0 problems; Diagnostics shows no server errors.
- [ ] Every page on a desktop and a phone; dark mode; the loader and the tour.
- [ ] Contact form end to end: spam check passes, message in CMS → Messages, Telegram alert, email.
- [ ] Website AI chat answers; CMS AI assistant answers.
- [ ] CMS: edit → Publish → public page changes; resume download counts; Analytics shows your visit.
- [ ] Sign out, then open `/cms`: only your Google account gets in.
- [ ] Alerts: Telegram and phone test buttons; install the CMS app on the phone.
- [ ] Security: branch rules still on, Netlify secrets scoped to Production, Dependabot on (see `SECURITY.md`).

## Rollback
- **Content:** CMS → Backup & import → Restore points (a restore point is saved before every publish, import, restore and discard), then Publish.
- **Code:** Netlify → Deploys → pick an earlier deploy → **Publish deploy** (instant). Alternatively, revert the commit on `main`.
- **Database:** migrations only add things; content history lives in restore points and the weekly backups (CMS → Backup & import → Automatic backups → download).

## Costs (Netlify free plan: 300 credits a month)
- Public pages are static and cached, so visits use almost no function time.
- Publishing refreshes them without a deploy.
- A deploy costs about 15 credits, so merge to `main` in batches rather than for every small change.
- Scheduled functions: `weekly-backup` (Mondays) and `alert-digest` (hourly, a few milliseconds when nothing is waiting). Each visit sends one or two small requests to `/api/v1/analytics/visit` (a function call), so visitor analytics do use some function time; the Netlify usage page shows how much.
