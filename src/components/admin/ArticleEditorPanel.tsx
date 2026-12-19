import React, { useEffect, useRef, useState } from 'react';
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
  Plus,
  ChevronLeft,
  ChevronRight,
  Calendar,
  RotateCcw,
  Loader2,
  Eye,
  PenLine,
} from 'lucide-react';
import { Article, ArticleStatus, NewsCategory, UserRole } from '../../types/news';
import { NEWS_CATEGORIES } from '../../data/editorialConfig';
import { sanitizeHttpUrl } from '../../services/cmsService';
import {
  buildImageCandidates,
  extractGoogleDriveFileId,
  normalizeMigratedImageUrl,
} from '../../utils/imageUtils';
import {
  serializeEditorBodyToContent,
  stripFormattingMarkers,
} from '../../utils/articleFormat';
import {
  buildSmartSummary,
  buildSmartSwipePoints,
  cleanArticlePlainText,
} from '../../utils/swipeSummary';
import { RichArticleContent } from '../RichArticleContent';

const ThumbnailPreviewImg: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const [attempt, setAttempt] = useState(0);
  const candidates = React.useMemo(() => buildImageCandidates(src), [src]);
  useEffect(() => {
    setAttempt(0);
  }, [src]);
  const activeSrc = candidates[attempt] || '';
  if (!activeSrc) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-neutral-100 dark:bg-neutral-900 p-2 text-center text-[10px] font-semibold text-rose-600 dark:text-rose-400">
        <span>Gambar gagal dimuat. Pastikan link publik (Google Drive: Siapa saja yang memiliki link).</span>
      </div>
    );
  }
  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={(e) => {
        if (attempt >= candidates.length - 1) {
          e.currentTarget.onerror = null;
        }
        setAttempt((prev) => prev + 1);
      }}
      className="h-full w-full object-cover"
    />
  );
};

interface ArticleEditorPanelProps {
  userRole: UserRole;
  defaultAuthor: string;
  editingArticle: Article | null;
  onCancelEdit: () => void;
  onSaveArticle: (
    payload: Omit<Article, 'id' | 'slug' | 'updatedAt' | 'views' | 'swipeOrder'>,
    editingId?: string,
    thumbnailFiles?: File | null | (File | null)[]
  ) => Promise<void>;
}

interface ThumbnailItem {
  id: string;
  previewUrl: string;
  file?: File | null;
  infoLabel?: string;
}

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_THUMBNAILS = 4;

function toDateTimeLocalValue(input: Date | number | string): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return toDateTimeLocalValue(new Date());
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function getTodayEndDateTimeLocal(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T23:59`;
}

function readFilePreview(file: File): Promise<string> {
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

export const ArticleEditorPanel: React.FC<ArticleEditorPanelProps> = ({
  userRole,
  defaultAuthor,
  editingArticle,
  onCancelEdit,
  onSaveArticle,
}) => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState<NewsCategory | ''>('');
  const [author, setAuthor] = useState(defaultAuthor);
  const [publishDateTime, setPublishDateTime] = useState<string>(() =>
    toDateTimeLocalValue(new Date())
  );
  const [tagsInput, setTagsInput] = useState('');
  const [thumbnails, setThumbnails] = useState<ThumbnailItem[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState<string>('');
  const [imageCaption, setImageCaption] = useState('');
  const [body, setBody] = useState('');
  const [swipeSummary, setSwipeSummary] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [rewriteError, setRewriteError] = useState<string | null>(null);
  const [isRewriting, setIsRewriting] = useState(false);
  const [previousBodyBeforeRewrite, setPreviousBodyBeforeRewrite] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('write');
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const resetForm = () => {
    setTitle('');
    setSubtitle('');
    setCategory('');
    setAuthor(defaultAuthor);
    setPublishDateTime(toDateTimeLocalValue(new Date()));
    setTagsInput('');
    setThumbnails([]);
    setImageUrlInput('');
    setImageCaption('');
    setBody('');
    setSwipeSummary('');
    setFormErrors({});
    setUploadError(null);
    setSubmitError(null);
    setRewriteError(null);
    setPreviousBodyBeforeRewrite(null);
    setEditorMode('write');
  };

  useEffect(() => {
    if (editingArticle) {
      setTitle(editingArticle.title);
      setSubtitle(editingArticle.subtitle || '');
      setCategory(editingArticle.category);
      setAuthor(editingArticle.author);
      const existingTs =
        editingArticle.scheduledAt && !Number.isNaN(Date.parse(editingArticle.scheduledAt))
          ? Date.parse(editingArticle.scheduledAt)
          : editingArticle.publishedTimestamp && editingArticle.publishedTimestamp > 0
          ? editingArticle.publishedTimestamp
          : Date.now();
      setPublishDateTime(toDateTimeLocalValue(existingTs));
      setTagsInput(editingArticle.tags.join(', '));

      const existingImages = Array.from(
        new Set(
          [
            ...(Array.isArray(editingArticle.imageUrls)
              ? editingArticle.imageUrls
              : []),
            ...(editingArticle.imageUrl ? [editingArticle.imageUrl] : []),
          ].filter(Boolean)
        )
      ).slice(0, MAX_THUMBNAILS);

      setThumbnails(
        existingImages.map((url, idx) => ({
          id: `existing-${idx}-${Date.now()}`,
          previewUrl: url,
          file: null,
        }))
      );
      setImageUrlInput('');
      setImageCaption(editingArticle.imageCaption);
      setBody(editingArticle.content.join('\n\n'));
      setSwipeSummary(editingArticle.swipeSummary);
      setFormErrors({});
      setUploadError(null);
      setSubmitError(null);
      setRewriteError(null);
      setPreviousBodyBeforeRewrite(null);
      setEditorMode('write');
    } else {
      resetForm();
    }
  }, [editingArticle, defaultAuthor]);

  const canDirectPublish = userRole === 'redaktur' || userRole === 'super_admin';

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = MAX_THUMBNAILS - thumbnails.length;
    if (remainingSlots <= 0) {
      setUploadError(
        `Maksimal ${MAX_THUMBNAILS} gambar thumbnail per artikel. Hapus salah satu gambar terlebih dahulu.`
      );
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const filesToProcess = files.slice(0, remainingSlots);
    const warnings: string[] = [];
    if (files.length > remainingSlots) {
      warnings.push(
        `Hanya ${remainingSlots} gambar pertama yang ditambahkan (batas maksimal ${MAX_THUMBNAILS} thumbnail).`
      );
    }

    const newItems: ThumbnailItem[] = [];
    for (const file of filesToProcess) {
      if (!allowedTypes.includes(file.type) && !file.type.startsWith('image/')) {
        warnings.push(`"${file.name}" ditolak: format harus JPG, PNG, WebP, atau GIF.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        warnings.push(
          `"${file.name}" melebihi 2 MB (${(file.size / (1024 * 1024)).toFixed(2)} MB).`
        );
        continue;
      }
      try {
        const previewUrl = await readFilePreview(file);
        newItems.push({
          id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          previewUrl,
          file,
          infoLabel: `${file.name} (${(file.size / 1024).toFixed(0)} KB)`,
        });
      } catch {
        warnings.push(`Gagal membaca file "${file.name}".`);
      }
    }

    if (newItems.length > 0) {
      setThumbnails((prev) => [...prev, ...newItems].slice(0, MAX_THUMBNAILS));
    }
    if (warnings.length > 0) {
      setUploadError(warnings.join(' '));
    }
  };

  const resolveNormalizedExternalImageUrl = (rawInput: string): string => {
    const clean = sanitizeHttpUrl(rawInput);
    if (!clean) return '';
    return normalizeMigratedImageUrl(clean) || clean;
  };

  const handleAddExternalImageUrl = () => {
    setUploadError(null);
    const raw = imageUrlInput.trim();
    if (!raw) return;

    if (thumbnails.length >= MAX_THUMBNAILS) {
      setUploadError(`Maksimal ${MAX_THUMBNAILS} gambar thumbnail per artikel.`);
      return;
    }

    const clean = resolveNormalizedExternalImageUrl(raw);
    if (!clean) {
      setUploadError('URL gambar eksternal harus diawali http:// atau https://.');
      return;
    }

    if (thumbnails.some((t) => t.previewUrl === clean)) {
      setUploadError('URL gambar ini sudah ditambahkan.');
      return;
    }

    const isGoogleDrive = Boolean(extractGoogleDriveFileId(raw));
    setThumbnails((prev) => [
      ...prev,
      {
        id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        previewUrl: clean,
        file: null,
        infoLabel: isGoogleDrive ? 'Google Drive' : 'URL Eksternal',
      },
    ]);
    setImageUrlInput('');
  };

  const removeThumbnail = (id: string) => {
    setThumbnails((prev) => prev.filter((item) => item.id !== id));
    setUploadError(null);
  };

  const moveThumbnail = (index: number, direction: 'left' | 'right') => {
    setThumbnails((prev) => {
      const targetIdx = direction === 'left' ? index - 1 : index + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const updateBodyWithSelection = (
    nextBody: string,
    selStart: number,
    selEnd: number
  ) => {
    setBody(nextBody);
    setFormErrors((prev) => ({ ...prev, body: '' }));
    if (rewriteError) setRewriteError(null);
    requestAnimationFrame(() => {
      const el = bodyTextareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(selStart, selEnd);
    });
  };

  const applyInlineFormat = (marker: '**' | '*', placeholder: string) => {
    if (editorMode === 'preview') {
      setEditorMode('write');
    }
    const el = bodyTextareaRef.current;
    const markerLen = marker.length;

    if (!el) {
      const snippet = `${marker}${placeholder}${marker}`;
      const next = body ? `${body} ${snippet}` : snippet;
      const start = next.length - snippet.length + markerLen;
      updateBodyWithSelection(next, start, start + placeholder.length);
      return;
    }

    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const selected = body.slice(start, end);

    if (selected.length > 0) {
      // Unwrap jika seleksi itu sendiri sudah dibungkus marker (contoh: **teks**)
      if (
        selected.startsWith(marker) &&
        selected.endsWith(marker) &&
        selected.length > markerLen * 2
      ) {
        const unwrapped = selected.slice(markerLen, -markerLen);
        const next = `${body.slice(0, start)}${unwrapped}${body.slice(end)}`;
        updateBodyWithSelection(next, start, start + unwrapped.length);
        return;
      }

      // Unwrap jika karakter tepat di luar seleksi sudah menggunakan marker yang sama
      const before = body.slice(Math.max(0, start - markerLen), start);
      const after = body.slice(end, end + markerLen);
      const isSingleStarWrappedInBold =
        marker === '*' &&
        body.slice(Math.max(0, start - 2), start) === '**' &&
        body.slice(end, end + 2) === '**' &&
        !(
          body.slice(Math.max(0, start - 3), start) === '***' &&
          body.slice(end, end + 3) === '***'
        );

      if (before === marker && after === marker && !isSingleStarWrappedInBold) {
        const next = `${body.slice(0, start - markerLen)}${selected}${body.slice(
          end + markerLen
        )}`;
        updateBodyWithSelection(
          next,
          start - markerLen,
          start - markerLen + selected.length
        );
        return;
      }

      const wrapped = `${marker}${selected}${marker}`;
      const next = `${body.slice(0, start)}${wrapped}${body.slice(end)}`;
      updateBodyWithSelection(
        next,
        start + markerLen,
        start + markerLen + selected.length
      );
      return;
    }

    const snippet = `${marker}${placeholder}${marker}`;
    const next = `${body.slice(0, start)}${snippet}${body.slice(end)}`;
    updateBodyWithSelection(
      next,
      start + markerLen,
      start + markerLen + placeholder.length
    );
  };

  const applyLinePrefixFormat = (
    prefix: '## ' | '> ' | '- ',
    placeholder: string,
    mode: 'heading' | 'quote' | 'list'
  ) => {
    if (editorMode === 'preview') {
      setEditorMode('write');
    }
    const el = bodyTextareaRef.current;
    const isSameFormat = (line: string) => {
      if (mode === 'heading') return /^#{1,3}\s+/.test(line);
      if (mode === 'quote') return /^>\s?/.test(line);
      return /^(?:[-*•]\s+)/.test(line);
    };
    const stripSameFormat = (line: string) => {
      if (mode === 'heading') return line.replace(/^#{1,3}\s+/, '');
      if (mode === 'quote') return line.replace(/^>\s?/, '');
      return line.replace(/^(?:[-*•]\s+)/, '');
    };
    const stripOtherBlockFormat = (line: string) =>
      line
        .replace(/^#{1,3}\s+/, '')
        .replace(/^>\s?/, '')
        .replace(/^(?:[-*•]\s+)/, '');

    if (!el) {
      const snippet = `${prefix}${placeholder}`;
      const next = body ? `${body}\n\n${snippet}` : snippet;
      const start = next.length - placeholder.length;
      updateBodyWithSelection(next, start, start + placeholder.length);
      return;
    }

    const rawStart = el.selectionStart ?? body.length;
    const rawEnd = el.selectionEnd ?? body.length;
    const lineStart = body.lastIndexOf('\n', Math.max(0, rawStart - 1)) + 1;
    const nextBreakIdx = body.indexOf('\n', rawEnd);
    const lineEnd = nextBreakIdx === -1 ? body.length : nextBreakIdx;
    const selectedBlock = body.slice(lineStart, lineEnd);

    // Jika baris kosong, sisipkan placeholder dan langsung sorot agar mudah ditimpa
    if (!selectedBlock.trim()) {
      const snippet = `${prefix}${placeholder}`;
      const next = `${body.slice(0, lineStart)}${snippet}${body.slice(lineEnd)}`;
      const selStart = lineStart + prefix.length;
      updateBodyWithSelection(next, selStart, selStart + placeholder.length);
      return;
    }

    const lines = selectedBlock.split('\n');
    const nonEmptyLines = lines.filter((l) => l.trim().length > 0);
    const allAlreadyFormatted =
      nonEmptyLines.length > 0 && nonEmptyLines.every((l) => isSameFormat(l.trimStart()));

    const transformed = lines
      .map((line) => {
        if (!line.trim()) return line;
        const trimmed = line.trimStart();
        if (allAlreadyFormatted) {
          return stripSameFormat(trimmed);
        }
        return `${prefix}${stripOtherBlockFormat(trimmed)}`;
      })
      .join('\n');

    const next = `${body.slice(0, lineStart)}${transformed}${body.slice(lineEnd)}`;
    updateBodyWithSelection(next, lineStart, lineStart + transformed.length);
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.metaKey || e.ctrlKey) {
      const key = e.key.toLowerCase();
      if (key === 'b') {
        e.preventDefault();
        applyInlineFormat('**', 'teks tebal');
      } else if (key === 'i') {
        e.preventDefault();
        applyInlineFormat('*', 'teks miring');
      }
    }
  };

  const handleRewriteBody = async () => {
    setRewriteError(null);
    if (isRewriting) return;

    const trimmedBody = body.trim();
    if (trimmedBody.length < 30) {
      setRewriteError(
        'Tempel atau tulis isi naskah berita minimal 30 karakter terlebih dahulu sebelum menggunakan Tulis Ulang.'
      );
      return;
    }

    setIsRewriting(true);
    try {
      const response = await fetch('/api/gemini/rewrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          subtitle: subtitle.trim(),
          category,
          content: trimmedBody,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        rewrittenText?: string;
        message?: string;
      };

      if (!response.ok || !data.rewrittenText) {
        setRewriteError(
          data.message || 'Gagal menulis ulang naskah berita. Silakan coba lagi.'
        );
        return;
      }

      setPreviousBodyBeforeRewrite(body);
      setBody(data.rewrittenText);
      setFormErrors((prev) => ({ ...prev, body: '' }));
    } catch {
      setRewriteError(
        'Tidak dapat terhubung ke layanan tulis ulang otomatis. Periksa koneksi dan coba kembali.'
      );
    } finally {
      setIsRewriting(false);
    }
  };

  const handleUndoRewrite = () => {
    if (previousBodyBeforeRewrite === null) return;
    setBody(previousBodyBeforeRewrite);
    setPreviousBodyBeforeRewrite(null);
    setRewriteError(null);
  };

  const autoGenerateSwipeSummary = () => {
    const paragraphs = serializeEditorBodyToContent(body);
    if (paragraphs.length === 0 && !title.trim() && !subtitle.trim()) {
      setFormErrors((prev) => ({
        ...prev,
        swipeSummary: 'Isi judul atau naskah berita terlebih dahulu untuk merangkum otomatis.',
      }));
      return;
    }
    const smartSummary = buildSmartSummary(
      {
        title,
        subtitle,
        content: paragraphs,
      },
      280
    );
    if (!smartSummary) {
      setFormErrors((prev) => ({
        ...prev,
        swipeSummary:
          'Belum ditemukan kalimat utuh yang cukup ringkas. Silakan tulis ringkasan secara manual (maks. 280 karakter).',
      }));
      return;
    }
    setSwipeSummary(smartSummary);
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
    if (!publishDateTime || Number.isNaN(Date.parse(publishDateTime))) {
      errors.publishDateTime = 'Tanggal & jam tayang tidak valid.';
    }
    if (!body.trim() || body.trim().length < 30) {
      errors.body = 'Isi naskah berita wajib diisi (minimal 30 karakter).';
    }
    if (swipeSummary.trim().length === 0) {
      errors.swipeSummary = 'Ringkasan Swipe Berita wajib diisi.';
    } else if (swipeSummary.length > 280) {
      errors.swipeSummary = 'Ringkasan Swipe maksimal 280 karakter.';
    }
    if (imageUrlInput.trim() && !resolveNormalizedExternalImageUrl(imageUrlInput)) {
      errors.image = 'URL gambar tidak valid. Gunakan protokol http:// atau https://.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submitWithStatus = async (targetStatus: ArticleStatus) => {
    if (!validate() || isSubmitting || !category) return;

    setSubmitError(null);

    // Sertakan URL yang belum sempat diklik "Tambah URL" jika valid
    let finalThumbnails = [...thumbnails];
    const pendingUrl = imageUrlInput.trim()
      ? resolveNormalizedExternalImageUrl(imageUrlInput)
      : '';
    if (
      pendingUrl &&
      finalThumbnails.length < MAX_THUMBNAILS &&
      !finalThumbnails.some((t) => t.previewUrl === pendingUrl)
    ) {
      finalThumbnails.push({
        id: `url-${Date.now()}`,
        previewUrl: pendingUrl,
        file: null,
      });
    }
    finalThumbnails = finalThumbnails.slice(0, MAX_THUMBNAILS);

    // Tags bersifat opsional (boleh kosong)
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`));

    const paragraphs = serializeEditorBodyToContent(body);
    const plainParagraphs = paragraphs
      .map((p) => stripFormattingMarkers(p))
      .filter(Boolean);

    const wordsCount = stripFormattingMarkers(body).trim().split(/\s+/).filter(Boolean).length;
    const readMinutes = Math.max(1, Math.ceil(wordsCount / 180));

    const imageFilesPayload = finalThumbnails.map((item) => item.file ?? null);
    const existingImageUrlsPayload = finalThumbnails.map((item) =>
      item.file ? '' : item.previewUrl
    );
    const primaryPreview = finalThumbnails[0]?.previewUrl || null;
    const parsedPublishMs = Date.parse(publishDateTime);
    const effectivePublishMs = Number.isNaN(parsedPublishMs) ? Date.now() : parsedPublishMs;
    const effectivePublishIso = new Date(effectivePublishMs).toISOString();
    const formattedPublishDate = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(effectivePublishMs));

    setIsSubmitting(true);
    try {
      await onSaveArticle(
        {
          title: title.trim(),
          subtitle: subtitle.trim(),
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
              ? formattedPublishDate
              : targetStatus === 'draft'
              ? 'Draft'
              : 'Menunggu Review',
          publishedTimestamp: effectivePublishMs,
          scheduledAt: effectivePublishIso,
          readTime: `${readMinutes} mnt baca`,
          imageUrl: primaryPreview,
          imageUrls: existingImageUrlsPayload,
          imageCaption: imageCaption.trim(),
          visualTheme: 'crimson',
          excerpt:
            buildSmartSummary(
              {
                title,
                subtitle,
                content: plainParagraphs,
                fallbackText: swipeSummary,
              },
              200
            ) || cleanArticlePlainText(swipeSummary),
          swipePoints: buildSmartSwipePoints({
            ...(editingArticle || ({} as Article)),
            id: editingArticle?.id || 'draft',
            slug: editingArticle?.slug || 'draft',
            title: title.trim(),
            subtitle: subtitle.trim() || undefined,
            category,
            status: targetStatus,
            author: author.trim(),
            authorRole:
              userRole === 'wartawan'
                ? 'Wartawan'
                : userRole === 'redaktur'
                ? 'Redaktur / Editor'
                : 'Pemimpin Redaksi',
            publishedAt: formattedPublishDate,
            updatedAt: new Date().toISOString(),
            readTime: `${readMinutes} mnt baca`,
            views: editingArticle?.views || 0,
            imageUrl: primaryPreview,
            imageCaption: imageCaption.trim(),
            excerpt: '',
            swipePoints: [],
            swipeSummary: cleanArticlePlainText(swipeSummary),
            swipeOrder: editingArticle?.swipeOrder || 99,
            swipeActive: true,
            content: plainParagraphs,
            tags,
            checklist: {
              fiveWOneH: paragraphs.length >= 1,
              photoCleared: finalThumbnails.length > 0,
              swipeLengthOk: swipeSummary.length > 0 && swipeSummary.length <= 280,
              seoTagsReady: true,
            },
          }),
          swipeSummary: cleanArticlePlainText(swipeSummary) || swipeSummary.trim(),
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
            photoCleared: finalThumbnails.length > 0,
            swipeLengthOk: swipeSummary.length > 0 && swipeSummary.length <= 280,
            seoTagsReady: true,
          },
          isBreaking: targetStatus === 'published',
        },
        editingArticle?.id,
        imageFilesPayload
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
  const primaryThumb = thumbnails[0]?.previewUrl || '';
  const todayEndLocal = getTodayEndDateTimeLocal();
  const todayYmd = todayEndLocal.slice(0, 10);
  const selectedYmd = publishDateTime.slice(0, 10);
  const isBackdated = Boolean(selectedYmd && selectedYmd < todayYmd);
  const maxPublishAttr =
    publishDateTime && publishDateTime > todayEndLocal ? undefined : todayEndLocal;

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
              Kolom bertanda (*) wajib diisi. Thumbnail &amp; Tags bersifat opsional.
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
            <label
              htmlFor="article-subtitle"
              className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5"
            >
              Subjudul Berita (Opsional)
            </label>
            <input
              id="article-subtitle"
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Tulis subjudul singkat di atas judul utama (opsional)..."
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3.5 py-2 text-xs font-medium text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
            />
          </div>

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

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="article-publish-datetime"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-800 dark:text-neutral-200"
              >
                <Calendar className="h-3.5 w-3.5 text-[#C81E1E]" />
                <span>Tanggal &amp; Jam Tayang</span>
              </label>
              <div className="flex items-center gap-2">
                {isBackdated ? (
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    Tanggal Mundur (Backdate)
                  </span>
                ) : (
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    Tanggal Hari Ini
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPublishDateTime(toDateTimeLocalValue(new Date()));
                    setFormErrors((prev) => ({ ...prev, publishDateTime: '' }));
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2 py-1 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset Hari Ini</span>
                </button>
              </div>
            </div>
            <input
              id="article-publish-datetime"
              type="datetime-local"
              value={publishDateTime}
              max={maxPublishAttr}
              onChange={(e) => {
                setPublishDateTime(e.target.value);
                setFormErrors((prev) => ({ ...prev, publishDateTime: '' }));
              }}
              className={`w-full sm:max-w-xs rounded-lg border bg-white dark:bg-neutral-900 px-3 py-2 text-xs font-semibold text-neutral-900 dark:text-white focus:outline-none ${
                formErrors.publishDateTime
                  ? 'border-rose-500'
                  : 'border-neutral-200 dark:border-neutral-700 focus:border-[#C81E1E]'
              }`}
            />
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Otomatis terisi tanggal &amp; jam hari ini. Ubah ke tanggal sebelumnya jika ingin menyesuaikan arsip tanggal mundur.
            </p>
            {formErrors.publishDateTime && (
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                {formErrors.publishDateTime}
              </p>
            )}
          </div>

          {/* Multi-Thumbnail Upload (Opsional, 0 - 4 gambar, Auto-Slide jika > 1) */}
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                Gambar Thumbnail / Galeri Berita (Opsional · Maks {MAX_THUMBNAILS} Foto)
              </label>
              <div className="flex items-center gap-2 text-[11px]">
                {thumbnails.length > 1 && (
                  <span className="rounded bg-orange-500/15 px-2 py-0.5 font-bold text-[#F97316]">
                    Auto-Sliding Aktif
                  </span>
                )}
                <span className="font-mono-tabular font-semibold text-neutral-500">
                  {thumbnails.length} / {MAX_THUMBNAILS} foto
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <label
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200 transition-colors shrink-0 ${
                  thumbnails.length >= MAX_THUMBNAILS
                    ? 'opacity-50 cursor-not-allowed'
                    : 'hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer'
                }`}
              >
                <Upload className="h-3.5 w-3.5 text-[#C81E1E]" />
                <span>Upload Foto (Maks 2MB)</span>
                <input
                  type="file"
                  multiple
                  disabled={thumbnails.length >= MAX_THUMBNAILS}
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              <div className="relative flex-1 flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                  <input
                    type="url"
                    value={imageUrlInput}
                    disabled={thumbnails.length >= MAX_THUMBNAILS}
                    onChange={(e) => {
                      setImageUrlInput(e.target.value);
                      setUploadError(null);
                      setFormErrors((prev) => ({ ...prev, image: '' }));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddExternalImageUrl();
                      }
                    }}
                    placeholder="Tempel URL gambar atau link Google Drive (https://drive.google.com/file/d/...)"
                    className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 pl-8 pr-3 py-2 text-xs text-neutral-800 dark:text-neutral-200 focus:border-[#C81E1E] focus:outline-none disabled:opacity-50"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddExternalImageUrl}
                  disabled={!imageUrlInput.trim() || thumbnails.length >= MAX_THUMBNAILS}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-2.5 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah</span>
                </button>
              </div>
            </div>

            {extractGoogleDriveFileId(imageUrlInput) ? (
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Link Google Drive terdeteksi — otomatis dikonversi menjadi gambar langsung. Pastikan akses file disetel ke &quot;Siapa saja yang memiliki link&quot;.
              </p>
            ) : (
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Mendukung upload file lokal, URL gambar langsung, atau link berbagi Google Drive (set akses file ke &quot;Siapa saja yang memiliki link&quot;).
              </p>
            )}

            {(uploadError || formErrors.image) && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{uploadError || formErrors.image}</span>
              </div>
            )}

            {thumbnails.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {thumbnails.map((item, idx) => (
                  <div
                    key={item.id}
                    className="group relative overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-200 dark:bg-neutral-800"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden">
                      <ThumbnailPreviewImg
                        src={item.previewUrl}
                        alt={`Thumbnail ${idx + 1}`}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1 bg-white/95 dark:bg-neutral-900/95 px-2 py-1 text-[10px]">
                      <span className="font-bold text-neutral-700 dark:text-neutral-200">
                        {idx === 0 ? 'Utama' : `Slide #${idx + 1}`}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveThumbnail(idx, 'left')}
                          disabled={idx === 0}
                          aria-label="Geser Kiri"
                          className="rounded p-0.5 text-neutral-500 hover:text-neutral-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveThumbnail(idx, 'right')}
                          disabled={idx === thumbnails.length - 1}
                          aria-label="Geser Kanan"
                          className="rounded p-0.5 text-neutral-500 hover:text-neutral-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeThumbnail(item.id)}
                          aria-label="Hapus gambar"
                          className="rounded p-0.5 text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2.5 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 bg-white/60 dark:bg-neutral-900/40 px-3 py-3 text-xs text-neutral-500 dark:text-neutral-400">
                <ImageIcon className="h-4 w-4 shrink-0 opacity-60" />
                <span>
                  Belum ada foto dipilih — thumbnail tidak wajib, Anda bisa langsung menerbitkan atau menambahkan hingga 4 foto (otomatis tampil sliding di artikel).
                </span>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 mb-1">
                Keterangan / Caption Foto (Opsional)
              </label>
              <input
                type="text"
                value={imageCaption}
                onChange={(e) => setImageCaption(e.target.value)}
                placeholder="Tulis keterangan foto atau kredit fotografer jika diperlukan..."
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-800 dark:text-neutral-200 focus:border-[#C81E1E] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
              Tags / Topik (Opsional — boleh dikosongkan, pisahkan dengan koma)
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="Opsional, contoh: #Nasional, #Ekonomi"
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
            />
          </div>

          {/* Rich Text Editor */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-lg border border-b-0 border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800/80 px-3 py-2">
              <span className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300">
                Isi Naskah Berita *
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={isRewriting || isSubmitting}
                  onClick={handleRewriteBody}
                  title="Tulis ulang (parafrase) naskah berita yang ditempel dengan gaya jurnalistik"
                  className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#C81E1E] to-[#F97316] px-2.5 py-1 text-[11px] font-bold text-white shadow-xs hover:brightness-110 transition-all disabled:opacity-60 cursor-pointer"
                >
                  {isRewriting ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  <span>{isRewriting ? 'Menulis ulang...' : 'Tulis Ulang'}</span>
                </button>
                {previousBodyBeforeRewrite !== null && (
                  <button
                    type="button"
                    disabled={isRewriting}
                    onClick={handleUndoRewrite}
                    title="Kembalikan naskah sebelum ditulis ulang"
                    className="inline-flex items-center gap-1 rounded-md border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-900 px-2 py-1 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Kembalikan Asli</span>
                  </button>
                )}
                <span className="mx-0.5 h-4 w-px bg-neutral-300 dark:bg-neutral-700" aria-hidden="true" />
                <button
                  type="button"
                  title="Tebal (Bold) — Ctrl+B"
                  aria-label="Tebal (Bold)"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyInlineFormat('**', 'teks tebal')}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold text-neutral-700 dark:text-neutral-200 hover:bg-white dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Miring (Italic) — Ctrl+I"
                  aria-label="Miring (Italic)"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyInlineFormat('*', 'teks miring')}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold text-neutral-700 dark:text-neutral-200 hover:bg-white dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Subjudul (H2)"
                  aria-label="Subjudul (H2)"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyLinePrefixFormat('## ', 'Subjudul Bagian', 'heading')}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold text-neutral-700 dark:text-neutral-200 hover:bg-white dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                >
                  <Heading2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Kutipan (Quote)"
                  aria-label="Kutipan (Quote)"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyLinePrefixFormat('> ', 'Kutipan narasumber.', 'quote')}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold text-neutral-700 dark:text-neutral-200 hover:bg-white dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                >
                  <Quote className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Daftar Poin (Bullet List)"
                  aria-label="Daftar Poin"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyLinePrefixFormat('- ', 'Poin utama', 'list')}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold text-neutral-700 dark:text-neutral-200 hover:bg-white dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                >
                  <List className="h-3.5 w-3.5" />
                </button>
                <span className="mx-0.5 h-4 w-px bg-neutral-300 dark:bg-neutral-700" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() =>
                    setEditorMode((prev) => (prev === 'write' ? 'preview' : 'write'))
                  }
                  title={
                    editorMode === 'preview'
                      ? 'Kembali ke mode tulis'
                      : 'Lihat pratinjau hasil format berita'
                  }
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    editorMode === 'preview'
                      ? 'bg-[#C81E1E] text-white'
                      : 'border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-700'
                  }`}
                >
                  {editorMode === 'preview' ? (
                    <>
                      <PenLine className="h-3 w-3" />
                      <span>Tulis</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3 w-3" />
                      <span>Pratinjau</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            {editorMode === 'write' ? (
              <textarea
                ref={bodyTextareaRef}
                rows={10}
                value={body}
                disabled={isRewriting}
                onKeyDown={handleEditorKeyDown}
                onChange={(e) => {
                  setBody(e.target.value);
                  setFormErrors((prev) => ({ ...prev, body: '' }));
                  if (rewriteError) setRewriteError(null);
                }}
                placeholder="Tulis atau tempel naskah berita di sini. Sorot teks lalu klik Bold / Italic, atau klik H2 / Quote / Poin untuk memformat baris..."
                className={`w-full rounded-b-lg border bg-neutral-50 dark:bg-neutral-900 p-3.5 text-sm leading-relaxed text-neutral-900 dark:text-white focus:outline-none disabled:opacity-70 ${
                  formErrors.body
                    ? 'border-rose-500'
                    : 'border-neutral-200 dark:border-neutral-700 focus:border-[#C81E1E]'
                }`}
              />
            ) : (
              <div
                className={`min-h-[248px] w-full rounded-b-lg border bg-white dark:bg-neutral-900 p-4 text-sm leading-relaxed text-neutral-800 dark:text-neutral-200 ${
                  formErrors.body
                    ? 'border-rose-500'
                    : 'border-neutral-200 dark:border-neutral-700'
                }`}
              >
                {body.trim() ? (
                  <RichArticleContent
                    paragraphs={serializeEditorBodyToContent(body)}
                    className="space-y-4"
                  />
                ) : (
                  <p className="text-xs italic text-neutral-400">
                    Belum ada teks untuk dipratinjau. Klik tombol &quot;Tulis&quot; untuk mulai menulis naskah.
                  </p>
                )}
              </div>
            )}
            <p className="mt-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              Format cepat: <code className="rounded bg-neutral-200/70 dark:bg-neutral-800 px-1 font-mono text-[10px]">**tebal**</code> ·{' '}
              <code className="rounded bg-neutral-200/70 dark:bg-neutral-800 px-1 font-mono text-[10px]">*miring*</code> ·{' '}
              <code className="rounded bg-neutral-200/70 dark:bg-neutral-800 px-1 font-mono text-[10px]">## H2</code> ·{' '}
              <code className="rounded bg-neutral-200/70 dark:bg-neutral-800 px-1 font-mono text-[10px]">&gt; kutipan</code> ·{' '}
              <code className="rounded bg-neutral-200/70 dark:bg-neutral-800 px-1 font-mono text-[10px]">- poin</code>
            </p>
            {rewriteError && (
              <div
                role="alert"
                className="mt-1.5 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{rewriteError}</span>
              </div>
            )}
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
              {primaryThumb && (
                <img
                  src={primaryThumb}
                  alt="Preview Swipe"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/60 to-black/20" />
              <div className="relative z-10 flex h-full flex-col justify-end p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
                  {category || 'KATEGORI BERITA'}
                </span>
                {subtitle.trim() && (
                  <p className="mt-1 text-[11px] font-semibold text-orange-200 line-clamp-1">
                    {subtitle.trim()}
                  </p>
                )}
                <p className="mt-0.5 font-editorial text-base font-bold leading-snug line-clamp-2">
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
