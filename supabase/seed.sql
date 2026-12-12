-- Demo data for the staff dashboard, for Supabase branches and local databases.
--
-- On an empty database it creates a demo workspace (/jobs/wexley-demo) on the
-- Growth plan, owned by demo.owner@example.com, and fills it with jobs,
-- candidates, interviews, scorecards, rejections and saved views. Supabase runs
-- this file by itself when it creates or resets a branch; you can also paste it
-- into the branch's SQL editor. Running it again does nothing.
--
-- To sign in: no demo account has a password, because this file is public. Set
-- one for the owner in the branch's SQL editor, and don't commit it:
--
--   update auth.users
--   set encrypted_password = extensions.crypt('YOUR-PASSWORD', extensions.gen_salt('bf'))
--   where email = 'demo.owner@example.com';
--
-- To fill a workspace you signed up for instead, set v_slug to its slug. It has
-- to be on a paid plan, because Starter doesn't allow this many jobs or people.
-- If the database already has workspaces and v_slug isn't set, the script stops,
-- so it can't add demo data to production by accident.
--
-- To remove the demo data later, run the cleanup block at the bottom.

do $$
declare
  v_slug text := null;               -- set to a workspace's slug to fill that one instead
  v_org uuid;
  v_owner uuid;
  v_demo_owner uuid := '00000000-0000-4000-8000-00000000d000';
  v_recruiter uuid := '00000000-0000-4000-8000-00000000d001';
  v_manager uuid := '00000000-0000-4000-8000-00000000d002';
  v_interviewer uuid := '00000000-0000-4000-8000-00000000d003';

  jobs jsonb := $j$[
    {"title":"Senior Backend Engineer","slug":"senior-backend-engineer","department":"Engineering","location":"Austin, TX","remote":"hybrid","type":"full_time","min":150000,"max":185000,"status":"open","days":21,"apps":16,
     "demographics":{"fields":["gender","race_ethnicity","veteran_status","disability_status"],"require_response":false},
     "questions":[{"id":"years_go","label":"How many years have you worked with Go?","type":"number","required":true,"ai_fillable":true},
                  {"id":"visa","label":"Will you now or in the future require visa sponsorship?","type":"yes_no","required":true,"ai_fillable":false},
                  {"id":"why","label":"Why are you interested in this role?","type":"long_text","required":false,"ai_fillable":false}]},
    {"title":"Product Designer","slug":"product-designer","department":"Design","location":"Remote (US)","remote":"remote","type":"full_time","min":120000,"max":150000,"status":"open","days":12,"apps":11,
     "questions":[{"id":"portfolio","label":"Link to your portfolio","type":"short_text","required":true,"ai_fillable":true},
                  {"id":"tool","label":"Primary design tool","type":"single_select","required":false,"ai_fillable":true,"options":["Figma","Sketch","Penpot","Other"]}]},
    {"title":"Customer Success Manager","slug":"customer-success-manager","department":"Customer Success","location":"Denver, CO","remote":"onsite","type":"full_time","min":80000,"max":95000,"status":"open","days":6,"apps":9,
     "questions":[{"id":"saas_years","label":"Years in a customer-facing SaaS role","type":"number","required":true,"ai_fillable":true}]},
    {"title":"Data Engineer","slug":"data-engineer","department":"Engineering","location":"Austin, TX","remote":"hybrid","type":"full_time","min":140000,"max":170000,"status":"draft","days":2,"apps":0,"questions":[]},
    {"title":"Marketing Intern","slug":"marketing-intern-summer","department":"Marketing","location":"Austin, TX","remote":"onsite","type":"internship","min":null,"max":null,"status":"closed","days":60,"apps":6,"questions":[]}
  ]$j$::jsonb;

  first_names text[] := array['Maya','Jordan','Priya','Lucas','Amara','Diego','Hannah','Kenji','Fatima','Noah','Elena','Samuel','Aisha','Tomás','Grace','Oliver','Zara','Mateo','Leila','Ethan','Chloe','Ravi','Sofia','Isaac','Nina','Kwame','Mei','Gabriel','Ingrid','Omar','Lena','Victor','Yara','Felix','Ana','Daniel','Ivy','Malik','Rosa','Theo','Clara','Arjun','Nadia','Leo','Sara','Kai'];
  last_names text[] := array['Chen','Okafor','Patel','Silva','Johnson','Nguyen','Müller','Garcia','Kim','Haddad','Rossi','Andersen','Mensah','Ito','Fernández','Kowalski','Brown','Dubois','Santos','Ali','Novak','Reyes','Larsen','Cohen'];
  cities text[] := array['Austin, TX','Denver, CO','Remote','Seattle, WA','Chicago, IL','New York, NY','Toronto, ON','Atlanta, GA'];
  sources text[] := array['careers_page','careers_page','careers_page','linkedin','referral','careers_page'];
  -- How far through the pipeline each applicant gets (index into stage positions 0..5).
  progress int[] := array[0,0,0,0,1,1,1,2,2,3,5,5,0,1,2,4];
  reject_reasons text[] := array['Not enough relevant experience','Salary expectations too far apart','Chose another candidate','Location doesn''t work'];
  -- Same order as reject_reasons. Values from REJECTION_CATEGORIES in src/lib/dashboard/rejection.ts.
  reject_categories text[] := array['experience','compensation','other_candidate','location'];
  note_bodies text[] := array[
    'Strong systems background. Walked through a real incident postmortem without prompting.',
    'Great portfolio, especially the onboarding redesign case study. Want to dig into research process.',
    'Phone screen went well. Clear communicator, asks good questions about the team.',
    'Concerned about seniority for this level, but would be a great fit for mid-level.',
    'References came back very positive.'];

  j jsonb; v_job uuid; v_stages uuid[]; v_stage_names text[]; v_job_days int;
  i int; g int := 0; v_cand uuid; v_app uuid; v_reach int; v_created timestamptz; s int;
  v_first text; v_last text; v_email text; v_answers jsonb; v_prefilled text[]; q jsonb;
  v_step interval; v_rejected_at timestamptz; v_interview uuid; v_at timestamptz; v_upcoming int := 0; v_rec text;
begin
  -- ---- Already seeded? --------------------------------------------------------
  if exists (select 1 from public.org_members where user_id = v_recruiter) then
    raise notice 'Demo data is already in this database; nothing to do.';
    return;
  end if;

  -- ---- Find or create the workspace --------------------------------------------
  -- Token columns are '' rather than NULL: the Auth server can't read NULLs there.
  if v_slug is not null then
    select id into v_org from public.organizations where slug = v_slug;
    if v_org is null then
      raise exception 'No workspace with the slug "%".', v_slug;
    end if;
    if (select plan from public.organizations where id = v_org) = 'free' then
      raise exception 'The workspace "%" is on the Starter plan, which is too small for the demo data.', v_slug;
    end if;
  elsif exists (select 1 from public.organizations) then
    raise exception 'This database already has workspaces. Set v_slug to the one to fill with demo data.';
  else
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values (v_demo_owner, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.owner@example.com',
            '{"full_name":"Alex Morgan","hiring_role":"founder"}', '{"provider":"email","providers":["email"]}',
            now(), now() - interval '61 days', now(), '', '', '', '');
    insert into auth.identities (provider_id, user_id, provider, identity_data, created_at, updated_at)
    values (v_demo_owner::text, v_demo_owner, 'email',
            jsonb_build_object('sub', v_demo_owner, 'email', 'demo.owner@example.com', 'email_verified', true), now(), now());

    insert into public.organizations (name, slug, plan, branding, settings, created_at)
    values ('Wexley Demo', 'wexley-demo', 'growth',
            '{"accent":"green","intro":"We build calm software for busy teams. This is a demo workspace, so none of these jobs are real.","website":"https://example.com/"}',
            '{"show_salary":true,"default_interview_minutes":60}', now() - interval '61 days')
    returning id into v_org;
    insert into public.org_members (org_id, user_id, role, created_at)
    values (v_org, v_demo_owner, 'owner', now() - interval '61 days');
  end if;

  select user_id into v_owner from public.org_members where org_id = v_org and role = 'owner' order by created_at limit 1;
  if v_owner is null then
    raise exception 'Workspace has no owner.';
  end if;

  -- ---- Demo teammates (no password: they can't sign in) ------------------------
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, email_confirmed_at, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values
    (v_recruiter, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sam.rivera.demo@example.com',
     '{"full_name":"Sam Rivera"}', '{"provider":"email","providers":["email"]}', now(), now() - interval '60 days', now(), '', '', '', ''),
    (v_manager, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'jules.okafor.demo@example.com',
     '{"full_name":"Jules Okafor"}', '{"provider":"email","providers":["email"]}', now(), now() - interval '55 days', now(), '', '', '', ''),
    (v_interviewer, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'priya.shah.demo@example.com',
     '{"full_name":"Priya Shah"}', '{"provider":"email","providers":["email"]}', now(), now() - interval '40 days', now(), '', '', '', '')
  on conflict (id) do nothing;

  insert into public.org_members (org_id, user_id, role, created_at) values
    (v_org, v_recruiter, 'recruiter', now() - interval '60 days'),
    (v_org, v_manager, 'hiring_manager', now() - interval '55 days'),
    (v_org, v_interviewer, 'interviewer', now() - interval '40 days')
  on conflict do nothing;

  -- ---- Jobs, candidates, applications -----------------------------------------
  for j in select * from jsonb_array_elements(jobs) loop
    v_job_days := (j ->> 'days')::int;

    insert into public.jobs (org_id, title, slug, department, location, remote_type, employment_type,
                             salary_min, salary_max, description, form_schema, status, published_at, created_by, created_at)
    values (
      v_org, j ->> 'title', j ->> 'slug', j ->> 'department', j ->> 'location', j ->> 'remote', j ->> 'type',
      (j ->> 'min')::int, (j ->> 'max')::int,
      format(E'About the role\n\nWe''re hiring a %s to join our %s team in %s. You''ll work closely with a small, senior team and ship work that customers notice.\n\nWhat you''ll do\n- Own meaningful projects from idea to launch\n- Partner with product, design and engineering\n- Raise the bar for quality across the team\n\nWhat we''re looking for\n- Experience in a similar role\n- Clear written communication\n- Curiosity and a bias to action\n\nThis is a demo posting created by the Wexley seed script.',
             j ->> 'title', j ->> 'department', j ->> 'location'),
      jsonb_strip_nulls(jsonb_build_object('questions', j -> 'questions', 'demographics', j -> 'demographics')),
      (j ->> 'status')::public.job_status,
      case when j ->> 'status' in ('open', 'closed') then now() - make_interval(days => v_job_days) end,
      v_recruiter,
      now() - make_interval(days => v_job_days + 2)
    )
    returning id into v_job;

    select array_agg(id order by position), array_agg(name order by position)
    into v_stages, v_stage_names
    from public.pipeline_stages where job_id = v_job;

    for i in 1 .. (j ->> 'apps')::int loop
      g := g + 1;
      v_first := first_names[1 + (g * 7) % array_length(first_names, 1)];
      v_last := last_names[1 + (g * 5) % array_length(last_names, 1)];
      v_email := lower(translate(v_first || '.' || v_last, 'áéíóúüñ', 'aeiouun')) || '.' || g || '@example.com';
      v_created := now() - make_interval(days => greatest(0, v_job_days - 1 - (i * v_job_days) / ((j ->> 'apps')::int + 1)), hours => (g * 3) % 24);
      v_reach := progress[1 + (i - 1) % array_length(progress, 1)];
      if j ->> 'status' = 'closed' then v_reach := case when i = 1 then 4 else 5 end; end if;
      -- Time between stages: 30 hours, or less for recent applicants so nothing lands in the future.
      v_step := least(interval '30 hours', (now() - v_created) / (v_reach + 1));
      v_rejected_at := case when v_reach = 5 then v_created + v_step end;

      insert into public.candidates (org_id, email, full_name, phone, location, links, created_at)
      values (v_org, v_email, v_first || ' ' || v_last, '+1 512 555 ' || lpad((1000 + g)::text, 4, '0'),
              cities[1 + g % array_length(cities, 1)],
              jsonb_build_object('linkedin', 'https://www.linkedin.com/in/' || lower(v_first) || '-' || g)
                || case when g % 3 = 0 then jsonb_build_object('github', 'https://github.com/' || lower(v_first) || g) else '{}'::jsonb end,
              v_created)
      returning id into v_cand;

      -- Answers to the job's questions; some marked as AI-prefilled from the resume.
      v_answers := '{}'::jsonb;
      v_prefilled := case when g % 2 = 0 then array['email', 'phone', 'location'] else '{}' end;
      for q in select * from jsonb_array_elements(j -> 'questions') loop
        v_answers := v_answers || jsonb_build_object(q ->> 'id', case q ->> 'type'
          when 'number' then (2 + g % 9)::text
          when 'yes_no' then case when g % 4 = 0 then 'yes' else 'no' end
          when 'single_select' then (q -> 'options') ->> (g % jsonb_array_length(q -> 'options'))
          when 'short_text' then 'https://' || lower(v_first) || lower(v_last) || '.design'
          else 'I''ve followed the team''s work for a while and the problems you''re solving line up with what I want to do next.'
        end);
        if (q ->> 'ai_fillable')::boolean and g % 2 = 0 then v_prefilled := v_prefilled || ('q:' || (q ->> 'id')); end if;
      end loop;

      insert into public.applications (org_id, job_id, candidate_id, stage_id, answers, ai_prefilled_fields, source,
                                       rejected_reason, rejection_category, rejected_from_kind, rejection_visible_at,
                                       created_at, updated_at)
      values (v_org, v_job, v_cand, v_stages[1 + v_reach], v_answers, v_prefilled, sources[1 + g % array_length(sources, 1)],
              case when v_reach = 5 then reject_reasons[1 + g % array_length(reject_reasons, 1)] end,
              case when v_reach = 5 then reject_categories[1 + g % array_length(reject_categories, 1)] end,
              case when v_reach = 5 then 'applied'::public.stage_kind end,
              v_rejected_at,
              v_created, coalesce(v_rejected_at, v_created + v_step * v_reach))
      returning id into v_app;

      insert into public.application_events (org_id, application_id, actor_id, type, payload, created_at)
      values (v_org, v_app, null, 'application.submitted',
              jsonb_build_object('source', sources[1 + g % array_length(sources, 1)]), v_created);

      -- Stage history: applied -> ... -> reached stage (rejections jump straight there).
      if v_reach = 5 then
        insert into public.application_events (org_id, application_id, actor_id, type, payload, created_at)
        values (v_org, v_app, v_recruiter, 'stage_changed',
                jsonb_build_object('from', v_stage_names[1], 'to', v_stage_names[6], 'to_kind', 'rejected',
                                   'reason', reject_reasons[1 + g % array_length(reject_reasons, 1)],
                                   'category', reject_categories[1 + g % array_length(reject_categories, 1)]),
                v_rejected_at);
      else
        for s in 1 .. v_reach loop
          insert into public.application_events (org_id, application_id, actor_id, type, payload, created_at)
          values (v_org, v_app, case when s >= 3 then v_manager else v_recruiter end, 'stage_changed',
                  jsonb_build_object('from', v_stage_names[s], 'to', v_stage_names[s + 1],
                                     'to_kind', (select kind from public.pipeline_stages where id = v_stages[s + 1])),
                  v_created + v_step * s);
        end loop;
      end if;

      if v_reach between 1 and 4 then
        insert into public.notes (org_id, application_id, author_id, body, created_at)
        values (v_org, v_app, case when g % 2 = 0 then v_recruiter else v_manager end,
                note_bodies[1 + g % array_length(note_bodies, 1)], v_created + v_step * 0.9);
      end if;

      -- Voluntary self-identification, for the owner's totals. Some people decline.
      if j ? 'demographics' then
        insert into public.application_demographics (application_id, org_id, job_id, gender, race_ethnicity, veteran_status, disability_status, created_at)
        values (v_app, v_org, v_job,
                (array['female','male','non_binary','female','male','declined'])[1 + g % 6],
                (array['asian','black','white','hispanic_latino','two_or_more','declined','white'])[1 + g % 7],
                (array['not_protected_veteran','not_protected_veteran','protected_veteran','declined'])[1 + g % 4],
                (array['no','no','yes','no','declined'])[1 + g % 5],
                v_created);
      end if;

      if v_reach = 2 and i = 9 then
        -- Offered a choice of times; waiting for the candidate to pick one in the portal.
        insert into public.interviews (org_id, application_id, title, duration_minutes, interviewer_ids, created_by, time_zone, slot_options)
        values (v_org, v_app, 'Technical interview', 60, array[v_interviewer], v_recruiter, 'America/Chicago',
                array(select date_trunc('day', now()) + make_interval(days => d, hours => 20) from generate_series(3, 5) d))
        returning id into v_interview;
        insert into public.application_events (org_id, application_id, actor_id, type, payload, created_at)
        values (v_org, v_app, v_recruiter, 'interview.slots_offered',
                jsonb_build_object('interview_id', v_interview, 'title', 'Technical interview', 'count', 3), v_created + v_step * 2.5);
      elsif v_reach between 2 and 4 then
        -- Interview stage: coming up, never two at once. Later stages: already held, with a scorecard.
        if v_reach = 2 then
          v_at := date_trunc('day', now()) + make_interval(days => 1 + v_upcoming / 3, hours => 15 + v_upcoming % 3);
          v_upcoming := v_upcoming + 1;
        else
          v_at := v_created + v_step * 2.5;
        end if;
        insert into public.interviews (org_id, application_id, title, scheduled_at, duration_minutes, interviewer_ids, created_by, time_zone)
        values (v_org, v_app, 'Technical interview', v_at, 60, array[v_interviewer], v_recruiter, 'America/Chicago')
        returning id into v_interview;
        insert into public.application_events (org_id, application_id, actor_id, type, payload, created_at)
        values (v_org, v_app, v_recruiter, 'interview.scheduled',
                jsonb_build_object('interview_id', v_interview, 'title', 'Technical interview', 'scheduled_at', v_at), v_created + v_step * 2.1);

        if v_reach > 2 then
          v_rec := case when g % 2 = 0 then 'strong_yes' else 'yes' end;
          insert into public.scorecards (org_id, interview_id, author_id, ratings, recommendation, notes, submitted_at, created_at)
          values (v_org, v_interview, v_interviewer,
                  jsonb_build_object('skills', 4, 'problem_solving', 3 + g % 2, 'communication', 3, 'collaboration', 4),
                  v_rec, 'Worked through the problem out loud and handled the follow-up questions well.',
                  v_created + v_step * 2.8, v_created + v_step * 2.8);
          insert into public.application_events (org_id, application_id, actor_id, type, payload, created_at)
          values (v_org, v_app, v_interviewer, 'scorecard.submitted',
                  jsonb_build_object('interview_id', v_interview, 'recommendation', v_rec), v_created + v_step * 2.8);
        end if;
      end if;
    end loop;
  end loop;

  -- ---- Saved candidate-list views -----------------------------------------------
  insert into public.saved_views (org_id, user_id, name, filters, shared) values
    (v_org, v_recruiter, 'Ready for an offer', '{"stage":"offer"}', true),
    (v_org, v_recruiter, 'Backend: in interviews',
     jsonb_build_object('stage', 'interview', 'job', (select id from public.jobs where org_id = v_org and slug = 'senior-backend-engineer')), true);

  raise notice 'Seeded % candidates across % jobs.', g, jsonb_array_length(jobs);
end $$;

-- ---------------------------------------------------------------------------
-- Cleanup: remove everything the seed added. Uncomment and run.
-- ---------------------------------------------------------------------------
-- do $$
-- declare demo uuid[] := array['00000000-0000-4000-8000-00000000d000','00000000-0000-4000-8000-00000000d001',
--                              '00000000-0000-4000-8000-00000000d002','00000000-0000-4000-8000-00000000d003']::uuid[];
-- begin
--   -- The demo workspace and everything in it, if this script created it.
--   delete from public.organizations o where o.slug = 'wexley-demo'
--     and exists (select 1 from public.org_members m where m.org_id = o.id and m.user_id = demo[1] and m.role = 'owner');
--   -- Demo data in a workspace you chose with v_slug.
--   delete from public.jobs where created_by = any (demo);                       -- cascades to stages, applications, events, notes, interviews
--   delete from public.candidates where email like '%@example.com' and not exists (select 1 from public.applications a where a.candidate_id = candidates.id);
--   delete from auth.users where id = any (demo);                                -- cascades to org_members, profiles and saved views
-- end $$;
