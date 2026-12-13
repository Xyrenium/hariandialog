import { INITIAL_AD_SETTINGS, INITIAL_ARTICLES, NEWS_CATEGORIES } from '../data/mockNews';
import { isSupabaseConfigured, supabase, uploadNewsImage } from '../lib/supabase';
import {
  AdSettings,
  Article,
  ArticleChecklist,
  ArticleStatus,
  IgGeneratedContent,
  NewsCategory,
  SponsorBanner,
} from '../types/news';

export const storageBackend = {
  isSupabaseReady: isSupabaseConfigured,
  client: supabase,
};

const STORAGE_KEYS = {
  ARTICLES: 'harian_dialog_cms_articles_v2',
  AD_SETTINGS: 'harian_dialog_cms_ads_v2',
};

const DEFAULT_CHECKLIST: ArticleChecklist = {
  fiveWOneH: true,
  photoCleared: true,
  swipeLengthOk: true,
  seoTagsReady: true,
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
    // Handle storage quota exceeded gracefully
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
  if (!trimmed) return 'https://hariandialog.co.id';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL falls back safely
  }
  return 'https://hariandialog.co.id';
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
  return 'Menunggu Tayang';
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
  const contentArr = normalizeStringArray(row.content, [
    typeof row.excerpt === 'string' ? row.excerpt : 'Laporan redaksi Harian Dialog.',
  ]);
  const swipePoints = normalizeStringArray(row.swipe_points ?? row.swipePoints, [
    typeof row.swipe_summary === 'string'
      ? row.swipe_summary
      : contentArr[0] || 'Berita utama Harian Dialog.',
  ]);
  const tags = normalizeStringArray(row.tags, ['#BeritaTerkini']);
  const checklistRaw =
    (row.checklist as Partial<ArticleChecklist> | undefined) || {};

  return {
    id: String(row.id ?? `art-${Date.now().toString(36)}`),
    slug: String(row.slug ?? slugifyTitle(String(row.title ?? 'berita-terkini'))),
    title: String(row.title ?? 'Tanpa Judul'),
    category: normalizeCategory(row.category),
    status,
    author: String(row.author ?? 'Tim Redaksi'),
    authorRole: String(row.author_role ?? row.authorRole ?? 'Redaksi Harian Dialog'),
    publishedAt: formatPublishedLabel(row.published_at ?? row.publishedAt, status),
    updatedAt: String(row.updated_at ?? row.updatedAt ?? new Date().toISOString()),
    scheduledAt:
      typeof (row.scheduled_at ?? row.scheduledAt) === 'string'
        ? String(row.scheduled_at ?? row.scheduledAt)
        : undefined,
    readTime: String(row.read_time ?? row.readTime ?? '3 mnt baca'),
    views: Number(row.views ?? 0),
    imageUrl:
      typeof (row.image_url ?? row.imageUrl) === 'string' &&
      String(row.image_url ?? row.imageUrl).trim()
        ? String(row.image_url ?? row.imageUrl)
        : null,
    imageCaption: String(
      row.image_caption ?? row.imageCaption ?? 'Dokumentasi redaksi Harian Dialog.'
    ),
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
    swipeSummary: String(
      row.swipe_summary ?? row.swipeSummary ?? row.excerpt ?? contentArr[0] ?? ''
    ),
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
    sponsorBanners: [...fallback.sponsorBanners],
  };

  const syncedSponsors: SponsorBanner[] = [];

  for (const row of rows) {
    const slotName = String(row.slot_name ?? row.slot_key ?? row.id ?? '');
    const adType = row.ad_type === 'sponsor' ? 'sponsor' : 'adsense';
    const isActive =
      typeof row.is_active === 'boolean' ? row.is_active : true;
    const adsenseCode =
      typeof row.adsense_code === 'string' && row.adsense_code.trim()
        ? row.adsense_code
        : undefined;
    const bannerImageUrl =
      typeof row.banner_image_url === 'string' ? row.banner_image_url : '';
    const targetUrl =
      typeof row.target_url === 'string' && row.target_url.trim()
        ? sanitizeHttpUrl(row.target_url)
        : 'https://hariandialog.co.id';

    if (slotName === AD_SLOT_NAMES.HEADER) {
      next.headerSlotActive = isActive;
      if (adsenseCode) next.headerScript = adsenseCode;
      if (adType === 'sponsor' && (bannerImageUrl || row.target_url)) {
        syncedSponsors.push({
          id: `sp-header-${String(row.id ?? '1')}`,
          title: String(row.title ?? 'Sponsor Resmi Header Harian Dialog'),
          clientName: String(row.client_name ?? 'Mitra Sponsor Header'),
          imageUrl: bannerImageUrl,
          targetUrl,
          position: 'header',
          startDate: String(row.start_date ?? '2026-12-01'),
          endDate: String(row.end_date ?? '2026-12-31'),
          active: isActive,
        });
      }
    } else if (slotName === AD_SLOT_NAMES.SIDEBAR) {
      next.sidebarSlotActive = isActive;
      if (adsenseCode) next.sidebarScript = adsenseCode;
      if (adType === 'sponsor' && (bannerImageUrl || row.target_url)) {
        syncedSponsors.push({
          id: `sp-sidebar-${String(row.id ?? '2')}`,
          title: String(row.title ?? 'Sponsor Resmi Sidebar Harian Dialog'),
          clientName: String(row.client_name ?? 'Mitra Sponsor Sidebar'),
          imageUrl: bannerImageUrl,
          targetUrl,
          position: 'sidebar',
          startDate: String(row.start_date ?? '2026-12-01'),
          endDate: String(row.end_date ?? '2026-12-31'),
          active: isActive,
        });
      }
    } else if (slotName === AD_SLOT_NAMES.IN_ARTICLE) {
      next.inArticleSlotActive = isActive;
      if (adsenseCode) next.inArticleScript = adsenseCode;
    } else if (slotName === AD_SLOT_NAMES.SWIPE) {
      const interval = Number(row.swipe_interval);
      if (Number.isFinite(interval) && interval >= 2) {
        next.swipeAdFrequency = interval;
      }
      if (adType === 'sponsor' && (bannerImageUrl || row.target_url)) {
        syncedSponsors.push({
          id: `sp-swipe-${String(row.id ?? '3')}`,
          title: String(row.title ?? 'Sponsor Resmi Mode Swipe Berita'),
          clientName: String(row.client_name ?? 'Mitra Sponsor Swipe'),
          imageUrl: bannerImageUrl,
          targetUrl,
          position: 'swipe',
          startDate: String(row.start_date ?? '2026-12-01'),
          endDate: String(row.end_date ?? '2026-12-31'),
          active: isActive,
        });
      }
    }
  }

  if (syncedSponsors.length > 0) {
    next.sponsorBanners = syncedSponsors;
  }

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
      is_active: true,
    },
  ];
}

async function syncAdsSlotsToSupabase(settings: AdSettings): Promise<boolean> {
  if (!supabase) return false;
  try {
    const rows = mapSettingsToAdsSlotRows(settings);
    const { error } = await supabase
      .from('ads_slots')
      .upsert(rows, { onConflict: 'slot_name' });
    if (!error) return true;

    // Fallback: sequential update or insert if unique constraint differs
    for (const row of rows) {
      const slotName = String(row.slot_name);
      const { data: existing } = await supabase
        .from('ads_slots')
        .select('slot_name')
        .eq('slot_name', slotName)
        .maybeSingle();

      if (existing) {
        await supabase.from('ads_slots').update(row).eq('slot_name', slotName);
      } else {
        await supabase.from('ads_slots').insert(row);
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Lapisan Layanan Data CMS Harian Dialog
 * Terhubung ke tabel Supabase (`articles` & `ads_slots`) + Storage (`news-media`)
 * dengan fallback aman ke localStorage & data awal jika env key belum terpasang.
 */
export const cmsService = {
  // =========================================================================
  // 1. CRUD ARTIKEL & BERITA (Synchronous Cache + Async Supabase Sync)
  // =========================================================================

  getAllArticles(): Article[] {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    const items = safeReadStorage<Article[]>(STORAGE_KEYS.ARTICLES, INITIAL_ARTICLES);
    if (!Array.isArray(items) || items.length === 0) {
      safeWriteStorage(STORAGE_KEYS.ARTICLES, INITIAL_ARTICLES);
      return INITIAL_ARTICLES;
    }
    return items;
  },

  getPublishedArticles(): Article[] {
    return this.getAllArticles().filter((a) => a.status === 'published');
  },

  getArticleById(id: string): Article | undefined {
    return this.getAllArticles().find((a) => a.id === id);
  },

  async fetchArticles(): Promise<{ articles: Article[]; source: 'supabase' | 'local' }> {
    const localFallback = this.getAllArticles();
    if (!supabase) {
      return { articles: localFallback, source: 'local' };
    }

    try {
      const { data, error } = await supabase
        .from('articles')
        .select('*')
        .order('updated_at', { ascending: false });

      if (error || !data || data.length === 0) {
        return { articles: localFallback, source: 'local' };
      }

      const mapped = data.map((row) => mapRowToArticle(row as SupabaseRow));
      safeWriteStorage(STORAGE_KEYS.ARTICLES, mapped);
      return { articles: mapped, source: 'supabase' };
    } catch {
      return { articles: localFallback, source: 'local' };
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

      if (error || !data || data.length === 0) {
        return localPublished;
      }

      return data.map((row) => mapRowToArticle(row as SupabaseRow));
    } catch {
      return localPublished;
    }
  },

  async fetchArticleBySlug(slug: string): Promise<Article | null> {
    const localMatch =
      this.getAllArticles().find((a) => a.slug === slug) || null;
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

  createArticle(
    payload: Omit<Article, 'id' | 'slug' | 'updatedAt' | 'views' | 'swipeOrder'>
  ): Article[] {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    const current = this.getAllArticles();
    const maxOrder = current.reduce((max, item) => Math.max(max, item.swipeOrder || 0), 0);
    const newArticle: Article = {
      ...payload,
      id: `art-${Date.now().toString(36)}`,
      slug: slugifyTitle(payload.title) || `berita-${Date.now()}`,
      updatedAt: new Date().toISOString(),
      views: payload.status === 'published' ? 100 : 0,
      swipeOrder: maxOrder + 1,
    };
    const updated = [newArticle, ...current];
    safeWriteStorage(STORAGE_KEYS.ARTICLES, updated);
    return updated;
  },

  async createArticleAsync(
    payload: Omit<Article, 'id' | 'slug' | 'updatedAt' | 'views' | 'swipeOrder'>,
    thumbnailFile?: File | null
  ): Promise<{ articles: Article[]; syncedToSupabase: boolean }> {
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

    if (supabase) {
      try {
        const dbRow = mapArticleToSupabasePayload(
          {
            ...enrichedPayload,
            slug: `${baseSlug}-${Date.now().toString(36).slice(-4)}`,
            views: enrichedPayload.status === 'published' ? 100 : 0,
            swipeOrder: maxOrder + 1,
          },
          { includeSlug: true }
        );

        const { data, error } = await supabase
          .from('articles')
          .insert(dbRow)
          .select('*')
          .single();

        if (!error && data) {
          const inserted = mapRowToArticle(data as SupabaseRow);
          const next = [inserted, ...current];
          safeWriteStorage(STORAGE_KEYS.ARTICLES, next);
          return { articles: next, syncedToSupabase: true };
        }
      } catch {
        // Fallback safely to local storage persistence below
      }
    }

    const localArticles = this.createArticle(enrichedPayload);
    return { articles: localArticles, syncedToSupabase: false };
  },

  updateArticle(id: string, patch: Partial<Article>): Article[] {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    const current = this.getAllArticles();
    const updated = current.map((art) =>
      art.id === id
        ? {
            ...art,
            ...patch,
            slug: patch.title ? slugifyTitle(patch.title) : art.slug,
            updatedAt: new Date().toISOString(),
          }
        : art
    );
    safeWriteStorage(STORAGE_KEYS.ARTICLES, updated);
    return updated;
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

    const updatedLocal = this.updateArticle(id, resolvedPatch);

    if (supabase) {
      try {
        const dbPatch = mapArticleToSupabasePayload(resolvedPatch, {
          includeSlug: Boolean(resolvedPatch.title),
        });
        if (resolvedPatch.title) {
          dbPatch.slug = slugifyTitle(resolvedPatch.title);
        }

        const { data, error } = await supabase
          .from('articles')
          .update(dbPatch)
          .eq('id', id)
          .select('*')
          .maybeSingle();

        if (!error && data) {
          const mapped = mapRowToArticle(data as SupabaseRow);
          const merged = updatedLocal.map((a) => (a.id === id ? mapped : a));
          safeWriteStorage(STORAGE_KEYS.ARTICLES, merged);
          return { articles: merged, syncedToSupabase: true };
        }
      } catch {
        // Local storage already updated as fallback
      }
    }

    return { articles: updatedLocal, syncedToSupabase: false };
  },

  updateArticleStatus(
    id: string,
    status: ArticleStatus,
    extra?: { editorNote?: string; scheduledAt?: string; publishedAt?: string }
  ): Article[] {
    return this.updateArticle(id, {
      status,
      ...(extra?.editorNote !== undefined ? { editorNote: extra.editorNote } : {}),
      ...(extra?.scheduledAt !== undefined ? { scheduledAt: extra.scheduledAt } : {}),
      ...(extra?.publishedAt !== undefined ? { publishedAt: extra.publishedAt } : {}),
    });
  },

  async updateArticleStatusAsync(
    id: string,
    status: ArticleStatus,
    extra?: { editorNote?: string; scheduledAt?: string; publishedAt?: string }
  ): Promise<{ articles: Article[]; syncedToSupabase: boolean }> {
    const updatedLocal = this.updateArticleStatus(id, status, extra);

    if (supabase) {
      try {
        const dbPatch: Record<string, unknown> = {
          status,
          updated_at: new Date().toISOString(),
        };

        if (extra?.editorNote !== undefined) {
          dbPatch.editor_notes = extra.editorNote;
        }
        if (extra?.scheduledAt !== undefined) {
          dbPatch.scheduled_at =
            extra.scheduledAt && !Number.isNaN(Date.parse(extra.scheduledAt))
              ? new Date(extra.scheduledAt).toISOString()
              : null;
        }
        if (status === 'published') {
          dbPatch.published_at =
            extra?.scheduledAt && !Number.isNaN(Date.parse(extra.scheduledAt))
              ? new Date(extra.scheduledAt).toISOString()
              : new Date().toISOString();
        }

        const { error } = await supabase
          .from('articles')
          .update(dbPatch)
          .eq('id', id);

        if (!error) {
          return { articles: updatedLocal, syncedToSupabase: true };
        }
      } catch {
        // Fallback preserved
      }
    }

    return { articles: updatedLocal, syncedToSupabase: false };
  },

  deleteArticle(id: string): Article[] {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    const updated = this.getAllArticles().filter((a) => a.id !== id);
    safeWriteStorage(STORAGE_KEYS.ARTICLES, updated);
    return updated;
  },

  async deleteArticleAsync(id: string): Promise<Article[]> {
    const updatedLocal = this.deleteArticle(id);
    if (supabase) {
      try {
        await supabase.from('articles').delete().eq('id', id);
      } catch {
        // Ignore remote error on preview fallback
      }
    }
    return updatedLocal;
  },

  // =========================================================================
  // 2. RINGKASAN SWIPE BERITA (Urutan Tampil, Ringkasan, & Status Aktif)
  // =========================================================================

  getActiveSwipeArticles(): Article[] {
    return this.getPublishedArticles()
      .filter((a) => a.swipeActive)
      .sort((a, b) => (a.swipeOrder || 999) - (b.swipeOrder || 999));
  },

  updateSwipeConfig(
    id: string,
    config: { swipeSummary?: string; swipeOrder?: number; swipeActive?: boolean }
  ): Article[] {
    return this.updateArticle(id, config);
  },

  async updateSwipeConfigAsync(
    id: string,
    config: { swipeSummary?: string; swipeOrder?: number; swipeActive?: boolean }
  ): Promise<Article[]> {
    const res = await this.updateArticleAsync(id, config);
    return res.articles;
  },

  reorderSwipeArticle(id: string, direction: 'up' | 'down'): Article[] {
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
    safeWriteStorage(STORAGE_KEYS.ARTICLES, updated);
    return updated;
  },

  async reorderSwipeArticleAsync(
    id: string,
    direction: 'up' | 'down'
  ): Promise<Article[]> {
    const updated = this.reorderSwipeArticle(id, direction);
    const client = supabase;
    if (client) {
      try {
        const published = updated
          .filter((a) => a.status === 'published')
          .slice(0, 20);
        await Promise.all(
          published.map((item) =>
            client
              .from('articles')
              .update({ swipe_order: item.swipeOrder })
              .eq('id', item.id)
          )
        );
      } catch {
        // Local state already updated
      }
    }
    return updated;
  },

  // =========================================================================
  // 3. SLOT IKLAN (`ads_slots`), GOOGLE ADSENSE & BANNER SPONSOR MANDIRI
  // =========================================================================

  getAdSettings(): AdSettings {
    const settings = safeReadStorage<AdSettings>(
      STORAGE_KEYS.AD_SETTINGS,
      INITIAL_AD_SETTINGS
    );
    return { ...INITIAL_AD_SETTINGS, ...settings };
  },

  async fetchAdSettings(): Promise<{
    adSettings: AdSettings;
    source: 'supabase' | 'local';
  }> {
    const localFallback = this.getAdSettings();
    if (!supabase) {
      return { adSettings: localFallback, source: 'local' };
    }

    try {
      const { data, error } = await supabase.from('ads_slots').select('*');
      if (error || !data || data.length === 0) {
        return { adSettings: localFallback, source: 'local' };
      }

      const mapped = mapAdsSlotRowsToSettings(
        data as SupabaseRow[],
        localFallback
      );
      safeWriteStorage(STORAGE_KEYS.AD_SETTINGS, mapped);
      return { adSettings: mapped, source: 'supabase' };
    } catch {
      return { adSettings: localFallback, source: 'local' };
    }
  },

  saveAdSettings(next: AdSettings): AdSettings {
    safeWriteStorage(STORAGE_KEYS.AD_SETTINGS, next);
    return next;
  },

  async saveAdSettingsAsync(next: AdSettings): Promise<AdSettings> {
    safeWriteStorage(STORAGE_KEYS.AD_SETTINGS, next);
    await syncAdsSlotsToSupabase(next);
    return next;
  },

  async addSponsorBannerAsync(
    banner: Omit<SponsorBanner, 'id'>,
    bannerFile?: File | null
  ): Promise<AdSettings> {
    let imageUrl = banner.imageUrl;
    if (bannerFile) {
      const uploaded = await uploadNewsImage(bannerFile, 'ads');
      imageUrl = uploaded.url;
    }

    const current = this.getAdSettings();
    const created: SponsorBanner = {
      ...banner,
      imageUrl,
      targetUrl: sanitizeHttpUrl(banner.targetUrl),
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
  // 4. GENERATOR KONTEN IG POST (Server Gemini API + Smart Fallback)
  // =========================================================================

  async generateIgContent(input: {
    title: string;
    category: string;
    content: string;
    summary: string;
    tags?: string[];
  }): Promise<IgGeneratedContent> {
    try {
      const res = await fetch('/api/gemini/ig-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });

      if (res.ok) {
        const data = await res.json();
        return {
          source: 'gemini',
          visualHeadline: data.visualHeadline || input.title,
          keyPoints:
            Array.isArray(data.keyPoints) && data.keyPoints.length > 0
              ? data.keyPoints
              : buildFallbackPoints(input.content, input.summary),
          caption: data.caption || buildFallbackCaption(input),
          hashtags:
            Array.isArray(data.hashtags) && data.hashtags.length > 0
              ? data.hashtags
              : buildFallbackHashtags(input.category, input.tags),
        };
      }
    } catch {
      // Network or server fallback handled deterministically below
    }

    const points = buildFallbackPoints(input.content, input.summary);
    const hashtags = buildFallbackHashtags(input.category, input.tags);
    const cleanTitle =
      input.title.length > 88 ? `${input.title.slice(0, 85)}...` : input.title;

    return {
      source: 'fallback',
      visualHeadline: cleanTitle,
      keyPoints: points,
      caption: buildFallbackCaption(input),
      hashtags,
    };
  },

  resetAllDemoData(): { articles: Article[]; adSettings: AdSettings } {
    safeWriteStorage(STORAGE_KEYS.ARTICLES, INITIAL_ARTICLES);
    safeWriteStorage(STORAGE_KEYS.AD_SETTINGS, INITIAL_AD_SETTINGS);
    return { articles: INITIAL_ARTICLES, adSettings: INITIAL_AD_SETTINGS };
  },
};

function buildFallbackPoints(content: string, summary: string): string[] {
  const sentences = (content || summary)
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);

  if (sentences.length >= 3) {
    return sentences.slice(0, 3).map((s) => (s.length > 110 ? `${s.slice(0, 107)}...` : s));
  }
  return [
    summary || 'Perkembangan utama telah dikonfirmasi langsung oleh tim redaksi.',
    sentences[0] || 'Kebijakan berdampak langsung terhadap aktivitas masyarakat luas.',
    'Simak liputan dan analisis lengkapnya di portal hariandialog.co.id.',
  ];
}

function buildFallbackCaption(input: {
  title: string;
  summary: string;
  content: string;
}): string {
  const lead = input.summary || input.content.slice(0, 220);
  return `${input.title}\n\n${lead}\n\nBaca laporan selengkapnya dan ikuti perkembangan terkini hanya di portal resmi hariandialog.co.id atau klik tautan pada bio @hariandialog.`;
}

function buildFallbackHashtags(category: string, existingTags?: string[]): string[] {
  const base = existingTags && existingTags.length > 0 ? [...existingTags] : [];
  const catTag = `#${category.replace(/[^a-zA-Z0-9]/g, '')}`;
  const defaults = [catTag, '#HarianDialog', '#BeritaIndonesia', '#InfoTerkini', '#PortalBerita'];
  return Array.from(new Set([...base, ...defaults])).slice(0, 7);
}
