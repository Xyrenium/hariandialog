import { createClient, SupabaseClient } from '@supabase/supabase-js';

declare const __BUILD_SUPABASE_URL__: string | undefined;
declare const __BUILD_SUPABASE_ANON_KEY__: string | undefined;

const DEFAULT_SUPABASE_URL = 'https://opfepmzewugjruxjedks.supabase.co';

const env = import.meta.env as Record<string, string | undefined>;

let activeUrl =
  env.VITE_SUPABASE_URL?.trim() ||
  env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
  (typeof __BUILD_SUPABASE_URL__ === 'string' ? __BUILD_SUPABASE_URL__.trim() : '') ||
  DEFAULT_SUPABASE_URL;

let activeAnonKey =
  env.VITE_SUPABASE_ANON_KEY?.trim() ||
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  (typeof __BUILD_SUPABASE_ANON_KEY__ === 'string'
    ? __BUILD_SUPABASE_ANON_KEY__.trim()
    : '') ||
  '';

function hasValidCredentials(url: string, anonKey: string): boolean {
  return Boolean(
    url &&
      anonKey &&
      !anonKey.includes('MY_SUPABASE') &&
      anonKey.length > 20
  );
}

let supabaseClient: SupabaseClient | null = hasValidCredentials(
  activeUrl,
  activeAnonKey
)
  ? createClient(activeUrl, activeAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

let runtimeInitPromise: Promise<boolean> | null = null;

/**
 * Mengambil konfigurasi publik Supabase dari server (/api/public-config)
 * agar Secrets seperti VITE_SUPABASE_ANON_KEY atau SUPABASE_ANON_KEY tetap terbaca saat runtime.
 */
export async function initSupabaseRuntime(): Promise<boolean> {
  if (supabaseClient) return true;
  if (runtimeInitPromise) return runtimeInitPromise;

  runtimeInitPromise = (async () => {
    try {
      const res = await fetch('/api/public-config');
      if (!res.ok) return false;
      const cfg = (await res.json()) as {
        supabaseUrl?: string;
        supabaseAnonKey?: string;
      };
      const nextUrl = cfg.supabaseUrl?.trim() || activeUrl;
      const nextKey = cfg.supabaseAnonKey?.trim() || '';
      if (hasValidCredentials(nextUrl, nextKey)) {
        activeUrl = nextUrl;
        activeAnonKey = nextKey;
        supabaseClient = createClient(activeUrl, activeAnonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  })();

  return runtimeInitPromise;
}

export function getSupabaseClient(): SupabaseClient | null {
  return supabaseClient;
}

export function isSupabaseActive(): boolean {
  return supabaseClient !== null;
}

export function getSupabaseUrl(): string {
  return activeUrl;
}

export const isSupabaseConfigured = isSupabaseActive();
export const supabase: SupabaseClient | null = supabaseClient;

const MAX_INPUT_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB
const TARGET_STORAGE_BYTES = 1.8 * 1024 * 1024; // 1.8 MB

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|avif|bmp|svg)$/i;

export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) {
    return true;
  }
  return IMAGE_EXT_REGEX.test(file.name || '');
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memproses gambar.'));
    img.src = src;
  });
}

async function compressImageBlob(
  file: File,
  maxDimension: number,
  maxBytes: number
): Promise<{ blob: Blob; ext: string; mimeType: string }> {
  const fallbackMime = file.type || 'image/jpeg';
  const fallbackExt =
    file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';

  // Jangan konversi GIF animasi atau SVG bila ukurannya sudah wajar
  if (
    (file.type === 'image/gif' || file.type === 'image/svg+xml') &&
    file.size <= maxBytes
  ) {
    return { blob: file, ext: fallbackExt, mimeType: fallbackMime };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const srcW = img.naturalWidth || img.width || 1200;
    const srcH = img.naturalHeight || img.height || 800;
    const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: file, ext: fallbackExt, mimeType: fallbackMime };
    }
    ctx.drawImage(img, 0, 0, width, height);

    const usePng = file.type === 'image/png' && file.size <= maxBytes;
    const targetMime = usePng ? 'image/png' : 'image/webp';
    const targetExt = usePng ? 'png' : 'webp';

    const toBlobAsync = (mime: string, quality?: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

    let candidate = await toBlobAsync(targetMime, 0.86);
    if (!candidate || candidate.type === 'image/png') {
      candidate = await toBlobAsync('image/jpeg', 0.84);
    }

    if (candidate && candidate.size > maxBytes) {
      for (const q of [0.72, 0.58, 0.45]) {
        const smaller = await toBlobAsync(
          candidate.type === 'image/webp' ? 'image/webp' : 'image/jpeg',
          q
        );
        if (smaller) {
          candidate = smaller;
          if (smaller.size <= maxBytes) break;
        }
      }
    }

    if (!candidate) {
      return { blob: file, ext: fallbackExt, mimeType: fallbackMime };
    }

    const outExt =
      candidate.type === 'image/webp'
        ? 'webp'
        : candidate.type === 'image/png'
        ? 'png'
        : 'jpg';
    return { blob: candidate, ext: outExt, mimeType: candidate.type || targetMime };
  } catch {
    return { blob: file, ext: fallbackExt, mimeType: fallbackMime };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Mengunggah gambar berita/banner ke Supabase Storage bucket `news-media`
 * (folder `articles/` atau `ads/`) dan mengembalikan public URL-nya.
 * Otomatis mengompres gambar besar & menyediakan fallback bila storage menolak path/bucket.
 */
export async function uploadNewsImage(
  file: File,
  folder: 'articles' | 'ads' = 'articles'
): Promise<{ url: string; source: 'supabase' | 'local' }> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Format file harus berupa gambar (JPG, PNG, WebP, atau GIF).');
  }
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new Error(
      `Ukuran file terlalu besar (${(file.size / (1024 * 1024)).toFixed(
        2
      )} MB). Maksimal ukuran file input adalah 12 MB.`
    );
  }

  await initSupabaseRuntime();

  const shouldOptimize =
    file.size > TARGET_STORAGE_BYTES &&
    file.type !== 'image/gif' &&
    file.type !== 'image/svg+xml';

  const prepared = shouldOptimize
    ? await compressImageBlob(file, 1600, TARGET_STORAGE_BYTES)
    : {
        blob: file as Blob,
        ext:
          file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') ||
          (file.type === 'image/png'
            ? 'png'
            : file.type === 'image/webp'
            ? 'webp'
            : file.type === 'image/gif'
            ? 'gif'
            : 'jpg'),
        mimeType: file.type || 'image/jpeg',
      };

  const client = getSupabaseClient();
  if (client) {
    const safeName = file.name
      .replace(/\.[^/.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 40);

    const timestamp = Date.now();
    const candidatePaths =
      folder === 'ads'
        ? [
            `ads/${timestamp}-${safeName || 'banner'}.${prepared.ext}`,
            `articles/ad-${timestamp}-${safeName || 'banner'}.${prepared.ext}`,
          ]
        : [`articles/${timestamp}-${safeName || 'media'}.${prepared.ext}`];

    let lastUploadError: string | null = null;

    for (const filePath of candidatePaths) {
      const { error: uploadError } = await client.storage
        .from('news-media')
        .upload(filePath, prepared.blob, {
          cacheControl: '3600',
          upsert: true,
          contentType: prepared.mimeType,
        });

      if (!uploadError) {
        const { data } = client.storage.from('news-media').getPublicUrl(filePath);
        if (data?.publicUrl) {
          return { url: data.publicUrl, source: 'supabase' };
        }
      } else {
        lastUploadError = uploadError.message;
      }
    }

    // Fallback aman bila bucket/policy storage gagal (mis. banner iklan tetap bisa tersimpan terkompres)
    const compactFallback = await compressImageBlob(file, 1280, 260 * 1024);
    if (compactFallback.blob.size <= 380 * 1024) {
      const localDataUrl = await readFileAsDataUrl(compactFallback.blob);
      return { url: localDataUrl, source: 'local' };
    }

    const smallerFallback = await compressImageBlob(file, 800, 180 * 1024);
    if (smallerFallback.blob.size <= 380 * 1024) {
      const localDataUrl = await readFileAsDataUrl(smallerFallback.blob);
      return { url: localDataUrl, source: 'local' };
    }

    throw new Error(
      `Gagal mengunggah gambar: ${lastUploadError || 'Bucket penyimpanan belum tersedia.'}`
    );
  }

  const compactLocal = await compressImageBlob(file, 1280, 320 * 1024);
  const localUrl = await readFileAsDataUrl(compactLocal.blob);
  return { url: localUrl, source: 'local' };
}
