# Phase 0 handoff: discovery and architecture

**Status: complete.** No application code yet; this phase only produces the plan.

## What was done
- Inspected every input:
  - the 5 PDFs (only the portfolio scope applies);
  - the design handoff (website, CMS, tokens, content, 120 screenshots);
  - the old repo and the 2026-11-09 backup.
- Deployment Selection Gate answered and recorded (DECISIONS.md).
- Migrated media: 80 images and 2 resume PDFs (earlier commit).
- Copied the design handoff into `design/handoff/` so the repo is self-contained.
- Moved `frontend/public` to `public/`, because the app is now a single Next.js project.
- Wrote PROJECT_SPEC.md (≈ 45 requirements), FEATURE_MATRIX.md (35 features), ARCHITECTURE.md, IMPLEMENTATION_PLAN.md, DECISIONS.md and PROJECT_STATE.md.

## Key decisions for you to check
1. **The backend is Next.js API routes on Netlify, not FastAPI.** This follows your instruction, and every master-prompt rule has a TypeScript equivalent (table in DECISIONS.md).
2. **The design CSS is reused as-is** rather than rewritten in Tailwind, for the closest match to the screenshots. Tailwind is still set up for new UI.
3. **Publish never redeploys.** The Netlify Free plan gives 300 credits a month at about 15 per deploy, so publishing refreshes the cached pages instead.
4. **New databases `portfolio2_prod` and `portfolio2_dev` on your existing cluster.** The old site's database is never touched.
5. **Text comes from the handoff JSON; images and resumes come from your old backup.**
6. **Extra maintenance features:**
   - Telegram alerts;
   - privacy-friendly analytics;
   - Turnstile on the contact form;
   - weekly automatic backups;
   - a health panel;
   - an activity log;
   - a link checker.

## Needed from you (not blocking Phase 1)
See the table in PROJECT_STATE.md. In short:
- Atlas user and connection string;
- Firebase service account plus Google sign-in enabled;
- Resend key and DNS records;
- Telegram bot token and chat ID;
- Gemini key;
- Turnstile keys;
- a new Netlify site and its token;
- the 6 News Without the Noise images.

Phases 1–3 can be built and tested without any of them.

## Next: Phase 1 (backend)
1. Scaffold the app.
2. Content schema, seed and legacy converter.
3. Migrations.
4. Admin auth.
5. Repositories and services.
6. All API routes.
7. SEO files and the weekly backup.

Every route will be tested against a real MongoDB.
