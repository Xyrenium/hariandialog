import React, { useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  Copy,
  Check,
  Download,
  ChevronLeft,
  ChevronRight,
  Instagram,
  FileText,
  FileArchive,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { Article, NewsCategory } from '../../types/news';
import { BrandLogo, CUSTOM_LOGO_PATH } from '../BrandLogo';
import { buildSmartSummary } from '../../utils/swipeSummary';

interface IgGeneratorPanelProps {
  articles: Article[];
  onNotify: (msg: string) => void;
}

const CATEGORY_HASHTAG_MAP: Record<NewsCategory, string> = {
  'BERITA DAERAH': '#BeritaDaerah',
  'HUKUM DAN KRIMINAL': '#HukumKriminal',
  NASIONAL: '#BeritaNasional',
  EKONOMI: '#EkonomiIndonesia',
  IBUKOTA: '#InfoIbukota',
  KESRA: '#Kesra',
  PENDIDIKAN: '#Pendidikan',
  OLAHRAGA: '#Olahraga',
  'SERBA SERBI': '#SerbaSerbi',
};

const SLIDE_3_MESSAGE =
  'Dapatkan berita terkini di hariandialog.co.id -- Menyuarakan Hati Nurani Rakyat dengan Nilai Pancasila';

function formatConvertDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function cleanPlainText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateTextCleanly(text: string, maxChars: number): string {
  const cleaned = cleanPlainText(text);
  if (cleaned.length <= maxChars) return cleaned;
  const sliced = cleaned.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}...`;
}

function normalizeHashtagToken(raw: string): string | null {
  const cleaned = raw.replace(/^#+/, '').trim();
  if (!cleaned) return null;
  const words = cleaned
    .split(/[^a-zA-Z0-9]+/)
    .map((w) => w.trim())
    .filter(Boolean);
  if (words.length === 0) return null;
  const joined = words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
  if (joined.length < 2) return null;
  return `#${joined.slice(0, 32)}`;
}

function buildExactThreeHashtags(article: Article): string[] {
  const result: string[] = [];
  const seenLower = new Set<string>();

  const pushUnique = (candidate: string | null) => {
    if (!candidate || result.length >= 3) return;
    const key = candidate.toLowerCase();
    if (!seenLower.has(key)) {
      seenLower.add(key);
      result.push(candidate);
    }
  };

  if (Array.isArray(article.tags)) {
    for (const tag of article.tags) {
      pushUnique(normalizeHashtagToken(String(tag)));
      if (result.length >= 3) break;
    }
  }

  pushUnique(CATEGORY_HASHTAG_MAP[article.category] || '#BeritaNasional');

  for (const fallback of ['#HarianDialog', '#BeritaTerkini', '#IndonesiaUpdate']) {
    pushUnique(fallback);
    if (result.length >= 3) break;
  }

  return result.slice(0, 3);
}

function buildArticleSummary(article: Article): string {
  const smart = buildSmartSummary(
    {
      title: article.title,
      subtitle: article.subtitle,
      content: article.content,
      fallbackText: article.swipeSummary || article.excerpt,
    },
    340
  );
  if (smart) return smart;

  const rawSummary =
    cleanPlainText(article.swipeSummary || '') ||
    cleanPlainText(article.excerpt || '') ||
    cleanPlainText((article.content || []).slice(0, 2).join(' ')) ||
    cleanPlainText((article.swipePoints || []).join('. '));

  return truncateTextCleanly(rawSummary || article.title, 340);
}

function buildDefaultCaption(article: Article): string {
  const summary =
    buildSmartSummary(
      {
        title: article.title,
        subtitle: article.subtitle,
        content: article.content,
        fallbackText: article.swipeSummary || article.excerpt,
      },
      260
    ) || truncateTextCleanly(buildArticleSummary(article), 260);
  const hashtags = buildExactThreeHashtags(article).join(' ');
  return `${article.title.trim()}\n\n${summary}\n\nBaca berita selengkapnya di hariandialog.co.id\n\n${hashtags}`;
}

interface LoadedExportImage {
  img: HTMLImageElement;
  cleanup?: () => void;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') {
          await img.decode();
        }
      } catch {
        // Ignore decode warning if image is already ready
      }
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function fetchAsObjectUrlImage(
  url: string,
  mode?: RequestMode
): Promise<LoadedExportImage | null> {
  try {
    const res = await fetch(url, mode ? { mode } : undefined);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    const objectUrl = URL.createObjectURL(blob);
    const img = await loadImageElement(objectUrl);
    if (!img) {
      URL.revokeObjectURL(objectUrl);
      return null;
    }
    return {
      img,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch {
    return null;
  }
}

async function loadExportImage(src: string): Promise<LoadedExportImage | null> {
  let cleanSrc = src.trim();
  if (!cleanSrc) return null;
  if (cleanSrc.startsWith('//')) {
    cleanSrc = `https:${cleanSrc}`;
  }

  if (cleanSrc.startsWith('data:') || cleanSrc.startsWith('blob:')) {
    const img = await loadImageElement(cleanSrc);
    return img ? { img } : null;
  }

  if (cleanSrc.startsWith('/')) {
    const loaded = await fetchAsObjectUrlImage(cleanSrc);
    if (loaded) return loaded;
    const fallbackImg = await loadImageElement(cleanSrc);
    return fallbackImg ? { img: fallbackImg } : null;
  }

  const direct = await fetchAsObjectUrlImage(cleanSrc, 'cors');
  if (direct) return direct;

  return fetchAsObjectUrlImage(`/api/proxy-image?url=${encodeURIComponent(cleanSrc)}`);
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dWidth: number,
  dHeight: number,
  focusX = 0.5,
  focusY = 0.4
): void {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  const targetRatio = dWidth / dHeight;
  const imgRatio = iw / ih;

  let sx = 0;
  let sy = 0;
  let sWidth = iw;
  let sHeight = ih;

  if (imgRatio > targetRatio) {
    sWidth = ih * targetRatio;
    sx = Math.max(0, (iw - sWidth) * focusX);
  } else if (imgRatio < targetRatio) {
    sHeight = iw / targetRatio;
    sy = Math.max(0, (ih - sHeight) * focusY);
  }

  ctx.drawImage(img, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);
}

function drawProportionalLogoBadge(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  x: number,
  y: number,
  options: {
    maxLogoW: number;
    maxLogoH: number;
    padX: number;
    padY: number;
    radius: number;
    centerHorizontally?: boolean;
  }
): { badgeX: number; badgeY: number; badgeW: number; badgeH: number } {
  const { maxLogoW, maxLogoH, padX, padY, radius, centerHorizontally } = options;

  if (
    logoImg &&
    (logoImg.naturalWidth || logoImg.width) &&
    (logoImg.naturalHeight || logoImg.height)
  ) {
    const natW = logoImg.naturalWidth || logoImg.width;
    const natH = logoImg.naturalHeight || logoImg.height;
    const scale = Math.min(maxLogoW / natW, maxLogoH / natH);
    const drawW = natW * scale;
    const drawH = natH * scale;
    const badgeW = drawW + padX * 2;
    const badgeH = drawH + padY * 2;
    const badgeX = centerHorizontally ? x - badgeW / 2 : x;

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(badgeX, y, badgeW, badgeH, radius);
    ctx.fill();

    ctx.drawImage(logoImg, badgeX + padX, y + padY, drawW, drawH);
    return { badgeX, badgeY: y, badgeW, badgeH };
  }

  const badgeW = 240;
  const badgeH = 76;
  const badgeX = centerHorizontally ? x - badgeW / 2 : x;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(badgeX, y, badgeW, badgeH, radius);
  ctx.fill();
  ctx.fillStyle = '#C81E1E';
  ctx.font = 'bold 28px Fraunces, Georgia, serif';
  ctx.fillText('Harian Dialog', badgeX + 24, y + 48);
  return { badgeX, badgeY: y, badgeW, badgeH };
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = testLine;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export const IgGeneratorPanel: React.FC<IgGeneratorPanelProps> = ({
  articles,
  onNotify,
}) => {
  const publishedArticles = useMemo(
    () => articles.filter((a) => a.status === 'published'),
    [articles]
  );
  const selectableArticles =
    publishedArticles.length > 0 ? publishedArticles : articles;

  const [selectedArticleId, setSelectedArticleId] = useState<string>(
    selectableArticles[0]?.id || ''
  );
  const [activeSlide, setActiveSlide] = useState<number>(0);
  const [captionText, setCaptionText] = useState<string>('');
  const [isDownloadingPng, setIsDownloadingPng] = useState(false);
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (
      selectableArticles.length > 0 &&
      !selectableArticles.some((a) => a.id === selectedArticleId)
    ) {
      setSelectedArticleId(selectableArticles[0].id);
    }
  }, [selectableArticles, selectedArticleId]);

  const selectedArticle =
    selectableArticles.find((a) => a.id === selectedArticleId) ||
    selectableArticles[0] ||
    null;

  useEffect(() => {
    if (selectedArticle) {
      setCaptionText(buildDefaultCaption(selectedArticle));
    } else {
      setCaptionText('');
    }
  }, [selectedArticle?.id]);

  const displayHeadline = selectedArticle?.title || '';
  const displaySubtitle = (selectedArticle?.subtitle || '').trim();
  const displayCategory = selectedArticle?.category || 'BERITA';
  const displayImageUrl =
    selectedArticle?.imageUrl ||
    (Array.isArray(selectedArticle?.imageUrls)
      ? selectedArticle.imageUrls[0]
      : '') ||
    '';
  const displaySummary = useMemo(
    () => (selectedArticle ? buildArticleSummary(selectedArticle) : ''),
    [selectedArticle]
  );
  const displayHashtags = useMemo(
    () => (selectedArticle ? buildExactThreeHashtags(selectedArticle) : []),
    [selectedArticle]
  );

  const handleCopyCaption = async () => {
    if (!captionText.trim()) return;
    try {
      await navigator.clipboard.writeText(captionText);
      setCopied(true);
      onNotify('Caption Instagram & 3 hashtag disalin ke clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg(
        'Browser memblokir akses clipboard otomatis. Salin teks langsung dari kotak caption.'
      );
    }
  };

  const renderSlideToBlob = async (
    slideIdx: 0 | 1 | 2,
    photoLoaded: LoadedExportImage | null,
    logoLoaded: LoadedExportImage | null
  ): Promise<Blob> => {
    const canvas = document.createElement('canvas');
    const width = 1080;
    const height = 1350;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas browser tidak mendukung ekspor gambar.');
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#991B1B');
    grad.addColorStop(0.52, '#C81E1E');
    grad.addColorStop(1, '#F97316');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const convertDateLabel = formatConvertDate(new Date());

    if (slideIdx === 0) {
      if (photoLoaded) {
        drawImageCover(ctx, photoLoaded.img, 0, 0, width, height, 0.5, 0.4);
        const scrim = ctx.createLinearGradient(0, 0, 0, height);
        scrim.addColorStop(0, 'rgba(153, 27, 27, 0.30)');
        scrim.addColorStop(0.45, 'rgba(17, 24, 39, 0.52)');
        scrim.addColorStop(1, 'rgba(10, 10, 15, 0.95)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, width, height);
      } else {
        const subtleScrim = ctx.createLinearGradient(0, height * 0.35, 0, height);
        subtleScrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
        subtleScrim.addColorStop(1, 'rgba(17, 24, 39, 0.48)');
        ctx.fillStyle = subtleScrim;
        ctx.fillRect(0, 0, width, height);
      }

      const badge = drawProportionalLogoBadge(ctx, logoLoaded?.img || null, 72, 68, {
        maxLogoW: 230,
        maxLogoH: 64,
        padX: 20,
        padY: 14,
        radius: 14,
      });

      const categoryLabel = displayCategory.toUpperCase().slice(0, 22);
      ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
      const catTextWidth = ctx.measureText(categoryLabel).width;
      const catPillW = Math.max(140, Math.round(catTextWidth + 44));
      const catPillH = 48;
      const catPillX = width - 72 - catPillW;
      const catPillY = Math.round(badge.badgeY + (badge.badgeH - catPillH) / 2);
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.roundRect(catPillX, catPillY, catPillW, catPillH, 8);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(categoryLabel, catPillX + 22, catPillY + catPillH / 2 + 1);
      ctx.textBaseline = 'alphabetic';

      let fontSize = 56;
      let lineHeight = 68;
      ctx.font = `bold ${fontSize}px Fraunces, Georgia, serif`;
      let lines = wrapTextLines(ctx, displayHeadline, width - 144);
      if (lines.length >= 5) {
        fontSize = 48;
        lineHeight = 60;
        ctx.font = `bold ${fontSize}px Fraunces, Georgia, serif`;
        lines = wrapTextLines(ctx, displayHeadline, width - 144);
      }
      if (lines.length >= 7) {
        fontSize = 42;
        lineHeight = 52;
        ctx.font = `bold ${fontSize}px Fraunces, Georgia, serif`;
        lines = wrapTextLines(ctx, displayHeadline, width - 144).slice(0, 7);
      }

      const subFontSize = 28;
      const subLineHeight = 36;
      let subLines: string[] = [];
      if (displaySubtitle) {
        ctx.font = `600 ${subFontSize}px "Plus Jakarta Sans", sans-serif`;
        subLines = wrapTextLines(ctx, displaySubtitle, width - 144).slice(0, 2);
      }

      const footerBaselineY = height - 64;
      const lastLineY = footerBaselineY - 56;
      const firstLineY = Math.max(
        subLines.length > 0 ? 340 : 280,
        lastLineY - (lines.length - 1) * lineHeight
      );

      if (subLines.length > 0) {
        const subLastLineY = firstLineY - fontSize - 8;
        const subFirstLineY = subLastLineY - (subLines.length - 1) * subLineHeight;

        ctx.fillStyle = '#F97316';
        ctx.fillRect(72, subFirstLineY - subFontSize - 22, 112, 8);

        ctx.fillStyle = '#FED7AA';
        ctx.font = `600 ${subFontSize}px "Plus Jakarta Sans", sans-serif`;
        subLines.forEach((sl, si) => {
          ctx.fillText(sl, 72, subFirstLineY + si * subLineHeight);
        });
      } else {
        ctx.fillStyle = '#F97316';
        ctx.fillRect(72, firstLineY - fontSize - 26, 112, 8);
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold ${fontSize}px Fraunces, Georgia, serif`;
      lines.forEach((l, i) => {
        ctx.fillText(l, 72, firstLineY + i * lineHeight);
      });

      ctx.fillStyle = '#FED7AA';
      ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`hariandialog.co.id · ${convertDateLabel}`, 72, footerBaselineY);
    } else if (slideIdx === 1) {
      // Slide 2: 1 Summary Card saja — bersih tanpa overlap
      const subtleScrim = ctx.createLinearGradient(0, height * 0.2, 0, height);
      subtleScrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
      subtleScrim.addColorStop(1, 'rgba(17, 24, 39, 0.45)');
      ctx.fillStyle = subtleScrim;
      ctx.fillRect(0, 0, width, height);

      const badge = drawProportionalLogoBadge(ctx, logoLoaded?.img || null, 72, 68, {
        maxLogoW: 200,
        maxLogoH: 56,
        padX: 16,
        padY: 12,
        radius: 12,
      });

      ctx.fillStyle = '#FED7AA';
      ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText('RINGKASAN BERITA', width - 72, badge.badgeY + badge.badgeH / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      const dividerY = badge.badgeY + badge.badgeH + 28;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(72, dividerY);
      ctx.lineTo(width - 72, dividerY);
      ctx.stroke();

      const cardX = 72;
      const cardW = width - 144;
      const textMaxW = cardW - 112;
      const zoneTop = dividerY + 48;
      const zoneBottom = height - 160;
      const maxZoneH = zoneBottom - zoneTop;

      let summaryFontSize = 38;
      let summaryLineHeight = 56;
      let summaryLines: string[] = [];

      const sizesToTry: [number, number][] = [
        [38, 56],
        [34, 50],
        [30, 44],
        [27, 40],
      ];

      for (const [fs, lh] of sizesToTry) {
        ctx.font = `600 ${fs}px "Plus Jakarta Sans", sans-serif`;
        const wrapped = wrapTextLines(ctx, displaySummary, textMaxW);
        const neededH = 148 + wrapped.length * lh;
        summaryFontSize = fs;
        summaryLineHeight = lh;
        summaryLines = wrapped;
        if (neededH <= maxZoneH) break;
      }

      const maxFitLines = Math.max(4, Math.floor((maxZoneH - 148) / summaryLineHeight));
      if (summaryLines.length > maxFitLines) {
        summaryLines = summaryLines.slice(0, maxFitLines);
        const last = summaryLines[summaryLines.length - 1];
        summaryLines[summaryLines.length - 1] = `${last.replace(/[.…]+$/, '')}...`;
      }

      const cardH = Math.min(maxZoneH, Math.max(360, 148 + summaryLines.length * summaryLineHeight));
      const cardY = Math.round(zoneTop + (maxZoneH - cardH) / 2);

      ctx.fillStyle = 'rgba(17, 24, 39, 0.36)';
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 24);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#F97316';
      ctx.fillRect(cardX + 56, cardY + 52, 84, 6);

      ctx.fillStyle = '#FED7AA';
      ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(displayCategory.toUpperCase(), cardX + 56, cardY + 92);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 ${summaryFontSize}px "Plus Jakarta Sans", sans-serif`;
      summaryLines.forEach((line, idx) => {
        ctx.fillText(line, cardX + 56, cardY + 148 + idx * summaryLineHeight);
      });

      ctx.fillStyle = '#FDBA74';
      ctx.fillRect(72, height - 116, 160, 6);
      ctx.fillStyle = '#F3F4F6';
      ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        `hariandialog.co.id · Slide 2/3 · ${convertDateLabel}`,
        72,
        height - 64
      );
    } else {
      // Slide 3: Pesan Penutup Resmi Harian Dialog
      const subtleScrim = ctx.createLinearGradient(0, height * 0.2, 0, height);
      subtleScrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
      subtleScrim.addColorStop(1, 'rgba(17, 24, 39, 0.45)');
      ctx.fillStyle = subtleScrim;
      ctx.fillRect(0, 0, width, height);

      const badge = drawProportionalLogoBadge(
        ctx,
        logoLoaded?.img || null,
        width / 2,
        380,
        {
          maxLogoW: 280,
          maxLogoH: 96,
          padX: 28,
          padY: 18,
          radius: 18,
          centerHorizontally: true,
        }
      );

      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 46px Fraunces, Georgia, serif';
      const closingLines = wrapTextLines(ctx, SLIDE_3_MESSAGE, width - 180);
      const startY = badge.badgeY + badge.badgeH + 108;
      closingLines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, startY + idx * 64);
      });

      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(convertDateLabel, width / 2, startY + closingLines.length * 64 + 48);
      ctx.textAlign = 'left';
    }

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/png');
    });

    if (blob) return blob;

    const dataUrl = canvas.toDataURL('image/png');
    const res = await fetch(dataUrl);
    return res.blob();
  };

  const prepareAssets = async (needPhoto: boolean) => {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      try {
        await document.fonts.ready;
      } catch {
        // Proceed with fallback system fonts
      }
    }
    const [photoLoaded, logoLoaded] = await Promise.all([
      needPhoto && displayImageUrl ? loadExportImage(displayImageUrl) : Promise.resolve(null),
      loadExportImage(CUSTOM_LOGO_PATH),
    ]);
    return { photoLoaded, logoLoaded };
  };

  const handleDownloadSinglePng = async () => {
    if (!selectedArticle) {
      setErrorMsg('Pilih artikel terlebih dahulu sebelum mengunduh gambar.');
      return;
    }

    setIsDownloadingPng(true);
    setErrorMsg(null);
    let photoLoaded: LoadedExportImage | null = null;
    let logoLoaded: LoadedExportImage | null = null;

    try {
      const assets = await prepareAssets(activeSlide === 0);
      photoLoaded = assets.photoLoaded;
      logoLoaded = assets.logoLoaded;

      const blob = await renderSlideToBlob(
        activeSlide as 0 | 1 | 2,
        photoLoaded,
        logoLoaded
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `harian-dialog-ig-4x5-slide-${activeSlide + 1}.png`;
      link.href = url;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2500);

      if (activeSlide === 0 && displayImageUrl && !photoLoaded) {
        onNotify(
          'Slide 1 diunduh tanpa foto latar karena URL foto sumber gagal diakses.'
        );
      } else {
        onNotify(`Gambar IG Post Slide ${activeSlide + 1} berhasil diunduh.`);
      }
    } catch {
      setErrorMsg('Gagal mengekspor gambar PNG. Coba ulangi beberapa saat lagi.');
    } finally {
      photoLoaded?.cleanup?.();
      logoLoaded?.cleanup?.();
      setIsDownloadingPng(false);
    }
  };

  const handleDownloadCompleteZip = async () => {
    if (!selectedArticle) {
      setErrorMsg('Pilih artikel terlebih dahulu sebelum mengunduh paket ZIP.');
      return;
    }

    setIsDownloadingZip(true);
    setErrorMsg(null);
    let photoLoaded: LoadedExportImage | null = null;
    let logoLoaded: LoadedExportImage | null = null;

    try {
      const assets = await prepareAssets(true);
      photoLoaded = assets.photoLoaded;
      logoLoaded = assets.logoLoaded;

      const [slide1Blob, slide2Blob, slide3Blob] = await Promise.all([
        renderSlideToBlob(0, photoLoaded, logoLoaded),
        renderSlideToBlob(1, null, logoLoaded),
        renderSlideToBlob(2, null, logoLoaded),
      ]);

      const zip = new JSZip();
      zip.file('slide-1-cover.png', slide1Blob);
      zip.file('slide-2-ringkasan.png', slide2Blob);
      zip.file('slide-3-penutup.png', slide3Blob);

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const safeSlug = (selectedArticle.slug || selectedArticle.id || 'artikel')
        .replace(/[^a-zA-Z0-9-_]/g, '-')
        .slice(0, 48);

      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.download = `harian-dialog-ig-${safeSlug}.zip`;
      link.href = url;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);

      if (displayImageUrl && !photoLoaded) {
        onNotify(
          'Paket lengkap (.zip) diunduh tanpa foto latar Slide 1 karena URL foto sumber gagal diakses.'
        );
      } else {
        onNotify('Paket lengkap 3 slide IG Post (.zip) berhasil diunduh.');
      }
    } catch {
      setErrorMsg('Gagal membuat file ZIP carousel. Coba ulangi beberapa saat lagi.');
    } finally {
      photoLoaded?.cleanup?.();
      logoLoaded?.cleanup?.();
      setIsDownloadingZip(false);
    }
  };

  const previewDateLabel = formatConvertDate();

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left Controls */}
      <div className="xl:col-span-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 space-y-5">
        <div className="border-b border-neutral-200 dark:border-neutral-800 pb-3">
          <div className="flex items-center gap-2">
            <Instagram className="h-4 w-4 text-[#C81E1E]" />
            <h2 className="text-base font-bold text-neutral-900 dark:text-white">
              Generator Artikel ke IG Post
            </h2>
          </div>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Pilih artikel portal untuk langsung melihat preview 3 slide carousel 4:5 dan caption dengan 3 hashtag.
          </p>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
            Pilih Artikel Portal
          </label>
          {selectableArticles.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 p-3 text-xs text-neutral-500">
              Belum ada artikel tersimpan. Buat artikel baru terlebih dahulu di menu Editor.
            </div>
          ) : (
            <select
              value={selectedArticleId}
              onChange={(e) => {
                setSelectedArticleId(e.target.value);
                setErrorMsg(null);
              }}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2.5 text-xs font-medium text-neutral-900 dark:text-white"
            >
              {selectableArticles.map((art) => (
                <option key={art.id} value={art.id}>
                  [{art.category}] {art.title}
                </option>
              ))}
            </select>
          )}
        </div>

        {selectedArticle && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              3 Hashtag Wajib:
            </span>
            {displayHashtags.map((tag) => (
              <span
                key={tag}
                className="rounded bg-orange-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#C81E1E] dark:text-orange-300"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="space-y-2 border-t border-neutral-200 dark:border-neutral-800 pt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-900 dark:text-white">
              <FileText className="h-3.5 w-3.5 text-[#F97316]" />
              <span>Caption Instagram & 3 Hashtag</span>
            </div>
            <button
              type="button"
              disabled={!captionText.trim()}
              onClick={handleCopyCaption}
              className="inline-flex items-center gap-1 rounded-md bg-neutral-900 dark:bg-neutral-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#C81E1E] transition-colors cursor-pointer disabled:opacity-50"
            >
              {copied ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>{copied ? 'Tersalin' : 'Copy Caption'}</span>
            </button>
          </div>
          <textarea
            rows={8}
            value={captionText}
            onChange={(e) => setCaptionText(e.target.value)}
            placeholder="Pilih artikel di atas untuk menampilkan caption otomatis..."
            className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 p-3 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300"
          />
        </div>
      </div>

      {/* Right Preview & Canvas Downloads */}
      <div className="xl:col-span-7 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 flex flex-col items-center justify-between gap-4">
        <div className="w-full flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
          <div>
            <p className="text-sm font-bold text-neutral-900 dark:text-white">
              Preview Carousel Instagram
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Format 4:5 · Slide {activeSlide + 1} dari 3
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isDownloadingPng || isDownloadingZip || !selectedArticle}
              onClick={handleDownloadSinglePng}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-xs font-bold text-neutral-800 dark:text-neutral-100 hover:border-[#C81E1E] hover:text-[#C81E1E] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isDownloadingPng ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{isDownloadingPng ? 'Menyiapkan...' : 'Download Slide Ini (PNG)'}</span>
            </button>
            <button
              type="button"
              disabled={isDownloadingZip || isDownloadingPng || !selectedArticle}
              onClick={handleDownloadCompleteZip}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C81E1E] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isDownloadingZip ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileArchive className="h-3.5 w-3.5" />
              )}
              <span>
                {isDownloadingZip
                  ? 'Mengemas ZIP...'
                  : 'Download Lengkap (.zip)'}
              </span>
            </button>
          </div>
        </div>

        <div className="w-full max-w-[380px] rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0B0F19] shadow-lg overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-neutral-100 dark:border-neutral-800">
            <div className="flex items-center gap-2.5">
              <BrandLogo size="xs" onDark />
              <div>
                <p className="text-xs font-bold text-neutral-900 dark:text-white leading-none">
                  hariandialog
                </p>
                <p className="text-[10px] text-neutral-500">hariandialog.co.id</p>
              </div>
            </div>
            <span className="font-mono-tabular text-[11px] font-semibold text-neutral-400">
              {activeSlide + 1}/3
            </span>
          </div>

          <div className="relative w-full aspect-[4/5] overflow-hidden bg-gradient-to-br from-[#991B1B] via-[#C81E1E] to-[#F97316] text-white">
            {activeSlide === 0 && (
              <>
                {displayImageUrl && (
                  <img
                    src={displayImageUrl}
                    alt={displayHeadline}
                    className="absolute inset-0 h-full w-full object-cover object-[50%_40%]"
                  />
                )}
                <div
                  className={`absolute inset-0 ${
                    displayImageUrl
                      ? 'bg-gradient-to-t from-black/95 via-black/50 to-[#991B1B]/30'
                      : 'bg-gradient-to-t from-black/45 via-transparent to-transparent'
                  }`}
                />
                <div className="relative z-10 flex h-full flex-col justify-between p-5">
                  <div className="flex items-center justify-between gap-2">
                    <BrandLogo size="sm" onDark />
                    <span className="rounded bg-[#F97316] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                      {displayCategory}
                    </span>
                  </div>

                  <div>
                    <div className="mb-3 h-1 w-14 bg-[#F97316]" />
                    {displaySubtitle && (
                      <p className="mb-1.5 text-xs sm:text-[13px] font-semibold leading-snug text-orange-200 line-clamp-2">
                        {displaySubtitle}
                      </p>
                    )}
                    <h3 className="font-editorial text-xl sm:text-2xl font-bold leading-tight text-white [text-wrap:balance]">
                      {displayHeadline || 'Pilih artikel di panel kiri'}
                    </h3>
                    <p className="mt-3 text-[11px] font-semibold tracking-wide text-orange-200">
                      hariandialog.co.id · {previewDateLabel}
                    </p>
                  </div>
                </div>
              </>
            )}

            {activeSlide === 1 && (
              <div className="relative z-10 flex h-full flex-col justify-between bg-gradient-to-b from-transparent to-black/35 p-6">
                <div className="flex items-center justify-between border-b border-white/20 pb-3 shrink-0">
                  <BrandLogo size="xs" onDark />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-orange-200">
                    Ringkasan Berita
                  </span>
                </div>

                <div className="my-auto py-3">
                  <div className="rounded-2xl border border-white/15 bg-black/30 p-5 backdrop-blur-xs">
                    <div className="mb-2.5 h-1 w-10 bg-[#F97316]" />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-orange-200 mb-2">
                      {displayCategory}
                    </p>
                    <p className="text-[13px] sm:text-sm font-medium leading-relaxed text-white line-clamp-[9]">
                      {displaySummary || 'Belum ada ringkasan berita.'}
                    </p>
                  </div>
                </div>

                <p className="text-[11px] text-white/85 shrink-0">
                  hariandialog.co.id · Slide 2/3 · {previewDateLabel}
                </p>
              </div>
            )}

            {activeSlide === 2 && (
              <div className="relative z-10 flex h-full flex-col items-center justify-center bg-gradient-to-b from-transparent to-black/35 p-7 text-center">
                <BrandLogo size="md" onDark className="shadow-lg" />
                <h3 className="mt-6 font-editorial text-lg sm:text-xl font-bold leading-relaxed text-white [text-wrap:balance]">
                  {SLIDE_3_MESSAGE}
                </h3>
                <p className="mt-5 text-[11px] text-white/80">{previewDateLabel}</p>
              </div>
            )}

            <button
              type="button"
              aria-label="Slide Sebelumnya"
              onClick={() => setActiveSlide((s) => (s + 2) % 3)}
              className="absolute left-2 top-1/2 -translate-y-1/2 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/80 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Slide Berikutnya"
              onClick={() => setActiveSlide((s) => (s + 1) % 3)}
              className="absolute right-2 top-1/2 -translate-y-1/2 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/80 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-1.5 py-2.5">
            {[0, 1, 2].map((idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Pilih Slide ${idx + 1}`}
                onClick={() => setActiveSlide(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  activeSlide === idx
                    ? 'w-5 bg-[#C81E1E]'
                    : 'w-1.5 bg-neutral-300 dark:bg-neutral-700'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
