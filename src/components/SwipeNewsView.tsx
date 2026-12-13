import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Share2,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Pause,
  Play,
  ExternalLink,
  Check,
  SkipForward,
  Megaphone,
} from 'lucide-react';
import { AdSettings, Article, SponsorBanner } from '../types/news';
import { sanitizeHttpUrl } from '../services/cmsService';
import { BrandLogo } from './BrandLogo';

interface SwipeNewsViewProps {
  articles: Article[];
  adSettings: AdSettings;
  initialArticleId?: string | null;
  onClose: () => void;
  onReadFullArticle: (article: Article) => void;
  onShare: (title: string) => void;
}

type SwipeSlide =
  | { type: 'news'; id: string; article: Article }
  | { type: 'ad'; id: string; adIndex: number; sponsor?: SponsorBanner };

export const SwipeNewsView: React.FC<SwipeNewsViewProps> = ({
  articles,
  adSettings,
  initialArticleId,
  onClose,
  onReadFullArticle,
  onShare,
}) => {
  const swipeSponsor = adSettings.sponsorBanners.find(
    (b) => b.active && b.position === 'swipe'
  );

  // Build slide deck with AdSense / Sponsor slide only when configured
  const slides: SwipeSlide[] = useMemo(() => {
    const hasConfiguredAd = Boolean(swipeSponsor || adSettings.autoAdsEnabled);
    const freq = Math.max(2, adSettings.swipeAdFrequency || 3);
    const result: SwipeSlide[] = [];
    let adCounter = 1;

    articles.forEach((article, idx) => {
      result.push({ type: 'news', id: `slide-${article.id}`, article });
      if (hasConfiguredAd && (idx + 1) % freq === 0 && idx < articles.length - 1) {
        result.push({
          type: 'ad',
          id: `slide-ad-${adCounter}`,
          adIndex: adCounter,
          sponsor: swipeSponsor,
        });
        adCounter += 1;
      }
    });

    return result;
  }, [articles, adSettings.swipeAdFrequency, adSettings.autoAdsEnabled, swipeSponsor]);

  const initialIndex = useMemo(() => {
    if (!initialArticleId) return 0;
    const found = slides.findIndex(
      (s) => s.type === 'news' && s.article.id === initialArticleId
    );
    return found >= 0 ? found : 0;
  }, [slides, initialArticleId]);

  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartY = useRef<number | null>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    setCurrentIndex(initialIndex);
    setProgress(0);
  }, [initialIndex]);

  const currentSlide = slides[currentIndex] || slides[0];

  const goNext = () => {
    setProgress(0);
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  };

  const goPrev = () => {
    setProgress(0);
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  // Auto-advance timer for story progress bar
  useEffect(() => {
    if (isPaused) return;
    const durationMs = currentSlide?.type === 'ad' ? 8000 : 7500;
    const tickMs = 50;
    const step = (tickMs / durationMs) * 100;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          setCurrentIndex((idx) => (idx + 1) % slides.length);
          return 0;
        }
        return prev + step;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [isPaused, currentIndex, slides.length, currentSlide?.type]);

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((p) => !p);
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null || touchStartX.current === null) return;
    const dy = touchStartY.current - e.changedTouches[0].clientY;
    const dx = touchStartX.current - e.changedTouches[0].clientX;

    if (Math.abs(dy) > 45 && Math.abs(dy) > Math.abs(dx)) {
      if (dy > 0) goNext();
      else goPrev();
    } else if (Math.abs(dx) > 45) {
      if (dx > 0) goNext();
      else goPrev();
    }

    touchStartY.current = null;
    touchStartX.current = null;
  };

  if (!currentSlide) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <BrandLogo size="md" onDark />
        <h1 className="font-editorial text-2xl font-bold">
          Belum Ada Berita untuk Mode Swipe
        </h1>
        <p className="max-w-sm text-xs leading-relaxed text-neutral-400">
          Tambahkan dan publikasikan artikel melalui Ruang Redaksi agar otomatis tampil di Mode Swipe Berita.
        </p>
        <button
          onClick={onClose}
          className="rounded-xl bg-[#C81E1E] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#991B1B] cursor-pointer"
        >
          Kembali ke Portal Berita
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col lg:flex-row items-center justify-center gap-8 px-0 sm:px-6 py-0 sm:py-6">
      {/* Desktop Left Context Rail */}
      <div className="hidden lg:flex w-72 flex-col gap-5 shrink-0">
        <div>
          <button
            onClick={onClose}
            className="mb-4 inline-flex items-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Portal Berita</span>
          </button>
          <span className="block text-xs font-bold uppercase tracking-widest text-[#F97316]">
            Mode Swipe Berita
          </span>
          <h1 className="mt-1 font-editorial text-2xl font-bold text-white [text-wrap:balance]">
            Pengalaman Baca Kilat Bergaya Story
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            Dirancang khusus untuk pembaca mobile. Ketuk sisi kiri/kanan layar, tekan tombol panah, atau geser atas/bawah untuk berpindah berita.
          </p>
        </div>

        <div className="rounded-xl border border-neutral-800 bg-neutral-900/80 p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-neutral-300">
            <span>Frekuensi Iklan AdSense</span>
            <span className="font-mono-tabular font-bold text-orange-400">
              1 tiap {adSettings.swipeAdFrequency} berita
            </span>
          </div>
          <div className="flex items-center justify-between text-neutral-300">
            <span>Slide Aktif</span>
            <span className="font-mono-tabular font-bold text-white">
              {currentIndex + 1} / {slides.length}
            </span>
          </div>
          <div className="flex items-center justify-between text-neutral-300">
            <span>Status Auto-Play</span>
            <button
              onClick={() => setIsPaused((p) => !p)}
              className="inline-flex items-center gap-1 rounded bg-neutral-800 px-2 py-1 text-[11px] font-semibold text-white hover:bg-neutral-700 cursor-pointer"
            >
              {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              <span>{isPaused ? 'Jeda' : 'Berjalan'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-2">
            Urutan Slide Berita
          </p>
          {slides.map((s, idx) => (
            <button
              key={s.id}
              onClick={() => {
                setCurrentIndex(idx);
                setProgress(0);
              }}
              className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                idx === currentIndex
                  ? 'bg-[#C81E1E] text-white font-semibold'
                  : 'bg-neutral-900/50 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200'
              }`}
            >
              <span className="font-mono-tabular text-[11px] opacity-75 shrink-0">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="truncate">
                {s.type === 'ad' ? 'Slot Iklan Native / AdSense' : s.article.title}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Center Responsive Smartphone Frame */}
      <div className="relative flex items-center gap-4 w-full sm:w-auto justify-center">
        <button
          onClick={goPrev}
          aria-label="Berita Sebelumnya"
          className="hidden md:flex h-11 w-11 items-center justify-center rounded-full border border-neutral-800 bg-neutral-900 text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        {/* Mobile Story Container */}
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative h-screen sm:h-[740px] w-full sm:w-[400px] overflow-hidden sm:rounded-[34px] sm:border-[6px] sm:border-neutral-800 bg-[#111827] shadow-2xl select-none"
        >
          {/* Top Progress Segments */}
          <div className="absolute top-0 left-0 right-0 z-30 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-3 pt-3 pb-6">
            <div className="flex items-center gap-1">
              {slides.map((s, idx) => {
                const widthPct =
                  idx < currentIndex ? 100 : idx === currentIndex ? progress : 0;
                return (
                  <div
                    key={s.id}
                    className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"
                  >
                    <div
                      className={`h-full transition-none ${
                        s.type === 'ad' ? 'bg-amber-400' : 'bg-white'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                );
              })}
            </div>

            {/* Header Info inside Story */}
            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandLogo size="sm" onDark />
                <p className="text-[10px] text-neutral-200 truncate">
                  {currentSlide.type === 'news'
                    ? `${currentSlide.article.category} · ${currentSlide.article.publishedAt}`
                    : 'Sponsor Resmi & AdSense'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => setIsPaused((p) => !p)}
                  aria-label={isPaused ? 'Lanjutkan Story' : 'Jeda Story'}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60 backdrop-blur-xs cursor-pointer"
                >
                  {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                </button>
                <button
                  onClick={onClose}
                  aria-label="Tutup Mode Swipe dan Kembali ke Portal"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white hover:bg-[#C81E1E] backdrop-blur-xs transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Left / Right Invisible Tap Zones for Story Navigation */}
          <button
            type="button"
            aria-label="Slide Sebelumnya"
            onClick={goPrev}
            className="absolute left-0 top-20 bottom-44 z-20 w-1/3 cursor-pointer focus:outline-none"
          />
          <button
            type="button"
            aria-label="Slide Berikutnya"
            onClick={goNext}
            className="absolute right-0 top-20 bottom-44 z-20 w-1/3 cursor-pointer focus:outline-none"
          />

          {/* Slide Content */}
          {currentSlide.type === 'news' ? (
            <div className="relative h-full w-full flex flex-col justify-end">
              {/* Full-bleed background visual */}
              {currentSlide.article.imageUrl ? (
                <img
                  src={currentSlide.article.imageUrl}
                  alt={currentSlide.article.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-[#8B1111] via-[#1E293B] to-[#0B0F19]" />
              )}

              {/* Measured Dark Scrim for High Readability */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/60 to-black/20" />

              {/* Story Body Overlay */}
              <div className="relative z-20 px-5 pb-5 space-y-3.5">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-orange-400">
                  <span>{currentSlide.article.category}</span>
                  <span aria-hidden="true" className="text-white/40">·</span>
                  <span className="text-white/80 font-medium normal-case">
                    {currentSlide.article.readTime}
                  </span>
                </div>

                <h2 className="font-editorial text-xl sm:text-[22px] font-bold leading-snug text-white [text-wrap:balance]">
                  {currentSlide.article.title}
                </h2>

                {/* 3 Poin Ringkasan TL;DR */}
                <div className="rounded-xl border border-white/15 bg-black/55 backdrop-blur-md p-3.5 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-orange-300">
                    Ringkasan Cepat (TL;DR)
                  </p>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-neutral-100">
                    {currentSlide.article.swipePoints.slice(0, 3).map((pt, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F97316]" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Bottom Thumb-Zone Controls (>= 44px) */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => onReadFullArticle(currentSlide.article)}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C81E1E] to-[#F97316] px-4 text-xs font-bold text-white shadow-lg hover:brightness-110 transition-all cursor-pointer"
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>Baca Artikel Lengkap</span>
                  </button>
                  <button
                    onClick={() => onShare(currentSlide.article.title)}
                    aria-label="Bagikan Berita"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={onClose}
                    aria-label="Kembali ke Portal"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center justify-center gap-1.5 text-[10px] text-white/50">
                  <ChevronUp className="h-3 w-3" />
                  <span>Geser atau tap kanan untuk berita berikutnya</span>
                </div>
              </div>
            </div>
          ) : (
            /* AdSense / Native Sponsor Safe Ad Slide */
            <div className="relative flex h-full w-full flex-col justify-between bg-gradient-to-b from-[#0F172A] via-[#111827] to-[#1E293B] px-5 pt-20 pb-6">
              {/* Policy-Compliant Clear Label */}
              <div className="relative z-20 flex items-center justify-between rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2">
                <div className="flex items-center gap-2 text-[11px] font-bold tracking-widest uppercase text-amber-300">
                  <Megaphone className="h-3.5 w-3.5" />
                  <span>IKLAN / ADVERTISEMENT</span>
                </div>
                <span className="font-mono-tabular text-[10px] text-amber-200/80">
                  Slot Aman AdSense
                </span>
              </div>

              {/* Native Vertical Display Ad Container */}
              <div className="relative z-20 my-auto rounded-2xl border border-white/15 bg-white text-neutral-900 p-5 shadow-xl">
                {currentSlide.sponsor ? (
                  <>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#C81E1E]">
                      Sponsor Mandiri · {currentSlide.sponsor.clientName}
                    </p>
                    {currentSlide.sponsor.imageUrl ? (
                      <img
                        src={currentSlide.sponsor.imageUrl}
                        alt={currentSlide.sponsor.title}
                        className="mt-3 h-40 w-full rounded-lg object-cover"
                      />
                    ) : (
                      <div className="mt-3 flex h-36 items-center justify-center rounded-lg bg-gradient-to-br from-[#C81E1E] to-[#F97316] p-4 text-center text-white">
                        <p className="font-editorial text-xl font-bold leading-snug">
                          {currentSlide.sponsor.title}
                        </p>
                      </div>
                    )}
                    <p className="mt-3 text-xs leading-relaxed text-neutral-600">
                      Penawaran resmi mitra Harian Dialog. Berlaku hingga {currentSlide.sponsor.endDate}.
                    </p>
                    <a
                      href={sanitizeHttpUrl(currentSlide.sponsor.targetUrl) || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#111827] text-xs font-bold text-white hover:bg-[#C81E1E] transition-colors"
                    >
                      <span>Kunjungi Situs Sponsor</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-[11px] text-neutral-500">
                      <span className="font-semibold">Google AdSense Auto-Ads</span>
                      <span className="font-mono-tabular">Slot #{currentSlide.adIndex}</span>
                    </div>
                    <div className="mt-3 flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-neutral-100 p-4 text-center">
                      <p className="font-editorial text-base font-bold text-neutral-900">
                        Slot Iklan Native Mode Swipe Aktif
                      </p>
                      <p className="mt-1.5 text-xs text-neutral-600">
                        Menampilkan unit AdSense atau banner sponsor posisi Swipe secara otomatis tiap {adSettings.swipeAdFrequency} berita.
                      </p>
                    </div>
                    <button
                      onClick={goNext}
                      className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#C81E1E] text-xs font-bold text-white hover:bg-[#991B1B] transition-colors cursor-pointer"
                    >
                      <span>Lanjut ke Berita Berikutnya</span>
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>

              {/* Prominent Skip / Next News Option */}
              <div className="relative z-20 space-y-2">
                <button
                  onClick={goNext}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <SkipForward className="h-4 w-4" />
                  <span>Lewati / Geser ke Berita Berikutnya</span>
                </button>
                <p className="text-center text-[10px] text-neutral-400">
                  Iklan ini mendukung jurnalisme independen Harian Dialog
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="hidden md:flex flex-col gap-2">
          <button
            onClick={goPrev}
            aria-label="Berita Sebelumnya"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-neutral-800 bg-neutral-900 text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronUp className="h-5 w-5" />
          </button>
          <button
            onClick={goNext}
            aria-label="Berita Berikutnya"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-neutral-800 bg-neutral-900 text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronDown className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
