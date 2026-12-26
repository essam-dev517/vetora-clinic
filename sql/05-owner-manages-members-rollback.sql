-- Vetora: rollback of 05-owner-manages-members.sql
--
-- Puts clinic_members back exactly as it is today: one policy, clinic_members_select_self
-- (SELECT, user_id = auth.uid()), and no INSERT / UPDATE / DELETE policy.
-- No row is touched: this file only drops what 05 added.

drop policy if exists clinic_members_select_owner on public.clinic_members;
drop policy if exists clinic_members_insert_owner on public.clinic_members;
drop policy if exists clinic_members_delete_owner on public.clinic_members;

drop function if exists public.vetora_is_clinic_owner(uuid);

-- the one policy that exists today, re-created verbatim in case it was dropped by hand
drop policy if exists clinic_members_select_self on public.clinic_members;
create policy clinic_members_select_self on public.clinic_members
  for select to authenticated
  using (user_id = auth.uid());

-- Check afterwards (read only):
--   select policyname, cmd from pg_policies
--   where schemaname='public' and tablename='clinic_members' order by cmd, policyname;
-- expected: exactly one row, clinic_members_select_self, SELECT.
