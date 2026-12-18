-- Vetora: no client, old or new, can put a backup body back into the payload
--
-- A device that is still running the previous build holds its backups in localStorage with the
-- whole body inside each entry, and it pushes that array as part of the row. After the migration
-- that would put a 1.5M-character body back into vetora_state, which is the thing this whole change
-- exists to stop. A cache bump makes that unlikely; it does not make it impossible, and a phone left
-- open for two days is exactly how it happens.
--
-- So the rule lives in the database: before any write to vetora_state, every backup entry that
-- still carries a body has the body moved into vetora_backup (idempotent on (clinic_id, id)) and
-- the entry is replaced by the index form {id, day, at, reason, bytes}. An entry that is already an
-- index is passed through untouched. Nothing is lost: the body is stored before it is removed, in
-- the same statement.
--
-- This also finishes the migration for any row that is written afterwards, which is why the
-- migration file and this trigger agree on the same shape.

create or replace function public.vetora_backups_out_of_payload()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  b    jsonb;
  idx  jsonb := '[]'::jsonb;
  body jsonb;
  ats  timestamptz;
begin
  if new.payload is null or jsonb_typeof(new.payload->'backups') <> 'array' then
    return new;
  end if;

  for b in select * from jsonb_array_elements(new.payload->'backups') loop
    if b ? 'payload' and b ? 'id' then
      body := b->'payload';
      /* a malformed timestamp must not block the clinic's own save: fall back to now() */
      if (b->>'at') ~ '^\d{4}-\d{2}-\d{2}' then
        begin
          ats := (b->>'at')::timestamptz;
        exception when others then
          ats := now();
        end;
      else
        ats := now();
      end if;

      insert into public.vetora_backup (clinic_id, id, day, at, reason, bytes, payload)
      values (
        new.workspace_id,
        b->>'id',
        coalesce(nullif(b->>'day', ''), left(b->>'at', 10), to_char(now(), 'YYYY-MM-DD')),
        coalesce(ats, now()),
        b->>'reason',
        length(body::text),
        body
      )
      on conflict (clinic_id, id) do nothing;

      idx := idx || jsonb_build_object(
        'id',     b->>'id',
        'day',    coalesce(nullif(b->>'day', ''), left(b->>'at', 10)),
        'at',     b->>'at',
        'reason', b->>'reason',
        'bytes',  length(body::text)
      );
    else
      idx := idx || b;
    end if;
  end loop;

  new.payload := jsonb_set(new.payload, '{backups}', idx);
  return new;
end $$;

drop trigger if exists vetora_backups_out_of_payload on public.vetora_state;
create trigger vetora_backups_out_of_payload
  before insert or update on public.vetora_state
  for each row execute function public.vetora_backups_out_of_payload();

-- Check it landed:
--   select tgname from pg_trigger where tgrelid = 'public.vetora_state'::regclass and not tgisinternal;
-- The test that matters (run it as the clinic's owner):
--   patch a row with a body inside payload.backups, then read it back: no body in the array,
--   and a row in vetora_backup with the same body length.
