# CPA Learning Platform 2027 — working foundation V0.2

**Status:** Draft PR, tested with mocked API responses. **NOT PRODUCTION READY.**
The 7 legacy sites and Firebase hub are deliberately left unchanged.

## Already coded

| Area | Files | Scope |
| --- | --- | --- |
| Dashboard | platform/index.html, app.js | Mobile-first seven-course navigation, demo practice |
| Learning domain | platform/engine.js | Question validation, moderated public bank, local attempts |
| Demo question bank | platform/data/questions.json | 7 original examples labelled **unreviewed** |
| Public practice API | api/platform-questions.js | Read-only, demo/verified filtering; public answers ONLY for low-stakes practice |
| Optional login | platform/auth.js, api/platform-config.js | Supabase Google OAuth through explicit staging configuration |
| Cross-device progress | api/platform-progress.js, platform/server/supabase.js | User-token verified API and RLS-restricted database |
| AI Tutor beta | api/platform-ai.js | OpenAI server endpoint, 5 free questions/day per signed-in account (UTC) |
| Database | platform/migrations/001_cpa_progress_ai_usage.sql | Row-level policies + atomic quota counter |
| CI tests | platform/engine.test.cjs, platform/server/api.test.cjs | Node mocks for auth, progress, API and rate limiting |

The AI Tutor is a **general study assistant with no RAG or verified source grounding**. It must not be presented as official professional guidance, legal citation engine, or accurate exam grader.

## Run locally

At repository root:

    python3 -m http.server 8080

Open http://localhost:8080/platform/.

Without configured API routes, the public demo works locally (account / AI remain disabled).
To test authenticated endpoints, run on Vercel preview with environment variables and a Supabase staging project.

Run tests:

    node --test platform/engine.test.cjs platform/server/api.test.cjs

The automated tests mock Supabase/OpenAI and **do not prove** actual OAuth, PostgreSQL RLS, provider calls, or production browser experience.

## Required staging setup (do not put secrets in Git or chat)

1. Choose the Supabase project that will be the identity authority. Review whether the 7 existing pages already share that project.
2. Run SQL in platform/migrations/001_cpa_progress_ai_usage.sql on **staging**. Test RLS with two distinct user accounts:
   - User A can read/write A progress, cannot read/write B progress, including by direct PostgREST request.
   - Anonymous users cannot see any progress.
   - AI quota increments atomically; sixth request in one UTC day is rejected.
3. Configure Google provider in Supabase Authentication. Add the **exact staging redirect URL** to the allowed redirect list.
4. Configure Vercel environment variables on preview/staging:
   - SUPABASE_URL — public HTTPS Supabase project URL.
   - SUPABASE_PUBLISHABLE_KEY — public publishable key (or legacy SUPABASE_ANON_KEY).
   - OPENAI_API_KEY — **server-side secret**, never use a client-accessible key.
   - CPA_AI_MODEL — optional server model id (defaults to gpt-4o-mini).
5. Test /platform/ on mobile and desktop, sign in, answer a demo question, refresh, sign out, sign into another account and verify data isolation.
6. Test AI request budget (5/day, UTC). **Provider error can consume a quota credit**; implement refund/idempotency before selling access.

Never pass a Supabase service-role key into SUPABASE_PUBLISHABLE_KEY. The system uses the real user's bearer token with PostgREST RLS. No admin bypass is needed for learner progress.

## Moderation and content constraints

- No copying full exam questions/answers from the legacy sites has happened yet.
- 7 demo items are marked unreviewed and only used in explicit demo mode. Not official scores.
- Real verified exam question records must be stored in a **protected server-side database**, NOT the publicly downloadable platform/data/questions.json.
- Official scoring must be performed server-side with a versioned rubric, protected solutions, content copyright permissions and expert review.
- User-submitted demo scores are **not tamper-proof** and cannot be used for paid ranking/exam assessment.
- Browser-local data is per origin, not synced unless authenticated and configured. Signing out clears local draft progress.

## What remains before a real launch

1. Locate and migrate **the Firebase hub source repository**, unify routes/domain and preserve legacy links.
2. Inventory & normalize seven existing course datasets; expert review of answers, provenance and legal-version applicability.
3. Replace demo API with protected question/answer storage and server-side rubric scoring.
4. Build RAG indexes from licensed/officially usable sources with page/section citations, evaluation harness and human review.
5. Production hardening: server-side spending caps, token telemetry, abuse prevention, retry/refund for failed AI calls, resilience and monitoring.
6. Payments: choose contracted payment provider, verified webhook signature and idempotent transaction handling, entitlement lifecycle, invoices/refund workflow.
7. Privacy/legal: clear terms, data deletion/export, copyright and legal content review, accessibility and production deployment acceptance tests.

## Rollback

This PR changes only new files under /platform/, /api/platform-*.js and its test workflow.
The root index.html, legacy /api/ai.js and /api/log-question.js are untouched.
Keep as draft until staging configuration and manual validation succeed. **Do not merge while the 2026 exam is in progress.**
