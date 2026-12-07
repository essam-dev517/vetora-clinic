-- Vetora: add a version column to vetora_state so two devices cannot overwrite each other silently.
-- Run this once in the Supabase SQL editor, in this order. It is safe to run twice.
--
-- What it does, in plain words:
--   1. adds a whole number column `version` that starts at 0 for every existing row
--   2. a device may only write a row when the version it sends equals the version stored;
--      the write bumps it by one. If another device wrote first, the version differs, the
--      write matches no row, and the device re-reads, merges and tries again.
--   3. nothing else about the row changes: same payload, same workspace_id, same branch_id.

alter table public.vetora_state
  add column if not exists version bigint not null default 0;

-- keep version in step even if a client forgets to send it
create or replace function public.vetora_state_bump_version()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' then
    if new.version is not distinct from old.version then
      new.version := old.version + 1;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists vetora_state_version on public.vetora_state;
create trigger vetora_state_version
  before update on public.vetora_state
  for each row execute function public.vetora_state_bump_version();
