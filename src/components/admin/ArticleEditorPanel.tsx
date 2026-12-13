import React, { useEffect, useState } from 'react';
import {
  Bold,
  Italic,
  Heading2,
  Quote,
  List,
  Upload,
  Sparkles,
  Send,
  Zap,
  Check,
  Save,
  AlertTriangle,
  X,
} from 'lucide-react';
import { Article, ArticleStatus, NewsCategory, UserRole } from '../../types/news';
import { NEWS_CATEGORIES, NEWS_IMAGES } from '../../data/mockNews';

interface ArticleEditorPanelProps {
  userRole: UserRole;
  defaultAuthor: string;
  editingArticle: Article | null;
  onCancelEdit: () => void;
  onSaveArticle: (
    payload: Omit<Article, 'id' | 'slug' | 'updatedAt' | 'views' | 'swipeOrder'>,
    editingId?: string,
    thumbnailFile?: File | null
  ) => Promise<void> | void;
}

const PRESET_THUMBNAILS = [
  { label: 'Jakarta & MRT', url: NEWS_IMAGES.jakartaMrt },
  { label: 'Sidang & Hukum', url: NEWS_IMAGES.hukumSidang },
  { label: 'Ekonomi & QRIS', url: NEWS_IMAGES.ekonomiQris },
  { label: 'Kereta & Nataru', url: NEWS_IMAGES.nataruStasiun },
  { label: 'Stadion Olahraga', url: NEWS_IMAGES.olahragaStadion },
  { label: 'Pelabuhan Daerah', url: NEWS_IMAGES.daerahPelabuhan },
];

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

export const ArticleEditorPanel: React.FC<ArticleEditorPanelProps> = ({
  userRole,
  defaultAuthor,
  editingArticle,
  onCancelEdit,
  onSaveArticle,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<NewsCategory>('EKONOMI');
  const [author, setAuthor] = useState(defaultAuthor);
  const [tagsInput, setTagsInput] = useState('#Ekonomi, #UMKM, #Digitalisasi');
  const [thumbnailUrl, setThumbnailUrl] = useState<string>(NEWS_IMAGES.ekonomiQris);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [imageCaption, setImageCaption] = useState(
    'Ilustrasi liputan lapangan tim redaksi Harian Dialog.'
  );
  const [body, setBody] = useState('');
  const [swipeSummary, setSwipeSummary] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (editingArticle) {
      setTitle(editingArticle.title);
      setCategory(editingArticle.category);
      setAuthor(editingArticle.author);
      setTagsInput(editingArticle.tags.join(', '));
      setThumbnailUrl(editingArticle.imageUrl || NEWS_IMAGES.jakartaMrt);
      setThumbnailFile(null);
      setImageCaption(editingArticle.imageCaption);
      setBody(editingArticle.content.join('\n\n'));
      setSwipeSummary(editingArticle.swipeSummary);
      setFormErrors({});
      setUploadError(null);
    } else {
      setTitle('');
      setCategory('EKONOMI');
      setAuthor(defaultAuthor);
      setTagsInput('#Ekonomi, #Nasional');
      setThumbnailUrl(NEWS_IMAGES.ekonomiQris);
      setThumbnailFile(null);
      setImageCaption('Dokumentasi liputan redaksi Harian Dialog.');
      setBody('');
      setSwipeSummary('');
      setFormErrors({});
    }
  }, [editingArticle, defaultAuthor]);

  const canDirectPublish = userRole === 'redaktur' || userRole === 'super_admin';

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Format file harus berupa gambar (JPG, PNG, atau WebP).');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setUploadError(
        `Ukuran file terlalu besar (${(file.size / (1024 * 1024)).toFixed(
          2
        )} MB). Maksimal ukuran gambar adalah 2 MB agar performa portal tetap cepat.`
      );
      return;
    }

    setThumbnailFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setThumbnailUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const applyFormatSnippet = (snippet: string) => {
    setBody((prev) => (prev ? `${prev}\n\n${snippet}` : snippet));
  };

  const autoGenerateSwipeSummary = () => {
    const cleaned = body.replace(/\n+/g, ' ').trim();
    if (!cleaned && !title.trim()) return;
    const sentences = cleaned.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
    const base = sentences || title.trim();
    const trimmed = base.length > 275 ? `${base.slice(0, 272)}...` : base;
    setSwipeSummary(trimmed);
    setFormErrors((prev) => ({ ...prev, swipeSummary: '' }));
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (!title.trim() || title.trim().length < 10) {
      errors.title = 'Judul berita wajib diisi (minimal 10 karakter).';
    }
    if (!category) {
      errors.category = 'Kategori berita wajib dipilih.';
    }
    if (!body.trim() || body.trim().length < 40) {
      errors.body = 'Isi berita wajib diisi minimal 40 karakter.';
    }
    if (swipeSummary.trim().length === 0) {
      errors.swipeSummary = 'Ringkasan Swipe Berita wajib diisi.';
    } else if (swipeSummary.length > 280) {
      errors.swipeSummary = 'Ringkasan Swipe maksimal 280 karakter.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submitWithStatus = async (targetStatus: ArticleStatus) => {
    if (!validate() || isSubmitting) return;

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`));

    const paragraphs = body
      .split('\n\n')
      .map((p) => p.trim())
      .filter(Boolean);

    const wordsCount = body.trim().split(/\s+/).length;
    const readMinutes = Math.max(2, Math.ceil(wordsCount / 180));

    setIsSubmitting(true);
    try {
      await onSaveArticle(
        {
          title: title.trim(),
          category,
          status: targetStatus,
          author: author.trim() || defaultAuthor,
          authorRole:
            userRole === 'wartawan'
              ? 'Wartawan Harian Dialog'
              : userRole === 'redaktur'
              ? 'Redaktur Pelaksana'
              : 'Pemimpin Redaksi',
          publishedAt:
            targetStatus === 'published'
              ? 'Baru Tayang'
              : targetStatus === 'draft'
              ? 'Draft'
              : 'Menunggu Review',
          readTime: `${readMinutes} mnt baca`,
          imageUrl: thumbnailUrl,
          imageCaption: imageCaption.trim() || `Dokumentasi ${category} — Harian Dialog.`,
          visualTheme: 'crimson',
          excerpt: swipeSummary.trim().slice(0, 200),
          swipePoints: [
            swipeSummary.trim().slice(0, 115),
            paragraphs[0]?.slice(0, 115) || 'Fakta utama terverifikasi oleh redaksi Harian Dialog.',
            'Baca liputan selengkapnya di portal hariandialog.co.id.',
          ],
          swipeSummary: swipeSummary.trim().slice(0, 280),
          swipeActive: true,
          content: paragraphs,
          tags: tags.length > 0 ? tags : ['#BeritaTerkini'],
          editorNote:
            targetStatus === 'draft'
              ? 'Disimpan sebagai draft oleh penulis.'
              : 'Diajukan dari Editor Artikel untuk ditinjau redaktur.',
          checklist: {
            fiveWOneH: paragraphs.length >= 1,
            photoCleared: Boolean(thumbnailUrl),
            swipeLengthOk: swipeSummary.length > 0 && swipeSummary.length <= 280,
            seoTagsReady: tags.length > 0,
          },
          isBreaking: targetStatus === 'published',
        },
        editingArticle?.id,
        thumbnailFile
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const charCount = swipeSummary.length;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left: Article Form with Validation */}
      <div className="xl:col-span-7 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
          <div>
            <h2 className="text-base font-bold text-neutral-900 dark:text-white">
              {editingArticle ? 'Edit Naskah Berita' : 'Editor Artikel & Berita Baru'}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Seluruh kolom bertanda (*) wajib diisi dengan validasi otomatis sebelum tersimpan.
            </p>
          </div>
          {editingArticle && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="inline-flex items-center gap-1 rounded-md border border-neutral-300 dark:border-neutral-700 px-2.5 py-1 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Batal Edit</span>
            </button>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
              Judul Berita Utama *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFormErrors((prev) => ({ ...prev, title: '' }));
              }}
              placeholder="Contoh: Pemerintah Daerah Resmikan Koridor Transportasi Terintegrasi..."
              className={`w-full rounded-lg border bg-neutral-50 dark:bg-neutral-900 px-3.5 py-2.5 font-editorial text-base font-bold text-neutral-900 dark:text-white focus:outline-none ${
                formErrors.title
                  ? 'border-rose-500'
                  : 'border-neutral-200 dark:border-neutral-700 focus:border-[#C81E1E]'
              }`}
            />
            {formErrors.title && (
              <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                {formErrors.title}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Kategori Kanal *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as NewsCategory)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs font-semibold text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
              >
                {NEWS_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Nama Penulis / Wartawan
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
              />
            </div>
          </div>

          {/* Thumbnail Upload with Size Validation & Live Preview */}
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                Gambar Thumbnail Berita (Maks 2 MB)
              </label>
              <span className="text-[11px] text-neutral-500">JPG / PNG / WebP</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer">
                <Upload className="h-3.5 w-3.5 text-[#C81E1E]" />
                <span>Upload File Lokal</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              <select
                value={
                  PRESET_THUMBNAILS.some((p) => p.url === thumbnailUrl)
                    ? thumbnailUrl
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value) {
                    setThumbnailUrl(e.target.value);
                    setThumbnailFile(null);
                    setUploadError(null);
                  }
                }}
                className="flex-1 min-w-[180px] rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2.5 py-2 text-xs text-neutral-800 dark:text-neutral-200"
              >
                <option value="">-- Atau pilih foto galeri redaksi --</option>
                {PRESET_THUMBNAILS.map((p) => (
                  <option key={p.url} value={p.url}>
                    Galeri: {p.label}
                  </option>
                ))}
              </select>
            </div>

            {uploadError && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700 aspect-[16/9] bg-neutral-200 dark:bg-neutral-800">
                <img
                  src={thumbnailUrl}
                  alt="Preview Thumbnail Berita"
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 mb-1">
                  Keterangan / Caption Foto
                </label>
                <textarea
                  rows={3}
                  value={imageCaption}
                  onChange={(e) => setImageCaption(e.target.value)}
                  className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-2 text-xs text-neutral-800 dark:text-neutral-200"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
              Tags / Topik Populer
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="#Jakarta, #Ekonomi, #Nataru"
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
            />
          </div>

          {/* Rich Text Editor */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-lg border border-b-0 border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800/80 px-3 py-2">
              <span className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300">
                Isi Naskah Berita *
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => applyFormatSnippet('Poin penekanan redaksi: ')}
                  className="rounded p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700 cursor-pointer"
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatSnippet('Keterangan tambahan narasumber...')}
                  className="rounded p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700 cursor-pointer"
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatSnippet('Subjudul Bagian Baru')}
                  className="rounded p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700 cursor-pointer"
                >
                  <Heading2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatSnippet('"Kutipan langsung narasumber resmi."')}
                  className="rounded p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700 cursor-pointer"
                >
                  <Quote className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatSnippet('Poin data penting pertama.')}
                  className="rounded p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700 cursor-pointer"
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <textarea
              rows={8}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setFormErrors((prev) => ({ ...prev, body: '' }));
              }}
              placeholder="Tulis isi artikel berita secara lengkap. Pisahkan antar paragraf dengan baris kosong..."
              className={`w-full rounded-b-lg border bg-neutral-50 dark:bg-neutral-900 p-3.5 text-sm leading-relaxed text-neutral-900 dark:text-white focus:outline-none ${
                formErrors.body
                  ? 'border-rose-500'
                  : 'border-neutral-200 dark:border-neutral-700 focus:border-[#C81E1E]'
              }`}
            />
            {formErrors.body && (
              <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                {formErrors.body}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Right: Swipe Summary (Max 280 chars) + Action Buttons */}
      <div className="xl:col-span-5 space-y-5">
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#F97316]" />
              <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                Ringkasan Swipe Berita *
              </h3>
            </div>
            <button
              type="button"
              onClick={autoGenerateSwipeSummary}
              className="inline-flex items-center gap-1 rounded-md bg-orange-500/10 px-2.5 py-1 text-[11px] font-bold text-[#F97316] hover:bg-orange-500/20 transition-colors cursor-pointer"
            >
              <Sparkles className="h-3 w-3" />
              <span>Isi Otomatis</span>
            </button>
          </div>

          <div>
            <textarea
              rows={4}
              maxLength={280}
              value={swipeSummary}
              onChange={(e) => {
                setSwipeSummary(e.target.value);
                setFormErrors((prev) => ({ ...prev, swipeSummary: '' }));
              }}
              placeholder="Ringkasan padat maksimal 280 karakter untuk tampilan Mode Swipe Berita..."
              className={`w-full rounded-lg border bg-neutral-50 dark:bg-neutral-900 p-3 text-xs leading-relaxed text-neutral-900 dark:text-white focus:outline-none ${
                formErrors.swipeSummary
                  ? 'border-rose-500'
                  : 'border-neutral-200 dark:border-neutral-700 focus:border-[#F97316]'
              }`}
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px]">
              <span className="text-neutral-500">Batas ketat 280 karakter agar ringkas</span>
              <span
                className={`font-mono-tabular font-bold ${
                  charCount > 260
                    ? 'text-[#C81E1E]'
                    : charCount > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-neutral-400'
                }`}
              >
                {charCount} / 280 karakter
              </span>
            </div>
            {formErrors.swipeSummary && (
              <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                {formErrors.swipeSummary}
              </p>
            )}
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-2">
              Pratinjau Slide Mode Swipe
            </p>
            <div className="relative h-56 overflow-hidden rounded-xl bg-neutral-900 text-white">
              <img
                src={thumbnailUrl}
                alt="Preview Swipe"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/60 to-black/20" />
              <div className="relative z-10 flex h-full flex-col justify-end p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
                  {category}
                </span>
                <p className="mt-1 font-editorial text-base font-bold leading-snug line-clamp-2">
                  {title || 'Judul Berita...'}
                </p>
                <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-black/50 p-2.5 text-[11px] text-neutral-200 backdrop-blur-xs">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F97316]" />
                  <p className="line-clamp-3">
                    {swipeSummary || 'Ringkasan Swipe Berita akan tampil di sini.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => submitWithStatus('draft')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-4 py-2.5 text-xs font-bold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Draft'}</span>
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => submitWithStatus('pending_review')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C81E1E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isSubmitting ? 'Mengunggah...' : 'Kirim ke Review'}</span>
              </button>
            </div>

            {canDirectPublish && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => submitWithStatus('published')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>
                  {isSubmitting
                    ? 'Memproses Publikasi...'
                    : 'Publikasikan Langsung ke Portal'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
