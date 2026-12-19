const DEFAULT_WP_ORIGIN = 'https://hariandialog.co.id';
const DEFAULT_SUPABASE_ORIGIN = 'https://opfepmzewugjruxjedks.supabase.co';
export const LOCAL_PLACEHOLDER_IMAGE = '/images/placeholder.jpg';

const INVALID_IMAGE_VALUES = new Set([
  '',
  'null',
  'undefined',
  'false',
  'none',
  'nan',
  '[object object]',
]);

export function isRemotePlaceholderImageUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (trimmed === LOCAL_PLACEHOLDER_IMAGE) return false;
  return /(?:^|\/)(?:news-media\/)?placeholder\.(?:jpe?g|png|webp|gif|avif)(?:\?|#|$)/i.test(
    trimmed
  );
}

function isSupabaseStorageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return /\.supabase\.co$/i.test(parsed.hostname) && parsed.pathname.includes('/storage/');
  } catch {
    return false;
  }
}

function cleanRawString(raw: string): string {
  return raw
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
}

/**
 * Mengekstrak File ID dari berbagai format tautan Google Drive:
 * - https://drive.google.com/file/d/<ID>/view?usp=sharing
 * - https://drive.google.com/open?id=<ID>
 * - https://drive.google.com/uc?id=<ID>&export=view
 * - https://drive.google.com/thumbnail?id=<ID>&sz=w1600
 * - https://docs.google.com/uc?id=<ID>
 * - https://lh3.googleusercontent.com/d/<ID>
 */
export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const cleaned = cleanRawString(rawUrl);
  if (!cleaned) return null;

  let parsed: URL;
  try {
    parsed = new URL(cleaned.startsWith('//') ? `https:${cleaned}` : cleaned);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const isDriveHost =
    host === 'drive.google.com' ||
    host === 'docs.google.com' ||
    host === 'drive.usercontent.google.com' ||
    host === 'lh3.googleusercontent.com';

  if (!isDriveHost) return null;

  if (host === 'lh3.googleusercontent.com') {
    const match = parsed.pathname.match(/^\/d\/([a-zA-Z0-9_-]{10,})/);
    return match?.[1] || null;
  }

  const filePathMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (filePathMatch?.[1]) {
    return filePathMatch[1];
  }

  const dMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (dMatch?.[1]) {
    return dMatch[1];
  }

  const queryId = parsed.searchParams.get('id');
  if (queryId && /^[a-zA-Z0-9_-]{10,}$/.test(queryId.trim())) {
    return queryId.trim();
  }

  return null;
}

export function toGoogleDriveDirectImageUrl(fileId: string): string {
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w1600`;
}

/**
 * Menormalkan berbagai format URL/path thumbnail hasil migrasi (WordPress, Supabase, Google Drive, HTTP lama, atau relatif)
 * menjadi URL valid yang siap dimuat oleh browser.
 */
export function normalizeMigratedImageUrl(
  raw: unknown,
  supabaseBaseUrl: string = DEFAULT_SUPABASE_ORIGIN
): string {
  if (typeof raw !== 'string') return '';
  let val = cleanRawString(raw);
  if (!val || INVALID_IMAGE_VALUES.has(val.toLowerCase()) || isRemotePlaceholderImageUrl(val)) {
    return '';
  }

  if (val.startsWith('data:image/') || val.startsWith('blob:')) {
    return val;
  }

  if (val === LOCAL_PLACEHOLDER_IMAGE || /^\/images\//i.test(val)) {
    return val;
  }

  if (val.startsWith('//')) {
    val = `https:${val}`;
  }

  const cleanSupabaseBase = (supabaseBaseUrl || DEFAULT_SUPABASE_ORIGIN).replace(/\/+$/, '');

  // Path WordPress relatif: /wp-content/... atau wp-content/...
  if (/^\/?wp-content\//i.test(val)) {
    return `${DEFAULT_WP_ORIGIN}/${val.replace(/^\/+/, '')}`;
  }

  // Path storage relatif hasil migrasi (tanpa protokol/domain)
  if (
    !/^https?:\/\//i.test(val) &&
    !/^[a-z]+:/i.test(val) &&
    /\.(jpe?g|png|webp|gif|avif|bmp|svg)(\?|#|$)/i.test(val)
  ) {
    const cleanedPath = val.replace(/^\/+/, '');
    if (cleanedPath.startsWith('storage/v1/object/')) {
      return `${cleanSupabaseBase}/${cleanedPath}`;
    }
    if (cleanedPath.startsWith('news-media/')) {
      return `${cleanSupabaseBase}/storage/v1/object/public/${cleanedPath}`;
    }
    if (cleanedPath.startsWith('logo/')) {
      return `/${cleanedPath}`;
    }
    return `${cleanSupabaseBase}/storage/v1/object/public/news-media/${cleanedPath}`;
  }

  // Upgrade HTTP -> HTTPS untuk domain Harian Dialog & Supabase agar tidak terkena blokir mixed-content
  if (/^http:\/\/(www\.)?hariandialog\.co\.id\//i.test(val)) {
    val = val.replace(/^http:\/\//i, 'https://');
  } else if (/^http:\/\/[^/]+\.supabase\.co\//i.test(val)) {
    val = val.replace(/^http:\/\//i, 'https://');
  }

  // Konversi otomatis tautan berbagi Google Drive menjadi URL gambar langsung
  const driveFileId = extractGoogleDriveFileId(val);
  if (driveFileId) {
    return toGoogleDriveDirectImageUrl(driveFileId);
  }

  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Handle URL with unencoded spaces
    try {
      const encoded = encodeURI(val);
      const parsed = new URL(encoded);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      return '';
    }
  }

  return '';
}

/**
 * Mengekstrak daftar URL gambar dari berbagai bentuk nilai kolom DB
 * (string tunggal, JSON array, object {url/src/...}, atau teks multi-baris/koma).
 */
export function extractImageUrlsFromValue(
  value: unknown,
  supabaseBaseUrl: string = DEFAULT_SUPABASE_ORIGIN
): string[] {
  if (value === null || value === undefined) return [];

  if (Array.isArray(value)) {
    return value.flatMap((item) => extractImageUrlsFromValue(item, supabaseBaseUrl));
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const candidate =
      record.url ??
      record.src ??
      record.publicUrl ??
      record.public_url ??
      record.secure_url ??
      record.source_url ??
      record.guid ??
      record.imageUrl ??
      record.image_url ??
      record.thumbnail_url ??
      record.thumbnailUrl;
    return candidate ? extractImageUrlsFromValue(candidate, supabaseBaseUrl) : [];
  }

  if (typeof value !== 'string') return [];

  const trimmed = value.trim();
  if (!trimmed || INVALID_IMAGE_VALUES.has(trimmed.toLowerCase())) {
    return [];
  }

  if (trimmed.startsWith('data:image/')) {
    return [trimmed];
  }

  if (
    (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
    (trimmed.startsWith('{') && trimmed.endsWith('}'))
  ) {
    try {
      const parsed = JSON.parse(trimmed);
      return extractImageUrlsFromValue(parsed, supabaseBaseUrl);
    } catch {
      // Lanjut sebagai string biasa
    }
  }

  // Pisahkan bila dipisahkan baris baru atau koma antar URL (hindari memecah data:image)
  const parts = trimmed
    .split(/[\n]+|(?<!data:image\/[^,]+),\s*(?=https?:\/\/|\/wp-content\/|articles\/)/i)
    .map((part) => normalizeMigratedImageUrl(part, supabaseBaseUrl))
    .filter(Boolean);

  return parts;
}

/**
 * Fallback: ekstrak URL gambar pertama dari tag <img ...> atau URL gambar di dalam konten HTML/teks artikel lama.
 */
export function extractImagesFromHtmlContent(
  sources: unknown[],
  supabaseBaseUrl: string = DEFAULT_SUPABASE_ORIGIN
): string[] {
  const results: string[] = [];
  const imgTagRegex =
    /<img[^>]+(?:data-src|data-lazy-src|data-original|src)\s*=\s*["']([^"']+)["']/gi;
  const plainImgUrlRegex =
    /https?:\/\/[^\s"'<>()]+?\.(?:jpe?g|png|webp|gif|avif)(?:\?[^\s"'<>()]*)?/gi;

  for (const source of sources) {
    if (!source) continue;
    const text = Array.isArray(source)
      ? source.map((item) => String(item ?? '')).join('\n')
      : String(source);
    if (!text) continue;

    let match: RegExpExecArray | null;
    imgTagRegex.lastIndex = 0;
    while ((match = imgTagRegex.exec(text)) !== null) {
      const normalized = normalizeMigratedImageUrl(match[1], supabaseBaseUrl);
      if (normalized) results.push(normalized);
      if (results.length >= 4) return Array.from(new Set(results));
    }

    plainImgUrlRegex.lastIndex = 0;
    while ((match = plainImgUrlRegex.exec(text)) !== null) {
      const normalized = normalizeMigratedImageUrl(match[0], supabaseBaseUrl);
      if (normalized) results.push(normalized);
      if (results.length >= 4) return Array.from(new Set(results));
    }
  }

  return Array.from(new Set(results)).slice(0, 4);
}

/**
 * Menyusun daftar kandidat URL fallback untuk <img> agar gambar eksternal/HTTP/hotlink-protected
 * tetap tampil melalui server proxy (/api/proxy-image) bila pemuatan langsung gagal.
 */
export function buildImageCandidates(rawUrl: string): string[] {
  const normalized = normalizeMigratedImageUrl(rawUrl);
  if (!normalized || isRemotePlaceholderImageUrl(normalized)) return [];
  if (
    normalized.startsWith('data:') ||
    normalized.startsWith('blob:') ||
    normalized.startsWith('/')
  ) {
    return [normalized];
  }

  // Jangan proxy ulang URL Supabase Storage agar tidak menggandakan beban / memicu 429
  if (isSupabaseStorageUrl(normalized)) {
    return [normalized];
  }

  const driveFileId = extractGoogleDriveFileId(normalized);
  if (driveFileId) {
    const directLh3 = toGoogleDriveDirectImageUrl(driveFileId);
    const thumbUrl = `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveFileId)}&sz=w1600`;
    const ucDownloadUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveFileId)}`;
    return Array.from(
      new Set([
        directLh3,
        thumbUrl,
        `/api/proxy-image?url=${encodeURIComponent(directLh3)}`,
        `/api/proxy-image?url=${encodeURIComponent(ucDownloadUrl)}`,
      ])
    );
  }

  const candidates: string[] = [];
  const isHttpOnHttpsPage =
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    /^http:\/\//i.test(normalized);

  // Jika http:// di halaman https://, coba versi https:// dulu lalu proxy same-origin
  if (isHttpOnHttpsPage) {
    candidates.push(normalized.replace(/^http:\/\//i, 'https://'));
  } else {
    candidates.push(normalized);
  }

  // Fallback melalui endpoint proxy same-origin (/api/proxy-image) khusus domain eksternal non-Supabase
  candidates.push(`/api/proxy-image?url=${encodeURIComponent(normalized)}`);

  // Jika URL awal masih http://, siapkan juga proxy versi https://
  if (/^http:\/\//i.test(normalized)) {
    const httpsVariant = normalized.replace(/^http:\/\//i, 'https://');
    candidates.push(`/api/proxy-image?url=${encodeURIComponent(httpsVariant)}`);
  }

  return Array.from(new Set(candidates));
}
