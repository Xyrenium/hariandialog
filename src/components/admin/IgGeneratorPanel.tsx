import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  Download,
  ChevronLeft,
  ChevronRight,
  Instagram,
  FileText,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { Article, IgGeneratedContent } from '../../types/news';
import { BrandLogo, CUSTOM_LOGO_PATH } from '../BrandLogo';
import { cmsService } from '../../services/cmsService';

interface IgGeneratorPanelProps {
  articles: Article[];
  onNotify: (msg: string) => void;
}

type AspectMode = '4:5' | '1:1';
type IgTheme = 'crimson' | 'charcoal' | 'orange';

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export const IgGeneratorPanel: React.FC<IgGeneratorPanelProps> = ({
  articles,
  onNotify,
}) => {
  const publishedArticles = articles.filter((a) => a.status === 'published');
  const selectableArticles = publishedArticles.length > 0 ? publishedArticles : articles;

  const [sourceMode, setSourceMode] = useState<'article' | 'custom'>(
    selectableArticles.length > 0 ? 'article' : 'custom'
  );
  const [selectedArticleId, setSelectedArticleId] = useState<string>(
    selectableArticles[0]?.id || ''
  );
  const [customTitle, setCustomTitle] = useState('');
  const [customText, setCustomText] = useState('');
  const [aspectMode, setAspectMode] = useState<AspectMode>('4:5');
  const [theme, setTheme] = useState<IgTheme>('crimson');
  const [activeSlide, setActiveSlide] = useState<number>(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<
    (IgGeneratedContent & { warningMessage?: string }) | null
  >(null);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (selectableArticles.length > 0 && !selectableArticles.some((a) => a.id === selectedArticleId)) {
      setSelectedArticleId(selectableArticles[0].id);
    }
  }, [selectableArticles, selectedArticleId]);

  const selectedArticle =
    selectableArticles.find((a) => a.id === selectedArticleId) || selectableArticles[0];

  const baseInput =
    sourceMode === 'article' && selectedArticle
      ? {
          title: selectedArticle.title,
          category: selectedArticle.category,
          imageUrl: selectedArticle.imageUrl || '',
          points: selectedArticle.swipePoints,
          summary: selectedArticle.swipeSummary,
          content: selectedArticle.content.join(' '),
          tags: selectedArticle.tags,
        }
      : {
          title: customTitle.trim(),
          category: 'BERITA TERKINI',
          imageUrl: '',
          points: customText
            .split(/(?<=[.!?])\s+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 3),
          summary: customText.trim(),
          content: customText.trim(),
          tags: ['#HarianDialog'],
        };

  const displayHeadline = aiResult?.visualHeadline || baseInput.title;
  const displayPoints =
    aiResult && aiResult.keyPoints.length > 0 ? aiResult.keyPoints : baseInput.points;
  const generatedCaption = aiResult
    ? `${aiResult.caption}\n\n${aiResult.hashtags.join(' ')}`
    : baseInput.title
    ? `${baseInput.title}\n\n${baseInput.summary}\n\n${baseInput.tags.join(' ')}`
    : '';

  const handleGenerate = async () => {
    setErrorMsg(null);
    if (!baseInput.title.trim() || (!baseInput.content.trim() && !baseInput.summary.trim())) {
      setErrorMsg(
        sourceMode === 'article'
          ? 'Pilih artikel yang tersedia atau masukkan teks berita di tab "Tempel Teks Berita".'
          : 'Judul berita dan teks berita wajib diisi sebelum memproses konten IG.'
      );
      return;
    }

    setIsGenerating(true);
    setActiveSlide(0);
    try {
      const result = await cmsService.generateIgContent({
        title: baseInput.title,
        category: baseInput.category,
        content: baseInput.content,
        summary: baseInput.summary,
        tags: baseInput.tags,
      });
      setAiResult(result);
      if (result.source === 'gemini') {
        onNotify('Konten IG Post & caption berhasil dibuat menggunakan Gemini AI.');
      } else if (result.warningMessage) {
        onNotify(result.warningMessage);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat konten Instagram.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyCaption = async () => {
    if (!generatedCaption) return;
    try {
      await navigator.clipboard.writeText(generatedCaption);
      setCopied(true);
      onNotify('Caption Instagram & hashtag disalin ke clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg('Browser memblokir akses clipboard otomatis. Salin teks langsung dari kotak caption.');
    }
  };

  const handleDownloadImage = async () => {
    if (!displayHeadline.trim()) {
      setErrorMsg('Isi atau pilih berita terlebih dahulu sebelum mengunduh gambar.');
      return;
    }

    setIsDownloading(true);
    setErrorMsg(null);
    const canvas = canvasRef.current || document.createElement('canvas');
    canvasRef.current = canvas;
    const width = 1080;
    const height = aspectMode === '4:5' ? 1350 : 1080;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setIsDownloading(false);
      setErrorMsg('Canvas browser tidak mendukung ekspor gambar.');
      return;
    }

    const bgColors: Record<IgTheme, [string, string]> = {
      crimson: ['#7F1D1D', '#111827'],
      charcoal: ['#111827', '#1E293B'],
      orange: ['#C2410C', '#111827'],
    };

    const [photoImg, logoImg] = await Promise.all([
      loadImageSafe(baseInput.imageUrl),
      loadImageSafe(CUSTOM_LOGO_PATH),
    ]);

    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, bgColors[theme][0]);
    grad.addColorStop(1, bgColors[theme][1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (photoImg && activeSlide === 0) {
      const scale = Math.max(width / photoImg.width, height / photoImg.height);
      const w = photoImg.width * scale;
      const h = photoImg.height * scale;
      ctx.drawImage(photoImg, (width - w) / 2, (height - h) / 2, w, h);
      const scrim = ctx.createLinearGradient(0, height * 0.2, 0, height);
      scrim.addColorStop(0, 'rgba(0,0,0,0.2)');
      scrim.addColorStop(1, 'rgba(10,10,15,0.95)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(72, 68, 250, 96, 14);
    ctx.fill();

    if (logoImg) {
      ctx.drawImage(logoImg, 88, 78, 218, 76);
    } else {
      ctx.fillStyle = '#C81E1E';
      ctx.font = 'bold 36px Georgia, serif';
      ctx.fillText('dialog', 102, 126);
    }

    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.roundRect(width - 330, 84, 258, 48, 8);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(baseInput.category.slice(0, 18), width - 310, 115);

    if (activeSlide === 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 54px Georgia, serif';
      const words = displayHeadline.split(' ');
      let line = '';
      const lines: string[] = [];
      for (const word of words) {
        const testLine = line + word + ' ';
        if (ctx.measureText(testLine).width > width - 144) {
          lines.push(line.trim());
          line = word + ' ';
        } else {
          line = testLine;
        }
      }
      if (line) lines.push(line.trim());

      const startY = height - 200 - lines.length * 66;
      lines.forEach((l, i) => {
        ctx.fillText(l, 72, startY + i * 66);
      });
    } else if (activeSlide === 1) {
      ctx.fillStyle = '#FDBA74';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('POIN UTAMA', 72, 240);

      let yCursor = 310;
      displayPoints.slice(0, 3).forEach((pt, idx) => {
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.roundRect(72, yCursor, width - 144, 220, 18);
        ctx.fill();

        ctx.fillStyle = '#F97316';
        ctx.font = 'bold 28px monospace';
        ctx.fillText(`0${idx + 1}`, 104, yCursor + 54);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 32px sans-serif';
        const words = pt.split(' ');
        let line = '';
        let lineY = yCursor + 104;
        for (const word of words) {
          const test = line + word + ' ';
          if (ctx.measureText(test).width > width - 216) {
            ctx.fillText(line.trim(), 104, lineY);
            line = word + ' ';
            lineY += 42;
          } else {
            line = test;
          }
        }
        if (line) ctx.fillText(line.trim(), 104, lineY);
        yCursor += 250;
      });
    } else {
      ctx.fillStyle = '#FDBA74';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('BACA ARTIKEL LENGKAP', 72, height / 2 - 90);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 54px Georgia, serif';
      ctx.fillText('Dapatkan Berita Terkini', 72, height / 2 - 10);
      ctx.fillText('di hariandialog.co.id', 72, height / 2 + 60);
    }

    ctx.fillStyle = '#F97316';
    ctx.fillRect(72, height - 116, 180, 6);
    ctx.fillStyle = '#E5E7EB';
    ctx.font = '600 24px sans-serif';
    ctx.fillText(
      `hariandialog.co.id · Slide ${activeSlide + 1}/3 (${width}×${height}px)`,
      72,
      height - 64
    );

    const link = document.createElement('a');
    link.download = `harian-dialog-ig-${aspectMode.replace(':', 'x')}-slide-${
      activeSlide + 1
    }.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setIsDownloading(false);
    onNotify(
      `Gambar IG Post (${width}×${height}px) Slide ${activeSlide + 1} berhasil diunduh.`
    );
  };

  const themeBg = {
    crimson: 'from-[#991B1B] via-[#1E293B] to-[#0B0F19]',
    charcoal: 'from-[#111827] via-[#1F2937] to-[#090D16]',
    orange: 'from-[#C2410C] via-[#1E293B] to-[#0B0F19]',
  }[theme];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left Controls */}
      <div className="xl:col-span-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 space-y-5">
        <div className="border-b border-neutral-200 dark:border-neutral-800 pb-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Instagram className="h-4 w-4 text-[#C81E1E]" />
              <h2 className="text-base font-bold text-neutral-900 dark:text-white">
                Generator Artikel ke IG Post
              </h2>
            </div>
            {aiResult && (
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                  aiResult.source === 'gemini'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {aiResult.source === 'gemini' ? 'Gemini AI' : 'Ringkasan Lokal'}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Menyusun headline visual, poin carousel, caption, dan hashtag dari artikel nyata Anda.
          </p>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {aiResult?.warningMessage && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{aiResult.warningMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 p-1">
          <button
            type="button"
            onClick={() => {
              setSourceMode('article');
              setAiResult(null);
              setErrorMsg(null);
            }}
            className={`rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
              sourceMode === 'article'
                ? 'bg-white dark:bg-[#1E293B] text-neutral-900 dark:text-white shadow-xs'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            Pilih Artikel Tersimpan
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceMode('custom');
              setAiResult(null);
              setErrorMsg(null);
            }}
            className={`rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
              sourceMode === 'custom'
                ? 'bg-white dark:bg-[#1E293B] text-neutral-900 dark:text-white shadow-xs'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            Tempel Teks Berita
          </button>
        </div>

        {sourceMode === 'article' ? (
          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
              Pilih Artikel Portal
            </label>
            {selectableArticles.length === 0 ? (
              <div className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 p-3 text-xs text-neutral-500">
                Belum ada artikel tersimpan. Buat artikel baru di Editor atau gunakan tab "Tempel Teks Berita".
              </div>
            ) : (
              <select
                value={selectedArticleId}
                onChange={(e) => {
                  setSelectedArticleId(e.target.value);
                  setAiResult(null);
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
        ) : (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                Judul Berita *
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => {
                  setCustomTitle(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Masukkan judul berita..."
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                Tempel Teks Berita *
              </label>
              <textarea
                rows={4}
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Tempel paragraf berita yang akan dirangkum menjadi carousel IG..."
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 p-3 text-xs leading-relaxed text-neutral-900 dark:text-white"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
              Ukuran Ekspor IG
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['4:5', '1:1'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAspectMode(r)}
                  className={`rounded-lg border py-2 font-mono-tabular text-xs font-bold cursor-pointer ${
                    aspectMode === r
                      ? 'border-[#C81E1E] bg-[#C81E1E]/10 text-[#C81E1E] dark:text-orange-400'
                      : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
              Tema Warna
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['crimson', 'Merah'],
                  ['charcoal', 'Gelap'],
                  ['orange', 'Oranye'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTheme(key)}
                  className={`rounded-lg border py-2 text-[11px] font-semibold cursor-pointer ${
                    theme === key
                      ? 'border-[#C81E1E] bg-[#C81E1E]/10 text-[#C81E1E] dark:text-orange-400'
                      : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={isGenerating}
          onClick={handleGenerate}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C81E1E] to-[#F97316] px-5 py-3 text-xs font-bold text-white shadow-sm hover:brightness-110 transition-all disabled:opacity-60 cursor-pointer"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Menyusun Konten dengan Gemini AI...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Generate Konten Instagram</span>
            </>
          )}
        </button>

        <div className="space-y-2 border-t border-neutral-200 dark:border-neutral-800 pt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-900 dark:text-white">
              <FileText className="h-3.5 w-3.5 text-[#F97316]" />
              <span>Caption Instagram & Hashtag</span>
            </div>
            <button
              type="button"
              disabled={!generatedCaption}
              onClick={handleCopyCaption}
              className="inline-flex items-center gap-1 rounded-md bg-neutral-900 dark:bg-neutral-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#C81E1E] transition-colors cursor-pointer disabled:opacity-50"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? 'Tersalin' : 'Copy Caption'}</span>
            </button>
          </div>
          <textarea
            readOnly
            rows={6}
            value={generatedCaption}
            placeholder="Caption dan hashtag akan tampil setelah Anda memilih artikel atau menempelkan teks berita..."
            className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 p-3 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300"
          />
        </div>
      </div>

      {/* Right Preview & High-Res Canvas Download */}
      <div className="xl:col-span-7 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 flex flex-col items-center justify-between gap-4">
        <div className="w-full flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
          <div>
            <p className="text-sm font-bold text-neutral-900 dark:text-white">
              Preview Carousel Instagram ({aspectMode === '4:5' ? '1080×1350px' : '1080×1080px'})
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Slide {activeSlide + 1} dari 3 · Siap unduh format PNG resolusi tinggi
            </p>
          </div>
          <button
            type="button"
            disabled={isDownloading || !displayHeadline}
            onClick={handleDownloadImage}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] dark:bg-[#C81E1E] px-3.5 py-2 text-xs font-bold text-white hover:opacity-90 transition-opacity disabled:opacity-60 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isDownloading ? 'Menyiapkan PNG...' : `Download Gambar (${aspectMode})`}</span>
          </button>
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

          <div
            className={`relative w-full overflow-hidden bg-gradient-to-br ${themeBg} text-white ${
              aspectMode === '4:5' ? 'aspect-[4/5]' : 'aspect-square'
            }`}
          >
            {activeSlide === 0 && (
              <>
                {baseInput.imageUrl && (
                  <img
                    src={baseInput.imageUrl}
                    alt={displayHeadline}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-black/30" />
                <div className="relative z-10 flex h-full flex-col justify-between p-5">
                  <div className="flex items-center justify-between gap-2">
                    <BrandLogo size="sm" onDark />
                    <span className="rounded bg-[#F97316] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                      {baseInput.category}
                    </span>
                  </div>

                  <div>
                    <div className="mb-3 h-1 w-14 bg-[#F97316]" />
                    <h3 className="font-editorial text-xl sm:text-2xl font-bold leading-tight text-white [text-wrap:balance]">
                      {displayHeadline || 'Pilih artikel atau isi judul berita di panel kiri'}
                    </h3>
                    <p className="mt-3 text-[11px] font-semibold tracking-wide text-orange-300">
                      Geser untuk ringkasan fakta →
                    </p>
                  </div>
                </div>
              </>
            )}

            {activeSlide === 1 && (
              <div className="relative z-10 flex h-full flex-col justify-between p-6">
                <div className="flex items-center justify-between border-b border-white/15 pb-3">
                  <BrandLogo size="xs" onDark />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-orange-300">
                    Poin Penting
                  </span>
                </div>

                <div className="space-y-3.5 my-auto">
                  {displayPoints.length > 0 ? (
                    displayPoints.slice(0, 3).map((pt, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs"
                      >
                        <span className="font-mono-tabular text-[11px] font-bold text-orange-300">
                          0{i + 1}
                        </span>
                        <p className="mt-1 text-xs sm:text-sm font-medium leading-snug text-white">
                          {pt}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-center text-xs text-white/70">
                      Belum ada poin ringkasan berita.
                    </p>
                  )}
                </div>

                <p className="text-[11px] text-neutral-300">hariandialog.co.id</p>
              </div>
            )}

            {activeSlide === 2 && (
              <div className="relative z-10 flex h-full flex-col items-center justify-center p-7 text-center">
                <BrandLogo size="md" onDark className="shadow-lg" />
                <p className="mt-4 text-xs font-bold uppercase tracking-widest text-orange-300">
                  Baca Artikel Lengkap
                </p>
                <h3 className="mt-2 font-editorial text-xl font-bold leading-snug text-white [text-wrap:balance]">
                  Dapatkan Analisis Terkini & Mode Swipe Berita di Harian Dialog
                </h3>
                <div className="mt-5 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#111827]">
                  hariandialog.co.id
                </div>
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
                  activeSlide === idx ? 'w-5 bg-[#C81E1E]' : 'w-1.5 bg-neutral-300 dark:bg-neutral-700'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
