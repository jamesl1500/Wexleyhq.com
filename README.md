# Wexley

An applicant tracking system where candidates upload a resume and Claude fills in the application for them to review.

**Stack:** Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage, RLS) · Claude API

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in the keys
npm run dev
```

| Variable | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys |
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys (server only) |
| `ANTHROPIC_API_KEY` | console.anthropic.com |

## How the resume autofill works

1. **`POST /api/apply/upload-url`**: registers a `resumes` row and returns a one-time signed upload URL. The browser uploads straight to the private `resumes` bucket at `{org_id}/{resume_id}.pdf|docx`.
2. **`POST /api/apply/parse`**: downloads the file, checks its magic bytes, and sends it to Claude Haiku (PDFs as native document blocks, `.docx` converted to text with `mammoth`). The output is constrained to a Zod schema with structured outputs. The schema includes the job's custom questions marked `ai_fillable`. Each resume is parsed at most once.
3. The form fills only **empty** inputs and marks each AI-filled field with a "From your resume" badge. Editing a field removes its AI marker, so `applications.ai_prefilled_fields` records what the candidate kept unchanged, which tells you how accurate the parsing is.
4. **`POST /api/apply/submit`**: validates everything, then calls `public.submit_application()`, one transaction that finds or creates the candidate (it never overwrites an existing candidate), links the resume, places the application in the first stage, and writes an audit event.

The system prompt treats resume text as untrusted data (to resist prompt injection), and Claude never scores or ranks candidates.

## Database

Migrations live in `supabase/migrations/` and are applied to project `lwdeuwfpbvqbgakyzivs`.

- **Multi-tenancy:** every tenant table has `org_id`, and child tables use composite foreign keys `(parent_id, org_id)` so a row can't point at another org's data.
- **Roles** (`org_members.role`): `owner`, `admin`, `recruiter`, `hiring_manager` see all of the org's data. An `interviewer` sees only applications they're assigned to through an interview.
- **RLS** is on for every table. The `anon` role has no table access. Public careers pages and the apply API use the secret key server-side and select explicit columns.
- **Triggers:** new jobs get a default pipeline (Applied → Screen → Interview → Offer → Hired / Rejected). `published_at` is stamped the first time a job opens, and new auth users get a `profiles` row.
- `public.create_organization(name, slug)` creates an org and makes the caller its owner.

Regenerate types after a migration:

```bash
npx supabase gen types typescript --project-id lwdeuwfpbvqbgakyzivs > src/lib/supabase/database.types.ts
```

## Routes

| Route | What it is |
| --- | --- |
| `/jobs/[org]` | Public careers page listing open roles |
| `/jobs/[org]/[job]` | Job description and the apply form |
| `/login`, `/signup`, `/forgot-password`, `/reset-password` | Auth pages (react-hook-form + zod; Server Functions in `src/app/(auth)/actions.ts`) |
| `/auth/confirm` | Landing point for every auth email link (`token_hash`) and PKCE redirects (`code`) |
| `/onboarding` → `/workspace` → `/team` | About you, create workspace (`create_organization`), invite teammates |
| `/invite/[token]` | Accept a team invitation (`accept_invitation` checks the signed-in email matches) |
| `/dashboard` | Staff overview: stats, latest applications, setup checklist |
| `/dashboard/jobs`, `/jobs/new`, `/jobs/[jobId]`, `/jobs/[jobId]/edit` | Jobs list, job editor with screening questions, pipeline board, publish/close/archive |
| `/dashboard/applications/[id]` | Candidate: contact, resume summary and download, answers, stage moves, notes, activity |
| `/dashboard/candidates` | Search everyone who has applied |
| `/dashboard/team`, `/dashboard/settings` | Members, roles, invitations; workspace name |

## Auth & onboarding

- **Flow:** sign up → confirm email → `/auth/confirm` → `/onboarding` (3 steps) → `/dashboard`. Invitees go sign up → confirm → `/invite/[token]` → `/dashboard`, skipping workspace creation.
- **Proxy:** signed-out requests to `/dashboard` and `/onboarding` redirect to `/login?next=…`; signed-in users visiting `/login`, `/signup` or `/forgot-password` go to the dashboard. `/dashboard` sends anyone without a workspace to `/onboarding`.
- **Session reads** go through `src/lib/auth/session.ts` (`getClaims()` verifies the JWT). Pages that read the session render inside `<Suspense>` as Cache Components requires.
- **Validation** lives in `src/lib/auth/schemas.ts`, shared by react-hook-form in the browser and the Server Functions on the server.
- **Supabase dashboard settings:**
  - Authentication → URL Configuration: set Site URL to `https://wexleyhq.com`, and add `http://localhost:3000/auth/confirm**` and `https://wexleyhq.com/auth/confirm**` to Redirect URLs (the `**` allows the `?next=` query string).
  - Optional, recommended: point the Confirm signup, Magic link and Reset password email templates at `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email` (use `type=recovery` for reset). The app always sets the redirect to `…/auth/confirm?next=…`, so this keeps the destination and lets links open on a different device than the one that requested them.
  - Configure custom SMTP before launch. The built-in sender is heavily rate-limited.
- **Invitation emails** aren't sent yet. The team step shows copyable invite links (`TODO` in `src/app/onboarding/actions.ts`).

## Staff dashboard

- **Who sees what:** owner/admin/recruiter/hiring manager are staff and see the whole workspace; interviewers only see candidates they're assigned to. Recruiters and up manage jobs; admins manage the team and settings. `src/lib/dashboard/permissions.ts` mirrors the RLS policies so the UI only offers allowed actions. The database still enforces everything.
- **Data access:** every read runs as the signed-in user (RLS applies) through `src/lib/dashboard/queries.ts`, filters by `org_id`, and selects explicit columns. The admin key isn't used in the dashboard.
- **Writes:** Server Functions in `src/app/dashboard/actions/` re-check the role, validate with the zod schemas in `src/lib/dashboard/schemas.ts`, and scope every write to the active workspace. Stage moves go through `move_application()`, which updates the stage and writes the audit event in one transaction under RLS.
- **Multiple workspaces:** the active one is kept in an httpOnly `wexley_org` cookie. It can only select a workspace the user already belongs to.
- **Untrusted content:** candidate links render only if they're `http(s)`. Search text is reduced to safe characters before it reaches a PostgREST filter. Resumes open through a 60-second signed URL minted per click.
- **Performance:** RLS policies check `org_id in (select private.staff_org_ids())`, which runs once per query rather than once per row. On 20k applications that took a count from 2.3 s to 5 ms. The overview and job list are single RPCs (`org_overview`, `job_summaries`), and candidate pagination fetches one extra row instead of counting.

## Testing

```bash
npm test            # Vitest, once
npm run test:watch  # Vitest, watch mode
```

- **Unit tests** (`src/**/*.test.ts`, Node): redirect safety, error mapping, slugs, every zod schema, the auth and onboarding Server Functions, the invite actions, the `/auth/confirm` route and the proxy. Supabase, `next/navigation` and `next/headers` are mocked (`test/mocks.ts`), so no network or real project is touched.
- **Component tests** (`*.test.tsx`, jsdom): the sign-up, workspace and team forms with react-hook-form, including server field errors mapped onto fields.
- **Database tests** (`supabase/tests/invitations.sql`, `supabase/tests/dashboard.sql`): onboarding RPCs, tenant isolation, interviewer visibility, `move_application`, the team directory and summaries, against a real project. The script runs in one block that always ends by raising, so it rolls back. Success reads `ERROR: ALL PASSED (n checks)`. Run it in the SQL editor or via the Supabase MCP.

## Before launch

- Cloudflare Turnstile and per-IP rate limiting on `/api/apply/*` (marked `TODO` in the routes)
- Background job (Inngest) for embeddings, confirmation emails and recruiter summaries
- Retention job for resumes that were uploaded but never submitted
