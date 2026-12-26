-- Vetora: the clinic owner manages the clinic's members
--
-- What is true today (measured on 26 Dec 2026 in project hhklidqfgvkgbnvjojem):
--   clinic_members has exactly one policy, clinic_members_select_self (SELECT, user_id = auth.uid()).
--   There is no INSERT, no UPDATE and no DELETE policy, so nobody can add or remove a member and
--   the owner cannot even list the clinic's own members.
--
-- What this file adds, and nothing else:
--   1. SELECT  an owner sees every member row of the clinic(s) they own.
--              (clinic_members_select_self stays as it is: an employee still sees only their row.)
--   2. INSERT  an owner adds a member to a clinic they own, and the new row must be role='employee'.
--              A second owner row can never be created from the app.
--   3. DELETE  an owner removes a member of a clinic they own, and never an owner row.
--   There is deliberately no UPDATE policy: a role change is remove-then-add, by the owner.
--
-- Types are taken from the live database, not from memory:
--   clinics.id and clinic_members.clinic_id are text (sql/04-backup-table.sql declares
--   clinic_id text references public.clinics(id); running the uuid version failed live with
--   "operator does not exist: text = uuid" and changed nothing).
--   user_id is compared as text on both sides so the function does not depend on its type at all.
--
-- No existing row is read, written, moved or deleted by this file: it only creates a helper
-- function and three policies.
--
-- Run it once in the SQL editor. The rollback is 08-owner-manages-members-rollback.sql.

-- A policy on clinic_members that reads clinic_members recurses. The helper answers the same
-- question outside RLS (security definer), so the policies below stay non-recursive.
create or replace function public.vetora_is_clinic_owner(p_clinic text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.clinic_members m
    where m.clinic_id = p_clinic
      and m.user_id::text = auth.uid()::text
      and m.role = 'owner'
  );
$$;

revoke all on function public.vetora_is_clinic_owner(text) from public;
grant execute on function public.vetora_is_clinic_owner(text) to authenticated;

-- 1. read: the owner lists the members of the clinics they own
drop policy if exists clinic_members_select_owner on public.clinic_members;
create policy clinic_members_select_owner on public.clinic_members
  for select to authenticated
  using (public.vetora_is_clinic_owner(clinic_members.clinic_id));

-- 2. insert: the owner adds an employee to a clinic they own (never another owner)
drop policy if exists clinic_members_insert_owner on public.clinic_members;
create policy clinic_members_insert_owner on public.clinic_members
  for insert to authenticated
  with check (
    public.vetora_is_clinic_owner(clinic_members.clinic_id)
    and clinic_members.role = 'employee'
  );

-- 3. delete: the owner removes an employee of a clinic they own (never an owner row)
drop policy if exists clinic_members_delete_owner on public.clinic_members;
create policy clinic_members_delete_owner on public.clinic_members
  for delete to authenticated
  using (
    public.vetora_is_clinic_owner(clinic_members.clinic_id)
    and clinic_members.role <> 'owner'
  );

-- Check afterwards (read only):
--   select policyname, cmd, qual::text, with_check::text
--   from pg_policies where schemaname='public' and tablename='clinic_members'
--   order by cmd, policyname;
