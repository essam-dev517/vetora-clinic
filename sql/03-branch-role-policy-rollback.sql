-- Vetora: rollback of 03-branch-role-policy.sql
--
-- Puts the three policies back exactly as they are today (copied from pg_policies before the
-- change): a member of the clinic, either branch. Use it if the tightened rule ever refuses the
-- owner, or if a device that should be writing stops.
--
-- Run the whole file once in the SQL editor. It is safe to run twice.

drop policy if exists vetora_state_select_authenticated on public.vetora_state;
create policy vetora_state_select_authenticated on public.vetora_state
  for select to authenticated
  using (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_state.workspace_id and m.user_id = auth.uid()
  ));

drop policy if exists vetora_state_insert_authenticated on public.vetora_state;
create policy vetora_state_insert_authenticated on public.vetora_state
  for insert to authenticated
  with check (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_state.workspace_id and m.user_id = auth.uid()
  ));

drop policy if exists vetora_state_update_authenticated on public.vetora_state;
create policy vetora_state_update_authenticated on public.vetora_state
  for update to authenticated
  using (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_state.workspace_id and m.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_state.workspace_id and m.user_id = auth.uid()
  ));

-- After the rollback, a member can reach both branches again. Check with:
--   select policyname, cmd, qual::text from pg_policies
--   where schemaname='public' and tablename='vetora_state' order by policyname;
