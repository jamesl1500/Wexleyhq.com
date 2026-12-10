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
| `/dashboard/*` | Recruiter app (not built yet; the proxy redirects signed-out users to `/login`) |

## Before launch

- Cloudflare Turnstile and per-IP rate limiting on `/api/apply/*` (marked `TODO` in the routes)
- Background job (Inngest) for embeddings, confirmation emails and recruiter summaries
- Retention job for resumes that were uploaded but never submitted
