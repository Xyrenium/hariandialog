import { INITIAL_AD_SETTINGS, INITIAL_ARTICLES } from '../data/mockNews';
import {
  AdSettings,
  Article,
  ArticleStatus,
  IgGeneratedContent,
  SponsorBanner,
} from '../types/news';

const STORAGE_KEYS = {
  ARTICLES: 'harian_dialog_cms_articles_v2',
  AD_SETTINGS: 'harian_dialog_cms_ads_v2',
};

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

/**
 * Lapisan Layanan Data CMS Harian Dialog
 * Menyediakan operasi CRUD terpisah agar mudah dihubungkan ke API / Database produksi.
 */
export const cmsService = {
  // =========================================================================
  // 1. CRUD ARTIKEL & BERITA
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
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    return this.getAllArticles().filter((a) => a.status === 'published');
  },

  getArticleById(id: string): Article | undefined {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    return this.getAllArticles().find((a) => a.id === id);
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

  updateArticleStatus(
    id: string,
    status: ArticleStatus,
    extra?: { editorNote?: string; scheduledAt?: string; publishedAt?: string }
  ): Article[] {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    return this.updateArticle(id, {
      status,
      ...(extra?.editorNote !== undefined ? { editorNote: extra.editorNote } : {}),
      ...(extra?.scheduledAt !== undefined ? { scheduledAt: extra.scheduledAt } : {}),
      ...(extra?.publishedAt !== undefined ? { publishedAt: extra.publishedAt } : {}),
    });
  },

  deleteArticle(id: string): Article[] {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    const updated = this.getAllArticles().filter((a) => a.id !== id);
    safeWriteStorage(STORAGE_KEYS.ARTICLES, updated);
    return updated;
  },

  // =========================================================================
  // 2. RINGKASAN SWIPE BERITA (Urutan Tampil, Ringkasan, & Status Aktif)
  // =========================================================================

  getActiveSwipeArticles(): Article[] {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    return this.getPublishedArticles()
      .filter((a) => a.swipeActive)
      .sort((a, b) => (a.swipeOrder || 999) - (b.swipeOrder || 999));
  },

  updateSwipeConfig(
    id: string,
    config: { swipeSummary?: string; swipeOrder?: number; swipeActive?: boolean }
  ): Article[] {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    return this.updateArticle(id, config);
  },

  reorderSwipeArticle(id: string, direction: 'up' | 'down'): Article[] {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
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

  // =========================================================================
  // 3. SLOT IKLAN, GOOGLE ADSENSE & BANNER SPONSOR MANDIRI
  // =========================================================================

  getAdSettings(): AdSettings {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    const settings = safeReadStorage<AdSettings>(
      STORAGE_KEYS.AD_SETTINGS,
      INITIAL_AD_SETTINGS
    );
    return { ...INITIAL_AD_SETTINGS, ...settings };
  },

  saveAdSettings(next: AdSettings): AdSettings {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    safeWriteStorage(STORAGE_KEYS.AD_SETTINGS, next);
    return next;
  },

  addSponsorBanner(banner: Omit<SponsorBanner, 'id'>): AdSettings {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    const current = this.getAdSettings();
    const created: SponsorBanner = {
      ...banner,
      id: `sp-${Date.now().toString(36)}`,
    };
    const next: AdSettings = {
      ...current,
      sponsorBanners: [created, ...current.sponsorBanners],
    };
    return this.saveAdSettings(next);
  },

  updateSponsorBanner(id: string, patch: Partial<SponsorBanner>): AdSettings {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    const current = this.getAdSettings();
    const next: AdSettings = {
      ...current,
      sponsorBanners: current.sponsorBanners.map((b) =>
        b.id === id ? { ...b, ...patch } : b
      ),
    };
    return this.saveAdSettings(next);
  },

  deleteSponsorBanner(id: string): AdSettings {
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
    const current = this.getAdSettings();
    const next: AdSettings = {
      ...current,
      sponsorBanners: current.sponsorBanners.filter((b) => b.id !== id),
    };
    return this.saveAdSettings(next);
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
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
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

    // Intelligent client-side fallback when GEMINI_API_KEY is not configured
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
    // TODO: Connect to Production Database (PostgreSQL / Firestore) & Object Storage (R2 / Cloud Storage)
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
