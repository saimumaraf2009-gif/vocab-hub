-- VocabHub · Public profile (name, institution, class, photo)
-- Run once in Supabase → SQL Editor. Safe to re-run.

alter table public.profiles
  add column if not exists institution text,
  add column if not exists class_level text,
  add column if not exists avatar_url  text;

-- Users can only change their OWN public fields, through this function
-- (xp stays controlled by submit_xp).
create or replace function public.update_public_profile(
  p_name text, p_institution text, p_class text, p_avatar text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  update public.profiles set
    display_name = coalesce(nullif(left(trim(coalesce(p_name,'')),70),''), display_name),
    institution  = nullif(left(trim(coalesce(p_institution,'')),90),''),
    class_level  = nullif(left(trim(coalesce(p_class,'')),50),''),
    avatar_url   = case
      when p_avatar is null or p_avatar = '' then null
      when p_avatar like 'https://%/storage/v1/object/public/avatars/' || auth.uid()::text || '/%'
        then left(p_avatar,500)
      else avatar_url end
  where id = auth.uid();
end $$;

revoke all on function public.update_public_profile(text,text,text,text) from public, anon;
grant execute on function public.update_public_profile(text,text,text,text) to authenticated;

-- Profile photos: public bucket, each user may write only inside their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars','avatars', true, 524288, array['image/jpeg'])
on conflict (id) do update
  set public = true, file_size_limit = 524288, allowed_mime_types = array['image/jpeg'];

drop policy if exists "avatars public read"  on storage.objects;
drop policy if exists "avatars insert own"   on storage.objects;
drop policy if exists "avatars update own"   on storage.objects;
drop policy if exists "avatars delete own"   on storage.objects;

create policy "avatars public read" on storage.objects for select
  using (bucket_id = 'avatars');
create policy "avatars insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
