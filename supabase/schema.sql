-- Fil rouge. Installation initiale dans un projet Supabase existant.
-- En cas de collision avec un objet existant, la transaction entière est annulée.
begin;
create table public.fil_rouge_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  document jsonb not null check (
    jsonb_typeof(document) = 'object'
    and document ?& array['entries','topics']
    and jsonb_typeof(document->'entries') = 'array'
    and jsonb_typeof(document->'topics') = 'array'
    and octet_length(document::text) <= 10485760
  )
);
alter table public.fil_rouge_state enable row level security;
revoke all on public.fil_rouge_state from public, anon, authenticated;
grant select,insert,update on public.fil_rouge_state to authenticated;
create policy fil_rouge_read on public.fil_rouge_state for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy fil_rouge_add on public.fil_rouge_state for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy fil_rouge_write on public.fil_rouge_state for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('fil-rouge','fil-rouge',false,10485760,
  array['image/jpeg','image/webp','image/png','image/gif','application/pdf']);

create policy fil_rouge_file_read on storage.objects for select to authenticated
  using (bucket_id='fil-rouge' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy fil_rouge_file_insert on storage.objects for insert to authenticated
  with check (bucket_id='fil-rouge' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy fil_rouge_file_remove on storage.objects for delete to authenticated
  using (bucket_id='fil-rouge' and (storage.foldername(name))[1]=(select auth.uid())::text);
commit;
