-- VocabHub v3.03 · Leaderboard XP = XP earned AFTER sign-up, computed on the server
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.
--
-- Why: the old flow pushed the browser's total XP (guest XP imported at sign-up included) through
-- submit_xp(), which also limited how much could be added per call. Now the database itself adds up
-- the learner's session XP, counting only sessions whose timestamp is later than the account's
-- creation time. Pre-sign-up (guest/legacy) XP is ignored, and every cloud save updates the board.

create or replace function public.vh_earned_xp(p_user uuid, p_data jsonb)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(least(greatest(q.xp, 0), 500)), 0)::integer
  from (
    select
      case when (s ->> 'xp') ~ '^-?[0-9]+(\.[0-9]+)?$' then (s ->> 'xp')::numeric else 0 end as xp,
      case when (s ->> 't')  ~ '^[0-9]+(\.[0-9]+)?$'  then (s ->> 't')::numeric  else 0 end as t
    from jsonb_array_elements(
      case when jsonb_typeof(coalesce(p_data, '{}'::jsonb) -> 'ses') = 'array'
           then p_data -> 'ses' else '[]'::jsonb end
    ) as s
  ) q
  join auth.users u on u.id = p_user
  where q.t >= extract(epoch from u.created_at) * 1000          -- only after the account existed
    and q.t <= (extract(epoch from now()) + 86400) * 1000;       -- ignore timestamps from the future
$$;

revoke all on function public.vh_earned_xp(uuid, jsonb) from public, anon, authenticated;

-- Keep profiles.xp (what the leaderboard shows) in step with every account-data save.
create or replace function public.vh_sync_profile_xp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
     set xp = public.vh_earned_xp(new.user_id, new.data)
   where id = new.user_id;
  return new;
end;
$$;

drop trigger if exists vh_sync_profile_xp_trg on public.user_app_data;
create trigger vh_sync_profile_xp_trg
  after insert or update of data on public.user_app_data
  for each row execute function public.vh_sync_profile_xp();

-- One-time recalculation for everyone: removes XP that was added from before sign-up.
update public.profiles p
   set xp = coalesce((select public.vh_earned_xp(d.user_id, d.data)
                        from public.user_app_data d where d.user_id = p.id), 0);

-- The browser can no longer set its own XP: retire the old client-controlled function.
do $$
begin
  begin
    execute 'revoke all on function public.submit_xp(integer) from public, anon, authenticated';
  exception when undefined_function then null;
  end;
  begin
    execute 'revoke all on function public.submit_xp(bigint) from public, anon, authenticated';
  exception when undefined_function then null;
  end;
end $$;
