-- VocabHub v3.00 · Account-based profile and learning-data sync
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.
-- Data ownership is auth.uid() (stable for this email account); RLS prevents cross-account reads.

create table if not exists public.user_app_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_email text not null default '',
  data jsonb not null default '{}'::jsonb,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.user_app_data enable row level security;

-- Remove older versions of these policies if the setup SQL is run again.
drop policy if exists "Users can read their own VocabHub data" on public.user_app_data;
create policy "Users can read their own VocabHub data"
  on public.user_app_data for select to authenticated
  using (user_id = auth.uid());

-- Clients can read only their own row. All writes go through the revision-checked RPC below.
revoke all on table public.user_app_data from anon, authenticated;
grant select on table public.user_app_data to authenticated;

create or replace function public.save_vh_account_data(
  p_data jsonb,
  p_expected_revision bigint
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := coalesce(auth.jwt() ->> 'email', '');
  v_revision bigint;
  v_data jsonb := coalesce(p_data, '{}'::jsonb);
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Keep oversized or malformed payloads from consuming excessive database space.
  if pg_column_size(v_data) > 8 * 1024 * 1024 then
    raise exception 'VocabHub account data is too large (8 MB limit).';
  end if;

  if coalesce(p_expected_revision, 0) = 0 then
    insert into public.user_app_data(user_id, account_email, data, revision, updated_at)
    values (v_user_id, v_email, v_data, 1, now())
    on conflict (user_id) do nothing
    returning revision into v_revision;

    if found then
      return v_revision;
    end if;
  end if;

  update public.user_app_data
     set account_email = v_email,
         data = v_data,
         revision = revision + 1,
         updated_at = now()
   where user_id = v_user_id
     and revision = p_expected_revision
  returning revision into v_revision;

  if not found then
    raise exception 'sync_conflict: this account was updated from another device. Reload before saving again.'
      using errcode = '40001';
  end if;

  return v_revision;
end;
$$;

revoke all on function public.save_vh_account_data(jsonb, bigint) from public, anon;
grant execute on function public.save_vh_account_data(jsonb, bigint) to authenticated;

comment on table public.user_app_data is
  'Private VocabHub profile preferences, vocabulary progress, XP, sessions and achievements; one row per Supabase auth user.';
