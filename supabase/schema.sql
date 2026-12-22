-- ============================================================================
-- SKEMA DATABASE & STORAGE SUPABASE UNTUK HARIAN DIALOG CMS
-- Jalankan script ini di Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

grant usage on schema public to anon, authenticated;

-- 1. Tabel Profil Redaksi (terhubung dengan Supabase Auth users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  role text not null default 'wartawan' check (role in ('wartawan', 'redaktur', 'super_admin')),
  title text not null default 'Wartawan Harian Dialog',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Profil redaksi dapat dibaca publik" on public.profiles;
create policy "Profil redaksi dapat dibaca publik"
  on public.profiles for select
  using (true);

drop policy if exists "User dapat membuat profil sendiri" on public.profiles;
create policy "User dapat membuat profil sendiri"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "User dapat memperbarui profil sendiri" on public.profiles;
create policy "User dapat memperbarui profil sendiri"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Trigger otomatis membuat baris public.profiles setiap kali user baru mendaftar via Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, title)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'redaksi'), '@', 1)),
    case
      when (new.raw_user_meta_data->>'role') in ('wartawan', 'redaktur', 'super_admin')
        then new.raw_user_meta_data->>'role'
      else 'wartawan'
    end,
    coalesce(new.raw_user_meta_data->>'title', 'Tim Redaksi Harian Dialog')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = excluded.full_name,
        role = excluded.role,
        title = excluded.title,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Tabel Artikel & Berita
create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  category text not null default 'NASIONAL',
  status text not null default 'pending_review' check (status in ('draft', 'pending_review', 'published', 'rejected')),
  author text not null,
  author_role text not null default 'Redaksi',
  read_time text not null default '1 mnt baca',
  legacy_views bigint not null default 0,
  views bigint not null default 0,
  image_url text,
  image_urls jsonb not null default '[]'::jsonb,
  image_caption text not null default '',
  visual_theme text not null default 'crimson',
  excerpt text not null default '',
  swipe_points jsonb not null default '[]'::jsonb,
  swipe_summary text not null default '',
  swipe_order integer not null default 99,
  swipe_active boolean not null default true,
  content jsonb not null default '[]'::jsonb,
  tags jsonb not null default '[]'::jsonb,
  editor_notes text,
  checklist jsonb not null default '{"fiveWOneH":false,"photoCleared":false,"swipeLengthOk":false,"seoTagsReady":false}'::jsonb,
  is_hero boolean not null default false,
  is_breaking boolean not null default false,
  published_at timestamptz,
  scheduled_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Pastikan kolom lengkap tersedia bila tabel articles sudah dibuat sebelumnya
alter table public.articles add column if not exists category text not null default 'NASIONAL';
alter table public.articles add column if not exists status text not null default 'pending_review';
alter table public.articles add column if not exists author text not null default 'Redaksi';
alter table public.articles add column if not exists author_role text not null default 'Redaksi';
alter table public.articles add column if not exists read_time text not null default '1 mnt baca';
alter table public.articles add column if not exists legacy_views bigint not null default 0;
alter table public.articles add column if not exists views bigint not null default 0;
alter table public.articles add column if not exists image_url text;
alter table public.articles add column if not exists image_urls jsonb not null default '[]'::jsonb;
alter table public.articles add column if not exists image_caption text not null default '';
alter table public.articles add column if not exists visual_theme text not null default 'crimson';
alter table public.articles add column if not exists excerpt text not null default '';
alter table public.articles add column if not exists swipe_points jsonb not null default '[]'::jsonb;
alter table public.articles add column if not exists swipe_summary text not null default '';
alter table public.articles add column if not exists swipe_order integer not null default 99;
alter table public.articles add column if not exists swipe_active boolean not null default true;
alter table public.articles add column if not exists content jsonb not null default '[]'::jsonb;
alter table public.articles add column if not exists tags jsonb not null default '[]'::jsonb;
alter table public.articles add column if not exists editor_notes text;
alter table public.articles add column if not exists checklist jsonb not null default '{"fiveWOneH":false,"photoCleared":false,"swipeLengthOk":false,"seoTagsReady":false}'::jsonb;
alter table public.articles add column if not exists is_hero boolean not null default false;
alter table public.articles add column if not exists is_breaking boolean not null default false;
alter table public.articles add column if not exists published_at timestamptz;
alter table public.articles add column if not exists scheduled_at timestamptz;
alter table public.articles add column if not exists updated_at timestamptz not null default now();
alter table public.articles add column if not exists created_at timestamptz not null default now();

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'articles' and column_name = 'thumbnail_url'
  ) then
    alter table public.articles alter column thumbnail_url drop not null;
  end if;
end $$;

create index if not exists idx_articles_status_published on public.articles (status, published_at desc);
create index if not exists idx_articles_pub_published_at on public.articles (published_at desc nulls last) where status = 'published';
create index if not exists idx_articles_pub_latest on public.articles (status, published_at desc nulls last, updated_at desc);
create index if not exists idx_articles_pub_category_published_at on public.articles (category, published_at desc nulls last) where status = 'published';
create index if not exists idx_articles_all_latest on public.articles (published_at desc nulls last, updated_at desc);
create index if not exists idx_articles_pub_total_views on public.articles ((coalesce(legacy_views, 0) + coalesce(views, 0)) desc) where status = 'published';
create index if not exists idx_articles_slug on public.articles (slug);

do $$
begin
  create extension if not exists pg_trgm;
  create index if not exists idx_articles_title_trgm on public.articles using gin (title gin_trgm_ops);
  create index if not exists idx_articles_category_trgm on public.articles using gin (category gin_trgm_ops);
  create index if not exists idx_articles_author_trgm on public.articles using gin (author gin_trgm_ops);
exception when others then
  -- Abaikan jika role belum memiliki izin membuat extension pg_trgm
  null;
end $$;

alter table public.articles enable row level security;

drop policy if exists "Artikel terbit dapat dibaca publik" on public.articles;
create policy "Artikel terbit dapat dibaca publik"
  on public.articles for select
  using (status = 'published' or auth.role() = 'authenticated');

drop policy if exists "Tim redaksi terautentikasi dapat menambah artikel" on public.articles;
create policy "Tim redaksi terautentikasi dapat menambah artikel"
  on public.articles for insert
  to authenticated
  with check (true);

drop policy if exists "Tim redaksi terautentikasi dapat mengubah artikel" on public.articles;
create policy "Tim redaksi terautentikasi dapat mengubah artikel"
  on public.articles for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Tim redaksi terautentikasi dapat menghapus artikel" on public.articles;
create policy "Tim redaksi terautentikasi dapat menghapus artikel"
  on public.articles for delete
  to authenticated
  using (true);

-- 3. Tabel Slot Iklan & AdSense
create table if not exists public.ads_slots (
  slot_name text primary key,
  ad_type text not null default 'adsense' check (ad_type in ('adsense', 'sponsor', 'banner', 'custom', 'direct', 'image', 'youtube')),
  adsense_code text not null default '',
  banner_image_url text not null default '',
  target_url text not null default '',
  swipe_interval integer,
  is_active boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.ads_slots drop constraint if exists ads_slots_ad_type_check;
alter table public.ads_slots
  add constraint ads_slots_ad_type_check
  check (ad_type in ('adsense', 'sponsor', 'banner', 'custom', 'direct', 'image', 'youtube'));

alter table public.ads_slots enable row level security;

drop policy if exists "Slot iklan dapat dibaca publik" on public.ads_slots;
create policy "Slot iklan dapat dibaca publik"
  on public.ads_slots for select
  using (true);

drop policy if exists "Admin terautentikasi dapat mengelola slot iklan" on public.ads_slots;
create policy "Admin terautentikasi dapat mengelola slot iklan"
  on public.ads_slots for all
  to authenticated
  using (true)
  with check (true);

-- 4. Storage Bucket untuk Gambar Berita & Banner Iklan
insert into storage.buckets (id, name, public)
values ('news-media', 'news-media', true)
on conflict (id) do update set public = true;

drop policy if exists "Gambar berita dapat diakses publik" on storage.objects;
create policy "Gambar berita dapat diakses publik"
  on storage.objects for select
  using (bucket_id = 'news-media');

drop policy if exists "Tim redaksi terautentikasi dapat mengunggah gambar" on storage.objects;
create policy "Tim redaksi terautentikasi dapat mengunggah gambar"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'news-media');

drop policy if exists "Tim redaksi terautentikasi dapat mengubah/menghapus gambar" on storage.objects;
create policy "Tim redaksi terautentikasi dapat mengubah/menghapus gambar"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'news-media');

-- 5. Hak akses dasar role anon & authenticated pada tabel public
grant select on public.profiles, public.articles, public.ads_slots to anon;
grant select, insert, update, delete on public.profiles, public.articles, public.ads_slots to authenticated;

-- 6. View articles_with_views & Atomic RPC increment_article_views
create or replace view public.articles_with_views
with (security_invoker = true) as
select
  a.*,
  (coalesce(a.legacy_views, 0) + coalesce(a.views, 0))::bigint as total_views
from public.articles a;

grant select on public.articles_with_views to anon, authenticated;

create or replace function public.increment_article_views(article_slug text)
returns table (
  id uuid,
  slug text,
  views bigint,
  legacy_views bigint,
  total_views bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := btrim(coalesce(article_slug, ''));
begin
  if v_key = '' then
    return;
  end if;

  -- 1. Index lookup murni berdasarkan slug (memanfaatkan idx_articles_slug, hindari 57014 timeout)
  return query
  update public.articles as a
  set views = coalesce(a.views, 0) + 1
  where a.slug = v_key
    and a.status = 'published'
  returning
    a.id,
    a.slug,
    coalesce(a.views, 0)::bigint as views,
    coalesce(a.legacy_views, 0)::bigint as legacy_views,
    (coalesce(a.legacy_views, 0) + coalesce(a.views, 0))::bigint as total_views;

  -- 2. Fallback primary-key lookup hanya jika v_key berupa UUID valid
  if not found and v_key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return query
    update public.articles as a
    set views = coalesce(a.views, 0) + 1
    where a.id = v_key::uuid
      and a.status = 'published'
    returning
      a.id,
      a.slug,
      coalesce(a.views, 0)::bigint as views,
      coalesce(a.legacy_views, 0)::bigint as legacy_views,
      (coalesce(a.legacy_views, 0) + coalesce(a.views, 0))::bigint as total_views;
  end if;
end;
$$;

revoke all on function public.increment_article_views(text) from public;
grant execute on function public.increment_article_views(text) to anon, authenticated;

-- 7. Single-pass RPC get_article_stats untuk ringkasan jumlah artikel tanpa timeout
create or replace function public.get_article_stats()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'total', count(*),
    'published', count(*) filter (where status = 'published'),
    'pending', count(*) filter (where status = 'pending_review'),
    'draft', count(*) filter (where status = 'draft'),
    'rejected', count(*) filter (where status = 'rejected'),
    'swipeActive', count(*) filter (where status = 'published' and swipe_active = true)
  )
  from public.articles;
$$;

revoke all on function public.get_article_stats() from public;
grant execute on function public.get_article_stats() to anon, authenticated;

-- 8. Lightweight RPC get_popular_articles (tanpa kolom content HTML besar)
create or replace function public.get_popular_articles(limit_count integer default 5)
returns table (
  id uuid,
  slug text,
  title text,
  excerpt text,
  category text,
  status text,
  author text,
  thumbnail_url text,
  image_url text,
  published_at timestamptz,
  legacy_views bigint,
  views bigint,
  total_views bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    a.id,
    a.slug,
    a.title,
    a.excerpt,
    a.category,
    a.status,
    a.author,
    nullif(a.thumbnail_url, '') as thumbnail_url,
    nullif(a.image_url, '') as image_url,
    a.published_at,
    coalesce(a.legacy_views, 0)::bigint as legacy_views,
    coalesce(a.views, 0)::bigint as views,
    (coalesce(a.legacy_views, 0) + coalesce(a.views, 0))::bigint as total_views
  from public.articles a
  where a.status = 'published'
  order by (coalesce(a.legacy_views, 0) + coalesce(a.views, 0)) desc
  limit least(greatest(coalesce(limit_count, 5), 1), 20);
$$;

revoke all on function public.get_popular_articles(integer) from public;
grant execute on function public.get_popular_articles(integer) to anon, authenticated;
