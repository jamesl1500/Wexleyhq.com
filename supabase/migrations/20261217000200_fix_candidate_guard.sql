-- Fix private.guard_candidate_columns() from 20261217000100_candidate_portal.
--
-- PL/pgSQL doesn't short-circuit `tg_table_name = 'applications' and new.withdrawn_at ...`:
-- the whole expression is planned against NEW, so on public.interviews it failed with
-- 42703 "record new has no field withdrawn_at" and broke every staff update made as
-- the authenticated role. Branch on the table first so each comparison only ever
-- sees its own table's row.

create or replace function private.guard_candidate_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_table_name = 'applications' then
    if new.withdrawn_at is distinct from old.withdrawn_at
       or new.withdrawn_reason is distinct from old.withdrawn_reason then
      raise exception 'Only the candidate can withdraw an application' using errcode = '42501';
    end if;
  elsif tg_table_name = 'interviews' then
    if new.candidate_response is distinct from old.candidate_response
       or new.candidate_note is distinct from old.candidate_note
       or new.candidate_responded_at is distinct from old.candidate_responded_at then
      raise exception 'Only the candidate can respond to an interview' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;
