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
  Image as ImageIcon,
  Link2,
} from 'lucide-react';
import { Article, ArticleStatus, NewsCategory, UserRole } from '../../types/news';
import { NEWS_CATEGORIES } from '../../data/editorialConfig';
import { sanitizeHttpUrl } from '../../services/cmsService';

interface ArticleEditorPanelProps {
  userRole: UserRole;
  defaultAuthor: string;
  editingArticle: Article | null;
  onCancelEdit: () => void;
  onSaveArticle: (
    payload: Omit<Article, 'id' | 'slug' | 'updatedAt' | 'views' | 'swipeOrder'>,
    editingId?: string,
    thumbnailFile?: File | null
  ) => Promise<void>;
}

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

export const ArticleEditorPanel: React.FC<ArticleEditorPanelProps> = ({
  userRole,
  defaultAuthor,
  editingArticle,
  onCancelEdit,
  onSaveArticle,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<NewsCategory | ''>('');
  const [author, setAuthor] = useState(defaultAuthor);
  const [tagsInput, setTagsInput] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState<string>('');
  const [imageUrlInput, setImageUrlInput] = useState<string>('');
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [selectedFileInfo, setSelectedFileInfo] = useState<string>('');
  const [imageCaption, setImageCaption] = useState('');
  const [body, setBody] = useState('');
  const [swipeSummary, setSwipeSummary] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const resetForm = () => {
    setTitle('');
    setCategory('');
    setAuthor(defaultAuthor);
    setTagsInput('');
    setThumbnailUrl('');
    setImageUrlInput('');
    setThumbnailFile(null);
    setSelectedFileInfo('');
    setImageCaption('');
    setBody('');
    setSwipeSummary('');
    setFormErrors({});
    setUploadError(null);
    setSubmitError(null);
  };

  useEffect(() => {
    if (editingArticle) {
      setTitle(editingArticle.title);
      setCategory(editingArticle.category);
      setAuthor(editingArticle.author);
      setTagsInput(editingArticle.tags.join(', '));
      setThumbnailUrl(editingArticle.imageUrl || '');
      setImageUrlInput(
        editingArticle.imageUrl && /^https?:\/\//i.test(editingArticle.imageUrl)
          ? editingArticle.imageUrl
          : ''
      );
      setThumbnailFile(null);
      setSelectedFileInfo('');
      setImageCaption(editingArticle.imageCaption);
      setBody(editingArticle.content.join('\n\n'));
      setSwipeSummary(editingArticle.swipeSummary);
      setFormErrors({});
      setUploadError(null);
      setSubmitError(null);
    } else {
      resetForm();
    }
  }, [editingArticle, defaultAuthor]);

  const canDirectPublish = userRole === 'redaktur' || userRole === 'super_admin';

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type) && !file.type.startsWith('image/')) {
      setUploadError('Format file harus berupa gambar (JPG, PNG, WebP, atau GIF).');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setUploadError(
        `Ukuran file terlalu besar (${(file.size / (1024 * 1024)).toFixed(
          2
        )} MB). Maksimal ukuran gambar adalah 2 MB.`
      );
      e.target.value = '';
      return;
    }

    setThumbnailFile(file);
    setImageUrlInput('');
    setSelectedFileInfo(
      `${file.name} (${(file.size / 1024).toFixed(0)} KB)`
    );

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setThumbnailUrl(reader.result);
      }
    };
    reader.onerror = () => {
      setUploadError('Gagal membaca file gambar dari perangkat Anda.');
    };
    reader.readAsDataURL(file);
  };

  const handleApplyExternalImageUrl = (val: string) => {
    setImageUrlInput(val);
    setUploadError(null);
    if (!val.trim()) {
      if (!thumbnailFile) setThumbnailUrl('');
      return;
    }
    const clean = sanitizeHttpUrl(val);
    if (clean) {
      setThumbnailFile(null);
      setSelectedFileInfo('');
      setThumbnailUrl(clean);
    } else {
      setUploadError('URL gambar eksternal harus diawali http:// atau https://.');
    }
  };

  const clearThumbnail = () => {
    setThumbnailUrl('');
    setImageUrlInput('');
    setThumbnailFile(null);
    setSelectedFileInfo('');
    setUploadError(null);
  };

  const applyFormatSnippet = (snippet: string) => {
    setBody((prev) => (prev ? `${prev}\n\n${snippet}` : snippet));
  };

  const autoGenerateSwipeSummary = () => {
    const cleaned = body.replace(/\n+/g, ' ').trim();
    if (!cleaned && !title.trim()) {
      setFormErrors((prev) => ({
        ...prev,
        swipeSummary: 'Isi judul atau naskah berita terlebih dahulu untuk merangkum otomatis.',
      }));
      return;
    }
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
      errors.category = 'Kategori kanal wajib dipilih.';
    }
    if (!author.trim() || author.trim().length < 2) {
      errors.author = 'Nama penulis wajib diisi.';
    }
    if (!body.trim() || body.trim().length < 30) {
      errors.body = 'Isi naskah berita wajib diisi (minimal 30 karakter).';
    }
    if (swipeSummary.trim().length === 0) {
      errors.swipeSummary = 'Ringkasan Swipe Berita wajib diisi.';
    } else if (swipeSummary.length > 280) {
      errors.swipeSummary = 'Ringkasan Swipe maksimal 280 karakter.';
    }
    if (imageUrlInput.trim() && !sanitizeHttpUrl(imageUrlInput)) {
      errors.image = 'URL gambar tidak valid. Gunakan protokol http:// atau https://.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submitWithStatus = async (targetStatus: ArticleStatus) => {
    if (!validate() || isSubmitting || !category) return;

    setSubmitError(null);

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`));

    const paragraphs = body
      .split(/\n{2,}|\n/)
      .map((p) => p.trim())
      .filter(Boolean);

    const wordsCount = body.trim().split(/\s+/).length;
    const readMinutes = Math.max(1, Math.ceil(wordsCount / 180));

    setIsSubmitting(true);
    try {
      await onSaveArticle(
        {
          title: title.trim(),
          category,
          status: targetStatus,
          author: author.trim(),
          authorRole:
            userRole === 'wartawan'
              ? 'Wartawan'
              : userRole === 'redaktur'
              ? 'Redaktur / Editor'
              : 'Pemimpin Redaksi',
          publishedAt:
            targetStatus === 'published'
              ? 'Baru Tayang'
              : targetStatus === 'draft'
              ? 'Draft'
              : 'Menunggu Review',
          readTime: `${readMinutes} mnt baca`,
          imageUrl: thumbnailUrl || null,
          imageCaption: imageCaption.trim(),
          visualTheme: 'crimson',
          excerpt: swipeSummary.trim().slice(0, 200),
          swipePoints: [
            swipeSummary.trim().slice(0, 120),
            ...(paragraphs[0] ? [paragraphs[0].slice(0, 120)] : []),
            ...(paragraphs[1] ? [paragraphs[1].slice(0, 120)] : []),
          ],
          swipeSummary: swipeSummary.trim().slice(0, 280),
          swipeActive: true,
          content: paragraphs,
          tags,
          editorNote:
            targetStatus === 'draft'
              ? 'Disimpan sebagai draft oleh penulis.'
              : targetStatus === 'pending_review'
              ? 'Diajukan dari Editor Artikel untuk ditinjau redaktur.'
              : 'Diterbitkan langsung oleh redaksi.',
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

      if (!editingArticle) {
        resetForm();
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat mengunggah atau menyimpan artikel.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const charCount = swipeSummary.length;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left: Article Form with Real Validation */}
      <div className="xl:col-span-7 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
          <div>
            <h2 className="text-base font-bold text-neutral-900 dark:text-white">
              {editingArticle ? 'Edit Naskah Berita' : 'Tambah & Upload Artikel Baru'}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Seluruh kolom bertanda (*) wajib diisi. Data tersimpan langsung ke database/storage tanpa dummy.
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

        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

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
              placeholder="Tulis judul berita yang jelas dan informatif..."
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
                onChange={(e) => {
                  setCategory(e.target.value as NewsCategory | '');
                  setFormErrors((prev) => ({ ...prev, category: '' }));
                }}
                className={`w-full rounded-lg border bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs font-semibold text-neutral-900 dark:text-white focus:outline-none ${
                  formErrors.category
                    ? 'border-rose-500'
                    : 'border-neutral-200 dark:border-neutral-700 focus:border-[#C81E1E]'
                }`}
              >
                <option value="">-- Pilih Kategori Berita --</option>
                {NEWS_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {formErrors.category && (
                <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {formErrors.category}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Nama Penulis / Wartawan *
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => {
                  setAuthor(e.target.value);
                  setFormErrors((prev) => ({ ...prev, author: '' }));
                }}
                placeholder="Nama penulis berita"
                className={`w-full rounded-lg border bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-900 dark:text-white focus:outline-none ${
                  formErrors.author
                    ? 'border-rose-500'
                    : 'border-neutral-200 dark:border-neutral-700 focus:border-[#C81E1E]'
                }`}
              />
              {formErrors.author && (
                <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {formErrors.author}
                </p>
              )}
            </div>
          </div>

          {/* Real Thumbnail Upload (File + External URL) */}
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                Gambar Thumbnail Berita (Opsional · Maks 2 MB)
              </label>
              <span className="text-[11px] text-neutral-500">JPG / PNG / WebP / GIF</span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <label className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0">
                <Upload className="h-3.5 w-3.5 text-[#C81E1E]" />
                <span>{thumbnailFile ? 'Ganti File Gambar' : 'Upload File Gambar'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              <div className="relative flex-1">
                <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => handleApplyExternalImageUrl(e.target.value)}
                  placeholder="Atau tempel URL gambar eksternal (https://...)"
                  className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 pl-8 pr-3 py-2 text-xs text-neutral-800 dark:text-neutral-200 focus:border-[#C81E1E] focus:outline-none"
                />
              </div>

              {thumbnailUrl && (
                <button
                  type="button"
                  onClick={clearThumbnail}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 cursor-pointer shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Hapus</span>
                </button>
              )}
            </div>

            {selectedFileInfo && (
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                File dipilih: {selectedFileInfo}
              </p>
            )}

            {(uploadError || formErrors.image) && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{uploadError || formErrors.image}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700 aspect-[16/9] bg-neutral-200/70 dark:bg-neutral-800 flex items-center justify-center">
                {thumbnailUrl ? (
                  <img
                    src={thumbnailUrl}
                    alt="Preview Thumbnail Berita"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1.5 px-3 text-center text-neutral-500 dark:text-neutral-400">
                    <ImageIcon className="h-6 w-6 opacity-60" />
                    <span className="text-[11px]">Belum ada gambar dipilih</span>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 mb-1">
                  Keterangan / Caption Foto
                </label>
                <textarea
                  rows={3}
                  value={imageCaption}
                  onChange={(e) => setImageCaption(e.target.value)}
                  placeholder="Tulis keterangan foto dan kredit fotografer..."
                  className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-2 text-xs text-neutral-800 dark:text-neutral-200 focus:border-[#C81E1E] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
              Tags / Topik (pisahkan dengan koma)
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="Contoh: #Nasional, #Ekonomi, #Jakarta"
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
                  title="Sisipkan penekanan"
                  onClick={() => applyFormatSnippet('Poin utama: ')}
                  className="rounded p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700 cursor-pointer"
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Sisipkan keterangan"
                  onClick={() => applyFormatSnippet('Keterangan tambahan: ')}
                  className="rounded p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700 cursor-pointer"
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Sisipkan subjudul"
                  onClick={() => applyFormatSnippet('Subjudul Bagian: ')}
                  className="rounded p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700 cursor-pointer"
                >
                  <Heading2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Sisipkan kutipan"
                  onClick={() => applyFormatSnippet('"Kutipan narasumber."')}
                  className="rounded p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700 cursor-pointer"
                >
                  <Quote className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Sisipkan poin"
                  onClick={() => applyFormatSnippet('- Poin data: ')}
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
              placeholder="Tulis isi artikel berita secara lengkap. Pisahkan antar paragraf dengan tombol Enter..."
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
              <span>Rangkum dari Naskah</span>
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
            <div className="relative h-56 overflow-hidden rounded-xl bg-gradient-to-br from-[#8B1111] via-[#1E293B] to-[#0B0F19] text-white">
              {thumbnailUrl && (
                <img
                  src={thumbnailUrl}
                  alt="Preview Swipe"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/60 to-black/20" />
              <div className="relative z-10 flex h-full flex-col justify-end p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
                  {category || 'KATEGORI BERITA'}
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
