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
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare → Turnstile (set both in production; see *Abuse protection*) |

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
| `/jobs/[org]/[job]` | Job description and the apply form. Members of the company see a "Go to dashboard" bar instead, plus "See candidates for this role" and "Edit job post" in place of the form. Those links switch to that workspace first. The apply API refuses anyone signed in as a member, and any email that belongs to a member (`is_org_member_email`, service role only). |
| `/login`, `/signup`, `/forgot-password`, `/reset-password` | Auth pages (react-hook-form + zod; Server Functions in `src/app/(auth)/actions.ts`) |
| `/auth/confirm` | Landing point for every auth email link (`token_hash`) and PKCE redirects (`code`) |
| `/onboarding` → `/workspace` → `/team` | About you, create workspace (`create_organization`), invite teammates |
| `/invite/[token]` | Accept a team invitation (`accept_invitation` checks the signed-in email matches) |
| `/dashboard` | Staff overview: stats, latest applications, setup checklist |
| `/dashboard/jobs`, `/jobs/new`, `/jobs/[jobId]`, `/jobs/[jobId]/edit` | Jobs list, job editor with screening questions, pipeline board, publish/close/archive |
| `/dashboard/applications/[id]` | Candidate: contact, resume summary and download, answers, stage moves, notes, activity |
| `/dashboard/candidates` | Search everyone who has applied |
| `/dashboard/team` | Members, roles, invitations |
| `/dashboard/settings` | Your profile, keyboard shortcuts, leave a workspace, delete your account (every member) |
| `/dashboard/settings/workspace` | Name, website, careers intro, accent colour, salary visibility, default interview length (admins); delete the workspace (owner) |
| `/dashboard/settings/billing` | Plan, usage against limits, upgrade through Stripe Checkout, billing portal (admins) |
| `/account/delete` | Delete your own account, for staff and candidates |
| `/privacy`, `/terms` | Drafts until approved; see *Privacy policy and terms* |
| `/api/stripe/webhook` | Stripe webhook; keeps `billing_accounts` and `organizations.plan` in sync |

## Auth & onboarding

- **Flow:** sign up → confirm email → `/auth/confirm` → `/onboarding` (3 steps) → `/dashboard`. Invitees go sign up → confirm → `/invite/[token]` → `/dashboard`, skipping workspace creation.
- **Proxy:** signed-out requests to `/dashboard` and `/onboarding` redirect to `/login?next=…`; signed-in users visiting `/login`, `/signup` or `/forgot-password` go to the dashboard. `/dashboard` sends anyone without a workspace to `/onboarding`, except candidate accounts, which go to `/candidate`.
- **Session reads** go through `src/lib/auth/session.ts` (`getClaims()` verifies the JWT). Pages that read the session render inside `<Suspense>` as Cache Components requires.
- **Validation** lives in `src/lib/auth/schemas.ts`, shared by react-hook-form in the browser and the Server Functions on the server.
- **Supabase dashboard settings:**
  - Authentication → URL Configuration: set Site URL to `https://wexleyhq.com`, and add `http://localhost:3000/auth/confirm**` and `https://wexleyhq.com/auth/confirm**` to Redirect URLs (the `**` allows the `?next=` query string).
  - Email templates: paste in the files from `supabase/templates/` (see *Email* below). Their links use `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email` (`type=recovery` for reset), so a link works on a different device or browser from the one that requested it. The app always sets the redirect to `…/auth/confirm?next=…`; a caller that omits it would produce a broken link.
  - Configure custom SMTP before launch. The built-in sender is heavily rate-limited.
- **Invitations** are emailed when you invite someone, and the team step also shows links to copy.

## Staff dashboard

- **Who sees what:** owner/admin/recruiter/hiring manager are staff and see the whole workspace; interviewers only see candidates they're assigned to. Recruiters and up manage jobs; admins manage the team and settings. `src/lib/dashboard/permissions.ts` mirrors the RLS policies so the UI only offers allowed actions. The database still enforces everything.
- **Data access:** every read runs as the signed-in user (RLS applies) through `src/lib/dashboard/queries.ts`, filters by `org_id`, and selects explicit columns. The admin key isn't used in the dashboard.
- **Writes:** Server Functions in `src/app/dashboard/actions/` re-check the role, validate with the zod schemas in `src/lib/dashboard/schemas.ts`, and scope every write to the active workspace. Stage moves go through `move_application()`, which updates the stage and writes the audit event in one transaction under RLS.
- **Multiple workspaces:** the active one is kept in an httpOnly `wexley_org` cookie. It can only select a workspace the user already belongs to.
- **Untrusted content:** candidate links render only if they're `http(s)`. Search text is reduced to safe characters before it reaches a PostgREST filter. Resumes open through a 60-second signed URL minted per click.
- **Interviews and scorecards:** staff schedule interviews from a candidate's page through `schedule_interview()` and cancel them through `cancel_interview()`. Each RPC writes the interview and its audit event in one transaction. A trigger only accepts interviewers who belong to the workspace. Interviewers submit a scorecard: four 1–4 ratings, a recommendation and notes. They can't see each other's scorecards; staff see them all. `/dashboard/interviews` lists everyone's own schedule and any scorecards they still owe.
- **Working fast:** ⌘K / Ctrl+K (or `/`) opens a command palette that searches candidates and jobs. `g` then a letter jumps between pages (`g j` for Jobs). `j` / `k` step through a job's candidates. Ctrl+Enter saves a note.
- **Board:** drag cards between columns, or use each card's stage menu from the keyboard. Moves show immediately, roll back if the server refuses, and can be undone from the toast. Cards flag candidates idle for a week or more and show the next interview.
- **Candidate self-scheduling:** in the schedule dialog, *Let the candidate choose* offers 1–10 times (`offer_interview_slots()`) instead of setting one. The candidate gets an email with a link to their portal and picks a time there (`portal_pick_slot()`). That sets the time, confirms it, and sends everyone the usual calendar invites. The person who offered the times is also told.
  - The portal only lists times that are at least an hour away and still free for the whole panel, across every workspace those people belong to (`private.open_slots`).
  - Picking re-checks this under a per-interviewer lock, so two candidates can't take the same panel's time; the second sees "that time was just taken".
  - If nothing works, the candidate asks for other times from the same card. Staff see the offered times (past ones struck through) and any request on the interview.
- **Rejecting:** moving a candidate into Rejected (from the board, its stage menu or the candidate page) opens a dialog. It asks for a reason from a fixed list (stored in `applications.rejection_category`, for reporting) and an optional note. Both stay internal. It also asks when to email the candidate: tomorrow (the default), in 2 days, within half an hour, or not at all. Tick cards on the board to reject up to 200 at once (`reject_applications()`, which uses each job's Rejected stage and skips anyone already rejected).
  - The email is queued with `send_after` set to that time. Until then the candidate portal shows their previous status and hides the rejection from their timeline (`rejection_visible_at`).
  - Undo from the toast, or moving them to any other stage before the email goes out, cancels it: a trigger marks the pending outbox row `cancelled`.
  - The wording is a workspace setting (Settings → Workspace → Rejection email) with `{first_name}`, `{job_title}` and `{company}` placeholders. The internal reason is never included.
- **Bulk actions:** tick candidates on the candidates list, or cards on a board, to move up to 200 at once (`bulk_move_applications()`), reject them, or (on the list) export them as CSV. From the list, *Move to…* picks a stage kind, and each candidate goes to their own job's first stage of that kind; anyone already in a stage of that kind stays put, so round 2 isn't sent back to round 1. On a board, it picks one of that job's stages. Each move is audited like a single one, and the toast can undo it. The CSV export runs in the browser from the rows on screen, and cells that start with `=`, `+`, `-` or `@` are prefixed with `'` so spreadsheets don't run them as formulas.
- **Saved views:** save the candidates list's search, stage and job filters under a name (`saved_views`). Views are personal unless shared with the workspace's staff. You can delete your own; admins can also delete shared ones. Up to 30 per person per workspace.
- **Reply promise:** a job can promise a reply within 3 to 14 days (`jobs.reply_within_days`). It shows on the posting, in the confirmation and in the candidate portal, and staff see a countdown on the board, the candidate's page and the overview. Overdue candidates go to the top of their column.
  - **What counts:** an email about their application that was actually sent: an interview invite or offered times, a rejection, or *Send an update* from the candidate's page. Moving a card doesn't count. Without Resend configured, nothing does.
  - **Stored** in `application_replies`, written only by database triggers. Staff can read it but not change it. The due date is fixed when someone applies. People who applied before the feature existed aren't tracked.
- **Interview feedback:** when you reject someone whose scorecards are in, the dialog can add a short note about their interviews to the rejection email. Write it, or pick one or two scorecard areas and choose *Draft with AI* (`src/lib/dashboard/draft-feedback.ts`).
  - **What Claude gets:** the job title, the areas picked and what the person typed. Not the candidate's name, resume, ratings or anyone's scorecard notes. It declines to draft from personal remarks.
  - **Approval:** a draft can't be sent until someone ticks that they've read it. `applications.rejection_feedback_ai` records that AI drafted it, and the email and portal tell the candidate.
  - Limited to 20 drafts per person every 10 minutes and 100 a day. It uses `claude-opus-5-6`, which Anthropic only offers with 30-day data retention, so it won't work under a zero-retention agreement.
- **Second look:** an open job's page lists past candidates who asked to hear about other roles, with every scorecard behind each one (`second_look()`).
  - **Who:** they opted in within the last 12 months, their earlier application is over, at least as many interviewers said yes as no, they haven't applied to this job, and nothing else of theirs is in progress. Same department first, then most recent. No AI is involved.
  - **Inviting** emails them a link to apply, once per job. Nobody is added to a job without applying.
  - **Consent** is in `future_role_consents`, which only the candidate can change, from the portal.
- **Response record:** admins can show "Replies to 96% of applicants, usually within 4 days" on the careers and job pages (*Settings → Workspace*, off by default). `org_response_record()` covers everyone who applied in the 90 days ending 14 days ago, on every job, so each has had 14 days to hear back. It needs 10 applicants. It can be hidden but not edited; deleting a candidate removes them from it.
- **Sources:** add `?source=linkedin` (or `utm_source`) to a careers or job link and applications from that visit record it. It shows on the candidate's page and in the overview's *Where candidates come from*. Without one, the source is the careers page.
- **Overview:** `org_insights()` returns 14 days of applications, the funnel for open jobs, stalled candidates and sources in one call. Times show in the viewer's time zone.
- **Performance:** RLS policies check `org_id in (select private.staff_org_ids())`, which runs once per query rather than once per row. On 20k applications that took a count from 2.3 s to 5 ms. The overview and job list are single RPCs (`org_overview`, `job_summaries`), and candidate pagination fetches one extra row instead of counting.

## Settings

- **Workspace settings** are stored in `organizations.branding` (`accent`, `intro`, `website`) and `organizations.settings` (`show_salary`, `default_interview_minutes`, `rejection_message`, which is null for the default wording). `src/lib/dashboard/settings.ts` reads them with safe defaults, so bad stored values never reach a page. The careers pages use the accent, intro and website. Hidden salaries are left out of the page and the JobPosting structured data.
- **Logo and cover photo:** admins upload them under Settings → Workspace. They appear on the careers pages (the logo in the header, the cover above the intro, the cover as the link preview), in emails to candidates, and as the logo in the job's structured data.
  - Files live in the public `org-branding` bucket (PNG, JPG or WebP; logo up to 2 MB, cover up to 5 MB; no SVG, since it can carry script). Nobody but the service role writes there: `startBrandingUpload` hands an admin a one-time signed upload URL under their workspace's folder.
  - `saveBrandingImage` then downloads the file and checks its size and first bytes before recording the path in `branding.logo_path` / `cover_path`. It deletes anything that fails, and the image it replaces.
  - `readBranding` only accepts paths the app could have written for that workspace, since `branding` is admin-writable jsonb. Saving the rest of the workspace settings keeps both images.
- **Column grants:** signed-in users can only update `name`, `branding` and `settings` on `organizations`. The plan, slug and custom domain change only on the server.

## Billing (Stripe)

- **Plans:**

  | Plan | Price | Open jobs | Seats |
  | --- | --- | --- | --- |
  | Starter | Free | 1 | 3 |
  | Essentials | $60/month, or $45/month billed yearly ($540) | 5 | 10 |
  | Growth | $120/month, or $100/month billed yearly ($1,200) | Unlimited | Unlimited |
  | Enterprise | Custom | Unlimited | Unlimited |

  Seats count members plus pending invitations. The billing page shows the amounts Stripe has. The limits live in `src/lib/billing/plans.ts` and `private.plan_limits()`, and must match. Enterprise is set by hand, and Stripe never changes it. Triggers enforce the limits in the database (errcode `53400`), and the app turns that error into an upgrade message.
- **Features Starter doesn't include** (as the pricing page lists them): the interviewer role, scorecards, and AI answers for custom questions. `planIncludes()` in `src/lib/billing/plans.ts` and `private.plan_includes()` must match.
  - The database refuses new interviewer invitations, role changes to interviewer and new scorecards on Starter (errcode `53400`, hint `plan_feature`). Accepting an interviewer invitation sent before a downgrade still works.
  - The parse route never sends a Starter workspace's questions to Claude, so only the standard fields are prefilled.
  - The UI shows the option as "Essentials and up" instead of failing. Downgrading keeps what's there: existing interviewers keep their role, and submitted scorecards stay readable.
- **Flow:** choosing a plan → `startCheckout(plan, interval)` creates (once) a Stripe Customer for the workspace and opens Checkout in `subscription` mode, with a 14-day trial the first time only. **Manage billing** opens the Stripe customer portal. The webhook is the source of truth. On each subscription event it re-reads the customer's subscriptions from Stripe and writes `billing_accounts` and `organizations.plan`, so repeated or out-of-order events are harmless. `stripe_events` de-duplicates deliveries and logs disputes, refunds and fraud warnings.
- **Setup:**
  1. Create a Stripe [sandbox](https://docs.stripe.com/sandboxes) for development (separate from live).
  2. Create an **Essentials** product and a **Growth** product, each with a monthly and a yearly recurring price. Put the four Price IDs in `STRIPE_PRICE_ESSENTIALS_MONTHLY`, `STRIPE_PRICE_ESSENTIALS_YEARLY`, `STRIPE_PRICE_GROWTH_MONTHLY` and `STRIPE_PRICE_GROWTH_YEARLY`. A plan without both prices shows as unavailable.
  3. Create a **restricted key** (`rk_…`) with write access to Customers, Checkout Sessions, Customer portal and Subscriptions, and read access to Prices and Charges. Without write access to Subscriptions, owners with a paid plan can't delete their workspace. Set it as `STRIPE_SECRET_KEY`.
  4. Add a webhook endpoint at `https://<your-domain>/api/stripe/webhook` and subscribe it to these events:
     - `checkout.session.completed`, `checkout.session.async_payment_succeeded`;
     - `customer.subscription.created`, `.updated`, `.deleted`, `.paused`, `.resumed`;
     - `invoice.paid`, `invoice.payment_failed`;
     - `charge.dispute.created`, `charge.refunded`, `radar.early_fraud_warning.created`.

     Set its signing secret as `STRIPE_WEBHOOK_SECRET`.
  5. Configure the customer portal (Settings → Billing → Customer portal): allow cancelling and updating the payment method, and under *Subscriptions → Customers can switch plans* add both products with all four prices. **Change plan** on the billing page opens this screen directly, and Stripe prorates the switch.
  6. Locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook`, and use the `whsec_…` it prints.
- **Tax:** Stripe Tax isn't enabled. Before turning on `automatic_tax`, add tax registrations in Stripe, or no tax is collected.

## Legal and self-identification questions

- **Common legal questions:** the job editor's *Application questions* section has one-click presets for work authorization, visa sponsorship and being 18 or older. They're added as required yes/no questions that AI never answers from a resume. They're ordinary questions: visible to the team, and editable to fit where you hire.
- **Voluntary self-identification (EEO):** each job can ask about gender, race or ethnicity, veteran status and disability status. These appear in their own section of the apply form. The categories follow the US EEO-1 and VEVRAA/Section 503 forms; federal contractors must also use the official OFCCP CC-305 disability form text, which this doesn't reproduce.
  - **Voluntary by design:** every question includes "I don't wish to answer". *Require a response* means the candidate has to pick something, and declining counts; answering can't be made compulsory.
  - **Stored apart:** answers go to `application_demographics`, never to `applications.answers`. RLS is on with no policies and table grants are revoked, so no staff role can read a row. Answers never reach AI, the candidate's draft, the candidate portal or the application page. They're deleted with the application.
  - **Reporting:** `demographics_summary(org, job?)` returns totals to owners and admins only (null for anyone else). The job page shows them once at least 5 candidates have responded for that job.
  - **Settings:** stored in `jobs.form_schema.demographics` (`fields`, `require_response`). A bad value turns the section off and never breaks the form.
- **Outside the US:** these categories are US-specific. Elsewhere, for example under the GDPR, this is special category data with its own rules; check before turning it on.

## Candidate portal

Candidates follow their applications at `/candidate`.

- **Sign-in:** a magic link sent to the email they applied with (`/candidate/sign-in`). The first sign-in creates an auth user with `account_type: "candidate"` in its metadata, which picks the candidate wording in the *Confirm signup* template. Candidates have no workspace membership, so every staff RLS policy hides everything from them.
- **Access:** the `portal_*` database functions (`SECURITY DEFINER`) match applications on the caller's **verified** sign-in email, across every company they applied to. They return candidate-safe fields only. Status is the stage *kind* (Application received, Under review, Interviewing, Offer, Hired, Not moving forward, Withdrawn), never internal stage names, notes, scorecards or rejection reasons.
- **Candidates can:**
  - see each application's status, history and what they sent;
  - confirm an upcoming interview, or ask for another time with a note;
  - download an interview as a calendar file;
  - withdraw an application that's still in progress;
  - ask the company to delete their data (see *Deleting data*);
  - read feedback on their interviews, if the team sent any;
  - after an interview, once the application is over, say they're open to other roles there. Everyone interviewed gets the choice, so it gives nothing away about their scorecards;
  - edit an application that's still in progress (`/candidate/applications/[id]/edit`): name, phone, location, links and answers to the job's questions. The email can't change, because it's how the portal finds them, and a new resume still goes by email. Answers are checked with the apply form's rules. `portal_update_application` re-checks the basics (only the job's questions, http(s) links, required answers), keeps answers to questions the job has since removed, and clears the "from your resume" marker on anything rewritten. Contact details live on the per-company candidate record, so they change for every application to that company.
- **Staff see:** responses on the interview list, a withdrawn banner and board badge, timeline entries (including "Candidate updated their application: phone and 2 answers"), and an email to whoever scheduled the interview (or posted the job) for responses and withdrawals. Edits send no email. Each edit's event keeps the previous values for audit; the candidate's own history shows only that an edit happened. A trigger stops staff from writing the candidate-owned columns.
- **Emails link in:** the application confirmation links to the portal, and the candidate's interview invite links to the application to confirm.

## Email

Two kinds of email, sent two ways:

- **Auth emails** (confirm sign-up, magic link, password reset, email change) are sent by Supabase Auth through its SMTP settings (Resend). Templates are in `supabase/templates/`. Paste each into *Authentication → Email Templates* in the Supabase dashboard:

  | File | Template |
  | --- | --- |
  | `confirmation.html` | Confirm signup |
  | `magic_link.html` | Magic link |
  | `recovery.html` | Reset password |
  | `email_change.html` | Change email address |
  | `invite.html` | Invite user |

- **Transactional emails** are sent by the app through the Resend API:

  | Email | To | When |
  | --- | --- | --- |
  | Application received | Candidate | They apply |
  | Update from the team | Candidate | Staff use *Send an update* |
  | Second look | Candidate | Staff invite a past finalist who opted in to apply for another role |
  | New application | Job creator (or owners and admins if they've left) | A candidate applies |
  | Interview scheduled | Panel, plus the candidate if *Email the candidate* is ticked | An interview is scheduled |
  | Interview cancelled | Panel, plus the candidate if they were emailed about it | An upcoming interview is cancelled |
  | Team invitation | Invitee | An admin invites someone |
  | Interview response | Whoever scheduled it (or owners and admins) | A candidate confirms or asks for another time |
  | Application withdrawn | Job creator (or owners and admins) | A candidate withdraws |
  | Data deletion request | Owners and admins | A candidate asks for their data to be deleted |
  | Pick an interview time | Candidate | Staff offer times to choose from (invites go out once they pick) |
  | Not moving forward | Candidate | They're rejected with an email; held until the chosen time and cancelled if they're moved back first |

  Templates are in `src/lib/email/templates.ts`. In development, preview them all at `/dev/emails`. Interview emails attach a calendar invite (`.ics`).
- **Delivery:** emails are written to `public.email_outbox` (service role only), then sent right after the response. Anything that fails goes back in the queue with backoff (1, 5, 15, 60 and 240 minutes, 6 attempts). Each email has an idempotency key, also sent to Resend, so it can't go out twice. `GET /api/cron/email` sends anything still due and clears bodies older than 30 days. Vercel Schedules runs it every 15 minutes (`email-outbox` in `vercel.json`) and sends `Authorization: Bearer $CRON_SECRET`.
- **Setup:**
  1. Verify your sending domain in Resend and set `EMAIL_FROM` to an address on it.
  2. Set `RESEND_API_KEY` (a *sending access* key is enough) and `CRON_SECRET`.
  3. In Vercel, add `CRON_SECRET` (16+ random characters) to the Production environment variables. The `email-outbox` schedule starts active in production; Preview schedules start inactive.

  Without `RESEND_API_KEY`, emails stay queued and go out once it's set.

## Testing

```bash
npm test            # Vitest, once
npm run test:watch  # Vitest, watch mode
```

- **Unit tests** (`src/**/*.test.ts`, Node): redirect safety, error mapping, slugs, every zod schema, the auth and onboarding Server Functions, the invite actions, the `/auth/confirm` route and the proxy. Supabase, `next/navigation` and `next/headers` are mocked (`test/mocks.ts`), so no network or real project is touched.
- **Component tests** (`*.test.tsx`, jsdom): the sign-up, workspace and team forms with react-hook-form, including server field errors mapped onto fields. Also the pipeline board (drag and drop, undo, filtering, the reject dialog, bulk reject and bulk move), the candidates list (bulk move, reject and CSV export) and saved views, the portal time picker, the interview scheduler and scorecard forms, and the command palette.
- **Database tests** (`supabase/tests/invitations.sql`, `dashboard.sql`, `interviews.sql`, `billing.sql`, `email_outbox.sql`, `portal.sql`, `team_apply.sql`, `demographics.sql`, `abuse_and_plans.sql`, `rejections.sql`, `self_scheduling.sql`, `saved_views_bulk_move.sql`, `data_deletion.sql`, `reply_promise.sql`, `feedback_second_look.sql`): run against a real project. They cover:
  - onboarding RPCs and tenant isolation;
  - interviewer visibility and `move_application`;
  - the team directory and summaries;
  - interview scheduling and cancelling, panel membership and scorecard privacy;
  - `org_insights`;
  - plan limits, organization column grants, billing privacy, `org_usage` and `leave_organization`;
  - the email outbox: idempotency, claiming and access (`email_outbox.sql`);
  - the candidate portal: verified-email matching, no leaks of internal data, responses, withdrawals, edits and the staff write guard (`portal.sql`);
  - reply promises: due dates, which emails count, that staff can't forge or delete a missed reply, and the response record's arithmetic (`reply_promise.sql`);
  - rejection feedback staying hidden until the rejection is due, consent only the candidate can change, and who a second look lists (`feedback_second_look.sql`);
  - matching team emails for the apply check (`team_apply.sql`);
  - self-identification storage, privacy and admin-only totals (`demographics.sql`);
  - rate limits, abandoned-resume cleanup and plan features (`abuse_and_plans.sql`);
  - rejections: recorded reasons, timing limits, the portal hiding a pending rejection, undo cancelling the email, and bulk rejects staying inside the workspace (`rejections.sql`);
  - self-scheduling: offers, open times only, busy panels, double picks, strangers, and asking for other times (`self_scheduling.sql`);
  - deleting candidates, accounts and workspaces: who may, what goes, what stays, and which files are queued (`data_deletion.sql`);
  - saved views: who sees, saves and deletes them, and the limit; bulk moves by stage and by kind, skipping other workspaces and refusing Rejected (`saved_views_bulk_move.sql`). Each script runs in one block that always ends by raising, so it rolls back. Success reads `ERROR: ALL PASSED (n checks)`. Run it in the SQL editor or via the Supabase MCP.

## Abuse protection

- **Rate limits:** `/api/apply/upload-url`, `/api/apply/parse`, `/api/apply/submit` and `/api/leads` are limited per IP (limits in `src/lib/security/rate-limit.ts`, for example 10 uploads per 10 minutes and 40 per day). Counts live in Postgres (`private.rate_limit_hits`, via `rate_limit_hit()`), so there's no extra service. The IP is never stored, only an HMAC of it. Over the limit gets a 429 with `Retry-After`. If the database can't be reached, requests go through rather than lose an application.
- **Bot check:** starting an upload (each one can lead to a paid Claude read), submitting an application and requesting a demo need a Cloudflare Turnstile token in the `x-turnstile-token` header. The widget (`src/components/security/turnstile.tsx`) is invisible unless Cloudflare needs a click, and fetches a fresh single-use token for each request. Without `TURNSTILE_SECRET_KEY` the check is skipped and a warning is logged, so local development needs no keys. **Set both keys in production.**
- **Abandoned uploads:** resumes uploaded more than 24 hours ago that never became part of an application are deleted, file and row, by `GET /api/cron/cleanup`. It runs daily (`cleanup` in `vercel.json`) with the same `CRON_SECRET`, and also removes files still queued from other deletes and clears finished rate-limit windows. Resume ids only live in the open tab, never in the saved draft, so nothing else can still reach them. A submission after that gets "upload it again".

## Deleting data

Everything here is permanent and asks you to type a name first.

| What | Who | How |
| --- | --- | --- |
| A candidate | Owners and admins, at the bottom of the candidate's page | `delete_candidate()` removes the person from that workspace: every application, resume, answer, note, interview, scorecard, event, and email to or about them |
| A workspace | The owner, under Settings → Workspace | `deleteWorkspace` cancels the Stripe subscription right away, then `delete_organization()` removes everything. If Stripe fails, nothing is deleted. The function is service role only, so nobody can skip the Stripe step. Stripe keeps the customer and its invoices |
| Your account | Anyone, at `/account/delete` | `delete_account()`. Owners must delete their workspaces first. Notes, scorecards and jobs stay with the company as "Former teammate" |
| A candidate's request | The candidate, from an application in the portal | `portal_request_deletion()` flags the candidate and emails the owners and admins. The company decides, because it may have to keep hiring records |

- **Files:** triggers on `resumes` and `organizations` put each deleted row's files in `private.file_deletions`, in the same transaction. `drainFileDeletions()` removes them right after the response, and the daily cleanup job retries anything left, so a storage outage can't leave a resume behind.
- **Not covered:** demo requests (`marketing_leads`) are deleted by hand, and Supabase backups keep deleted data until they expire.

## Privacy policy and terms

The text is in `src/lib/marketing/content/privacy.ts` and `terms.ts`, and the settings in `src/lib/marketing/legal.ts`. **Both are drafts and need a lawyer's approval.** Until `published` is true they return 404 in production, show a draft banner elsewhere, and nothing links to them. To publish, fill in every `[[placeholder]]` (a test fails if one is left), set `effectiveDate`, and set `published: true`. The footer, sitemap, sign-up page, apply form and candidate portal then link to them.

The privacy policy describes what the code does. Change it when you change what's collected, who receives it or how long it's kept.

## Analytics

Google Analytics 4 (`G-0RQNMDK700`) runs on the live site only. To try it locally, set `NEXT_PUBLIC_GA_ID`.

The tag reports page addresses and titles, so it only runs on the pages listed in `src/lib/analytics.ts`: the website, careers pages, sign-up and a few conversion screens. It stops for the rest of a visit after an address with a token, email or search text. Add a page there only if its address, title and links show no personal data.

| Event | When |
| --- | --- |
| `cta_click` | A sign-up or demo link is clicked |
| `contact_click` | An email link is clicked |
| `generate_lead` | A demo request is sent |
| `sign_up` | A confirmation email is sent to a new account |
| `workspace_created`, `team_invited`, `job_published` | Setup steps |
| `begin_checkout`, `checkout_complete` | Choosing a paid plan, and returning from Stripe |
| `apply_start`, `resume_upload`, `application_submit` | The application form |

To count them as conversions, mark them as key events in Google Analytics (Admin → Events).

## Before launch

- Get the privacy policy and terms approved, then publish them

- Background job (Inngest) for embeddings, confirmation emails and recruiter summaries
