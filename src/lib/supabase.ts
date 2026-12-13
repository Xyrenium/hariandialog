import { createClient, SupabaseClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://opfepmzewugjruxjedks.supabase.co';

const env = import.meta.env as Record<string, string | undefined>;

const supabaseUrl =
  env.VITE_SUPABASE_URL?.trim() ||
  env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
  DEFAULT_SUPABASE_URL;

const supabaseAnonKey =
  env.VITE_SUPABASE_ANON_KEY?.trim() ||
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseAnonKey.includes('MY_SUPABASE')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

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
 * Jika Supabase belum dikonfigurasi, file gambar valid tetap dibaca dan disimpan sebagai Data URL.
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

  if (supabase) {
    const ext = file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
    const safeName = file.name
      .replace(/\.[^/.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .slice(0, 40);
    const filePath = `${folder}/${Date.now()}-${safeName || 'media'}.${ext}`;

    const { error: uploadError } = await supabase.storage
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

    const { data } = supabase.storage.from('news-media').getPublicUrl(filePath);
    if (!data?.publicUrl) {
      throw new Error('Gagal mendapatkan public URL gambar dari Supabase Storage.');
    }

    return { url: data.publicUrl, source: 'supabase' };
  }

  const localUrl = await readFileAsDataUrl(file);
  return { url: localUrl, source: 'local' };
}
