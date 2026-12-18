const DEFAULT_WP_ORIGIN = 'https://hariandialog.co.id';
const DEFAULT_SUPABASE_ORIGIN = 'https://opfepmzewugjruxjedks.supabase.co';

const INVALID_IMAGE_VALUES = new Set([
  '',
  'null',
  'undefined',
  'false',
  'none',
  'nan',
  '[object object]',
]);

function cleanRawString(raw: string): string {
  return raw
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
}

/**
 * Menormalkan berbagai format URL/path thumbnail hasil migrasi (WordPress, Supabase, HTTP lama, atau relatif)
 * menjadi URL valid yang siap dimuat oleh browser.
 */
export function normalizeMigratedImageUrl(
  raw: unknown,
  supabaseBaseUrl: string = DEFAULT_SUPABASE_ORIGIN
): string {
  if (typeof raw !== 'string') return '';
  let val = cleanRawString(raw);
  if (!val || INVALID_IMAGE_VALUES.has(val.toLowerCase())) {
    return '';
  }

  if (val.startsWith('data:image/') || val.startsWith('blob:')) {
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
  if (!normalized) return [];
  if (
    normalized.startsWith('data:') ||
    normalized.startsWith('blob:') ||
    normalized.startsWith('/')
  ) {
    return [normalized];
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

  // Fallback melalui endpoint proxy same-origin (/api/proxy-image)
  candidates.push(`/api/proxy-image?url=${encodeURIComponent(normalized)}`);

  // Jika URL awal masih http://, siapkan juga proxy versi https://
  if (/^http:\/\//i.test(normalized)) {
    const httpsVariant = normalized.replace(/^http:\/\//i, 'https://');
    candidates.push(`/api/proxy-image?url=${encodeURIComponent(httpsVariant)}`);
  }

  return Array.from(new Set(candidates));
}
