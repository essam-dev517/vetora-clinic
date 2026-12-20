-- Vetora: one restore, both rows, or neither.
--
-- Run this once in the Supabase SQL editor, before deploying the build that calls it.
-- The rollback is 07-restore-atomic-rollback.sql. Nothing here changes a table, a column or a
-- policy: it only adds one function.
--
-- Why it exists: a restore writes branch_id='main' (the owner row) and branch_id='shared' (stock,
-- sales, shift, clients). The app used to send those as two requests. When the second one failed,
-- the owner row stayed restored while the shared row still carried the wipe's own deletions, and
-- the next device that read the two applied those deletions and pushed them back - the restore
-- deleted itself. Both writes now happen inside this function, in one transaction.
--
-- How it decides: the caller must be the clinic's owner (membership alone is not enough), the
-- shared payload may only carry the keys the shared row owns, and each row is written only if the
-- version the caller read is still the version stored. Any refusal raises, and the whole call
-- rolls back - including the owner row that was already updated a moment earlier.
--
-- Security: security invoker, so the existing row policies on public.vetora_state still decide
-- what the caller may touch. An employee token cannot reach the owner row even by calling this.

create or replace function public.vetora_restore(
  p_workspace  text,
  p_main       jsonb,
  p_main_ver   bigint,
  p_shared     jsonb,
  p_shared_ver bigint
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_shared_keys text[] := array[
    'sales','clients','inventory','shift','grooming','attendance','stockCounts','petSpecies',
    'staffRoster','clinicProfile','devices','signout','pinReset','locks','roles','tomb'
  ];
  v_bad text;
begin
  if not exists (
    select 1 from public.clinic_members m
    where m.clinic_id = p_workspace and m.user_id = auth.uid() and m.role = 'owner'
  ) then
    raise exception 'restore refused: not the clinic owner' using errcode = '42501';
  end if;

  select k into v_bad from jsonb_object_keys(p_shared) k where not (k = any(v_shared_keys)) limit 1;
  if v_bad is not null then
    raise exception 'restore refused: % may not be written to the shared row', v_bad using errcode = '22023';
  end if;

  update public.vetora_state
     set payload = p_main, version = p_main_ver + 1, updated_at = now()
   where workspace_id = p_workspace and branch_id = 'main' and version = p_main_ver;
  if not found then
    raise exception 'restore refused: the owner row moved' using errcode = '40001';
  end if;

  update public.vetora_state
     set payload = p_shared, version = p_shared_ver + 1, updated_at = now()
   where workspace_id = p_workspace and branch_id = 'shared' and version = p_shared_ver;
  if not found then
    raise exception 'restore refused: the shared row moved' using errcode = '40001';
  end if;
end;
$$;

-- the function is for signed-in clinic owners only. Supabase grants execute to anon and
-- authenticated by default, so both are named: the PUBLIC revoke alone leaves anon in.
revoke all on function public.vetora_restore(text, jsonb, bigint, jsonb, bigint) from public;
do $$ begin
  execute 'revoke all on function public.vetora_restore(text, jsonb, bigint, jsonb, bigint) from anon';
exception when undefined_object then null; end $$;
grant execute on function public.vetora_restore(text, jsonb, bigint, jsonb, bigint) to authenticated;
