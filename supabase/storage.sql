-- Storage for item photos. Run once in the Supabase SQL editor.
--
-- Why not a Prisma migration: `prisma migrate dev` validates migrations against
-- a vanilla shadow database that has no `storage` schema, so anything touching
-- storage.* would break it (the same reason enable_rls avoids auth.uid()).
-- This file is idempotent; re-running it is safe.

-- A private bucket: nothing is readable without a signed URL or a session.
-- 5 MB cap and image types only — the client compresses to ~300 KB JPEGs, so
-- the cap is only a backstop against a crafted upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'item-photos',
  'item-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Objects are stored as "<userId>/<itemId>/<file>". Each policy lets a signed-in
-- user touch only objects under their own first folder. No UPDATE policy:
-- photos are immutable (uploads use upsert: false), so none is needed.
-- `anon` gets no policy, so unauthenticated access is denied outright.

drop policy if exists "item_photos_select_own" on storage.objects;
create policy "item_photos_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'item-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "item_photos_insert_own" on storage.objects;
create policy "item_photos_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'item-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "item_photos_delete_own" on storage.objects;
create policy "item_photos_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'item-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
