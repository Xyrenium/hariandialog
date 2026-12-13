import {
  DEFAULT_AD_SETTINGS,
  NEWS_CATEGORIES,
} from '../data/editorialConfig';
import { isSupabaseConfigured, supabase, uploadNewsImage } from '../lib/supabase';
import {
  AdSettings,
  Article,
  ArticleChecklist,
  ArticleStatus,
  AuthUser,
  IgGeneratedContent,
  NewsCategory,
  SponsorBanner,
} from '../types/news';

export const storageBackend = {
  isSupabaseReady: isSupabaseConfigured,
  client: supabase,
};

const STORAGE_KEYS = {
  ARTICLES: 'hd_cms_articles_prod_v1',
  AD_SETTINGS: 'hd_cms_ads_prod_v1',
  SESSION: 'hd_cms_session_prod_v1',
};

const DEFAULT_CHECKLIST: ArticleChecklist = {
  fiveWOneH: false,
  photoCleared: false,
  swipeLengthOk: false,
  seoTagsReady: false,
};

const AD_SLOT_NAMES = {
  HEADER: 'header_leaderboard',
  SIDEBAR: 'sidebar_square',
  IN_ARTICLE: 'in_article',
  SWIPE: 'swipe_interstitial',
} as const;

function safeReadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWriteStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new Error(
      'Kapasitas penyimpanan browser (localStorage) penuh. Perkecil ukuran gambar atau hubungkan Supabase.'
    );
  }
}

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80);
}

export function sanitizeHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL rejected
  }
  return '';
}

function formatPublishedLabel(rawValue: unknown, status: ArticleStatus): string {
  if (typeof rawValue === 'string' && rawValue.trim()) {
    const parsed = Date.parse(rawValue);
    if (!Number.isNaN(parsed) && /^\d{4}-\d{2}-\d{2}/.test(rawValue)) {
      const date = new Date(parsed);
      const formatted = new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
      return `${formatted} WIB`;
    }
    return rawValue;
  }
  if (status === 'published') return 'Baru Tayang';
  if (status === 'draft') return 'Draft';
  if (status === 'rejected') return 'Perlu Revisi';
  return 'Menunggu Review';
}

function normalizeStringArray(value: unknown, fallback: string[] = []): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      return value
        .split('\n\n')
        .map((p) => p.trim())
        .filter(Boolean);
    }
  }
  return fallback;
}

function normalizeCategory(value: unknown): NewsCategory {
  if (typeof value === 'string') {
    const upper = value.toUpperCase() as NewsCategory;
    if (NEWS_CATEGORIES.includes(upper)) return upper;
  }
  return 'NASIONAL';
}

function normalizeStatus(value: unknown): ArticleStatus {
  if (
    value === 'draft' ||
    value === 'pending_review' ||
    value === 'published' ||
    value === 'rejected'
  ) {
    return value;
  }
  return 'pending_review';
}

type SupabaseRow = Record<string, unknown>;

function mapRowToArticle(row: SupabaseRow): Article {
  const status = normalizeStatus(row.status);
  const contentArr = normalizeStringArray(row.content, []);
  const swipePoints = normalizeStringArray(row.swipe_points ?? row.swipePoints, []);
  const tags = normalizeStringArray(row.tags, []);
  const checklistRaw =
    (row.checklist as Partial<ArticleChecklist> | undefined) || {};

  return {
    id: String(row.id ?? ''),
    slug: String(row.slug ?? slugifyTitle(String(row.title ?? ''))),
    title: String(row.title ?? ''),
    category: normalizeCategory(row.category),
    status,
    author: String(row.author ?? ''),
    authorRole: String(row.author_role ?? row.authorRole ?? 'Redaksi'),
    publishedAt: formatPublishedLabel(row.published_at ?? row.publishedAt, status),
    updatedAt: String(row.updated_at ?? row.updatedAt ?? new Date().toISOString()),
    scheduledAt:
      typeof (row.scheduled_at ?? row.scheduledAt) === 'string'
        ? String(row.scheduled_at ?? row.scheduledAt)
        : undefined,
    readTime: String(row.read_time ?? row.readTime ?? '1 mnt baca'),
    views: Number(row.views ?? 0),
    imageUrl:
      typeof (row.image_url ?? row.imageUrl) === 'string' &&
      String(row.image_url ?? row.imageUrl).trim()
        ? String(row.image_url ?? row.imageUrl)
        : null,
    imageCaption: String(row.image_caption ?? row.imageCaption ?? ''),
    visualTheme:
      row.visual_theme === 'charcoal' ||
      row.visual_theme === 'amber' ||
      row.visual_theme === 'slate' ||
      row.visual_theme === 'crimson'
        ? row.visual_theme
        : 'crimson',
    excerpt: String(
      row.excerpt ??
        (typeof row.swipe_summary === 'string' ? row.swipe_summary : contentArr[0] || '')
    ),
    swipePoints,
    swipeSummary: String(row.swipe_summary ?? row.swipeSummary ?? ''),
    swipeOrder: Number(row.swipe_order ?? row.swipeOrder ?? 99),
    swipeActive: Boolean(row.swipe_active ?? row.swipeActive ?? true),
    content: contentArr,
    tags,
    editorNote:
      typeof (row.editor_notes ?? row.editor_note ?? row.editorNote) === 'string'
        ? String(row.editor_notes ?? row.editor_note ?? row.editorNote)
        : undefined,
    checklist: {
      fiveWOneH: Boolean(checklistRaw.fiveWOneH ?? DEFAULT_CHECKLIST.fiveWOneH),
      photoCleared: Boolean(checklistRaw.photoCleared ?? DEFAULT_CHECKLIST.photoCleared),
      swipeLengthOk: Boolean(checklistRaw.swipeLengthOk ?? DEFAULT_CHECKLIST.swipeLengthOk),
      seoTagsReady: Boolean(checklistRaw.seoTagsReady ?? DEFAULT_CHECKLIST.seoTagsReady),
    },
    isHero: Boolean(row.is_hero ?? row.isHero ?? false),
    isBreaking: Boolean(row.is_breaking ?? row.isBreaking ?? false),
  };
}

function mapArticleToSupabasePayload(
  article: Partial<Article>,
  options?: { includeSlug?: boolean }
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  if (options?.includeSlug && article.slug !== undefined) payload.slug = article.slug;
  if (article.title !== undefined) payload.title = article.title;
  if (article.category !== undefined) payload.category = article.category;
  if (article.status !== undefined) payload.status = article.status;
  if (article.author !== undefined) payload.author = article.author;
  if (article.authorRole !== undefined) payload.author_role = article.authorRole;
  if (article.readTime !== undefined) payload.read_time = article.readTime;
  if (article.views !== undefined) payload.views = article.views;
  if (article.imageUrl !== undefined) payload.image_url = article.imageUrl;
  if (article.imageCaption !== undefined) payload.image_caption = article.imageCaption;
  if (article.visualTheme !== undefined) payload.visual_theme = article.visualTheme;
  if (article.excerpt !== undefined) payload.excerpt = article.excerpt;
  if (article.swipePoints !== undefined) payload.swipe_points = article.swipePoints;
  if (article.swipeSummary !== undefined) payload.swipe_summary = article.swipeSummary;
  if (article.swipeOrder !== undefined) payload.swipe_order = article.swipeOrder;
  if (article.swipeActive !== undefined) payload.swipe_active = article.swipeActive;
  if (article.content !== undefined) payload.content = article.content;
  if (article.tags !== undefined) payload.tags = article.tags;
  if (article.editorNote !== undefined) payload.editor_notes = article.editorNote;
  if (article.checklist !== undefined) payload.checklist = article.checklist;
  if (article.isHero !== undefined) payload.is_hero = article.isHero;
  if (article.isBreaking !== undefined) payload.is_breaking = article.isBreaking;

  if (article.status === 'published') {
    if (article.scheduledAt && !Number.isNaN(Date.parse(article.scheduledAt))) {
      payload.published_at = new Date(article.scheduledAt).toISOString();
    } else {
      payload.published_at = new Date().toISOString();
    }
  } else if (article.status !== undefined) {
    payload.published_at = null;
  }

  if (article.scheduledAt !== undefined) {
    payload.scheduled_at =
      article.scheduledAt && !Number.isNaN(Date.parse(article.scheduledAt))
        ? new Date(article.scheduledAt).toISOString()
        : null;
  }

  payload.updated_at = new Date().toISOString();
  return payload;
}

function mapAdsSlotRowsToSettings(
  rows: SupabaseRow[],
  fallback: AdSettings
): AdSettings {
  const next: AdSettings = {
    ...fallback,
    sponsorBanners: [],
  };

  const syncedSponsors: SponsorBanner[] = [];

  for (const row of rows) {
    const slotName = String(row.slot_name ?? row.slot_key ?? row.id ?? '');
    const adType = row.ad_type === 'sponsor' ? 'sponsor' : 'adsense';
    const isActive =
      typeof row.is_active === 'boolean' ? row.is_active : false;
    const adsenseCode =
      typeof row.adsense_code === 'string' ? row.adsense_code : '';
    const bannerImageUrl =
      typeof row.banner_image_url === 'string' ? row.banner_image_url : '';
    const targetUrl =
      typeof row.target_url === 'string' && row.target_url.trim()
        ? sanitizeHttpUrl(row.target_url)
        : '';

    if (slotName === AD_SLOT_NAMES.HEADER) {
      next.headerSlotActive = isActive;
      next.headerScript = adsenseCode;
      if (adType === 'sponsor' && (bannerImageUrl || targetUrl)) {
        syncedSponsors.push({
          id: `sp-header-${String(row.id ?? '1')}`,
          title: String(row.title ?? 'Sponsor Header'),
          clientName: String(row.client_name ?? 'Mitra Sponsor'),
          imageUrl: bannerImageUrl,
          targetUrl,
          position: 'header',
          startDate: String(row.start_date ?? ''),
          endDate: String(row.end_date ?? ''),
          active: isActive,
        });
      }
    } else if (slotName === AD_SLOT_NAMES.SIDEBAR) {
      next.sidebarSlotActive = isActive;
      next.sidebarScript = adsenseCode;
      if (adType === 'sponsor' && (bannerImageUrl || targetUrl)) {
        syncedSponsors.push({
          id: `sp-sidebar-${String(row.id ?? '2')}`,
          title: String(row.title ?? 'Sponsor Sidebar'),
          clientName: String(row.client_name ?? 'Mitra Sponsor'),
          imageUrl: bannerImageUrl,
          targetUrl,
          position: 'sidebar',
          startDate: String(row.start_date ?? ''),
          endDate: String(row.end_date ?? ''),
          active: isActive,
        });
      }
    } else if (slotName === AD_SLOT_NAMES.IN_ARTICLE) {
      next.inArticleSlotActive = isActive;
      next.inArticleScript = adsenseCode;
    } else if (slotName === AD_SLOT_NAMES.SWIPE) {
      const interval = Number(row.swipe_interval);
      if (Number.isFinite(interval) && interval >= 2) {
        next.swipeAdFrequency = interval;
      }
      if (adType === 'sponsor' && (bannerImageUrl || targetUrl)) {
        syncedSponsors.push({
          id: `sp-swipe-${String(row.id ?? '3')}`,
          title: String(row.title ?? 'Sponsor Mode Swipe'),
          clientName: String(row.client_name ?? 'Mitra Sponsor'),
          imageUrl: bannerImageUrl,
          targetUrl,
          position: 'swipe',
          startDate: String(row.start_date ?? ''),
          endDate: String(row.end_date ?? ''),
          active: isActive,
        });
      }
    }
  }

  next.sponsorBanners =
    syncedSponsors.length > 0 ? syncedSponsors : fallback.sponsorBanners;

  return next;
}

function mapSettingsToAdsSlotRows(settings: AdSettings): Record<string, unknown>[] {
  const headerSponsor = settings.sponsorBanners.find(
    (b) => b.active && b.position === 'header'
  );
  const sidebarSponsor = settings.sponsorBanners.find(
    (b) => b.active && b.position === 'sidebar'
  );
  const swipeSponsor = settings.sponsorBanners.find(
    (b) => b.active && b.position === 'swipe'
  );

  return [
    {
      slot_name: AD_SLOT_NAMES.HEADER,
      ad_type: headerSponsor ? 'sponsor' : 'adsense',
      adsense_code: settings.headerScript,
      banner_image_url: headerSponsor?.imageUrl || '',
      target_url: headerSponsor ? sanitizeHttpUrl(headerSponsor.targetUrl) : '',
      swipe_interval: null,
      is_active: settings.headerSlotActive,
    },
    {
      slot_name: AD_SLOT_NAMES.SIDEBAR,
      ad_type: sidebarSponsor ? 'sponsor' : 'adsense',
      adsense_code: settings.sidebarScript,
      banner_image_url: sidebarSponsor?.imageUrl || '',
      target_url: sidebarSponsor ? sanitizeHttpUrl(sidebarSponsor.targetUrl) : '',
      swipe_interval: null,
      is_active: settings.sidebarSlotActive,
    },
    {
      slot_name: AD_SLOT_NAMES.IN_ARTICLE,
      ad_type: 'adsense',
      adsense_code: settings.inArticleScript,
      banner_image_url: '',
      target_url: '',
      swipe_interval: null,
      is_active: settings.inArticleSlotActive,
    },
    {
      slot_name: AD_SLOT_NAMES.SWIPE,
      ad_type: swipeSponsor ? 'sponsor' : 'adsense',
      adsense_code: '',
      banner_image_url: swipeSponsor?.imageUrl || '',
      target_url: swipeSponsor ? sanitizeHttpUrl(swipeSponsor.targetUrl) : '',
      swipe_interval: settings.swipeAdFrequency,
      is_active: Boolean(swipeSponsor || settings.autoAdsEnabled),
    },
  ];
}

async function syncAdsSlotsToSupabase(settings: AdSettings): Promise<void> {
  if (!supabase) return;
  const rows = mapSettingsToAdsSlotRows(settings);
  const { error } = await supabase
    .from('ads_slots')
    .upsert(rows, { onConflict: 'slot_name' });

  if (!error) return;

  for (const row of rows) {
    const slotName = String(row.slot_name);
    const { data: existing, error: selectErr } = await supabase
      .from('ads_slots')
      .select('slot_name')
      .eq('slot_name', slotName)
      .maybeSingle();

    if (selectErr) {
      throw new Error(`Gagal membaca ads_slots Supabase: ${selectErr.message}`);
    }

    if (existing) {
      const { error: updateErr } = await supabase
        .from('ads_slots')
        .update(row)
        .eq('slot_name', slotName);
      if (updateErr) {
        throw new Error(`Gagal memperbarui ads_slots: ${updateErr.message}`);
      }
    } else {
      const { error: insertErr } = await supabase.from('ads_slots').insert(row);
      if (insertErr) {
        throw new Error(`Gagal menyimpan ads_slots: ${insertErr.message}`);
      }
    }
  }
}

/**
 * Lapisan Layanan Data Nyata CMS Harian Dialog
 * Menggunakan Supabase (`articles`, `ads_slots`, Storage `news-media`) saat dikonfigurasi,
 * serta browser `localStorage` persisten (tanpa data dummy/mock).
 */
export const cmsService = {
  // =========================================================================
  // 0. SESI PENGGUNA RUANG REDAKSI
  // =========================================================================

  getSavedSession(): AuthUser | null {
    return safeReadStorage<AuthUser | null>(STORAGE_KEYS.SESSION, null);
  },

  saveSession(user: AuthUser): void {
    safeWriteStorage(STORAGE_KEYS.SESSION, user);
  },

  clearSession(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.SESSION);
    } catch {
      // ignore
    }
  },

  // =========================================================================
  // 1. CRUD ARTIKEL & BERITA (Data Nyata — Tanpa Mock Data)
  // =========================================================================

  getAllArticles(): Article[] {
    const items = safeReadStorage<Article[]>(STORAGE_KEYS.ARTICLES, []);
    return Array.isArray(items) ? items : [];
  },

  getPublishedArticles(): Article[] {
    return this.getAllArticles().filter((a) => a.status === 'published');
  },

  getArticleById(id: string): Article | undefined {
    return this.getAllArticles().find((a) => a.id === id);
  },

  async fetchArticles(): Promise<{
    articles: Article[];
    source: 'supabase' | 'localStorage';
    error?: string;
  }> {
    const localItems = this.getAllArticles();
    if (!supabase) {
      return { articles: localItems, source: 'localStorage' };
    }

    try {
      const { data, error } = await supabase
        .from('articles')
        .select('*')
        .order('updated_at', { ascending: false });

      if (error) {
        return {
          articles: localItems,
          source: 'localStorage',
          error: `Gagal memuat dari Supabase: ${error.message}`,
        };
      }

      const mapped = (data ?? []).map((row) => mapRowToArticle(row as SupabaseRow));
      safeWriteStorage(STORAGE_KEYS.ARTICLES, mapped);
      return { articles: mapped, source: 'supabase' };
    } catch (err) {
      return {
        articles: localItems,
        source: 'localStorage',
        error: err instanceof Error ? err.message : 'Koneksi Supabase bermasalah.',
      };
    }
  },

  async fetchPublishedArticles(): Promise<Article[]> {
    const localPublished = this.getPublishedArticles();
    if (!supabase) return localPublished;

    try {
      const { data, error } = await supabase
        .from('articles')
        .select('*')
        .eq('status', 'published')
        .order('published_at', { ascending: false });

      if (error || !data) {
        return localPublished;
      }

      return data.map((row) => mapRowToArticle(row as SupabaseRow));
    } catch {
      return localPublished;
    }
  },

  async fetchArticleBySlug(slug: string): Promise<Article | null> {
    const localMatch = this.getAllArticles().find((a) => a.slug === slug) || null;
    if (!supabase) return localMatch;

    try {
      const { data, error } = await supabase
        .from('articles')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      if (error || !data) {
        return localMatch;
      }

      return mapRowToArticle(data as SupabaseRow);
    } catch {
      return localMatch;
    }
  },

  async createArticleAsync(
    payload: Omit<Article, 'id' | 'slug' | 'updatedAt' | 'views' | 'swipeOrder'>,
    thumbnailFile?: File | null
  ): Promise<{ articles: Article[]; syncedToSupabase: boolean }> {
    if (!payload.title.trim()) {
      throw new Error('Judul artikel wajib diisi.');
    }
    if (!payload.content || payload.content.length === 0) {
      throw new Error('Isi naskah artikel wajib diisi.');
    }

    let resolvedImageUrl = payload.imageUrl;
    if (thumbnailFile) {
      const uploaded = await uploadNewsImage(thumbnailFile, 'articles');
      resolvedImageUrl = uploaded.url;
    }

    const enrichedPayload = {
      ...payload,
      imageUrl: resolvedImageUrl,
    };

    const current = this.getAllArticles();
    const maxOrder = current.reduce((max, item) => Math.max(max, item.swipeOrder || 0), 0);
    const baseSlug = slugifyTitle(enrichedPayload.title) || `berita-${Date.now()}`;
    const uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

    if (supabase) {
      const dbRow = mapArticleToSupabasePayload(
        {
          ...enrichedPayload,
          slug: uniqueSlug,
          views: 0,
          swipeOrder: maxOrder + 1,
        },
        { includeSlug: true }
      );

      const { data, error } = await supabase
        .from('articles')
        .insert(dbRow)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(
          `Gagal menyimpan artikel ke Supabase: ${error?.message || 'Respons kosong'}`
        );
      }

      const inserted = mapRowToArticle(data as SupabaseRow);
      const next = [inserted, ...current];
      safeWriteStorage(STORAGE_KEYS.ARTICLES, next);
      return { articles: next, syncedToSupabase: true };
    }

    const nowIso = new Date().toISOString();
    const newArticle: Article = {
      ...enrichedPayload,
      id: `art-${Date.now().toString(36)}`,
      slug: uniqueSlug,
      publishedAt: formatPublishedLabel(
        enrichedPayload.status === 'published' ? nowIso : '',
        enrichedPayload.status
      ),
      updatedAt: nowIso,
      views: 0,
      swipeOrder: maxOrder + 1,
    };
    const next = [newArticle, ...current];
    safeWriteStorage(STORAGE_KEYS.ARTICLES, next);
    return { articles: next, syncedToSupabase: false };
  },

  async updateArticleAsync(
    id: string,
    patch: Partial<Article>,
    thumbnailFile?: File | null
  ): Promise<{ articles: Article[]; syncedToSupabase: boolean }> {
    let resolvedPatch = { ...patch };
    if (thumbnailFile) {
      const uploaded = await uploadNewsImage(thumbnailFile, 'articles');
      resolvedPatch = { ...resolvedPatch, imageUrl: uploaded.url };
    }

    const current = this.getAllArticles();
    const target = current.find((a) => a.id === id);
    if (!target) {
      throw new Error('Artikel yang ingin diperbarui tidak ditemukan.');
    }

    if (supabase) {
      const dbPatch = mapArticleToSupabasePayload(resolvedPatch, {
        includeSlug: Boolean(resolvedPatch.title),
      });
      if (resolvedPatch.title) {
        dbPatch.slug = `${slugifyTitle(resolvedPatch.title)}-${id.slice(-4)}`;
      }

      const { data, error } = await supabase
        .from('articles')
        .update(dbPatch)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error) {
        throw new Error(`Gagal memperbarui artikel di Supabase: ${error.message}`);
      }

      const mapped = data
        ? mapRowToArticle(data as SupabaseRow)
        : {
            ...target,
            ...resolvedPatch,
            slug: resolvedPatch.title ? slugifyTitle(resolvedPatch.title) : target.slug,
            updatedAt: new Date().toISOString(),
          };
      const merged = current.map((a) => (a.id === id ? mapped : a));
      safeWriteStorage(STORAGE_KEYS.ARTICLES, merged);
      return { articles: merged, syncedToSupabase: true };
    }

    const updated = current.map((art) =>
      art.id === id
        ? {
            ...art,
            ...resolvedPatch,
            slug: resolvedPatch.title ? slugifyTitle(resolvedPatch.title) : art.slug,
            updatedAt: new Date().toISOString(),
          }
        : art
    );
    safeWriteStorage(STORAGE_KEYS.ARTICLES, updated);
    return { articles: updated, syncedToSupabase: false };
  },

  async updateArticleStatusAsync(
    id: string,
    status: ArticleStatus,
    extra?: { editorNote?: string; scheduledAt?: string; publishedAt?: string }
  ): Promise<{ articles: Article[]; syncedToSupabase: boolean }> {
    const nowIso = new Date().toISOString();
    const displayPublished =
      extra?.publishedAt ||
      formatPublishedLabel(
        status === 'published' ? extra?.scheduledAt || nowIso : '',
        status
      );

    return this.updateArticleAsync(id, {
      status,
      publishedAt: displayPublished,
      ...(extra?.editorNote !== undefined ? { editorNote: extra.editorNote } : {}),
      ...(extra?.scheduledAt !== undefined ? { scheduledAt: extra.scheduledAt } : {}),
    });
  },

  async incrementArticleViewsAsync(id: string): Promise<Article[]> {
    const current = this.getAllArticles();
    const target = current.find((a) => a.id === id);
    if (!target) return current;

    const nextViews = (target.views || 0) + 1;
    const updated = current.map((a) => (a.id === id ? { ...a, views: nextViews } : a));
    safeWriteStorage(STORAGE_KEYS.ARTICLES, updated);

    if (supabase) {
      try {
        await supabase.from('articles').update({ views: nextViews }).eq('id', id);
      } catch {
        // Non-critical analytics update
      }
    }
    return updated;
  },

  async deleteArticleAsync(id: string): Promise<Article[]> {
    if (supabase) {
      const { error } = await supabase.from('articles').delete().eq('id', id);
      if (error) {
        throw new Error(`Gagal menghapus artikel di Supabase: ${error.message}`);
      }
    }
    const updatedLocal = this.getAllArticles().filter((a) => a.id !== id);
    safeWriteStorage(STORAGE_KEYS.ARTICLES, updatedLocal);
    return updatedLocal;
  },

  // =========================================================================
  // 2. RINGKASAN SWIPE BERITA
  // =========================================================================

  async updateSwipeConfigAsync(
    id: string,
    config: { swipeSummary?: string; swipeOrder?: number; swipeActive?: boolean }
  ): Promise<Article[]> {
    const res = await this.updateArticleAsync(id, config);
    return res.articles;
  },

  async reorderSwipeArticleAsync(
    id: string,
    direction: 'up' | 'down'
  ): Promise<Article[]> {
    const all = this.getAllArticles();
    const publishedSorted = all
      .filter((a) => a.status === 'published')
      .sort((a, b) => a.swipeOrder - b.swipeOrder);

    const idx = publishedSorted.findIndex((a) => a.id === id);
    if (idx === -1) return all;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= publishedSorted.length) return all;

    const currentItem = publishedSorted[idx];
    const targetItem = publishedSorted[swapIdx];
    const currentOrder = currentItem.swipeOrder;
    const targetOrder = targetItem.swipeOrder;

    const updated = all.map((a) => {
      if (a.id === currentItem.id) return { ...a, swipeOrder: targetOrder };
      if (a.id === targetItem.id) return { ...a, swipeOrder: currentOrder };
      return a;
    });

    const client = supabase;
    if (client) {
      const results = await Promise.all([
        client
          .from('articles')
          .update({ swipe_order: targetOrder })
          .eq('id', currentItem.id),
        client
          .from('articles')
          .update({ swipe_order: currentOrder })
          .eq('id', targetItem.id),
      ]);
      const failed = results.find((r) => r.error);
      if (failed?.error) {
        throw new Error(`Gagal mengubah urutan di Supabase: ${failed.error.message}`);
      }
    }

    safeWriteStorage(STORAGE_KEYS.ARTICLES, updated);
    return updated;
  },

  // =========================================================================
  // 3. SLOT IKLAN (`ads_slots`), GOOGLE ADSENSE & BANNER SPONSOR MANDIRI
  // =========================================================================

  getAdSettings(): AdSettings {
    const settings = safeReadStorage<AdSettings>(
      STORAGE_KEYS.AD_SETTINGS,
      DEFAULT_AD_SETTINGS
    );
    return { ...DEFAULT_AD_SETTINGS, ...settings };
  },

  async fetchAdSettings(): Promise<{
    adSettings: AdSettings;
    source: 'supabase' | 'localStorage';
    error?: string;
  }> {
    const localFallback = this.getAdSettings();
    if (!supabase) {
      return { adSettings: localFallback, source: 'localStorage' };
    }

    try {
      const { data, error } = await supabase.from('ads_slots').select('*');
      if (error) {
        return {
          adSettings: localFallback,
          source: 'localStorage',
          error: `Gagal memuat pengaturan iklan dari Supabase: ${error.message}`,
        };
      }
      if (!data || data.length === 0) {
        return { adSettings: localFallback, source: 'supabase' };
      }

      const mapped = mapAdsSlotRowsToSettings(
        data as SupabaseRow[],
        localFallback
      );
      safeWriteStorage(STORAGE_KEYS.AD_SETTINGS, mapped);
      return { adSettings: mapped, source: 'supabase' };
    } catch (err) {
      return {
        adSettings: localFallback,
        source: 'localStorage',
        error: err instanceof Error ? err.message : 'Koneksi Supabase bermasalah.',
      };
    }
  },

  async saveAdSettingsAsync(next: AdSettings): Promise<AdSettings> {
    await syncAdsSlotsToSupabase(next);
    safeWriteStorage(STORAGE_KEYS.AD_SETTINGS, next);
    return next;
  },

  async addSponsorBannerAsync(
    banner: Omit<SponsorBanner, 'id'>,
    bannerFile?: File | null
  ): Promise<AdSettings> {
    const cleanUrl = sanitizeHttpUrl(banner.targetUrl);
    if (!cleanUrl) {
      throw new Error('URL tujuan sponsor wajib menggunakan http:// atau https://.');
    }

    let imageUrl = banner.imageUrl;
    if (bannerFile) {
      const uploaded = await uploadNewsImage(bannerFile, 'ads');
      imageUrl = uploaded.url;
    }

    const current = this.getAdSettings();
    const created: SponsorBanner = {
      ...banner,
      imageUrl,
      targetUrl: cleanUrl,
      id: `sp-${Date.now().toString(36)}`,
    };
    const next: AdSettings = {
      ...current,
      sponsorBanners: [created, ...current.sponsorBanners],
    };
    return this.saveAdSettingsAsync(next);
  },

  async updateSponsorBannerAsync(
    id: string,
    patch: Partial<SponsorBanner>
  ): Promise<AdSettings> {
    const current = this.getAdSettings();
    const next: AdSettings = {
      ...current,
      sponsorBanners: current.sponsorBanners.map((b) =>
        b.id === id ? { ...b, ...patch } : b
      ),
    };
    return this.saveAdSettingsAsync(next);
  },

  async deleteSponsorBannerAsync(id: string): Promise<AdSettings> {
    const current = this.getAdSettings();
    const next: AdSettings = {
      ...current,
      sponsorBanners: current.sponsorBanners.filter((b) => b.id !== id),
    };
    return this.saveAdSettingsAsync(next);
  },

  // =========================================================================
  // 4. GENERATOR KONTEN IG POST (Server Gemini API)
  // =========================================================================

  async generateIgContent(input: {
    title: string;
    category: string;
    content: string;
    summary: string;
    tags?: string[];
  }): Promise<IgGeneratedContent & { warningMessage?: string }> {
    if (!input.title.trim() || (!input.content.trim() && !input.summary.trim())) {
      throw new Error('Judul dan isi berita wajib diisi sebelum membuat konten IG Post.');
    }

    try {
      const res = await fetch('/api/gemini/ig-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        return {
          source: 'gemini',
          visualHeadline: data.visualHeadline || input.title,
          keyPoints:
            Array.isArray(data.keyPoints) && data.keyPoints.length > 0
              ? data.keyPoints
              : buildStructuredPoints(input.content, input.summary),
          caption: data.caption || buildStructuredCaption(input),
          hashtags:
            Array.isArray(data.hashtags) && data.hashtags.length > 0
              ? data.hashtags
              : buildStructuredHashtags(input.category, input.tags),
        };
      }

      const reason =
        typeof data?.message === 'string' && data.message
          ? data.message
          : 'Layanan AI Gemini tidak tersedia saat ini.';

      return {
        source: 'fallback',
        warningMessage: reason,
        visualHeadline:
          input.title.length > 88 ? `${input.title.slice(0, 85)}...` : input.title,
        keyPoints: buildStructuredPoints(input.content, input.summary),
        caption: buildStructuredCaption(input),
        hashtags: buildStructuredHashtags(input.category, input.tags),
      };
    } catch {
      return {
        source: 'fallback',
        warningMessage: 'Gagal menghubungi endpoint AI server — ringkasan disusun dari teks berita asli.',
        visualHeadline:
          input.title.length > 88 ? `${input.title.slice(0, 85)}...` : input.title,
        keyPoints: buildStructuredPoints(input.content, input.summary),
        caption: buildStructuredCaption(input),
        hashtags: buildStructuredHashtags(input.category, input.tags),
      };
    }
  },

  clearAllLocalData(): { articles: Article[]; adSettings: AdSettings } {
    safeWriteStorage(STORAGE_KEYS.ARTICLES, []);
    safeWriteStorage(STORAGE_KEYS.AD_SETTINGS, DEFAULT_AD_SETTINGS);
    return { articles: [], adSettings: DEFAULT_AD_SETTINGS };
  },
};

function buildStructuredPoints(content: string, summary: string): string[] {
  const sentences = (content || summary)
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);

  if (sentences.length > 0) {
    return sentences.slice(0, 3).map((s) => (s.length > 110 ? `${s.slice(0, 107)}...` : s));
  }
  return summary ? [summary.slice(0, 110)] : [];
}

function buildStructuredCaption(input: {
  title: string;
  summary: string;
  content: string;
}): string {
  const lead = input.summary || input.content.slice(0, 220);
  return `${input.title}\n\n${lead}\n\nBaca selengkapnya di portal hariandialog.co.id.`;
}

function buildStructuredHashtags(category: string, existingTags?: string[]): string[] {
  const base = existingTags && existingTags.length > 0 ? [...existingTags] : [];
  const catTag = category ? `#${category.replace(/[^a-zA-Z0-9]/g, '')}` : '';
  return Array.from(new Set([...base, catTag, '#HarianDialog'].filter(Boolean))).slice(0, 7);
}
