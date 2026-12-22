-- ============================================================================
-- OPTIMASI INDEX & RPC RINGAN UNTUK public.articles (PRODUKSI SUPABASE)
-- Aman dijalankan berulang (idempotent).
--
-- Catatan:
-- Di Supabase SQL Editor (yang membungkus perintah dalam transaksi), jalankan
-- CREATE INDEX IF NOT EXISTS di bawah langsung. Bila database sedang sangat sibuk
-- dan Anda menjalankan lewat psql (tanpa BEGIN/COMMIT), Anda dapat mengganti
-- `create index if not exists` menjadi `create index concurrently if not exists`.
-- ============================================================================

-- 1. Index daftar beranda & artikel terbaru (partial index khusus published)
create index if not exists idx_articles_pub_published_at_desc
  on public.articles (published_at desc nulls last)
  where status = 'published';

-- 2. Index komposit untuk filter status + urutan terbaru (admin & publik)
create index if not exists idx_articles_status_published_at_desc
  on public.articles (status, published_at desc nulls last);

-- 3. Index kategori + urutan terbaru (kanal kategori tanpa sequential scan)
create index if not exists idx_articles_pub_category_published_at_desc
  on public.articles (category, published_at desc nulls last)
  where status = 'published';

-- 4. Index lookup cepat berdasarkan slug (halaman detail & increment_article_views)
create index if not exists idx_articles_slug
  on public.articles (slug);

-- 5. Expression index total_views untuk Berita Terpopuler (tanpa sequential scan)
create index if not exists idx_articles_pub_total_views_desc
  on public.articles ((coalesce(legacy_views, 0) + coalesce(views, 0)) desc)
  where status = 'published';

-- 6. Bersihkan nilai fallback lama placeholder.jpg di kolom gambar (opsional, aman)
-- update public.articles set thumbnail_url = null where thumbnail_url ilike '%/news-media/placeholder.jpg%';
-- update public.articles set image_url = null where image_url ilike '%/news-media/placeholder.jpg%';

-- 7. RPC ringan `get_popular_articles` — mengembalikan HANYA kolom ringan (TANPA kolom content HTML)
--    dan memanfaatkan expression index idx_articles_pub_total_views_desc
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

-- 8. Pastikan atomic RPC `increment_article_views` aman (tanpa buka UPDATE bebas ke publik)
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

-- 9. Segarkan statistik planner Postgres setelah membuat index
analyze public.articles;
