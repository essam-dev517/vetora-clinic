-- Vetora: the branch rule on public.vetora_state
--
-- What is true today (checked in pg_policies on 17 Dec 2026, project hhklidqfgvkgbnvjojem):
--   the three policies select / insert / update all say the same thing: the caller is a member of
--   the clinic that owns the row. That keeps one clinic out of another clinic's rows, which is the
--   important half, and it is already live.
--
-- What it does not say: which branch. A clinic has two rows per workspace: branch_id='main' (the
-- owner's row: money, payables, expenses, audit, backups) and branch_id='shared' (stock, sales,
-- shift, clients, grooming). A member whose role is 'employee' can read AND write the owner row
-- through the REST API with their own token. The app hides those screens from an employee, so this
-- is a server-side hole, not a cosmetic one. Measured before this change with an employee token:
--   PATCH main -> 200, 1 row updated;  GET main -> 200, 1 row.
--
-- This file closes it: a member reaches 'shared'; only role='owner' reaches 'main'.
-- It changes nothing for a clinic whose only member is its owner, which is every clinic today.
--
-- Run it once in the SQL editor. The rollback is 03-branch-role-policy-rollback.sql.

-- 1. read: shared for any member, main only for an owner
drop policy if exists vetora_state_select_authenticated on public.vetora_state;
create policy vetora_state_select_authenticated on public.vetora_state
  for select to authenticated
  using (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_state.workspace_id
      and m.user_id = auth.uid()
      and (m.role = 'owner' or vetora_state.branch_id = 'shared')
  ));

-- 2. insert: same rule, so an employee cannot create an owner row either
drop policy if exists vetora_state_insert_authenticated on public.vetora_state;
create policy vetora_state_insert_authenticated on public.vetora_state
  for insert to authenticated
  with check (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_state.workspace_id
      and m.user_id = auth.uid()
      and (m.role = 'owner' or vetora_state.branch_id = 'shared')
  ));

-- 3. update: the row has to be visible under the same rule before it can be changed
drop policy if exists vetora_state_update_authenticated on public.vetora_state;
create policy vetora_state_update_authenticated on public.vetora_state
  for update to authenticated
  using (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_state.workspace_id
      and m.user_id = auth.uid()
      and (m.role = 'owner' or vetora_state.branch_id = 'shared')
  ))
  with check (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_state.workspace_id
      and m.user_id = auth.uid()
      and (m.role = 'owner' or vetora_state.branch_id = 'shared')
  ));

-- deletes stay refused for everyone: there is no delete policy, by design (a delete is a tombstone
-- in the payload, not a row removal).

-- Check it landed:
--   select policyname, cmd, qual::text, with_check::text
--   from pg_policies where schemaname='public' and tablename='vetora_state' order by policyname;
--
-- Then prove it with two accounts (a trial workspace and an employee membership), expecting:
--   owner  GET  main   -> 200, 1 row        owner  PATCH main -> 200, 1 row
--   owner  PATCH shared-> 200, 1 row
--   member GET  shared -> 200, 1 row        member PATCH shared -> 200, 1 row
--   member GET  main   -> 200, 0 rows       member PATCH main -> 200, 0 rows
--   member INSERT into main -> 403
