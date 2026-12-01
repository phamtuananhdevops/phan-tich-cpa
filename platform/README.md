# CPA Learning Platform 2027 · Foundation V0.1

**Status: pilot / review only.** Existing CPA subject pages and Firebase hub are unchanged.
This folder is an independently runnable slice, not the production platform.

## Implemented

- Responsive seven-subject dashboard at /platform/.
- Shared subject catalog, question schema and moderation gate in platform/engine.js.
- Seven site-authored demo questions in platform/data/questions.json.
- Browser-local progress: attempt history, answer feedback, next subject suggestion.
- Read-only practice API: GET /api/platform-questions with optional query subject=phan-tich&demo=1.
- Dependency-free Node tests.

## Not implemented

- No cross-device sync. Progress is stored in localStorage under cpa.platform.learning.v1 and is isolated by browser and origin.
- No login, payment, entitlement enforcement, AI calls, verified question import, RAG or exam-grade scoring.
- No question content copied from legacy CPA subject pages. All examples are original and marked unreviewed.
- The public demo API exposes answers: **never reuse it for a paid or supervised exam**. Future real exams require server-side protected questions and scoring.

## Local development

From the repository root, run:

    python3 -m http.server 8080

Open http://localhost:8080/platform/

Run tests:

    node --test platform/engine.test.cjs

The serverless endpoint may be exercised using vercel dev or the included in-process test.

## Question moderation

Each question includes id, subject, topic, difficulty, status, format, prompt,
choices, correctIndex, explanation, source, year and optional review metadata.

- draft: editorial work, never public.
- demo: authored examples; only visible in explicit demo mode, not counted as official scores.
- verified: requires reviewer name and review date before appearing in default practice bank.
- rejected: removed from public practice.

Verification metadata is not a substitute for expert assessment, source validation, or copyright clearance.

## Code audit, 2026-12-01

Checked kiemtoan-cpa, phan-tich-cpa, thue-cpa, tai-chinh-cpa, ke-toan-cpa,
phap-luat-cpa, tieng-anh-cpa and the older cpathaihoa pilot.

1. Each subject has a large index.html and its own api/ai.js plus api/log-question.js.
2. AI APIs have provider selection / fallback and keep provider credentials server-side.
3. Anonymous question logging uses Vercel Blob.
4. Several subject pages contain hidden Supabase Google login widgets. Firebase Hosting of the hub does not mean Firebase Auth is in use; auth must be reconciled before migration.
5. The source repository backing the Firebase hub was not identifiable in the GitHub repositories currently accessible to the connector. This foundation lives in phan-tich-cpa only as a reversible staging slice.

## Gaps to address before charging money

- A single secure identity with scoped, user-owned progress data and database access policies.
- Server-enforced AI quotas, rate limiting, abuse prevention and usage-based cost tracking.
- Server-side protected answers, grading rubric versioning and audited outcomes.
- Content provenance, versioned legislation and expert approval workflow.
- Payment webhooks, idempotent subscriptions and server-enforced entitlements.
- Privacy controls, data export/delete, backups, monitoring and recovery.

## Next pull requests

1. Inventory and import metadata from 7 existing sources; do not auto-mark verified.
2. Reconcile Supabase login, design cross-domain identity and persistent progress with RLS tests.
3. Add a centralized AI gateway with provider fallback, quota and telemetry tests.
4. Connect a staging version of the Firebase hub without removing existing subject sites.
5. Release paid access only after acceptance criteria for content, privacy and security are met.

## Deployment and rollback

Do not deploy this pilot directly onto the public Firebase hub.
Test the platform/ route on a branch preview first. Do not merge the PR if validation fails.
Existing root index.html and legacy API endpoints remain unchanged.
