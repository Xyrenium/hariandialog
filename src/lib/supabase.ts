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

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

function readFileAsDataUrl(file: File): Promise<string> {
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

/**
 * Mengunggah gambar berita/banner ke Supabase Storage bucket `news-media`
 * (folder `articles/` atau `ads/`) dan mengembalikan public URL-nya.
 * Jika Supabase belum dikonfigurasi, file gambar valid disimpan sebagai Data URL di browser.
 */
export async function uploadNewsImage(
  file: File,
  folder: 'articles' | 'ads' = 'articles'
): Promise<{ url: string; source: 'supabase' | 'local' }> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(file.type) && !file.type.startsWith('image/')) {
    throw new Error('Format file harus berupa gambar (JPG, PNG, WebP, atau GIF).');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error(
      `Ukuran file terlalu besar (${(file.size / (1024 * 1024)).toFixed(
        2
      )} MB). Maksimal ukuran file adalah 2 MB.`
    );
  }

  const client = getSupabaseClient();
  if (client) {
    const ext = file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
    const safeName = file.name
      .replace(/\.[^/.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .slice(0, 40);
    const filePath = `${folder}/${Date.now()}-${safeName || 'media'}.${ext}`;

    const { error: uploadError } = await client.storage
      .from('news-media')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (uploadError) {
      throw new Error(
        `Gagal mengunggah gambar ke Supabase Storage (bucket news-media): ${uploadError.message}`
      );
    }

    const { data } = client.storage.from('news-media').getPublicUrl(filePath);
    if (!data?.publicUrl) {
      throw new Error('Gagal mendapatkan public URL gambar dari Supabase Storage.');
    }

    return { url: data.publicUrl, source: 'supabase' };
  }

  const localUrl = await readFileAsDataUrl(file);
  return { url: localUrl, source: 'local' };
}
