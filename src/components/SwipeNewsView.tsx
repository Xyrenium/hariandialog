import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Share2,
  BookOpen,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Pause,
  Play,
  Check,
  SkipForward,
  Megaphone,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AdSettings,
  Article,
  ArticleStats,
  NewsCategory,
  SponsorBanner,
} from '../types/news';
import { formatCardCredit, NEWS_CATEGORIES } from '../data/editorialConfig';
import {
  cmsService,
  sortArticlesByNewest,
} from '../services/cmsService';
import { getActiveBannersByPosition } from '../utils/sponsorUtils';
import {
  buildSmartSwipePoints,
  needsFullContentForSummary,
} from '../utils/swipeSummary';
import {
  isRemotePlaceholderImageUrl,
  LOCAL_PLACEHOLDER_IMAGE,
  normalizeMigratedImageUrl,
} from '../utils/imageUtils';
import { SponsorBannerMedia } from './SponsorBannerMedia';
import { BrandLogo, CUSTOM_LOGO_PATH } from './BrandLogo';
import { ArticleViewTracker, TrackedViewsResult } from './ArticleViewTracker';

const MAX_SWIPE_PER_CATEGORY = 30;

interface SwipeNewsViewProps {
  articles: Article[];
  articleStats?: ArticleStats;
  adSettings: AdSettings;
  initialArticleId?: string | null;
  onClose: () => void;
  onReadFullArticle: (article: Article) => void;
  onShare: (title: string, slug?: string) => void;
  onArticleViewed?: (articleId: string, tracked?: TrackedViewsResult) => void;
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
  onArticleViewed,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<
    NewsCategory | 'SEMUA'
  >('SEMUA');
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [remoteCategoryArticles, setRemoteCategoryArticles] = useState<Article[]>(
    []
  );
  const [loadingCategory, setLoadingCategory] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const swipeBanners = useMemo(
    () => getActiveBannersByPosition(adSettings.sponsorBanners, 'swipe'),
    [adSettings.sponsorBanners]
  );

  // Sort all incoming articles strictly newest-first by posting time (capped at 30)
  const sortedArticles = useMemo(
    () => sortArticlesByNewest(articles),
    [articles]
  );

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setCategoryMenuOpen(false);
      }
    };
    if (categoryMenuOpen) {
      window.addEventListener('mousedown', handleOutsideClick);
    }
    return () => window.removeEventListener('mousedown', handleOutsideClick);
  }, [categoryMenuOpen]);

  useEffect(() => {
    if (selectedCategory === 'SEMUA') {
      setRemoteCategoryArticles([]);
      setLoadingCategory(false);
      return;
    }

    let cancelled = false;
    setLoadingCategory(true);

    cmsService
      .queryPublishedArticles({
        category: selectedCategory,
        page: 1,
        pageSize: MAX_SWIPE_PER_CATEGORY,
      })
      .then((res) => {
        if (cancelled) return;
        setRemoteCategoryArticles(
          sortArticlesByNewest(res.articles).slice(0, MAX_SWIPE_PER_CATEGORY)
        );
      })
      .catch(() => {
        if (cancelled) return;
        setRemoteCategoryArticles([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingCategory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCategory]);


  const filteredArticles = useMemo(() => {
    if (selectedCategory === 'SEMUA') {
      return sortedArticles.slice(0, MAX_SWIPE_PER_CATEGORY);
    }
    if (remoteCategoryArticles.length > 0) {
      return sortArticlesByNewest(remoteCategoryArticles).slice(
        0,
        MAX_SWIPE_PER_CATEGORY
      );
    }
    return sortedArticles
      .filter((a) => a.category === selectedCategory)
      .slice(0, MAX_SWIPE_PER_CATEGORY);
  }, [sortedArticles, selectedCategory, remoteCategoryArticles]);

  // Build slide deck with AdSense / Sponsor slide only when configured
  const slides: SwipeSlide[] = useMemo(() => {
    const hasConfiguredAd = Boolean(swipeBanners.length > 0 || adSettings.autoAdsEnabled);
    const freq = Math.max(2, adSettings.swipeAdFrequency || 3);
    const result: SwipeSlide[] = [];
    let adCounter = 1;

    filteredArticles.forEach((article, idx) => {
      result.push({ type: 'news', id: `slide-${article.id}`, article });
      if (
        hasConfiguredAd &&
        (idx + 1) % freq === 0 &&
        idx < filteredArticles.length - 1
      ) {
        const sponsor =
          swipeBanners.length > 0
            ? swipeBanners[(adCounter - 1) % swipeBanners.length]
            : undefined;
        result.push({
          type: 'ad',
          id: `slide-ad-${adCounter}`,
          adIndex: adCounter,
          sponsor,
        });
        adCounter += 1;
      }
    });

    return result;
  }, [
    filteredArticles,
    adSettings.swipeAdFrequency,
    adSettings.autoAdsEnabled,
    swipeBanners,
  ]);

  const initialIndex = useMemo(() => {
    if (!initialArticleId || selectedCategory !== 'SEMUA') return 0;
    const found = slides.findIndex(
      (s) => s.type === 'news' && s.article.id === initialArticleId
    );
    return found >= 0 ? found : 0;
  }, [slides, initialArticleId, selectedCategory]);

  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartY = useRef<number | null>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    setCurrentIndex(initialIndex);
    setProgress(0);
  }, [initialIndex]);

  const handleSelectCategory = (cat: NewsCategory | 'SEMUA') => {
    setSelectedCategory(cat);
    setCategoryMenuOpen(false);
    setCurrentIndex(0);
    setProgress(0);
  };

  const currentSlide = slides[currentIndex] || slides[0];
  const fullArticleCacheRef = useRef<Map<string, Article>>(new Map());
  const [hydratedArticles, setHydratedArticles] = useState<Record<string, Article>>({});

  useEffect(() => {
    if (!currentSlide || currentSlide.type !== 'news') return;
    const baseArt = currentSlide.article;
    if (fullArticleCacheRef.current.has(baseArt.id)) return;
    if (!needsFullContentForSummary(baseArt)) return;

    let cancelled = false;
    cmsService
      .fetchArticleBySlug(baseArt.slug)
      .then((fresh) => {
        if (!fresh || cancelled) return;
        fullArticleCacheRef.current.set(baseArt.id, fresh);
        setHydratedArticles((prev) =>
          prev[baseArt.id] ? prev : { ...prev, [baseArt.id]: fresh }
        );
      })
      .catch(() => {
        // Diam-diam pertahankan ringkasan lokal bila gagal memuat detail
      });

    return () => {
      cancelled = true;
    };
  }, [currentSlide]);

  const activeNewsArticle =
    currentSlide?.type === 'news'
      ? hydratedArticles[currentSlide.article.id] || currentSlide.article
      : null;

  const smartPoints = useMemo(
    () => (activeNewsArticle ? buildSmartSwipePoints(activeNewsArticle) : []),
    [activeNewsArticle]
  );

  const goNext = () => {
    if (slides.length === 0) return;
    setProgress(0);
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  };

  const goPrev = () => {
    if (slides.length === 0) return;
    setProgress(0);
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  // Auto-advance timer for story progress bar (paused when category menu is open)
  useEffect(() => {
    if (isPaused || categoryMenuOpen || slides.length === 0) return;
    const durationMs = currentSlide?.type === 'ad' ? 8000 : 8500;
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
  }, [isPaused, categoryMenuOpen, currentIndex, slides.length, currentSlide?.type]);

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

  if (sortedArticles.length === 0) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <BrandLogo size="md" onDark />
        <h1 className="font-editorial text-2xl font-bold">
          Belum Ada Berita untuk Mode Swipe
        </h1>
        <p className="max-w-sm text-xs leading-relaxed text-neutral-400">
          Belum ada berita yang ditayangkan saat ini. Berita terbaru akan otomatis tampil di Mode Swipe Berita.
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

  const newsSlideImage =
    currentSlide?.type === 'news'
      ? currentSlide.article.imageUrls?.[0] || currentSlide.article.imageUrl
      : null;

  const normalizedBgUrl = useMemo(() => {
    const norm = newsSlideImage ? normalizeMigratedImageUrl(newsSlideImage) : '';
    return norm && !isRemotePlaceholderImageUrl(norm) ? norm : LOCAL_PLACEHOLDER_IMAGE;
  }, [newsSlideImage]);

  const [bgSrc, setBgSrc] = useState<string>(normalizedBgUrl);
  const [bgFallenBack, setBgFallenBack] = useState<boolean>(
    normalizedBgUrl === LOCAL_PLACEHOLDER_IMAGE
  );

  useEffect(() => {
    setBgSrc(normalizedBgUrl);
    setBgFallenBack(normalizedBgUrl === LOCAL_PLACEHOLDER_IMAGE);
  }, [normalizedBgUrl]);

  const handleBgImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (bgFallenBack || bgSrc === LOCAL_PLACEHOLDER_IMAGE) {
      e.currentTarget.onerror = null;
      return;
    }
    setBgFallenBack(true);
    setBgSrc(LOCAL_PLACEHOLDER_IMAGE);
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col lg:flex-row items-center justify-center gap-6 lg:gap-8 px-0 sm:px-6 py-0 sm:py-6">
      {/* Desktop Left Context Rail */}
      <div className="hidden lg:flex w-80 flex-col gap-5 shrink-0">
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
            Berita Terbaru Bergaya Story
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            Menampilkan maksimal {MAX_SWIPE_PER_CATEGORY} berita terbaru berdasarkan jam posting di setiap kategori.
          </p>
        </div>

        {/* Desktop Category Dropdown Selector */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-900/80 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="swipe-desktop-category"
              className="text-[11px] font-bold uppercase tracking-wider text-neutral-400"
            >
              Pilih Kategori Swipe
            </label>
            <span className="font-mono-tabular text-[10px] text-orange-400">
              Maks. {MAX_SWIPE_PER_CATEGORY} terbaru
            </span>
          </div>
          <select
            id="swipe-desktop-category"
            value={selectedCategory}
            onChange={(e) =>
              handleSelectCategory(e.target.value as NewsCategory | 'SEMUA')
            }
            className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-xs font-semibold text-white focus:border-[#C81E1E] focus:outline-none cursor-pointer"
          >
            <option value="SEMUA">Semua Kategori</option>
            {NEWS_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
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
              {slides.length > 0 ? `${currentIndex + 1} / ${slides.length}` : '0 / 0'}
            </span>
          </div>
          <div className="flex items-center justify-between text-neutral-300">
            <span>Status Auto-Play</span>
            <button
              onClick={() => setIsPaused((p) => !p)}
              className="inline-flex items-center gap-1 rounded bg-neutral-800 px-2 py-1 text-[11px] font-semibold text-white hover:bg-neutral-700 cursor-pointer"
            >
              {isPaused ? (
                <Play className="h-3 w-3" />
              ) : (
                <Pause className="h-3 w-3" />
              )}
              <span>{isPaused ? 'Jeda' : 'Berjalan'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-2">
            {filteredArticles.length} Berita Terbaru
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
                {s.type === 'ad'
                  ? 'Slot Iklan Native / AdSense'
                  : s.article.title}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Center Responsive Smartphone Frame */}
      <div className="relative flex flex-col items-center w-full sm:w-auto justify-center gap-2">
        {/* Compact Dropdown Category Bar for Mobile & Tablet */}
        <div
          ref={dropdownRef}
          className="relative z-40 flex lg:hidden w-full sm:w-[400px] items-center justify-between gap-2 bg-neutral-900/95 px-3 py-2 border-b sm:border border-neutral-800 sm:rounded-xl"
        >
          <button
            type="button"
            onClick={() => setCategoryMenuOpen((open) => !open)}
            aria-expanded={categoryMenuOpen}
            aria-label="Pilih Kategori Berita Swipe"
            className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-1.5 text-left text-xs font-bold text-white cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#F97316]" />
              <span className="truncate">
                {selectedCategory === 'SEMUA'
                  ? 'Semua Kategori'
                  : selectedCategory}
              </span>
            </span>
            <span className="flex items-center shrink-0 text-neutral-400">
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  categoryMenuOpen ? 'rotate-180 text-[#F97316]' : ''
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kembali ke Portal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          {categoryMenuOpen && (
            <div className="absolute left-3 right-3 top-full mt-1.5 max-h-[65vh] overflow-y-auto rounded-xl border border-neutral-700 bg-neutral-950 p-1.5 shadow-2xl">
              <button
                type="button"
                onClick={() => handleSelectCategory('SEMUA')}
                className={`flex w-full items-center rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedCategory === 'SEMUA'
                    ? 'bg-[#C81E1E] text-white'
                    : 'text-neutral-200 hover:bg-neutral-800'
                }`}
              >
                <span>Semua Kategori</span>
              </button>
              {NEWS_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleSelectCategory(cat)}
                    className={`mt-0.5 flex w-full items-center rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#C81E1E] text-white'
                        : 'text-neutral-200 hover:bg-neutral-800'
                    }`}
                  >
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="relative flex items-center gap-4 w-full sm:w-auto justify-center">
          <button
            onClick={goPrev}
            disabled={slides.length <= 1}
            aria-label="Berita Sebelumnya"
            className="hidden md:flex h-11 w-11 items-center justify-center rounded-full border border-neutral-800 bg-neutral-900 text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          {/* Mobile Story Container */}
          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative h-[calc(100dvh-52px)] sm:h-[740px] w-full sm:w-[400px] overflow-hidden sm:rounded-[34px] sm:border-[6px] sm:border-neutral-800 bg-[#111827] shadow-2xl select-none"
          >
            {loadingCategory && remoteCategoryArticles.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center space-y-3">
                <Loader2 className="h-8 w-8 animate-spin text-[#F97316]" />
                <p className="text-xs font-semibold text-neutral-300">
                  Memuat berita kategori {selectedCategory}...
                </p>
              </div>
            ) : !currentSlide ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center space-y-4">
                <BrandLogo size="sm" onDark />
                <p className="font-editorial text-lg font-bold text-white">
                  Belum Ada Berita di Kategori {selectedCategory}
                </p>
                <p className="text-xs text-neutral-400">
                  Pilih kategori lain di atas atau kembali tampilkan semua kategori terbaru.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectCategory('SEMUA')}
                    className="rounded-xl bg-[#C81E1E] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Tampilkan Semua Kategori
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-neutral-700 px-4 py-2 text-xs font-semibold text-neutral-200 cursor-pointer"
                  >
                    Beranda
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Top Progress Segments */}
                <div className="absolute top-0 left-0 right-0 z-30 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-3 pt-3 pb-6">
                  <div className="flex items-center gap-1">
                    {slides.map((s, idx) => {
                      const widthPct =
                        idx < currentIndex
                          ? 100
                          : idx === currentIndex
                          ? progress
                          : 0;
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
                        {isPaused ? (
                          <Play className="h-4 w-4" />
                        ) : (
                          <Pause className="h-4 w-4" />
                        )}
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
                    <ArticleViewTracker
                      articleId={currentSlide.article.id}
                      slug={currentSlide.article.slug}
                      enabled={currentSlide.article.status === 'published'}
                      delayMs={1500}
                      onTracked={(tracked) => {
                        onArticleViewed?.(currentSlide.article.id, tracked);
                      }}
                    />
                    {/* Full-bleed background visual */}
                    <img
                      src={bgSrc}
                      alt={currentSlide.article.title}
                      referrerPolicy="no-referrer"
                      onError={handleBgImageError}
                      className="absolute inset-0 h-full w-full object-cover"
                    />

                    {/* Measured Dark Scrim for High Readability */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/60 to-black/20" />

                    {(bgFallenBack || bgSrc === LOCAL_PLACEHOLDER_IMAGE) && (
                      <div className="pointer-events-none absolute inset-x-0 top-24 z-10 flex justify-center px-6">
                        <div className="rounded-xl bg-white/95 px-5 py-2.5 shadow-lg ring-1 ring-white/40">
                          <img
                            src={CUSTOM_LOGO_PATH}
                            alt="Harian Dialog"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                            }}
                            className="h-12 w-auto object-contain"
                          />
                        </div>
                      </div>
                    )}

                    {/* Story Body Overlay */}
                    <div className="relative z-20 px-5 pb-5 space-y-3.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-orange-400">
                        <span>{currentSlide.article.category}</span>
                        <span aria-hidden="true" className="text-white/40">
                          ·
                        </span>
                        <span className="text-white/80 font-medium normal-case">
                          {formatCardCredit(currentSlide.article.author)}
                        </span>
                      </div>

                      {currentSlide.article.subtitle && (
                        <p className="-mb-1.5 text-xs sm:text-[13px] font-semibold leading-snug text-orange-200 line-clamp-2">
                          {currentSlide.article.subtitle}
                        </p>
                      )}

                      <h2 className="font-editorial text-xl sm:text-[22px] font-bold leading-snug text-white [text-wrap:balance]">
                        {currentSlide.article.title}
                      </h2>

                      {/* Smart Complete Key Summary Points */}
                      <div
                        onTouchStart={(e) => e.stopPropagation()}
                        onTouchEnd={(e) => e.stopPropagation()}
                        className="rounded-xl border border-white/15 bg-black/60 backdrop-blur-md p-3.5 space-y-2 max-h-[220px] overflow-y-auto no-scrollbar"
                      >
                        <p className="text-[10px] font-bold uppercase tracking-widest text-orange-300">
                          Inti Berita
                        </p>
                        <ul className="space-y-2 news-swipe-body text-neutral-100">
                          {smartPoints.map((pt, i) => (
                            <li key={i} className="flex items-start gap-2 leading-relaxed">
                              <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[#F97316]" />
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
                          onClick={() =>
                            onShare(currentSlide.article.title, currentSlide.article.slug)
                          }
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
                    <div className="relative z-20 flex items-center justify-between rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2">
                      <div className="flex items-center gap-2 text-[11px] font-bold tracking-widest uppercase text-amber-300">
                        <Megaphone className="h-3.5 w-3.5" />
                        <span>IKLAN / ADVERTISEMENT</span>
                      </div>
                      <span className="font-mono-tabular text-[10px] text-amber-200/80">
                        Slot Aman AdSense
                      </span>
                    </div>

                    <div
                      className={`relative z-20 my-auto rounded-2xl shadow-xl overflow-hidden ${
                        currentSlide.sponsor
                          ? ''
                          : 'border border-white/15 bg-white text-neutral-900 p-5'
                      }`}
                    >
                      {currentSlide.sponsor ? (
                        <SponsorBannerMedia banner={currentSlide.sponsor} />
                      ) : (
                        <>
                          <div className="flex items-center justify-between text-[11px] text-neutral-500">
                            <span className="font-semibold">
                              Google AdSense Auto-Ads
                            </span>
                            <span className="font-mono-tabular">
                              Slot #{currentSlide.adIndex}
                            </span>
                          </div>
                          <div className="mt-3 flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-neutral-100 p-4 text-center">
                            <p className="font-editorial text-base font-bold text-neutral-900">
                              Slot Iklan Native Mode Swipe Aktif
                            </p>
                            <p className="mt-1.5 text-xs text-neutral-600">
                              Menampilkan unit AdSense atau banner sponsor posisi Swipe secara otomatis tiap{' '}
                              {adSettings.swipeAdFrequency} berita.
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
              </>
            )}
          </div>

          <div className="hidden md:flex flex-col gap-2">
            <button
              onClick={goPrev}
              disabled={slides.length <= 1}
              aria-label="Berita Sebelumnya"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-neutral-800 bg-neutral-900 text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
            >
              <ChevronUp className="h-5 w-5" />
            </button>
            <button
              onClick={goNext}
              disabled={slides.length <= 1}
              aria-label="Berita Berikutnya"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-neutral-800 bg-neutral-900 text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
