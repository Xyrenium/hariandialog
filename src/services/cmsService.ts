import {
  CATEGORY_OR_FILTERS,
  DEFAULT_AD_SETTINGS,
  NEWS_CATEGORIES,
  normalizeCategory,
  ROLE_DEFAULT_TITLES,
} from '../data/editorialConfig';
import {
  getSupabaseClient,
  getSupabaseUrl,
  initSupabaseRuntime,
  isSupabaseActive,
  uploadNewsImage,
} from '../lib/supabase';
import {
  AdSettings,
  Article,
  ArticleChecklist,
  ArticleStats,
  ArticleStatus,
  AuthUser,
  IgGeneratedContent,
  NewsCategory,
  SponsorBanner,
  UserRole,
} from '../types/news';
import {
  isSponsorActiveNow,
  parseYouTubeInfo,
} from '../utils/sponsorUtils';
import {
  extractImagesFromHtmlContent,
  extractImageUrlsFromValue,
  normalizeMigratedImageUrl,
} from '../utils/imageUtils';
import {
  cleanMigratedHtmlToParagraphs,
  cleanMigratedPlainText,
} from '../utils/htmlClean';

export const storageBackend = {
  isSupabaseReady: () => isSupabaseActive(),
  getClient: () => getSupabaseClient(),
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

const ARTICLES_TABLE = 'articles';
// Kolom ringan eksplisit untuk daftar/card artikel (TANPA kolom content HTML besar)
const ARTICLE_LIST_COLUMNS =
  'id,slug,title,excerpt,category,status,author,author_role,read_time,thumbnail_url,image_url,image_urls,image_caption,visual_theme,swipe_summary,swipe_active,tags,is_hero,is_breaking,published_at,updated_at,created_at,legacy_views,views';
const ARTICLE_LIST_MINIMAL_COLUMNS =
  'id,slug,title,excerpt,category,status,author,thumbnail_url,published_at,legacy_views,views';
// Kolom lengkap khusus halaman detail artikel & simpan editor
const ARTICLE_DETAIL_COLUMNS = `${ARTICLE_LIST_COLUMNS},content,swipe_points,swipe_order,editor_notes,checklist,scheduled_at`;
const ADS_SLOT_COLUMNS =
  'slot_name,ad_type,adsense_code,banner_image_url,target_url,swipe_interval,is_active,updated_at';

let popularRpcAvailable = true;
let statsRpcAvailable = true;

let popularCache: { ts: number; limit: number; items: Article[] } | null = null;
let popularInFlight: Promise<Article[]> | null = null;
let statsCache: { ts: number; data: ArticleStats } | null = null;
let statsInFlight: Promise<ArticleStats> | null = null;

function isMissingRpcError(err: { message?: string; code?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = err.message || '';
  return (
    err.code === 'PGRST202' ||
    err.code === '42883' ||
    /function .* does not exist|Could not find the function/i.test(msg)
  );
}

function isMissingRelationError(err: { message?: string; code?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = err.message || '';
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    /relation .* does not exist|Could not find the table/i.test(msg)
  );
}

function isStatementTimeoutError(err: { message?: string; code?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = err.message || '';
  return (
    err.code === '57014' ||
    /statement timeout|canceling statement|upstream request timeout|timed out/i.test(msg)
  );
}

const AD_SLOT_NAMES = {
  HEADER: 'header_leaderboard',
  SIDEBAR: 'sidebar_square',
  IN_ARTICLE: 'in_article',
  SWIPE: 'swipe_interstitial',
  SPONSOR_LIST: 'sponsor_banners_v1',
} as const;

export interface SupabaseDiagnostics {
  configured: boolean;
  supabaseUrl: string;
  authenticatedUserEmail: string | null;
  authenticatedUserId: string | null;
  tables: {
    articles: { ok: boolean; detail: string };
    ads_slots: { ok: boolean; detail: string };
    profiles: { ok: boolean; detail: string };
    storage_news_media: { ok: boolean; detail: string };
  };
}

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

function safeCacheArticles(items: Article[]): void {
  try {
    const trimmed = sortArticlesByNewest(items).slice(0, 80);
    window.localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(trimmed));
  } catch {
    // Non-fatal: cache overflow should never block Supabase datasets
  }
}

function sanitizePostgrestQuery(raw: string): string {
  return raw.replace(/[,()*%"'\\]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function createEmptyArticleStats(): ArticleStats {
  const categoryCounts = {} as Record<NewsCategory, number>;
  for (const cat of NEWS_CATEGORIES) {
    categoryCounts[cat] = 0;
  }
  return {
    total: 0,
    published: 0,
    pending: 0,
    draft: 0,
    rejected: 0,
    swipeActive: 0,
    categoryCounts,
  };
}

function computeLocalStats(items: Article[]): ArticleStats {
  const stats = createEmptyArticleStats();
  stats.total = items.length;
  for (const art of items) {
    if (art.status === 'published') {
      stats.published += 1;
      if (art.swipeActive) stats.swipeActive += 1;
      stats.categoryCounts[art.category] =
        (stats.categoryCounts[art.category] || 0) + 1;
    } else if (art.status === 'pending_review') {
      stats.pending += 1;
    } else if (art.status === 'draft') {
      stats.draft += 1;
    } else if (art.status === 'rejected') {
      stats.rejected += 1;
    }
  }
  return stats;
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

function formatSupabaseError(
  err: { message?: string; code?: string; details?: string } | null | undefined,
  context: string
): string {
  const raw = err?.message || 'Kesalahan tidak diketahui';
  const code = err?.code || '';

  if (
    code === '42501' ||
    /row-level security/i.test(raw) ||
    /permission denied/i.test(raw)
  ) {
    return `${context} ditolak oleh izin akses server. Pastikan Anda sudah login dengan akun redaksi yang aktif.`;
  }
  if (
    code === 'PGRST205' ||
    code === '42P01' ||
    /relation .* does not exist/i.test(raw) ||
    /Could not find the table/i.test(raw)
  ) {
    return `${context}: Tabel data belum tersedia.`;
  }
  if (/Invalid API key|JWT|No API key/i.test(raw)) {
    return `${context}: Sesi autentikasi tidak valid atau telah kedaluwarsa.`;
  }
  return `${context}: ${raw}`;
}

function extractMissingColumnName(message: string): string | null {
  const pgrstMatch = message.match(/Could not find the '([^']+)' column/i);
  if (pgrstMatch?.[1]) return pgrstMatch[1];

  const pgMatch = message.match(/column "([^"]+)" of relation/i);
  if (pgMatch?.[1]) return pgMatch[1];

  return null;
}

function resolveTimestampMs(...values: unknown[]): number {
  for (const val of values) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      return val;
    }
    if (typeof val === 'string' && val.trim()) {
      const parsed = Date.parse(val);
      if (!Number.isNaN(parsed)) {
        return parsed;
      }
    }
  }
  return 0;
}

export function sortArticlesByNewest<T extends Pick<Article, 'publishedTimestamp' | 'updatedAt'>>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const tsB = b.publishedTimestamp || resolveTimestampMs(b.updatedAt);
    const tsA = a.publishedTimestamp || resolveTimestampMs(a.updatedAt);
    return tsB - tsA;
  });
}

function formatPublishedLabel(rawValue: unknown, status: ArticleStatus): string {
  if (typeof rawValue === 'string' && rawValue.trim()) {
    const parsed = Date.parse(rawValue);
    if (!Number.isNaN(parsed) && /^\d{4}-\d{2}-\d{2}/.test(rawValue)) {
      const date = new Date(parsed);
      const datePart = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(date);
      const timePart = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
        .format(date)
        .replace(/\./g, ':');
      return `${datePart}, ${timePart} WIB`;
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

function normalizeRole(value: unknown): UserRole {
  if (value === 'wartawan' || value === 'redaktur' || value === 'super_admin') {
    return value;
  }
  return 'wartawan';
}

type SupabaseRow = Record<string, unknown>;

function sanitizeCachedArticleText(article: Article): Article {
  const cleanedContent = cleanMigratedHtmlToParagraphs(article.content, []);
  const cleanedTitle = cleanMigratedPlainText(article.title) || article.title;
  const cleanedSubtitle = article.subtitle
    ? cleanMigratedPlainText(article.subtitle) || undefined
    : undefined;
  const cleanedSwipeSummary = cleanMigratedPlainText(article.swipeSummary);
  const cleanedExcerpt =
    cleanMigratedPlainText(article.excerpt) ||
    cleanedSwipeSummary ||
    cleanedContent[0] ||
    '';
  const cleanedCaption = cleanMigratedPlainText(article.imageCaption);
  const cleanedSwipePoints = (article.swipePoints || [])
    .map((pt) => cleanMigratedPlainText(pt))
    .filter(Boolean);

  return {
    ...article,
    title: cleanedTitle,
    ...(cleanedSubtitle ? { subtitle: cleanedSubtitle } : { subtitle: undefined }),
    excerpt: cleanedExcerpt,
    swipeSummary: cleanedSwipeSummary,
    swipePoints: cleanedSwipePoints,
    imageCaption: cleanedCaption,
    content: cleanedContent.length > 0 ? cleanedContent : article.content,
  };
}

function mapRowToArticle(row: SupabaseRow): Article {
  const status = normalizeStatus(row.status);
  const rawContentArr = normalizeStringArray(row.content, []);
  const swipePoints = normalizeStringArray(row.swipe_points ?? row.swipePoints, [])
    .map((pt) => cleanMigratedPlainText(pt))
    .filter(Boolean);
  const tags = normalizeStringArray(row.tags, [])
    .map((t) => cleanMigratedPlainText(t))
    .filter(Boolean);
  const checklistRaw =
    (row.checklist as Partial<ArticleChecklist> | undefined) || {};

  const supabaseBaseUrl = getSupabaseUrl();
  const explicitImageCandidates = [
    row.image_url,
    row.imageUrl,
    row.thumbnail_url,
    row.thumbnailUrl,
    row.featured_image,
    row.featured_image_url,
    row.featuredImage,
    row.featured_media_url,
    row.cover_image,
    row.cover_url,
    row.thumbnail,
    row.thumb_url,
    row.image,
    row.gambar,
    row.foto,
    row.media_url,
    row.og_image,
    row.image_urls,
    row.imageUrls,
    row.images,
    row.media,
    row.attachments,
    (checklistRaw as Record<string, unknown>).imageUrl,
  ].flatMap((candidate) => extractImageUrlsFromValue(candidate, supabaseBaseUrl));

  // Ekstrak gambar dari HTML mentah SEBELUM pembersihan tag WordPress/HTML
  const fallbackHtmlImages =
    explicitImageCandidates.length === 0
      ? extractImagesFromHtmlContent(
          [row.content, row.body, row.excerpt, row.summary, ...rawContentArr],
          supabaseBaseUrl
        )
      : [];

  const cleanedContent = cleanMigratedHtmlToParagraphs(row.content, []);
  const resolvedContent =
    cleanedContent.length > 0
      ? cleanedContent
      : cleanMigratedHtmlToParagraphs(row.body, []);

  const combinedImages = Array.from(
    new Set([...explicitImageCandidates, ...fallbackHtmlImages])
  ).slice(0, 4);

  const publishedTs = resolveTimestampMs(
    row.published_at ?? row.publishedAt,
    row.created_at ?? row.createdAt,
    row.updated_at ?? row.updatedAt
  );

  const rawAuthor = cleanMigratedPlainText(row.author ?? row.author_name ?? '');
  const normalizedAuthor =
    !rawAuthor || rawAuthor.toLowerCase() === 'dialog'
      ? 'Harian Dialog'
      : rawAuthor;

  const rawSubtitle =
    row.subtitle ??
    row.sub_title ??
    (checklistRaw as Record<string, unknown>).subtitle ??
    '';
  const cleanedSubtitle = cleanMigratedPlainText(rawSubtitle);
  const normalizedSubtitle = cleanedSubtitle || undefined;

  const cleanedTitle = cleanMigratedPlainText(row.title ?? '') || String(row.title ?? '');
  const cleanedSwipeSummary = cleanMigratedPlainText(
    row.swipe_summary ?? row.swipeSummary ?? row.summary ?? ''
  );
  const cleanedExcerpt =
    cleanMigratedPlainText(row.excerpt ?? row.summary ?? '') ||
    cleanedSwipeSummary ||
    resolvedContent[0] ||
    '';

  return {
    id: String(row.id ?? ''),
    slug: String(row.slug ?? slugifyTitle(cleanedTitle)),
    title: cleanedTitle,
    ...(normalizedSubtitle ? { subtitle: normalizedSubtitle } : {}),
    category: normalizeCategory(row.category),
    status,
    author: normalizedAuthor,
    authorRole: String(row.author_role ?? row.authorRole ?? 'Redaksi'),
    publishedAt: formatPublishedLabel(
      row.published_at ?? row.publishedAt ?? row.created_at ?? row.updated_at,
      status
    ),
    publishedTimestamp: publishedTs,
    updatedAt: String(row.updated_at ?? row.updatedAt ?? new Date().toISOString()),
    scheduledAt:
      typeof (row.scheduled_at ?? row.scheduledAt) === 'string'
        ? String(row.scheduled_at ?? row.scheduledAt)
        : undefined,
    readTime: String(row.read_time ?? row.readTime ?? ''),
    views: Math.max(0, Number(row.views ?? 0) || 0),
    legacyViews: Math.max(0, Number(row.legacy_views ?? row.legacyViews ?? 0) || 0),
    totalViews:
      row.total_views !== undefined &&
      row.total_views !== null &&
      Number.isFinite(Number(row.total_views))
        ? Math.max(0, Number(row.total_views))
        : Math.max(0, Number(row.legacy_views ?? row.legacyViews ?? 0) || 0) +
          Math.max(0, Number(row.views ?? 0) || 0),
    imageUrl: combinedImages[0] ?? null,
    imageUrls: combinedImages,
    imageCaption: cleanMigratedPlainText(
      row.image_caption ?? row.imageCaption ?? row.thumbnail_caption ?? ''
    ),
    visualTheme:
      row.visual_theme === 'charcoal' ||
      row.visual_theme === 'amber' ||
      row.visual_theme === 'slate' ||
      row.visual_theme === 'crimson'
        ? row.visual_theme
        : 'crimson',
    excerpt: cleanedExcerpt,
    swipePoints,
    swipeSummary: cleanedSwipeSummary,
    swipeOrder: Number(row.swipe_order ?? row.swipeOrder ?? 99),
    swipeActive: Boolean(row.swipe_active ?? row.swipeActive ?? true),
    content: resolvedContent,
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
  if (article.subtitle !== undefined) {
    const cleanSubtitle = article.subtitle.trim();
    payload.subtitle = cleanSubtitle || null;
  }
  if (article.category !== undefined) payload.category = article.category;
  if (article.status !== undefined) payload.status = article.status;
  if (article.author !== undefined) payload.author = article.author;
  if (article.authorRole !== undefined) payload.author_role = article.authorRole;
  if (article.readTime !== undefined) payload.read_time = article.readTime;
  if (article.views !== undefined) payload.views = article.views;
  if (article.imageUrl !== undefined || article.imageUrls !== undefined) {
    const normalizedUrls = Array.from(
      new Set(
        [
          ...(Array.isArray(article.imageUrls) ? article.imageUrls : []),
          ...(article.imageUrl ? [article.imageUrl] : []),
        ]
          .map((u) => String(u).trim())
          .filter(Boolean)
      )
    ).slice(0, 4);
    payload.image_urls = normalizedUrls;
    payload.image_url = normalizedUrls[0] ?? null;
    payload.thumbnail_url = normalizedUrls[0] ?? '';
  }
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
  if (article.checklist !== undefined) {
    const cleanSubtitle =
      typeof article.subtitle === 'string' ? article.subtitle.trim() : undefined;
    payload.checklist = cleanSubtitle
      ? { ...article.checklist, subtitle: cleanSubtitle }
      : { ...article.checklist };
  }
  if (article.isHero !== undefined) payload.is_hero = article.isHero;
  if (article.isBreaking !== undefined) payload.is_breaking = article.isBreaking;

  const explicitPublishedIso =
    article.publishedTimestamp && Number.isFinite(article.publishedTimestamp)
      ? new Date(article.publishedTimestamp).toISOString()
      : article.scheduledAt && !Number.isNaN(Date.parse(article.scheduledAt))
      ? new Date(article.scheduledAt).toISOString()
      : null;

  if (article.status === 'published') {
    payload.published_at = explicitPublishedIso || new Date().toISOString();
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

/**
 * Menjalankan insert/update artikel dengan toleransi perbedaan skema tabel Supabase lama
 * (kolom opsional tidak ada / PGRST204, kolom legacy NOT NULL / 23502, atau tipe text / 22P02).
 */
async function mutateArticleWithSchemaFallback(
  mode: 'insert' | 'update',
  initialPayload: Record<string, unknown>,
  articleId?: string
): Promise<SupabaseRow> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Koneksi Supabase belum aktif.');
  }

  const workingPayload: Record<string, unknown> = { ...initialPayload };
  const coreColumns = new Set(['title', 'slug', 'status', 'content', 'author']);

  for (let attempt = 0; attempt < 25; attempt++) {
    const result: {
      data: unknown;
      error: { message?: string; code?: string; details?: string } | null;
    } =
      mode === 'insert'
        ? await client
            .from(ARTICLES_TABLE)
            .insert(workingPayload)
            .select(ARTICLE_DETAIL_COLUMNS as '*')
            .single()
        : await client
            .from(ARTICLES_TABLE)
            .update(workingPayload)
            .eq('id', articleId!)
            .select(ARTICLE_DETAIL_COLUMNS as '*')
            .maybeSingle();

    const { data, error } = result;

    if (!error) {
      if (data) return data as SupabaseRow;
      if (mode === 'update') {
        throw new Error(
          'Perubahan artikel tidak tersimpan di server (izin ubah/RLS ditolak atau sesi login berakhir). Silakan login ulang dan coba lagi.'
        );
      }
      throw new Error('Respons Supabase kosong setelah menyimpan artikel.');
    }

    const errMsg: string = error.message || '';
    const missingCol = extractMissingColumnName(errMsg);
    if (missingCol && missingCol in workingPayload && !coreColumns.has(missingCol)) {
      delete workingPayload[missingCol];
      continue;
    }

    // Tangani kolom NOT NULL legacy (misal thumbnail_url, summary, body, author_name, published_at)
    const notNullMatch: RegExpMatchArray | null = errMsg.match(
      /null value in column "([^"]+)"/i
    );
    if ((error.code === '23502' || notNullMatch) && notNullMatch?.[1]) {
      const col = notNullMatch[1];
      if (workingPayload[col] === undefined || workingPayload[col] === null) {
        if (col === 'thumbnail_url') {
          workingPayload[col] = workingPayload.image_url || '';
        } else if (col === 'image_url') {
          workingPayload[col] = workingPayload.thumbnail_url || '';
        } else if (col === 'summary' || col === 'description' || col === 'excerpt') {
          workingPayload[col] =
            workingPayload.swipe_summary ||
            workingPayload.excerpt ||
            workingPayload.title ||
            '';
        } else if (col === 'body') {
          workingPayload[col] = Array.isArray(workingPayload.content)
            ? (workingPayload.content as string[]).join('\n\n')
            : String(workingPayload.content || '');
        } else if (col === 'author_name') {
          workingPayload[col] = workingPayload.author || 'Redaksi';
        } else if (col === 'published') {
          workingPayload[col] = workingPayload.status === 'published';
        } else if (col === 'published_at') {
          workingPayload[col] = new Date().toISOString();
        } else {
          workingPayload[col] = '';
        }
        continue;
      }
    }

    // Jika kolom content/tags/swipe_points bertipe text di tabel Supabase lama
    if (
      (error.code === '22P02' || /malformed array|invalid input syntax/i.test(error.message || '')) &&
      attempt < 20
    ) {
      if (Array.isArray(workingPayload.content)) {
        workingPayload.content = (workingPayload.content as string[]).join('\n\n');
        continue;
      }
      if (Array.isArray(workingPayload.tags)) {
        workingPayload.tags = (workingPayload.tags as string[]).join(', ');
        continue;
      }
      if (Array.isArray(workingPayload.swipe_points)) {
        workingPayload.swipe_points = JSON.stringify(workingPayload.swipe_points);
        continue;
      }
    }

    throw new Error(
      formatSupabaseError(
        error,
        mode === 'insert'
          ? 'Gagal menyimpan artikel ke Supabase'
          : 'Gagal memperbarui artikel di Supabase'
      )
    );
  }

  throw new Error('Gagal menyesuaikan skema kolom tabel articles di Supabase.');
}

let resolvedSponsorAdType: string | null = null;
let resolvedAdsenseAdType: string | null = null;

function mapAdsSlotRowsToSettings(
  rows: SupabaseRow[],
  fallback: AdSettings
): AdSettings {
  const next: AdSettings = {
    ...fallback,
    sponsorBanners: [],
  };

  let parsedSponsorList: SponsorBanner[] | null = null;
  const legacySponsors: SponsorBanner[] = [];

  for (const row of rows) {
    const slotName = String(row.slot_name ?? row.slot_key ?? row.id ?? '');
    const rawAdType = String(row.ad_type ?? '').trim().toLowerCase();
    const bannerImageUrl =
      typeof row.banner_image_url === 'string' ? row.banner_image_url : '';
    const adType =
      rawAdType === 'sponsor' ||
      rawAdType === 'banner' ||
      rawAdType === 'custom' ||
      rawAdType === 'direct' ||
      rawAdType === 'image' ||
      rawAdType === 'manual' ||
      rawAdType === 'sponsor_banner' ||
      (Boolean(bannerImageUrl) && rawAdType !== 'adsense')
        ? 'sponsor'
        : 'adsense';
    const isActive =
      typeof row.is_active === 'boolean' ? row.is_active : false;
    const adsenseCode =
      typeof row.adsense_code === 'string' ? row.adsense_code : '';
    const targetUrl =
      typeof row.target_url === 'string' && row.target_url.trim()
        ? sanitizeHttpUrl(row.target_url)
        : '';

    if (slotName === AD_SLOT_NAMES.SPONSOR_LIST) {
      if (adsenseCode.trim()) {
        try {
          const parsed = JSON.parse(adsenseCode);
          if (Array.isArray(parsed)) {
            parsedSponsorList = parsed
              .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
              .map((item, idx) => {
                const pos =
                  item.position === 'sidebar' || item.position === 'swipe'
                    ? item.position
                    : 'header';
                const ytUrl = typeof item.youtubeUrl === 'string' ? item.youtubeUrl.trim() : '';
                const imgUrl = typeof item.imageUrl === 'string' ? item.imageUrl.trim() : '';
                const mediaType: 'image' | 'youtube' =
                  item.mediaType === 'youtube' || Boolean(parseYouTubeInfo(ytUrl))
                    ? 'youtube'
                    : 'image';
                return {
                  id: typeof item.id === 'string' && item.id ? item.id : `sp-${idx}-${Date.now()}`,
                  title: typeof item.title === 'string' ? item.title : '',
                  clientName: typeof item.clientName === 'string' ? item.clientName : '',
                  mediaType,
                  imageUrl: imgUrl,
                  youtubeUrl: ytUrl,
                  targetUrl: typeof item.targetUrl === 'string' ? sanitizeHttpUrl(item.targetUrl) : '',
                  position: pos,
                  startDate: typeof item.startDate === 'string' ? item.startDate : '',
                  endDate: typeof item.endDate === 'string' ? item.endDate : '',
                  active: typeof item.active === 'boolean' ? item.active : true,
                };
              });
          }
        } catch {
          // Ignore malformed JSON and fall back to legacy rows
        }
      }
    } else if (slotName === AD_SLOT_NAMES.HEADER) {
      next.headerSlotActive = isActive;
      next.headerScript = adsenseCode;
      if (adType === 'sponsor' && (bannerImageUrl || targetUrl)) {
        legacySponsors.push({
          id: `sp-header-${String(row.id ?? '1')}`,
          title: String(row.title ?? ''),
          clientName: String(row.client_name ?? ''),
          mediaType: 'image',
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
        legacySponsors.push({
          id: `sp-sidebar-${String(row.id ?? '2')}`,
          title: String(row.title ?? ''),
          clientName: String(row.client_name ?? ''),
          mediaType: 'image',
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
        legacySponsors.push({
          id: `sp-swipe-${String(row.id ?? '3')}`,
          title: String(row.title ?? ''),
          clientName: String(row.client_name ?? ''),
          mediaType: 'image',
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
    parsedSponsorList !== null
      ? parsedSponsorList
      : legacySponsors.length > 0
      ? legacySponsors
      : fallback.sponsorBanners;

  return next;
}

function mapSettingsToAdsSlotRows(settings: AdSettings): Record<string, unknown>[] {
  const headerSponsor = settings.sponsorBanners.find(
    (b) => b.position === 'header' && isSponsorActiveNow(b)
  );
  const sidebarSponsor = settings.sponsorBanners.find(
    (b) => b.position === 'sidebar' && isSponsorActiveNow(b)
  );
  const swipeSponsor = settings.sponsorBanners.find(
    (b) => b.position === 'swipe' && isSponsorActiveNow(b)
  );

  const sponsorType = resolvedSponsorAdType || 'sponsor';
  const adsenseType = resolvedAdsenseAdType || 'adsense';

  return [
    {
      slot_name: AD_SLOT_NAMES.SPONSOR_LIST,
      ad_type: sponsorType,
      adsense_code: JSON.stringify(settings.sponsorBanners),
      banner_image_url: '',
      target_url: '',
      swipe_interval: null,
      is_active: settings.sponsorBanners.some((b) => isSponsorActiveNow(b)),
    },
    {
      slot_name: AD_SLOT_NAMES.HEADER,
      ad_type: headerSponsor ? sponsorType : adsenseType,
      adsense_code: settings.headerScript,
      banner_image_url: headerSponsor?.imageUrl || '',
      target_url: headerSponsor ? sanitizeHttpUrl(headerSponsor.targetUrl) : '',
      swipe_interval: null,
      is_active: settings.headerSlotActive,
    },
    {
      slot_name: AD_SLOT_NAMES.SIDEBAR,
      ad_type: sidebarSponsor ? sponsorType : adsenseType,
      adsense_code: settings.sidebarScript,
      banner_image_url: sidebarSponsor?.imageUrl || '',
      target_url: sidebarSponsor ? sanitizeHttpUrl(sidebarSponsor.targetUrl) : '',
      swipe_interval: null,
      is_active: settings.sidebarSlotActive,
    },
    {
      slot_name: AD_SLOT_NAMES.IN_ARTICLE,
      ad_type: adsenseType,
      adsense_code: settings.inArticleScript,
      banner_image_url: '',
      target_url: '',
      swipe_interval: null,
      is_active: settings.inArticleSlotActive,
    },
    {
      slot_name: AD_SLOT_NAMES.SWIPE,
      ad_type: swipeSponsor ? sponsorType : adsenseType,
      adsense_code: '',
      banner_image_url: swipeSponsor?.imageUrl || '',
      target_url: swipeSponsor ? sanitizeHttpUrl(swipeSponsor.targetUrl) : '',
      swipe_interval: settings.swipeAdFrequency,
      is_active: Boolean(swipeSponsor || settings.autoAdsEnabled),
    },
  ];
}

async function buildAdsTypeCandidates(
  intendedType: 'sponsor' | 'adsense',
  currentValue: unknown
): Promise<Array<string | undefined>> {
  const client = getSupabaseClient();
  const dbAdTypes: string[] = [];

  if (client) {
    try {
      const { data } = await client.from('ads_slots').select('ad_type');
      if (Array.isArray(data)) {
        for (const item of data) {
          const val = typeof item?.ad_type === 'string' ? item.ad_type.trim() : '';
          if (val && !dbAdTypes.includes(val)) {
            dbAdTypes.push(val);
          }
        }
      }
    } catch {
      // Abaikan jika gagal membaca sample ad_type
    }
  }

  const rawList: Array<string | undefined> =
    intendedType === 'sponsor'
      ? [
          ...dbAdTypes.filter((t) => t.toLowerCase() !== 'adsense'),
          'banner',
          'custom',
          'direct',
          'image',
          'manual',
          'sponsor_banner',
          'native',
          'html',
          'Banner',
          'Sponsor',
          'BANNER',
          'SPONSOR',
          ...dbAdTypes.filter((t) => t.toLowerCase() === 'adsense'),
          'adsense',
          'AdSense',
          'ADSENSE',
          undefined,
        ]
      : [
          ...dbAdTypes.filter((t) => t.toLowerCase() === 'adsense'),
          ...dbAdTypes,
          'google_adsense',
          'script',
          'html',
          'banner',
          'AdSense',
          'ADSENSE',
          'Banner',
          'BANNER',
          undefined,
        ];

  const currentStr = typeof currentValue === 'string' ? currentValue : undefined;
  const deduped: Array<string | undefined> = [];
  for (const candidate of rawList) {
    if (candidate !== undefined && candidate === currentStr) continue;
    if (!deduped.includes(candidate)) {
      deduped.push(candidate);
    }
  }
  return deduped;
}

async function mutateAdsSlotRowWithFallback(
  row: Record<string, unknown>,
  intendedType: 'sponsor' | 'adsense'
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const workingRow: Record<string, unknown> = { ...row };
  if (intendedType === 'sponsor' && resolvedSponsorAdType) {
    workingRow.ad_type = resolvedSponsorAdType;
  } else if (intendedType === 'adsense' && resolvedAdsenseAdType) {
    workingRow.ad_type = resolvedAdsenseAdType;
  }

  const slotName = String(workingRow.slot_name || '');
  const selectRes: {
    data: unknown;
    error: { message?: string; code?: string; details?: string } | null;
  } = await client
    .from('ads_slots')
    .select('slot_name')
    .eq('slot_name', slotName)
    .maybeSingle();

  if (selectRes.error) {
    throw new Error(formatSupabaseError(selectRes.error, 'Gagal membaca ads_slots Supabase'));
  }

  const existingRowPresent = Boolean(selectRes.data);
  let adTypeCandidates: Array<string | undefined> | null = null;

  for (let attempt = 0; attempt < 30; attempt++) {
    const mutateRes: {
      error: { message?: string; code?: string; details?: string } | null;
    } = existingRowPresent
      ? await client.from('ads_slots').update(workingRow).eq('slot_name', slotName)
      : await client.from('ads_slots').insert(workingRow);

    const { error } = mutateRes;

    if (!error) {
      if (typeof workingRow.ad_type === 'string' && workingRow.ad_type) {
        if (intendedType === 'sponsor') {
          resolvedSponsorAdType = workingRow.ad_type;
        } else {
          resolvedAdsenseAdType = workingRow.ad_type;
        }
      }
      return;
    }

    const errMsg: string = error.message || '';

    const missingCol = extractMissingColumnName(errMsg);
    if (missingCol && missingCol in workingRow && missingCol !== 'slot_name') {
      delete workingRow[missingCol];
      continue;
    }

    if (
      error.code === '23514' ||
      /ads_slots_ad_type_check|violates check constraint/i.test(errMsg)
    ) {
      if (/ad_type/i.test(errMsg)) {
        if (adTypeCandidates === null) {
          adTypeCandidates = await buildAdsTypeCandidates(intendedType, workingRow.ad_type);
        }
        if (adTypeCandidates.length > 0) {
          const nextAdType = adTypeCandidates.shift();
          if (nextAdType === undefined) {
            delete workingRow.ad_type;
          } else {
            workingRow.ad_type = nextAdType;
          }
          continue;
        }
      }
    }

    const notNullMatch: RegExpMatchArray | null = errMsg.match(
      /null value in column "([^"]+)"/i
    );
    if ((error.code === '23502' || notNullMatch) && notNullMatch?.[1]) {
      const col = notNullMatch[1];
      if (col === 'ad_type') {
        if (adTypeCandidates === null) {
          adTypeCandidates = await buildAdsTypeCandidates(intendedType, workingRow.ad_type);
        }
        const nextValid: string | undefined = adTypeCandidates.find(
          (c): c is string => typeof c === 'string'
        );
        if (nextValid) {
          adTypeCandidates = adTypeCandidates.filter((c) => c !== nextValid);
          workingRow.ad_type = nextValid;
          continue;
        }
      } else if (workingRow[col] === undefined || workingRow[col] === null) {
        if (col === 'is_active') {
          workingRow[col] = false;
        } else if (col === 'updated_at' || col === 'created_at') {
          workingRow[col] = new Date().toISOString();
        } else if (col === 'swipe_interval') {
          workingRow[col] = 3;
        } else {
          workingRow[col] = '';
        }
        continue;
      }
    }

    if (error.code === '42501' || /row-level security/i.test(errMsg)) {
      const { data: sessionData } = await client.auth.getSession();
      if (!sessionData.session) {
        throw new Error(
          'Sesi masuk redaksi telah berakhir. Silakan keluar lalu masuk kembali melalui Form Masuk Redaksi sebelum menyimpan banner iklan.'
        );
      }
    }

    throw new Error(formatSupabaseError(error, 'Gagal menyimpan ads_slots'));
  }

  throw new Error('Gagal menyesuaikan skema atau constraint tabel ads_slots di Supabase.');
}

async function syncAdsSlotsToSupabase(settings: AdSettings): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const rows = mapSettingsToAdsSlotRows(settings);
  const { error } = await client
    .from('ads_slots')
    .upsert(rows, { onConflict: 'slot_name' });

  if (!error) return;

  for (const row of rows) {
    const intendedType: 'sponsor' | 'adsense' =
      row.ad_type === (resolvedSponsorAdType || 'sponsor') ||
      row.slot_name === AD_SLOT_NAMES.SPONSOR_LIST ||
      Boolean(row.banner_image_url)
        ? 'sponsor'
        : 'adsense';
    await mutateAdsSlotRowWithFallback(row, intendedType);
  }
}

async function buildAuthUserFromSupabase(
  supaUser: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
  },
  fallback?: { fullName?: string; role?: UserRole; title?: string }
): Promise<AuthUser> {
  const client = getSupabaseClient();
  const meta = supaUser.user_metadata || {};

  let role = normalizeRole(meta.role ?? fallback?.role);
  const rawName = String(meta.full_name || fallback?.fullName || supaUser.email || 'Harian Dialog').trim();
  let name = rawName.toLowerCase() === 'dialog' ? 'Harian Dialog' : rawName;
  let title = String(meta.title || fallback?.title || ROLE_DEFAULT_TITLES[role]);

  if (client) {
    try {
      const { data: profile } = await client
        .from('profiles')
        .select('full_name, role, title')
        .eq('id', supaUser.id)
        .maybeSingle();

      if (profile) {
        role = normalizeRole(profile.role ?? role);
        const profName = String(profile.full_name || name).trim();
        name = profName.toLowerCase() === 'dialog' ? 'Harian Dialog' : profName;
        title = String(profile.title || title);
      }
    } catch {
      // Gunakan metadata auth bila tabel profiles belum tersedia
    }
  }

  return {
    id: supaUser.id,
    name,
    email: supaUser.email || '',
    role,
    title,
  };
}

/**
 * Lapisan Layanan Data Nyata CMS Harian Dialog
 * Menggunakan Supabase Auth + Database (`profiles`, `articles`, `ads_slots`) + Storage (`news-media`),
 * serta sinkronisasi `localStorage` tanpa data dummy.
 */
export const cmsService = {
  // =========================================================================
  // 0. AUTENTIKASI & SESI PENGGUNA RUANG REDAKSI (SUPABASE AUTH + LOCAL)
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

  async restoreSupabaseSessionAsync(): Promise<AuthUser | null> {
    await initSupabaseRuntime();
    const client = getSupabaseClient();
    if (!client) {
      return this.getSavedSession();
    }

    try {
      const { data, error } = await client.auth.getSession();
      if (error || !data.session?.user) {
        return this.getSavedSession();
      }
      const user = await buildAuthUserFromSupabase(data.session.user);
      this.saveSession(user);
      return user;
    } catch {
      return this.getSavedSession();
    }
  },

  async registerEditorialAccount(input: {
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
    title: string;
  }): Promise<{
    user: AuthUser | null;
    syncedToSupabase: boolean;
    requiresEmailConfirmation: boolean;
    message?: string;
  }> {
    await initSupabaseRuntime();
    const client = getSupabaseClient();

    if (!client) {
      throw new Error(
        'Pendaftaran ke Supabase gagal karena VITE_SUPABASE_ANON_KEY belum terpasang di Secrets/Environment. Tambahkan key Supabase terlebih dahulu atau gunakan Mode Lokal Browser.'
      );
    }

    const { data, error } = await client.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: {
          full_name: input.fullName,
          role: input.role,
          title: input.title,
        },
      },
    });

    if (error) {
      const msg = error.message || '';
      if (/already registered|User already exists/i.test(msg)) {
        throw new Error(
          'Email ini sudah terdaftar di Supabase. Silakan pindah ke tab "Masuk Redaksi" untuk login.'
        );
      }
      if (/rate limit/i.test(msg)) {
        throw new Error(
          'Batas pendaftaran email Supabase tercapai sementara. Coba lagi beberapa saat atau gunakan akun yang sudah terdaftar.'
        );
      }
      throw new Error(`Gagal mendaftar ke Supabase Auth: ${msg}`);
    }

    if (!data.user) {
      throw new Error('Supabase Auth tidak mengembalikan data pengguna.');
    }

    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error(
        'Email ini sudah terdaftar di Supabase Auth. Silakan pindah ke tab "Masuk Redaksi" untuk login.'
      );
    }

    // Simpan ke tabel public.profiles jika sesi aktif tersedia
    if (data.session) {
      try {
        const { error: profileErr } = await client.from('profiles').upsert({
          id: data.user.id,
          email: input.email,
          full_name: input.fullName,
          role: input.role,
          title: input.title,
          updated_at: new Date().toISOString(),
        });
        if (
          profileErr &&
          profileErr.code !== 'PGRST205' &&
          profileErr.code !== '42P01' &&
          !/Could not find the table/i.test(profileErr.message || '')
        ) {
          throw new Error(
            formatSupabaseError(profileErr, 'Akun auth terbuat, tetapi gagal menyimpan tabel profiles')
          );
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('profiles')) {
          throw err;
        }
      }

      const authUser = await buildAuthUserFromSupabase(data.user, {
        fullName: input.fullName,
        role: input.role,
        title: input.title,
      });
      this.saveSession(authUser);
      return {
        user: authUser,
        syncedToSupabase: true,
        requiresEmailConfirmation: false,
      };
    }

    return {
      user: null,
      syncedToSupabase: true,
      requiresEmailConfirmation: true,
      message:
        'Akun redaksi berhasil didaftarkan! Cek inbox email Anda untuk konfirmasi sebelum masuk.',
    };
  },

  async signInEditorialAccount(input: {
    email: string;
    password: string;
  }): Promise<{ user: AuthUser; syncedToSupabase: boolean }> {
    await initSupabaseRuntime();
    const client = getSupabaseClient();

    if (!client) {
      throw new Error('Koneksi layanan autentikasi belum aktif.');
    }

    const { data, error } = await client.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });

    if (error) {
      const msg = error.message || '';
      if (/Invalid login credentials/i.test(msg)) {
        throw new Error('Email atau kata sandi tidak cocok.');
      }
      if (/Email not confirmed/i.test(msg)) {
        throw new Error(
          'Email belum dikonfirmasi. Silakan klik tautan verifikasi di inbox email Anda terlebih dahulu.'
        );
      }
      throw new Error(`Gagal masuk ke akun redaksi: ${msg}`);
    }

    if (!data.user) {
      throw new Error('Data pengguna tidak ditemukan dari Supabase Auth.');
    }

    const authUser = await buildAuthUserFromSupabase(data.user);
    this.saveSession(authUser);
    return { user: authUser, syncedToSupabase: true };
  },

  async signOutEditorialAsync(): Promise<void> {
    this.clearSession();
    const client = getSupabaseClient();
    if (client) {
      try {
        await client.auth.signOut();
      } catch {
        // ignore signOut network error
      }
    }
  },

  async checkSupabaseHealthAsync(): Promise<SupabaseDiagnostics> {
    await initSupabaseRuntime();
    const client = getSupabaseClient();
    const supabaseUrl = getSupabaseUrl();

    if (!client) {
      return {
        configured: false,
        supabaseUrl,
        authenticatedUserEmail: null,
        authenticatedUserId: null,
        tables: {
          articles: {
            ok: false,
            detail: 'VITE_SUPABASE_ANON_KEY / SUPABASE_ANON_KEY belum terpasang.',
          },
          ads_slots: { ok: false, detail: 'Menunggu ANON KEY.' },
          profiles: { ok: false, detail: 'Menunggu ANON KEY.' },
          storage_news_media: { ok: false, detail: 'Menunggu ANON KEY.' },
        },
      };
    }

    const { data: sessionData } = await client.auth.getSession();
    const authUser = sessionData.session?.user;

    const [articlesRes, adsRes, profilesRes, storageRes] = await Promise.all([
      client.from('articles').select('id', { count: 'exact', head: true }),
      client.from('ads_slots').select('slot_name', { count: 'exact', head: true }),
      client.from('profiles').select('id', { count: 'exact', head: true }),
      client.storage.from('news-media').list('articles', { limit: 1 }),
    ]);

    return {
      configured: true,
      supabaseUrl,
      authenticatedUserEmail: authUser?.email || null,
      authenticatedUserId: authUser?.id || null,
      tables: {
        articles: articlesRes.error
          ? { ok: false, detail: articlesRes.error.message }
          : { ok: true, detail: `Siap (${articlesRes.count ?? 0} baris)` },
        ads_slots: adsRes.error
          ? { ok: false, detail: adsRes.error.message }
          : { ok: true, detail: `Siap (${adsRes.count ?? 0} slot)` },
        profiles: profilesRes.error
          ? { ok: false, detail: profilesRes.error.message }
          : { ok: true, detail: `Siap (${profilesRes.count ?? 0} profil)` },
        storage_news_media: storageRes.error
          ? { ok: false, detail: storageRes.error.message }
          : { ok: true, detail: 'Bucket news-media siap' },
      },
    };
  },

  // =========================================================================
  // 1. CRUD ARTIKEL & BERITA (Supabase + localStorage Persisten)
  // =========================================================================

  getAllArticles(): Article[] {
    const items = safeReadStorage<Article[]>(STORAGE_KEYS.ARTICLES, []);
    return Array.isArray(items)
      ? sortArticlesByNewest(items.map((item) => sanitizeCachedArticleText(item)))
      : [];
  },

  getPublishedArticles(): Article[] {
    return sortArticlesByNewest(
      this.getAllArticles().filter((a) => a.status === 'published')
    );
  },

  getArticleById(id: string): Article | undefined {
    return this.getAllArticles().find((a) => a.id === id);
  },

  async fetchArticleStats(forceRefresh: boolean = false): Promise<ArticleStats> {
    await initSupabaseRuntime();
    const localItems = this.getAllArticles();
    const client = getSupabaseClient();
    if (!client) {
      return computeLocalStats(localItems);
    }

    if (!forceRefresh && statsCache && Date.now() - statsCache.ts < 60_000) {
      return statsCache.data;
    }
    if (!forceRefresh && statsInFlight) {
      return statsInFlight;
    }

    const loadStats = async (): Promise<ArticleStats> => {
      try {
        if (statsRpcAvailable) {
          const rpcRes = await client.rpc('get_article_stats');
          if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
            const d = rpcRes.data as Record<string, unknown>;
            const categoryCounts = {} as Record<NewsCategory, number>;
            for (const cat of NEWS_CATEGORIES) {
              categoryCounts[cat] = 0;
            }
            const resolved: ArticleStats = {
              total: Number(d.total ?? 0) || 0,
              published: Number(d.published ?? 0) || 0,
              pending: Number(d.pending ?? 0) || 0,
              draft: Number(d.draft ?? 0) || 0,
              rejected: Number(d.rejected ?? 0) || 0,
              swipeActive: Number(d.swipeActive ?? 0) || 0,
              categoryCounts,
            };
            statsCache = { ts: Date.now(), data: resolved };
            return resolved;
          }
          if (
            rpcRes.error &&
            (rpcRes.error.code === 'PGRST202' ||
              rpcRes.error.code === '42883' ||
              /function .*get_article_stats/i.test(rpcRes.error.message || ''))
          ) {
            statsRpcAvailable = false;
          }
        }

        // Gunakan count: 'estimated' untuk dataset besar dan hindari 8 scan ILIKE paralel
        const [totalRes, pubRes, pendRes, draftRes, rejRes] = await Promise.all([
          client.from('articles').select('id', { count: 'estimated', head: true }),
          client
            .from('articles')
            .select('id', { count: 'estimated', head: true })
            .eq('status', 'published'),
          client
            .from('articles')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'pending_review'),
          client
            .from('articles')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'draft'),
          client
            .from('articles')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'rejected'),
        ]);

        const categoryCounts = {} as Record<NewsCategory, number>;
        for (const cat of NEWS_CATEGORIES) {
          categoryCounts[cat] = 0;
        }
        const pubCount = pubRes.count ?? 0;

        const resolved: ArticleStats = {
          total: totalRes.count ?? pubCount,
          published: pubCount,
          pending: pendRes.count ?? 0,
          draft: draftRes.count ?? 0,
          rejected: rejRes.count ?? 0,
          swipeActive: pubCount,
          categoryCounts,
        };
        statsCache = { ts: Date.now(), data: resolved };
        return resolved;
      } catch {
        return computeLocalStats(localItems);
      } finally {
        statsInFlight = null;
      }
    };

    statsInFlight = loadStats();
    return statsInFlight;
  },

  async fetchArticles(): Promise<{
    articles: Article[];
    stats: ArticleStats;
    source: 'supabase' | 'localStorage';
    error?: string;
  }> {
    await initSupabaseRuntime();
    const localItems = this.getAllArticles();
    const client = getSupabaseClient();
    if (!client) {
      return {
        articles: localItems,
        stats: computeLocalStats(localItems),
        source: 'localStorage',
      };
    }

    try {
      // Query langsung ke public.articles dengan kolom ringan eksplisit (TANPA content, TANPA SELECT *, TANPA articles_with_views)
      const queryLatestIndexed = async (limit: number, minimalOnly: boolean) => {
        const cols = (minimalOnly ? ARTICLE_LIST_MINIMAL_COLUMNS : ARTICLE_LIST_COLUMNS) as '*';
        let res = await client
          .from(ARTICLES_TABLE)
          .select(cols)
          .eq('status', 'published')
          .not('published_at', 'is', null)
          .order('published_at', { ascending: false })
          .limit(limit);

        if (
          res.error &&
          (res.error.code === '42703' ||
            /column .* does not exist/i.test(res.error.message || ''))
        ) {
          res = await client
            .from(ARTICLES_TABLE)
            .select(ARTICLE_LIST_MINIMAL_COLUMNS as '*')
            .eq('status', 'published')
            .order('published_at', { ascending: false })
            .limit(limit);
        }
        return res;
      };

      let latestQuery = await queryLatestIndexed(36, false);

      // Fallback progresif bila database sibuk / timeout: kolom minimal + batch kecil
      if (latestQuery.error && isStatementTimeoutError(latestQuery.error)) {
        latestQuery = await queryLatestIndexed(20, true);
      }

      if (!latestQuery.error && (!latestQuery.data || latestQuery.data.length === 0)) {
        latestQuery = await client
          .from(ARTICLES_TABLE)
          .select(ARTICLE_LIST_MINIMAL_COLUMNS as '*')
          .order('created_at', { ascending: false })
          .limit(20);
      }

      if (latestQuery.error) {
        return {
          articles: localItems,
          stats: computeLocalStats(localItems),
          source: 'localStorage',
          error: formatSupabaseError(latestQuery.error, 'Gagal memuat tabel articles'),
        };
      }

      const [statsSettled, popularSettled] = await Promise.allSettled([
        this.fetchArticleStats(),
        this.fetchPopularArticles(5),
      ]);

      const stats =
        statsSettled.status === 'fulfilled'
          ? statsSettled.value
          : computeLocalStats(localItems);
      const popularList =
        popularSettled.status === 'fulfilled' ? popularSettled.value : [];

      const mergedById = new Map<string, Article>();
      for (const row of (latestQuery.data ?? []) as unknown as SupabaseRow[]) {
        const mapped = mapRowToArticle(row);
        mergedById.set(mapped.id, mapped);
      }
      for (const pop of popularList) {
        if (!mergedById.has(pop.id)) {
          mergedById.set(pop.id, pop);
        }
      }

      const mapped = sortArticlesByNewest(Array.from(mergedById.values()));
      safeCacheArticles(mapped);
      return { articles: mapped, stats, source: 'supabase' };
    } catch (err) {
      return {
        articles: localItems,
        stats: computeLocalStats(localItems),
        source: 'localStorage',
        error: err instanceof Error ? err.message : 'Koneksi Supabase bermasalah.',
      };
    }
  },

  async queryPublishedArticles(params: {
    category?: NewsCategory | 'SEMUA';
    tag?: string | null;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{
    articles: Article[];
    totalCount: number;
    source: 'supabase' | 'localStorage';
    error?: string;
  }> {
    await initSupabaseRuntime();
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, Math.min(100, params.pageSize ?? 24));
    const category = params.category ?? 'SEMUA';
    const tag = params.tag?.trim() || null;
    const rawSearch = params.search?.trim() || '';

    const localPublished = this.getPublishedArticles().filter((art) => {
      const matchCat = category === 'SEMUA' || art.category === category;
      const matchTag =
        !tag || art.tags.some((t) => t.toLowerCase() === tag.toLowerCase());
      const q = rawSearch.toLowerCase();
      const matchSearch =
        !q ||
        art.title.toLowerCase().includes(q) ||
        art.excerpt.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q) ||
        art.author.toLowerCase().includes(q);
      return matchCat && matchTag && matchSearch;
    });

    const client = getSupabaseClient();
    if (!client) {
      const from = (page - 1) * pageSize;
      return {
        articles: localPublished.slice(from, from + pageSize),
        totalCount: localPublished.length,
        source: 'localStorage',
      };
    }

    try {
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;

      const buildQuery = (opts: {
        withOrder: boolean;
        minimalOnly: boolean;
        withCount: boolean;
      }) => {
        const cols = (opts.minimalOnly
          ? ARTICLE_LIST_MINIMAL_COLUMNS
          : ARTICLE_LIST_COLUMNS) as '*';
        let q = client
          .from(ARTICLES_TABLE)
          .select(cols, opts.withCount ? { count: 'estimated' } : undefined)
          .eq('status', 'published');

        if (category !== 'SEMUA') {
          q = q.or(CATEGORY_OR_FILTERS[category]);
        }

        if (tag) {
          q = q.contains('tags', [tag]);
        }

        const safeSearch = sanitizePostgrestQuery(rawSearch);
        if (safeSearch) {
          q = q.or(
            `title.ilike.%${safeSearch}%,author.ilike.%${safeSearch}%,category.ilike.%${safeSearch}%`
          );
        }

        if (opts.withOrder) {
          q = q
            .not('published_at', 'is', null)
            .order('published_at', { ascending: false });
        }

        const limitTo = opts.minimalOnly ? Math.min(to, from + 15) : to;
        return q.range(from, limitTo);
      };

      let { data, count, error } = await buildQuery({
        withOrder: true,
        minimalOnly: false,
        withCount: true,
      });

      if (error && isStatementTimeoutError(error)) {
        const timeoutRetry = await buildQuery({
          withOrder: false,
          minimalOnly: true,
          withCount: false,
        });
        data = timeoutRetry.data;
        count = timeoutRetry.count;
        error = timeoutRetry.error;
      }

      if (
        error &&
        (error.code === '42703' ||
          /column .* does not exist/i.test(error.message || ''))
      ) {
        const retry = await buildQuery({
          withOrder: false,
          minimalOnly: true,
          withCount: false,
        });
        data = retry.data;
        count = retry.count;
        error = retry.error;
      }

      if (error) {
        return {
          articles: localPublished.slice(from, to + 1),
          totalCount: localPublished.length,
          source: 'localStorage',
          error: formatSupabaseError(error, 'Gagal memuat berita kategori'),
        };
      }

      const mapped = sortArticlesByNewest(
        ((data ?? []) as unknown as SupabaseRow[]).map((row) => mapRowToArticle(row))
      );
      return {
        articles: mapped,
        totalCount: count ?? mapped.length,
        source: 'supabase',
      };
    } catch (err) {
      const from = (page - 1) * pageSize;
      return {
        articles: localPublished.slice(from, from + pageSize),
        totalCount: localPublished.length,
        source: 'localStorage',
        error: err instanceof Error ? err.message : 'Gagal memuat kategori berita.',
      };
    }
  },

  async queryAdminArticlesPage(params: {
    status?: 'all' | ArticleStatus;
    category?: 'ALL' | NewsCategory;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{
    articles: Article[];
    totalCount: number;
    source: 'supabase' | 'localStorage';
    error?: string;
  }> {
    await initSupabaseRuntime();
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, Math.min(100, params.pageSize ?? 50));
    const status = params.status ?? 'all';
    const category = params.category ?? 'ALL';
    const rawSearch = params.search?.trim() || '';

    const localFiltered = this.getAllArticles().filter((art) => {
      const matchStatus = status === 'all' || art.status === status;
      const matchCat = category === 'ALL' || art.category === category;
      const q = rawSearch.toLowerCase();
      const matchSearch =
        !q ||
        art.title.toLowerCase().includes(q) ||
        art.author.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q);
      return matchStatus && matchCat && matchSearch;
    });

    const client = getSupabaseClient();
    if (!client) {
      const from = (page - 1) * pageSize;
      return {
        articles: localFiltered.slice(from, from + pageSize),
        totalCount: localFiltered.length,
        source: 'localStorage',
      };
    }

    try {
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;

      const buildQuery = (opts: {
        withOrder: boolean;
        minimalOnly: boolean;
        withCount: boolean;
      }) => {
        const cols = (opts.minimalOnly
          ? ARTICLE_LIST_MINIMAL_COLUMNS
          : ARTICLE_LIST_COLUMNS) as '*';
        let q = client
          .from(ARTICLES_TABLE)
          .select(cols, opts.withCount ? { count: 'estimated' } : undefined);
        if (status !== 'all') {
          q = q.eq('status', status);
        }
        if (category !== 'ALL') {
          q = q.or(CATEGORY_OR_FILTERS[category]);
        }
        const safeSearch = sanitizePostgrestQuery(rawSearch);
        if (safeSearch) {
          q = q.or(
            `title.ilike.%${safeSearch}%,author.ilike.%${safeSearch}%,category.ilike.%${safeSearch}%`
          );
        }
        if (opts.withOrder) {
          q = q.order('published_at', { ascending: false });
        }
        const limitTo = opts.minimalOnly ? Math.min(to, from + 24) : to;
        return q.range(from, limitTo);
      };

      let { data, count, error } = await buildQuery({
        withOrder: true,
        minimalOnly: false,
        withCount: true,
      });

      if (error && isStatementTimeoutError(error)) {
        const timeoutRetry = await buildQuery({
          withOrder: false,
          minimalOnly: true,
          withCount: false,
        });
        data = timeoutRetry.data;
        count = timeoutRetry.count;
        error = timeoutRetry.error;
      }

      if (
        error &&
        (error.code === '42703' ||
          /column .* does not exist/i.test(error.message || ''))
      ) {
        const retry = await buildQuery({
          withOrder: false,
          minimalOnly: true,
          withCount: false,
        });
        data = retry.data;
        count = retry.count;
        error = retry.error;
      }

      if (error) {
        return {
          articles: localFiltered.slice(from, to + 1),
          totalCount: localFiltered.length,
          source: 'localStorage',
          error: formatSupabaseError(error, 'Gagal memuat daftar artikel admin'),
        };
      }

      const mapped = ((data ?? []) as unknown as SupabaseRow[]).map((row) =>
        mapRowToArticle(row)
      );
      return {
        articles: mapped,
        totalCount: count ?? mapped.length,
        source: 'supabase',
      };
    } catch (err) {
      const from = (page - 1) * pageSize;
      return {
        articles: localFiltered.slice(from, from + pageSize),
        totalCount: localFiltered.length,
        source: 'localStorage',
        error: err instanceof Error ? err.message : 'Koneksi Supabase bermasalah.',
      };
    }
  },

  async fetchPublishedArticles(): Promise<Article[]> {
    const res = await this.queryPublishedArticles({
      category: 'SEMUA',
      page: 1,
      pageSize: 60,
    });
    return res.articles;
  },

  async fetchPopularArticles(limit: number = 5): Promise<Article[]> {
    await initSupabaseRuntime();
    const localSorted = [...this.getPublishedArticles()]
      .sort((a, b) => {
        const totalB = b.totalViews ?? (b.legacyViews ?? 0) + (b.views ?? 0);
        const totalA = a.totalViews ?? (a.legacyViews ?? 0) + (a.views ?? 0);
        return totalB - totalA;
      })
      .slice(0, limit);

    const client = getSupabaseClient();
    if (!client) return localSorted;

    if (
      popularCache &&
      Date.now() - popularCache.ts < 60_000 &&
      popularCache.limit >= limit
    ) {
      return popularCache.items.slice(0, limit);
    }

    if (popularInFlight) {
      const shared = await popularInFlight;
      return shared.slice(0, limit);
    }

    const loadPopular = async (): Promise<Article[]> => {
      try {
        const fetchLimit = Math.max(limit, 5);

        // 1. Utamakan RPC ringan `get_popular_articles` (menggunakan expression index, TANPA kolom content & TANPA SELECT *)
        if (popularRpcAvailable) {
          const { data: rpcData, error: rpcError } = await client.rpc(
            'get_popular_articles',
            { limit_count: fetchLimit }
          );
          if (!rpcError && Array.isArray(rpcData)) {
            const ranked = (rpcData as unknown as SupabaseRow[]).map((row) =>
              mapRowToArticle(row)
            );
            popularCache = { ts: Date.now(), limit: fetchLimit, items: ranked };
            return ranked.slice(0, limit);
          }
          if (rpcError && isMissingRpcError(rpcError)) {
            popularRpcAvailable = false;
          }
        }

        // 2. Fallback langsung ke tabel public.articles (BUKAN view articles_with_views, TANPA SELECT *, TANPA content)
        const fallbackQuery = await client
          .from(ARTICLES_TABLE)
          .select(ARTICLE_LIST_COLUMNS as '*')
          .eq('status', 'published')
          .order('views', { ascending: false })
          .limit(Math.max(fetchLimit, 15));

        let rows: SupabaseRow[] | null =
          !fallbackQuery.error && Array.isArray(fallbackQuery.data)
            ? (fallbackQuery.data as unknown as SupabaseRow[])
            : null;

        if (!rows) {
          const minimalFallback = await client
            .from(ARTICLES_TABLE)
            .select(ARTICLE_LIST_MINIMAL_COLUMNS as '*')
            .eq('status', 'published')
            .not('published_at', 'is', null)
            .order('published_at', { ascending: false })
            .limit(40);
          if (!minimalFallback.error && Array.isArray(minimalFallback.data)) {
            rows = minimalFallback.data as unknown as SupabaseRow[];
          }
        }

        if (!rows) {
          return localSorted;
        }

        const ranked = rows
          .map((row) => mapRowToArticle(row))
          .sort((a, b) => {
            const totalB = b.totalViews ?? (b.legacyViews ?? 0) + (b.views ?? 0);
            const totalA = a.totalViews ?? (a.legacyViews ?? 0) + (a.views ?? 0);
            return totalB - totalA;
          });
        popularCache = { ts: Date.now(), limit: fetchLimit, items: ranked };
        return ranked.slice(0, limit);
      } catch {
        return localSorted;
      } finally {
        popularInFlight = null;
      }
    };

    popularInFlight = loadPopular();
    return popularInFlight;
  },

  async fetchArticleById(id: string): Promise<Article | null> {
    await initSupabaseRuntime();
    const localMatch = this.getAllArticles().find((a) => a.id === id) || null;
    const client = getSupabaseClient();
    if (!client) return localMatch;

    try {
      let { data, error } = await client
        .from(ARTICLES_TABLE)
        .select(ARTICLE_DETAIL_COLUMNS as '*')
        .eq('id', id)
        .maybeSingle();

      if (
        error &&
        (error.code === '42703' ||
          /column .* does not exist/i.test(error.message || ''))
      ) {
        const retry = await client
          .from(ARTICLES_TABLE)
          .select(`${ARTICLE_LIST_MINIMAL_COLUMNS},content` as '*')
          .eq('id', id)
          .maybeSingle();
        data = retry.data;
        error = retry.error;
      }

      if (error || !data) return localMatch;
      return mapRowToArticle(data as SupabaseRow);
    } catch {
      return localMatch;
    }
  },

  async fetchArticleBySlug(slug: string): Promise<Article | null> {
    await initSupabaseRuntime();
    const localMatch = this.getAllArticles().find((a) => a.slug === slug) || null;
    const client = getSupabaseClient();
    if (!client) return localMatch;

    try {
      let { data, error } = await client
        .from(ARTICLES_TABLE)
        .select(ARTICLE_DETAIL_COLUMNS as '*')
        .eq('slug', slug)
        .maybeSingle();

      if (
        error &&
        (error.code === '42703' ||
          /column .* does not exist/i.test(error.message || ''))
      ) {
        const retry = await client
          .from(ARTICLES_TABLE)
          .select(`${ARTICLE_LIST_MINIMAL_COLUMNS},content` as '*')
          .eq('slug', slug)
          .maybeSingle();
        data = retry.data;
        error = retry.error;
      }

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
    thumbnailFiles?: File | null | (File | null)[]
  ): Promise<{ articles: Article[]; syncedToSupabase: boolean }> {
    await initSupabaseRuntime();
    if (!payload.title.trim()) {
      throw new Error('Judul artikel wajib diisi.');
    }
    if (!payload.content || payload.content.length === 0) {
      throw new Error('Isi naskah artikel wajib diisi.');
    }

    const resolvedMedia = await resolveThumbnailMedia(
      payload.imageUrl,
      payload.imageUrls,
      thumbnailFiles
    );

    const enrichedPayload = {
      ...payload,
      imageUrl: resolvedMedia.imageUrl,
      imageUrls: resolvedMedia.imageUrls,
    };

    const current = this.getAllArticles();
    const maxOrder = current.reduce((max, item) => Math.max(max, item.swipeOrder || 0), 0);
    const baseSlug = slugifyTitle(enrichedPayload.title) || `berita-${Date.now()}`;
    const uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

    const client = getSupabaseClient();
    if (client) {
      const dbRow = mapArticleToSupabasePayload(
        {
          ...enrichedPayload,
          slug: uniqueSlug,
          views: 0,
          swipeOrder: maxOrder + 1,
        },
        { includeSlug: true }
      );

      const savedRow = await mutateArticleWithSchemaFallback('insert', dbRow);
      const inserted = mapRowToArticle(savedRow);
      const next = [inserted, ...current];
      safeCacheArticles(next);
      statsCache = null;
      popularCache = null;
      return { articles: next, syncedToSupabase: true };
    }

    const nowIso = new Date().toISOString();
    const resolvedPublishMs =
      enrichedPayload.publishedTimestamp && Number.isFinite(enrichedPayload.publishedTimestamp)
        ? enrichedPayload.publishedTimestamp
        : enrichedPayload.scheduledAt && !Number.isNaN(Date.parse(enrichedPayload.scheduledAt))
        ? Date.parse(enrichedPayload.scheduledAt)
        : Date.now();
    const resolvedPublishIso = new Date(resolvedPublishMs).toISOString();
    const newArticle: Article = {
      ...enrichedPayload,
      id: `art-${Date.now().toString(36)}`,
      slug: uniqueSlug,
      publishedAt: formatPublishedLabel(
        enrichedPayload.status === 'published' ? resolvedPublishIso : '',
        enrichedPayload.status
      ),
      publishedTimestamp: resolvedPublishMs,
      updatedAt: nowIso,
      views: 0,
      swipeOrder: maxOrder + 1,
    };
    const next = sortArticlesByNewest([newArticle, ...current]);
    safeWriteStorage(STORAGE_KEYS.ARTICLES, next);
    return { articles: next, syncedToSupabase: false };
  },

  async updateArticleAsync(
    id: string,
    patch: Partial<Article>,
    thumbnailFiles?: File | null | (File | null)[]
  ): Promise<{ articles: Article[]; syncedToSupabase: boolean; updatedArticle?: Article }> {
    await initSupabaseRuntime();
    let resolvedPatch = { ...patch };
    const hasFileUpdates = Array.isArray(thumbnailFiles)
      ? thumbnailFiles.some(Boolean)
      : Boolean(thumbnailFiles);

    if (
      hasFileUpdates ||
      patch.imageUrls !== undefined ||
      patch.imageUrl !== undefined
    ) {
      const resolvedMedia = await resolveThumbnailMedia(
        patch.imageUrl ?? null,
        patch.imageUrls,
        thumbnailFiles
      );
      resolvedPatch = {
        ...resolvedPatch,
        imageUrl: resolvedMedia.imageUrl,
        imageUrls: resolvedMedia.imageUrls,
      };
    }

    const current = this.getAllArticles();
    const target = current.find((a) => a.id === id);

    if (
      resolvedPatch.checklist !== undefined &&
      resolvedPatch.subtitle === undefined &&
      target?.subtitle
    ) {
      resolvedPatch.subtitle = target.subtitle;
    }

    const client = getSupabaseClient();
    if (client) {
      const dbPatch = mapArticleToSupabasePayload(resolvedPatch, {
        includeSlug: Boolean(resolvedPatch.title),
      });
      if (resolvedPatch.title) {
        dbPatch.slug = `${slugifyTitle(resolvedPatch.title)}-${id.slice(-4)}`;
      }

      const savedRow = await mutateArticleWithSchemaFallback('update', dbPatch, id);
      const mapped = savedRow.id
        ? mapRowToArticle(savedRow)
        : target
        ? {
            ...target,
            ...resolvedPatch,
            slug: resolvedPatch.title ? slugifyTitle(resolvedPatch.title) : target.slug,
            updatedAt: new Date().toISOString(),
          }
        : undefined;

      if (!mapped) {
        const refetched = await this.fetchArticleById(id);
        return {
          articles: refetched ? [refetched, ...current.filter((a) => a.id !== id)] : current,
          syncedToSupabase: true,
          updatedArticle: refetched ?? undefined,
        };
      }

      const exists = current.some((a) => a.id === id);
      const merged = exists
        ? current.map((a) => (a.id === id ? mapped : a))
        : [mapped, ...current];
      safeCacheArticles(merged);
      statsCache = null;
      popularCache = null;
      return { articles: merged, syncedToSupabase: true, updatedArticle: mapped };
    }

    if (!target) {
      throw new Error('Artikel yang ingin diperbarui tidak ditemukan.');
    }

    const updated = current.map((art) => {
      if (art.id !== id) return art;
      const nextStatus = resolvedPatch.status ?? art.status;
      const nextTs =
        resolvedPatch.publishedTimestamp && Number.isFinite(resolvedPatch.publishedTimestamp)
          ? resolvedPatch.publishedTimestamp
          : resolvedPatch.scheduledAt && !Number.isNaN(Date.parse(resolvedPatch.scheduledAt))
          ? Date.parse(resolvedPatch.scheduledAt)
          : art.publishedTimestamp;
      const nextPublishedAt =
        resolvedPatch.publishedTimestamp !== undefined ||
        resolvedPatch.scheduledAt !== undefined ||
        resolvedPatch.status !== undefined
          ? formatPublishedLabel(
              nextStatus === 'published' && nextTs
                ? new Date(nextTs).toISOString()
                : '',
              nextStatus
            )
          : resolvedPatch.publishedAt ?? art.publishedAt;

      return {
        ...art,
        ...resolvedPatch,
        publishedAt: nextPublishedAt,
        publishedTimestamp: nextTs,
        slug: resolvedPatch.title ? slugifyTitle(resolvedPatch.title) : art.slug,
        updatedAt: new Date().toISOString(),
      };
    });
    safeWriteStorage(STORAGE_KEYS.ARTICLES, updated);
    return {
      articles: updated,
      syncedToSupabase: false,
      updatedArticle: updated.find((a) => a.id === id),
    };
  },

  async updateArticleStatusAsync(
    id: string,
    status: ArticleStatus,
    extra?: { editorNote?: string; scheduledAt?: string; publishedAt?: string }
  ): Promise<{ articles: Article[]; syncedToSupabase: boolean }> {
    const current = this.getAllArticles();
    const existing = current.find((a) => a.id === id);
    const effectiveScheduledAt = extra?.scheduledAt ?? existing?.scheduledAt;
    const nowIso = new Date().toISOString();
    const effectiveTimestamp =
      status === 'published'
        ? resolveTimestampMs(effectiveScheduledAt, nowIso)
        : existing?.publishedTimestamp;
    const displayPublished =
      extra?.publishedAt && !effectiveScheduledAt
        ? extra.publishedAt
        : formatPublishedLabel(
            status === 'published' ? effectiveScheduledAt || nowIso : '',
            status
          );

    return this.updateArticleAsync(id, {
      status,
      publishedAt: displayPublished,
      ...(status === 'published' && effectiveTimestamp
        ? { publishedTimestamp: effectiveTimestamp }
        : {}),
      ...(extra?.editorNote !== undefined ? { editorNote: extra.editorNote } : {}),
      ...(effectiveScheduledAt !== undefined ? { scheduledAt: effectiveScheduledAt } : {}),
    });
  },

  async incrementArticleViewsAsync(
    id: string,
    slugOrKnownViews?: string | number
  ): Promise<{
    articles: Article[];
    views?: number;
    legacyViews?: number;
    totalViews?: number;
    skippedBot?: boolean;
  }> {
    await initSupabaseRuntime();
    const current = this.getAllArticles();
    const target = current.find((a) => a.id === id || a.slug === id);
    const slug =
      typeof slugOrKnownViews === 'string' && slugOrKnownViews.trim()
        ? slugOrKnownViews.trim()
        : target?.slug || '';
    const candidateKeys = Array.from(
      new Set([slug, id].map((v) => v.trim()).filter(Boolean))
    );

    let resolvedViews: number | undefined;
    let resolvedLegacyViews: number | undefined;
    let resolvedTotalViews: number | undefined;
    let skippedBot = false;

    // 1. Panggil endpoint server (/api/articles/view) yang melakukan filter bot & atomic RPC
    let serverHandled = false;
    try {
      const apiRes = await fetch('/api/articles/view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, slug }),
      });
      if (apiRes.ok) {
        const payload = (await apiRes.json().catch(() => null)) as {
          ok?: boolean;
          skipped?: boolean;
          reason?: string;
          updated?: boolean;
          views?: number;
          legacyViews?: number;
          totalViews?: number;
        } | null;

        if (payload?.skipped && payload?.reason === 'bot') {
          skippedBot = true;
          serverHandled = true;
        } else if (payload?.updated && typeof payload.totalViews === 'number') {
          serverHandled = true;
          resolvedViews = payload.views;
          resolvedLegacyViews = payload.legacyViews;
          resolvedTotalViews = payload.totalViews;
        }
        // Catatan: jika payload.reason === 'not_configured' atau updated === false,
        // biarkan serverHandled = false agar fallback RPC langsung dari browser tetap dijalankan.
      }
    } catch {
      // Lanjut fallback RPC langsung bila endpoint tidak terjangkau
    }

    // 2. Fallback langsung ke Supabase RPC increment_article_views
    const client = getSupabaseClient();
    if (!serverHandled && !skippedBot && resolvedTotalViews === undefined && client && candidateKeys.length > 0) {
      for (const candidateKey of candidateKeys) {
        try {
          const { data, error } = await client.rpc('increment_article_views', {
            article_slug: candidateKey,
          });
          if (!error && data) {
            const row = (Array.isArray(data) ? data[0] : data) as SupabaseRow | undefined;
            if (row) {
              resolvedViews = Math.max(0, Number(row.views ?? 0) || 0);
              resolvedLegacyViews = Math.max(0, Number(row.legacy_views ?? 0) || 0);
              resolvedTotalViews =
                row.total_views !== undefined && row.total_views !== null
                  ? Math.max(0, Number(row.total_views))
                  : resolvedLegacyViews + resolvedViews;
              break;
            }
          }
        } catch {
          // Lanjut kandidat berikutnya / non-critical analytics error
        }
      }
    }

    // 3. Fallback localStorage murni hanya jika Supabase belum aktif
    if (!skippedBot && resolvedTotalViews === undefined && !client) {
      const fallbackBaseViews =
        target?.views ?? (typeof slugOrKnownViews === 'number' ? slugOrKnownViews : 0);
      const legacyBase = target?.legacyViews ?? 0;
      resolvedViews = fallbackBaseViews + 1;
      resolvedLegacyViews = legacyBase;
      resolvedTotalViews = legacyBase + resolvedViews;
    }

    const updated =
      target && resolvedTotalViews !== undefined
        ? current.map((a) =>
            a.id === target.id
              ? {
                  ...a,
                  views: resolvedViews ?? a.views + 1,
                  legacyViews: resolvedLegacyViews ?? a.legacyViews ?? 0,
                  totalViews: resolvedTotalViews,
                }
              : a
          )
        : current;

    if (target && resolvedTotalViews !== undefined) {
      if (isSupabaseActive()) {
        safeCacheArticles(updated);
      } else {
        safeWriteStorage(STORAGE_KEYS.ARTICLES, updated);
      }
    }

    return {
      articles: updated,
      views: resolvedViews,
      legacyViews: resolvedLegacyViews,
      totalViews: resolvedTotalViews,
      skippedBot,
    };
  },

  async deleteArticleAsync(id: string): Promise<Article[]> {
    await initSupabaseRuntime();
    const client = getSupabaseClient();
    if (client) {
      const { data: deletedRows, error } = await client
        .from(ARTICLES_TABLE)
        .delete()
        .eq('id', id)
        .select('id');
      if (error) {
        throw new Error(formatSupabaseError(error, 'Gagal menghapus artikel di Supabase'));
      }
      if (!Array.isArray(deletedRows) || deletedRows.length === 0) {
        // Periksa apakah baris sebenarnya masih ada (indikasi kuat blokir RLS atau sesi expired)
        const { data: stillExists } = await client
          .from(ARTICLES_TABLE)
          .select('id')
          .eq('id', id)
          .maybeSingle();
        if (stillExists?.id) {
          throw new Error(
            'Artikel tidak dapat dihapus di server (izin hapus/RLS ditolak atau sesi login telah berakhir). Silakan login ulang atau periksa policy DELETE tabel articles di Supabase.'
          );
        }
      }
    }
    const updatedLocal = this.getAllArticles().filter((a) => a.id !== id);
    if (client) {
      safeCacheArticles(updatedLocal);
    } else {
      safeWriteStorage(STORAGE_KEYS.ARTICLES, updatedLocal);
    }
    statsCache = null;
    popularCache = null;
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
    await initSupabaseRuntime();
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

    const client = getSupabaseClient();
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
        throw new Error(formatSupabaseError(failed.error, 'Gagal mengubah urutan di Supabase'));
      }
      safeCacheArticles(updated);
    } else {
      safeWriteStorage(STORAGE_KEYS.ARTICLES, updated);
    }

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
    await initSupabaseRuntime();
    const localFallback = this.getAdSettings();
    const client = getSupabaseClient();
    if (!client) {
      return { adSettings: localFallback, source: 'localStorage' };
    }

    try {
      const { data, error } = await client
        .from('ads_slots')
        .select(ADS_SLOT_COLUMNS);
      if (error) {
        return {
          adSettings: localFallback,
          source: 'localStorage',
          error: formatSupabaseError(error, 'Gagal memuat pengaturan iklan'),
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
    await initSupabaseRuntime();
    await syncAdsSlotsToSupabase(next);
    safeWriteStorage(STORAGE_KEYS.AD_SETTINGS, next);
    return next;
  },

  async addSponsorBannerAsync(
    banner: Omit<SponsorBanner, 'id'>,
    bannerFile?: File | null
  ): Promise<AdSettings> {
    const rawTargetUrl = (banner.targetUrl || '').trim();
    const cleanTargetUrl = rawTargetUrl ? sanitizeHttpUrl(rawTargetUrl) : '';
    if (rawTargetUrl && !cleanTargetUrl) {
      throw new Error('URL tujuan sponsor harus diawali http:// atau https://.');
    }

    const mediaType: 'image' | 'youtube' =
      banner.mediaType === 'youtube' ? 'youtube' : 'image';
    let imageUrl = (banner.imageUrl || '').trim();
    let youtubeUrl = (banner.youtubeUrl || '').trim();

    if (mediaType === 'youtube') {
      const ytInfo = parseYouTubeInfo(youtubeUrl);
      if (!ytInfo) {
        throw new Error('Link video YouTube tidak valid.');
      }
      imageUrl = ytInfo.thumbnailUrl;
    } else {
      if (bannerFile) {
        const uploaded = await uploadNewsImage(bannerFile, 'ads');
        imageUrl = uploaded.url;
      } else if (imageUrl) {
        const validImgUrl = imageUrl.startsWith('data:')
          ? imageUrl
          : normalizeMigratedImageUrl(imageUrl) || sanitizeHttpUrl(imageUrl);
        if (!validImgUrl) {
          throw new Error('Link gambar banner harus diawali http:// atau https://.');
        }
        imageUrl = validImgUrl;
      }

      if (!imageUrl) {
        throw new Error('Unggah gambar banner atau masukkan link gambar eksternal.');
      }
    }

    const current = this.getAdSettings();
    const created: SponsorBanner = {
      ...banner,
      title: (banner.title || '').trim(),
      clientName: (banner.clientName || '').trim(),
      mediaType,
      imageUrl,
      youtubeUrl: mediaType === 'youtube' ? youtubeUrl : '',
      targetUrl: cleanTargetUrl,
      id: `sp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    };
    const next: AdSettings = {
      ...current,
      sponsorBanners: [...current.sponsorBanners, created],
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

  async reorderSponsorBannerAsync(
    id: string,
    direction: 'up' | 'down'
  ): Promise<AdSettings> {
    const current = this.getAdSettings();
    const target = current.sponsorBanners.find((b) => b.id === id);
    if (!target) return current;

    const samePosIndices: number[] = [];
    current.sponsorBanners.forEach((b, idx) => {
      if (b.position === target.position) {
        samePosIndices.push(idx);
      }
    });

    const targetGlobalIdx = current.sponsorBanners.findIndex((b) => b.id === id);
    const posInGroup = samePosIndices.indexOf(targetGlobalIdx);
    const neighborPosInGroup = direction === 'up' ? posInGroup - 1 : posInGroup + 1;

    if (neighborPosInGroup < 0 || neighborPosInGroup >= samePosIndices.length) {
      return current;
    }

    const neighborGlobalIdx = samePosIndices[neighborPosInGroup];
    const nextBanners = [...current.sponsorBanners];
    const temp = nextBanners[targetGlobalIdx];
    nextBanners[targetGlobalIdx] = nextBanners[neighborGlobalIdx];
    nextBanners[neighborGlobalIdx] = temp;

    return this.saveAdSettingsAsync({
      ...current,
      sponsorBanners: nextBanners,
    });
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
          : 'Layanan generator otomatis tidak tersedia saat ini — ringkasan disusun dari teks berita asli.';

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
        warningMessage: 'Ringkasan konten disusun langsung dari teks berita asli.',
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

async function resolveThumbnailMedia(
  fallbackImageUrl: string | null | undefined,
  existingImageUrls: string[] | undefined,
  thumbnailFiles?: File | null | (File | null)[]
): Promise<{ imageUrl: string | null; imageUrls: string[] }> {
  if (Array.isArray(thumbnailFiles)) {
    const slotCount = Math.min(
      4,
      Math.max(existingImageUrls?.length || 0, thumbnailFiles.length)
    );
    const resolvedSlots = await Promise.all(
      Array.from({ length: slotCount }, async (_unused, idx) => {
        const file = thumbnailFiles[idx];
        if (file) {
          const uploaded = await uploadNewsImage(file, 'articles');
          return uploaded.url;
        }
        const existing = existingImageUrls?.[idx];
        return typeof existing === 'string' && existing.trim() ? existing.trim() : '';
      })
    );
    const cleaned = Array.from(new Set(resolvedSlots.filter(Boolean))).slice(0, 4);
    return {
      imageUrl: cleaned[0] ?? null,
      imageUrls: cleaned,
    };
  }

  const baseList = Array.from(
    new Set(
      [
        ...(Array.isArray(existingImageUrls) ? existingImageUrls : []),
        ...(fallbackImageUrl ? [fallbackImageUrl] : []),
      ]
        .map((u) => String(u).trim())
        .filter(Boolean)
    )
  ).slice(0, 4);

  if (thumbnailFiles) {
    const uploaded = await uploadNewsImage(thumbnailFiles, 'articles');
    const merged = Array.from(new Set([uploaded.url, ...baseList])).slice(0, 4);
    return {
      imageUrl: merged[0] ?? null,
      imageUrls: merged,
    };
  }

  return {
    imageUrl: baseList[0] ?? null,
    imageUrls: baseList,
  };
}
