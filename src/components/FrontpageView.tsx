import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Sun,
  Moon,
  Zap,
  Menu,
  ArrowRight,
  Layers,
  X,
  TrendingUp,
  Newspaper,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Eye,
} from 'lucide-react';
import {
  AdSettings,
  Article,
  ArticleStats,
  FontSizeOption,
  NewsCategory,
} from '../types/news';
import {
  formatCardCredit,
  formatIndonesianDate,
  NEWS_CATEGORIES,
} from '../data/editorialConfig';
import {
  cmsService,
  sortArticlesByNewest,
} from '../services/cmsService';
import { getActiveBannersByPosition } from '../utils/sponsorUtils';
import {
  formatViewsLabel,
  getArticleTotalViews,
} from '../utils/viewFormat';
import { SponsorBannerMedia } from './SponsorBannerMedia';
import { NewsVisual } from './NewsVisual';
import { InfoModalType } from './EditorialModals';
import { BrandLogo } from './BrandLogo';
import { FontSizeSelector } from './FontSizeSelector';

interface FrontpageViewProps {
  articles: Article[];
  articleStats?: ArticleStats;
  adSettings: AdSettings;
  isLoadingData?: boolean;
  darkMode: boolean;
  fontSize: FontSizeOption;
  initialCategory?: NewsCategory | 'SEMUA';
  onToggleDarkMode: () => void;
  onChangeFontSize: (size: FontSizeOption) => void;
  onOpenSwipe: (articleId?: string) => void;
  onSelectArticle: (article: Article) => void;
  onOpenInfoModal: (type: InfoModalType) => void;
}

export const FrontpageView: React.FC<FrontpageViewProps> = ({
  articles,
  articleStats,
  adSettings,
  isLoadingData = false,
  darkMode,
  fontSize,
  initialCategory = 'SEMUA',
  onToggleDarkMode,
  onChangeFontSize,
  onOpenSwipe,
  onSelectArticle,
  onOpenInfoModal,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<
    NewsCategory | 'SEMUA'
  >(initialCategory);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileCategoryOpen, setMobileCategoryOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [todayFormatted, setTodayFormatted] = useState(() =>
    formatIndonesianDate()
  );

  // Remote paginated state for category / tag / search filtering across 23k+ Supabase rows
  const [remoteFiltered, setRemoteFiltered] = useState<Article[]>([]);
  const [remoteTotalCount, setRemoteTotalCount] = useState<number>(0);
  const [remotePage, setRemotePage] = useState<number>(1);
  const [remoteLoading, setRemoteLoading] = useState<boolean>(false);
  const [remoteLoadingMore, setRemoteLoadingMore] = useState<boolean>(false);

  // Home feed load-more state (allows browsing beyond initial latest snapshot)
  const [homeExtraArticles, setHomeExtraArticles] = useState<Article[]>([]);
  const [homePage, setHomePage] = useState<number>(1);
  const [homeLoadingMore, setHomeLoadingMore] = useState<boolean>(false);
  const [homeHasMore, setHomeHasMore] = useState<boolean>(true);

  // Popular articles ranked by total_views from articles_with_views
  const [remotePopularArticles, setRemotePopularArticles] = useState<Article[]>([]);

  // Sorotan Kilas Berita carousel state & refs
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [carouselPaused, setCarouselPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    cmsService.fetchPopularArticles(5).then((list) => {
      if (!cancelled && list.length > 0) {
        setRemotePopularArticles(list);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setSelectedCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 260);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  // Keep live WIB day, date & time updated every 30s
  useEffect(() => {
    const updateClock = () => setTodayFormatted(formatIndonesianDate());
    updateClock();
    const timer = window.setInterval(updateClock, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const isDefaultHome =
    selectedCategory === 'SEMUA' && !selectedTag && !debouncedSearch;

  // Query Supabase directly whenever category, tag, or search filter is active
  useEffect(() => {
    if (isDefaultHome) {
      setRemoteFiltered([]);
      setRemoteTotalCount(0);
      setRemotePage(1);
      setRemoteLoading(false);
      return;
    }

    let cancelled = false;
    setRemoteLoading(true);
    setRemotePage(1);

    cmsService
      .queryPublishedArticles({
        category: selectedCategory,
        tag: selectedTag,
        search: debouncedSearch,
        page: 1,
        pageSize: 24,
      })
      .then((res) => {
        if (cancelled) return;
        setRemoteFiltered(res.articles);
        setRemoteTotalCount(res.totalCount);
      })
      .catch(() => {
        if (cancelled) return;
        setRemoteFiltered([]);
        setRemoteTotalCount(0);
      })
      .finally(() => {
        if (!cancelled) setRemoteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isDefaultHome, selectedCategory, selectedTag, debouncedSearch]);

  const handleLoadMoreFiltered = async () => {
    if (remoteLoadingMore) return;
    const nextPage = remotePage + 1;
    setRemoteLoadingMore(true);
    try {
      const res = await cmsService.queryPublishedArticles({
        category: selectedCategory,
        tag: selectedTag,
        search: debouncedSearch,
        page: nextPage,
        pageSize: 24,
      });
      setRemoteFiltered((prev) => {
        const seen = new Set(prev.map((a) => a.id));
        const merged = [...prev];
        for (const art of res.articles) {
          if (!seen.has(art.id)) merged.push(art);
        }
        return merged;
      });
      setRemotePage(nextPage);
      setRemoteTotalCount(res.totalCount);
    } finally {
      setRemoteLoadingMore(false);
    }
  };

  const handleLoadMoreHome = async () => {
    if (homeLoadingMore) return;
    const nextPage = homePage + 1;
    setHomeLoadingMore(true);
    try {
      const res = await cmsService.queryPublishedArticles({
        category: 'SEMUA',
        page: nextPage,
        pageSize: 24,
      });
      setHomeExtraArticles((prev) => {
        const seen = new Set(prev.map((a) => a.id));
        const merged = [...prev];
        for (const art of res.articles) {
          if (!seen.has(art.id)) merged.push(art);
        }
        return merged;
      });
      setHomePage(nextPage);
      if (res.articles.length < 24) {
        setHomeHasMore(false);
      }
    } finally {
      setHomeLoadingMore(false);
    }
  };

  const handleSelectCategory = (cat: NewsCategory | 'SEMUA') => {
    setSelectedCategory(cat);
    setMobileCategoryOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // All published articles sorted strictly newest-first by posting timestamp
  const publishedArticles = useMemo(
    () =>
      sortArticlesByNewest(articles.filter((a) => a.status === 'published')),
    [articles]
  );

  // Derive real tags from published articles
  const popularTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const art of publishedArticles) {
      for (const rawTag of art.tags) {
        const tag = rawTag.trim();
        if (tag) counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [publishedArticles]);

  const localFilteredArticles = useMemo(() => {
    return publishedArticles.filter((art) => {
      const matchCat =
        selectedCategory === 'SEMUA' || art.category === selectedCategory;
      const matchTag =
        !selectedTag ||
        art.tags.some((t) => t.toLowerCase() === selectedTag.toLowerCase());
      const q = debouncedSearch.toLowerCase();
      const matchSearch =
        !q ||
        art.title.toLowerCase().includes(q) ||
        art.excerpt.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q) ||
        art.author.toLowerCase().includes(q);
      return matchCat && matchTag && matchSearch;
    });
  }, [publishedArticles, selectedCategory, selectedTag, debouncedSearch]);

  const filteredArticles = useMemo(() => {
    if (isDefaultHome) return publishedArticles;
    if (remoteFiltered.length > 0 || !remoteLoading) {
      return remoteFiltered.length > 0 ? remoteFiltered : localFilteredArticles;
    }
    return localFilteredArticles;
  }, [
    isDefaultHome,
    publishedArticles,
    remoteFiltered,
    remoteLoading,
    localFilteredArticles,
  ]);

  const filteredTotalCount = isDefaultHome
    ? articleStats?.published || publishedArticles.length
    : remoteTotalCount > 0
    ? remoteTotalCount
    : filteredArticles.length;

  // Lead article is always the newest published/filtered article
  const heroArticle = filteredArticles[0] || null;
  const gridArticles = filteredArticles.filter(
    (a) => a.id !== heroArticle?.id
  );

  // Sorotan Kilas Berita sorted newest-first
  const swipeHighlights = useMemo(
    () =>
      publishedArticles.filter((a) => a.swipeActive).slice(0, 12),
    [publishedArticles]
  );

  const popularArticles = useMemo(() => {
    const merged = new Map<string, Article>();
    for (const art of remotePopularArticles) {
      if (art.status === 'published') merged.set(art.id, art);
    }
    for (const art of publishedArticles) {
      const prev = merged.get(art.id);
      if (!prev || getArticleTotalViews(art) >= getArticleTotalViews(prev)) {
        merged.set(art.id, art);
      }
    }
    return Array.from(merged.values())
      .sort((a, b) => getArticleTotalViews(b) - getArticleTotalViews(a))
      .slice(0, 5);
  }, [publishedArticles, remotePopularArticles]);

  const breakingArticles = useMemo(
    () => publishedArticles.filter((a) => a.isBreaking || a.isHero).slice(0, 8),
    [publishedArticles]
  );

  // Group all published articles by category (ordered by newest article in each category)
  const categorySections = useMemo(() => {
    const groups = new Map<NewsCategory, Article[]>();
    for (const art of publishedArticles) {
      const list = groups.get(art.category) || [];
      list.push(art);
      groups.set(art.category, list);
    }
    return NEWS_CATEGORIES.map((cat) => ({
      category: cat,
      items: groups.get(cat) || [],
    }))
      .filter((sec) => sec.items.length > 0)
      .sort((a, b) => {
        const tsB =
          b.items[0]?.publishedTimestamp ||
          Date.parse(b.items[0]?.updatedAt || '') ||
          0;
        const tsA =
          a.items[0]?.publishedTimestamp ||
          Date.parse(a.items[0]?.updatedAt || '') ||
          0;
        return tsB - tsA;
      });
  }, [publishedArticles]);

  // Carousel auto-slide & manual navigation for Sorotan Kilas Berita
  const scrollCarousel = (direction: 'prev' | 'next') => {
    const el = carouselRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.72));
    if (direction === 'next') {
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 16;
      if (atEnd) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: step, behavior: 'smooth' });
      }
    } else {
      const atStart = el.scrollLeft <= 16;
      if (atStart) {
        el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: -step, behavior: 'smooth' });
      }
    }
  };

  useEffect(() => {
    if (carouselPaused || swipeHighlights.length <= 2) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      const el = carouselRef.current;
      if (!el || el.scrollWidth <= el.clientWidth + 8) return;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 16;
      if (atEnd) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: 196, behavior: 'smooth' });
      }
    }, 3800);

    return () => window.clearInterval(timer);
  }, [carouselPaused, swipeHighlights.length]);

  const headerBanners = useMemo(
    () => getActiveBannersByPosition(adSettings.sponsorBanners, 'header'),
    [adSettings.sponsorBanners]
  );
  const sidebarBanners = useMemo(
    () => getActiveBannersByPosition(adSettings.sponsorBanners, 'sidebar'),
    [adSettings.sponsorBanners]
  );

  const resetFilters = () => {
    setSelectedCategory('SEMUA');
    setSelectedTag(null);
    setSearchQuery('');
    setDebouncedSearch('');
    setHomeExtraArticles([]);
    setHomePage(1);
    setHomeHasMore(true);
  };

  const topLatestFeed = useMemo(() => {
    if (!isDefaultHome) return gridArticles;
    const base = gridArticles.slice(0, 7);
    if (homeExtraArticles.length === 0) return base;
    const seen = new Set<string>([
      ...(heroArticle ? [heroArticle.id] : []),
      ...base.map((a) => a.id),
    ]);
    const extra = homeExtraArticles.filter((a) => !seen.has(a.id));
    return [...base, ...extra];
  }, [isDefaultHome, gridArticles, homeExtraArticles, heroArticle]);

  const renderHorizontalBanner = () => {
    if (headerBanners.length === 0) return null;
    return (
      <div className="space-y-3">
        {headerBanners.map((banner) => (
          <SponsorBannerMedia key={banner.id} banner={banner} />
        ))}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0F19] text-[#111827] dark:text-neutral-100 transition-colors">
      {/* Sticky Mobile Top Section: Bar Atas (Waktu + Aa + Theme) sampai Baris Logo (sebelum Horizontal Banner) */}
      <div className="sticky top-0 z-40 md:static bg-white dark:bg-[#111827] border-b border-neutral-200 dark:border-neutral-800 md:border-b-0">
        {/* Top Utility Bar */}
        <div className="border-b border-neutral-200 dark:border-neutral-800">
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6 py-1.5 md:py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 text-neutral-700 dark:text-neutral-300">
              <span className="font-semibold text-[11px] sm:text-xs text-neutral-900 dark:text-neutral-100 tabular-nums truncate">
                {todayFormatted}
              </span>
            </div>

            {/* Desktop Public Info Links (hidden di mobile, pindah ke Footer) */}
            <div className="hidden md:flex flex-wrap items-center gap-4 sm:gap-5">
              <button
                onClick={() => onOpenInfoModal('kontak')}
                className="text-neutral-600 dark:text-neutral-300 hover:text-[#C81E1E] dark:hover:text-orange-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                Kontak Kami
              </button>
              <button
                onClick={() => onOpenInfoModal('pedoman')}
                className="text-neutral-600 dark:text-neutral-300 hover:text-[#C81E1E] dark:hover:text-orange-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                Pedoman Pemberitaan
              </button>
              <button
                onClick={() => onOpenInfoModal('redaksi')}
                className="text-neutral-600 dark:text-neutral-300 hover:text-[#C81E1E] dark:hover:text-orange-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                Redaksi
              </button>
            </div>

            {/* Mobile Adjust Font Size (Aa) + Switch Theme di Kanan */}
            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              <FontSizeSelector
                fontSize={fontSize}
                onChange={onChangeFontSize}
                compact
              />
              <button
                onClick={onToggleDarkMode}
                aria-label="Ganti Tema Terang atau Gelap"
                className="flex h-[28px] w-[28px] items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:border-[#C81E1E] transition-colors cursor-pointer"
              >
                {darkMode ? (
                  <Sun className="h-3.5 w-3.5 text-orange-400" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Header Row (Sticky bersama Top Utility Bar): Kategori · Logo Besar · Search & Swipe */}
        <div className="md:hidden">
          <div className="flex items-center justify-between gap-2 px-[12px] py-[6px]">
            {/* Kiri: Icon Pilih Kategori (compact) */}
            <div className="flex w-[68px] items-center justify-start shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileCategoryOpen((prev) => !prev);
                  setSearchOpen(false);
                }}
                aria-label="Pilih Kategori Berita"
                aria-expanded={mobileCategoryOpen}
                className={`relative flex h-[30px] w-[30px] items-center justify-center rounded-lg border transition-colors shrink-0 cursor-pointer ${
                  mobileCategoryOpen || selectedCategory !== 'SEMUA'
                    ? 'border-[#C81E1E] bg-[#C81E1E]/10 text-[#C81E1E] dark:text-orange-400'
                    : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
                }`}
              >
                {mobileCategoryOpen ? (
                  <X className="h-3.5 w-3.5" />
                ) : (
                  <Menu className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Tengah: Logo Diperbesar agar Jelas & Proporsional */}
            <button
              onClick={() => {
                resetFilters();
                setMobileCategoryOpen(false);
              }}
              aria-label="Harian Dialog — Kembali ke Beranda"
              className="flex flex-1 items-center justify-center cursor-pointer min-w-0"
            >
              <BrandLogo size="mobileLg" />
            </button>

            {/* Kanan: Icon Search + Icon Swipe Beranimasi (compact) */}
            <div className="flex w-[68px] items-center justify-end gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  setMobileCategoryOpen(false);
                }}
                aria-label="Cari Berita"
                className={`flex h-[30px] w-[30px] items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  searchOpen
                    ? 'border-[#C81E1E] bg-[#C81E1E]/10 text-[#C81E1E] dark:text-orange-400'
                    : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
                }`}
              >
                <Search className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenSwipe()}
                aria-label="Buka Mode Swipe Berita"
                className="flex h-[30px] w-[30px] items-center justify-center rounded-lg bg-gradient-to-r from-[#C81E1E] to-[#F97316] text-white shadow-sm shadow-orange-950/20 hover:brightness-110 transition-all cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5 fill-current animate-swipe-icon" />
              </button>
            </div>
          </div>

          {/* Drawer Pilih Kategori Mobile */}
          {mobileCategoryOpen && (
            <div className="border-t border-neutral-200 dark:border-neutral-800 bg-[#111827] px-3 py-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectCategory('SEMUA')}
                  className={`rounded-lg px-3 py-2 text-left text-xs font-bold transition-colors cursor-pointer ${
                    selectedCategory === 'SEMUA'
                      ? 'bg-[#C81E1E] text-white'
                      : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                  }`}
                >
                  BERANDA
                </button>
                {NEWS_CATEGORIES.map((cat) => {
                  const isActive = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleSelectCategory(cat)}
                      className={`rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors truncate cursor-pointer ${
                        isActive
                          ? 'bg-[#C81E1E] text-white'
                          : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Expandable Search Bar (Mobile) */}
          {searchOpen && (
            <div className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-950 px-4 py-2.5">
              <div className="flex items-center gap-3">
                <Search className="h-4 w-4 text-neutral-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari judul berita, topik, atau nama penulis..."
                  className="w-full bg-transparent text-sm text-white placeholder-neutral-500 focus:outline-none"
                  autoFocus
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="text-xs text-neutral-400 hover:text-white whitespace-nowrap cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
                <button
                  onClick={() => setSearchOpen(false)}
                  aria-label="Tutup Pencarian"
                  className="text-neutral-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Horizontal Banner di bawah Sticky Mobile Header (Ikut ter-scroll) */}
      {headerBanners.length > 0 && (
        <div className="md:hidden bg-white dark:bg-[#111827] border-b border-neutral-200 dark:border-neutral-800 px-4 py-3">
          {renderHorizontalBanner()}
        </div>
      )}

      {/* DESKTOP HEADER: Brand Logo + Horizontal Banner */}
      <header className="hidden md:block bg-white dark:bg-[#111827] border-b border-neutral-200 dark:border-neutral-800">
        <div className="mx-auto flex max-w-[1280px] flex-col lg:flex-row lg:items-center lg:justify-between gap-5 px-4 sm:px-6 py-5">
          <button
            onClick={resetFilters}
            aria-label="Harian Dialog — Kembali ke Beranda"
            className="flex items-center text-left group cursor-pointer shrink-0"
          >
            <BrandLogo size="lg" />
          </button>

          {/* Horizontal Header Banner */}
          {headerBanners.length > 0 && (
            <div className="w-full lg:max-w-[728px] shrink-0">
              {renderHorizontalBanner()}
            </div>
          )}
        </div>
      </header>

      {/* DESKTOP NAVBAR Kategori Gelap (#111827) — Tanpa Button LIVE */}
      <nav
        aria-label="Kategori Berita"
        className="hidden md:block bg-[#111827] text-white border-b border-neutral-800"
      >
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-2.5">
            <button
              onClick={() => handleSelectCategory('SEMUA')}
              className={`rounded px-2.5 py-1.5 text-xs font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'SEMUA'
                  ? 'bg-[#C81E1E] text-white'
                  : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
              }`}
            >
              BERANDA
            </button>
            {NEWS_CATEGORIES.map((cat) => {
              const isActive = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => handleSelectCategory(cat)}
                  className={`rounded px-2.5 py-1.5 text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#C81E1E] text-white'
                      : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 py-2 shrink-0">
            <button
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="Cari Berita"
              className="flex h-8 w-8 items-center justify-center rounded border border-neutral-700 text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
            >
              <Search className="h-4 w-4" />
            </button>
            <FontSizeSelector
              fontSize={fontSize}
              onChange={onChangeFontSize}
              variant="dark"
            />
            <button
              onClick={onToggleDarkMode}
              aria-label="Ganti Tema Terang atau Gelap"
              className="flex h-8 w-8 items-center justify-center rounded border border-neutral-700 text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-orange-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              onClick={() => onOpenSwipe()}
              className="flex items-center gap-1.5 rounded bg-gradient-to-r from-[#C81E1E] to-[#F97316] px-3 py-1.5 text-xs font-bold text-white shadow-md shadow-orange-950/30 hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5 fill-current animate-swipe-icon" />
              <span>SWIPE BERITA</span>
            </button>
          </div>
        </div>

        {/* Expandable Search Bar (Desktop) */}
        {searchOpen && (
          <div className="border-t border-neutral-800 bg-[#0B0F19]">
            <div className="mx-auto flex max-w-[1280px] items-center gap-3 px-4 sm:px-6 py-2.5">
              <Search className="h-4 w-4 text-neutral-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul berita, topik, atau nama penulis..."
                className="w-full bg-transparent text-sm text-white placeholder-neutral-500 focus:outline-none"
                autoFocus
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="text-xs text-neutral-400 hover:text-white whitespace-nowrap cursor-pointer"
                >
                  Hapus
                </button>
              )}
              <button
                onClick={() => setSearchOpen(false)}
                aria-label="Tutup Pencarian"
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* Bar Popular Tags (Derived Dynamically from Published Articles) */}
      {popularTags.length > 0 && (
        <div className="border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827]">
          <div className="mx-auto flex max-w-[1280px] items-center gap-3 overflow-x-auto no-scrollbar px-4 sm:px-6 py-2.5 text-xs">
            <span className="font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400 whitespace-nowrap shrink-0">
              Topik Populer:
            </span>
            <div className="flex items-center gap-2">
              {popularTags.map((tag) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    onClick={() => setSelectedTag(active ? null : tag)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#111827] text-white dark:bg-[#C81E1E]'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Sorotan Kilas Berita Carousel (Tanpa Nomor pada Card, hanya di Beranda Default) */}
      {isDefaultHome && swipeHighlights.length > 0 && (
        <section
          aria-label="Sorotan Kilas Berita"
          onMouseEnter={() => setCarouselPaused(true)}
          onMouseLeave={() => setCarouselPaused(false)}
          onTouchStart={() => setCarouselPaused(true)}
          onTouchEnd={() => setCarouselPaused(false)}
          className="border-b border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-[#0F172A]/60"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 py-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Zap className="h-4 w-4 text-[#F97316] shrink-0" />
                <h2 className="text-sm font-bold tracking-tight text-neutral-900 dark:text-white truncate">
                  Sorotan Kilas Berita
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="hidden sm:flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Geser Carousel Kiri"
                    onClick={() => scrollCarousel('prev')}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:border-[#C81E1E] hover:text-[#C81E1E] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Geser Carousel Kanan"
                    onClick={() => scrollCarousel('next')}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:border-[#C81E1E] hover:text-[#C81E1E] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
                <button
                  onClick={() => onOpenSwipe()}
                  className="text-xs font-semibold text-[#C81E1E] dark:text-orange-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Putar semua
                </button>
              </div>
            </div>

            <div className="relative">
              <div
                ref={carouselRef}
                className="flex items-stretch gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth pb-1"
              >
                {swipeHighlights.map((art) => (
                  <button
                    key={art.id}
                    onClick={() => onOpenSwipe(art.id)}
                    className="group snap-start flex w-[144px] sm:w-[162px] shrink-0 flex-col text-left cursor-pointer"
                  >
                    <div className="relative rounded-xl p-[2px] bg-gradient-to-tr from-[#C81E1E] via-[#F97316] to-amber-400 transition-transform duration-200 group-hover:-translate-y-0.5">
                      <div className="overflow-hidden rounded-[10px] bg-neutral-900">
                        <NewsVisual
                          article={art}
                          aspectClass="aspect-[3/4]"
                          compact
                          className="rounded-[10px]"
                        />
                        <div className="pointer-events-none absolute inset-[2px] rounded-[10px] bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
                        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-orange-300 truncate">
                            {art.category}
                          </p>
                          <p className="mt-0.5 text-[11px] font-semibold leading-snug text-white line-clamp-2">
                            {art.title}
                          </p>
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Breaking News Ticker (Hanya di Beranda Default) */}
      {isDefaultHome && breakingArticles.length > 0 && (
        <div className="bg-[#C81E1E] text-white">
          <div className="mx-auto flex max-w-[1280px] items-center overflow-hidden px-4 sm:px-6">
            <div className="z-10 flex items-center gap-2 bg-[#991B1B] px-3 py-2 text-xs font-extrabold tracking-widest uppercase shrink-0">
              <span>TERKINI</span>
            </div>
            <div className="relative flex-1 overflow-hidden py-2">
              <div className="animate-ticker flex items-center gap-10 whitespace-nowrap pl-6">
                {[...breakingArticles, ...breakingArticles].map((item, idx) => (
                  <button
                    key={`${item.id}-${idx}`}
                    onClick={() => onSelectArticle(item)}
                    className="inline-flex items-center gap-2 text-xs font-medium text-white/95 hover:text-orange-200 transition-colors cursor-pointer"
                  >
                    <span className="font-mono-tabular text-orange-200">
                      [{item.category}]
                    </span>
                    <span>{item.title}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Grid */}
      <main className="mx-auto max-w-[1280px] px-4 sm:px-6 py-7 space-y-10">
        {!isDefaultHome && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div className="text-sm text-neutral-600 dark:text-neutral-300">
              Menampilkan{' '}
              <strong className="tabular-nums text-neutral-900 dark:text-white">
                {filteredArticles.length.toLocaleString('id-ID')}
              </strong>{' '}
              dari{' '}
              <strong className="tabular-nums text-neutral-900 dark:text-white">
                {filteredTotalCount.toLocaleString('id-ID')}
              </strong>{' '}
              berita
              {selectedCategory !== 'SEMUA' && (
                <span>
                  {' '}
                  · Kategori: <strong>{selectedCategory}</strong>
                </span>
              )}
              {selectedTag && (
                <span>
                  {' '}
                  · Tag: <strong>{selectedTag}</strong>
                </span>
              )}
              {debouncedSearch && (
                <span>
                  {' '}
                  · Kata kunci: <strong>“{debouncedSearch}”</strong>
                </span>
              )}
            </div>
            <button
              onClick={resetFilters}
              className="text-xs font-semibold text-[#C81E1E] dark:text-orange-400 hover:underline cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        )}

        {/* Top 70/30 Editorial Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 70% (8 cols) */}
          <div className="lg:col-span-8 space-y-8">
            {(isLoadingData && publishedArticles.length === 0) ||
            (!isDefaultHome && remoteLoading && remoteFiltered.length === 0) ? (
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-12 text-center">
                <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#C81E1E]" />
                <p className="mt-2 text-sm font-medium text-neutral-600 dark:text-neutral-300">
                  {selectedCategory !== 'SEMUA'
                    ? `Memuat berita kategori ${selectedCategory} dari database...`
                    : 'Memuat berita terbaru dari server...'}
                </p>
              </div>
            ) : heroArticle ? (
              <article className="group overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] transition-shadow hover:shadow-md">
                <div
                  onClick={() => onSelectArticle(heroArticle)}
                  className="cursor-pointer"
                >
                  <NewsVisual
                    article={heroArticle}
                    aspectClass="aspect-[16/9]"
                  />
                </div>
                <div className="p-5 sm:p-7">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                    <span className="font-bold tracking-wider uppercase text-[#C81E1E] dark:text-orange-400">
                      {heroArticle.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{heroArticle.publishedAt}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular">
                      <Eye className="h-3.5 w-3.5" />
                      <span>{formatViewsLabel(getArticleTotalViews(heroArticle), 'compact')}</span>
                    </span>
                  </div>

                  {heroArticle.subtitle && (
                    <p className="mt-2.5 font-editorial text-sm sm:text-base font-semibold leading-snug text-[#C81E1E] dark:text-orange-400">
                      {heroArticle.subtitle}
                    </p>
                  )}

                  <h1
                    onClick={() => onSelectArticle(heroArticle)}
                    className={`${heroArticle.subtitle ? 'mt-1.5' : 'mt-2.5'} font-editorial text-2xl sm:text-3xl font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors cursor-pointer [text-wrap:balance]`}
                  >
                    {heroArticle.title}
                  </h1>

                  <p className="mt-3 news-excerpt-text text-neutral-600 dark:text-neutral-300">
                    {heroArticle.excerpt}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 dark:border-neutral-800 pt-4">
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                      <strong className="text-neutral-800 dark:text-neutral-200">
                        {formatCardCredit(heroArticle.author)}
                      </strong>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onOpenSwipe(heroArticle.id)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-orange-500/10 border border-orange-500/30 px-3 py-1.5 text-xs font-semibold text-[#C81E1E] dark:text-orange-400 hover:bg-[#F97316] hover:text-white transition-colors cursor-pointer"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>Baca Ringkas (Swipe)</span>
                      </button>
                      <button
                        onClick={() => onSelectArticle(heroArticle)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#111827] dark:bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C81E1E] transition-colors cursor-pointer"
                      >
                        <span>Baca Lengkap</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ) : publishedArticles.length === 0 ? (
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-10 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#C81E1E]/10 text-[#C81E1E]">
                  <Newspaper className="h-6 w-6" />
                </div>
                <h2 className="font-editorial text-xl font-bold text-neutral-900 dark:text-white">
                  Belum Ada Berita yang Diterbitkan
                </h2>
                <p className="mx-auto max-w-md text-sm text-neutral-500 dark:text-neutral-400">
                  Belum ada berita tayang saat ini. Berita terbaru dari redaksi Harian Dialog akan otomatis tampil di halaman ini begitu diterbitkan.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-10 text-center">
                <p className="font-editorial text-lg font-semibold text-neutral-900 dark:text-white">
                  Tidak ada berita yang sesuai dengan filter Anda
                </p>
                <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                  Coba reset kata kunci atau pilih kategori lain di menu atas.
                </p>
                <button
                  onClick={resetFilters}
                  className="mt-4 rounded-md bg-[#C81E1E] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Tampilkan Semua Berita
                </button>
              </div>
            )}

            {/* Varied Feed: Berita Terbaru (Asymmetric Wide Split + 2-Col Medium Cards) */}
            {topLatestFeed.length > 0 && (
              <section aria-label="Berita Terbaru">
                <div className="mb-4 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2.5">
                  <h2 className="font-editorial text-xl font-bold text-neutral-900 dark:text-white">
                    {isDefaultHome
                      ? 'Berita Terbaru'
                      : `Berita Terbaru ${
                          selectedCategory !== 'SEMUA' ? `— ${selectedCategory}` : ''
                        }`}
                  </h2>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    Urut posting terbaru
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {topLatestFeed.map((art, idx) => {
                    // First item rendered as a wide horizontal split feature card for visual hierarchy
                    if (idx === 0) {
                      return (
                        <article
                          key={art.id}
                          className="group md:col-span-2 grid grid-cols-1 md:grid-cols-12 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] transition-shadow hover:shadow-md"
                        >
                          <div
                            onClick={() => onSelectArticle(art)}
                            className="md:col-span-6 cursor-pointer"
                          >
                            <NewsVisual
                              article={art}
                              aspectClass="aspect-[16/10] md:h-full"
                            />
                          </div>
                          <div className="md:col-span-6 flex flex-col justify-between p-5">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                                <span className="font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                                  {art.category}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{art.publishedAt}</span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 font-mono-tabular">
                                  <Eye className="h-3 w-3" />
                                  <span>{formatViewsLabel(getArticleTotalViews(art), 'compact')}</span>
                                </span>
                              </div>
                              <h3
                                onClick={() => onSelectArticle(art)}
                                className="mt-2 font-editorial text-xl font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors cursor-pointer [text-wrap:balance]"
                              >
                                {art.title}
                              </h3>
                              <p className="mt-2.5 news-excerpt-text text-neutral-600 dark:text-neutral-400 line-clamp-3">
                                {art.excerpt}
                              </p>
                            </div>
                            <div className="mt-4 flex items-center justify-between gap-2 border-t border-neutral-100 dark:border-neutral-800 pt-3 text-xs">
                              <span className="font-medium text-neutral-600 dark:text-neutral-400 truncate">
                                {formatCardCredit(art.author)}
                              </span>
                              <button
                                onClick={() => onOpenSwipe(art.id)}
                                className="inline-flex items-center gap-1 font-semibold text-[#F97316] hover:text-[#C81E1E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Zap className="h-3.5 w-3.5" />
                                <span>Baca Ringkas (Swipe)</span>
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    }

                    // Alternating medium visual cards and compact cards
                    return (
                      <article
                        key={art.id}
                        className="group flex flex-col justify-between overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] transition-shadow hover:shadow-md"
                      >
                        <div>
                          <div
                            onClick={() => onSelectArticle(art)}
                            className="cursor-pointer"
                          >
                            <NewsVisual
                              article={art}
                              aspectClass="aspect-[16/10]"
                            />
                          </div>
                          <div className="p-4 sm:p-5">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                              <span className="font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                                {art.category}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{art.publishedAt}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-mono-tabular">
                                <Eye className="h-3 w-3" />
                                <span>{formatViewsLabel(getArticleTotalViews(art), 'compact')}</span>
                              </span>
                            </div>
                            <h3
                              onClick={() => onSelectArticle(art)}
                              className="mt-2 font-editorial text-lg font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors cursor-pointer [text-wrap:balance]"
                            >
                              {art.title}
                            </h3>
                            <p className="mt-2 news-excerpt-text text-neutral-600 dark:text-neutral-400 line-clamp-2">
                              {art.excerpt}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-neutral-100 dark:border-neutral-800 px-4 sm:px-5 py-3 text-xs">
                          <span className="text-neutral-500 dark:text-neutral-400 truncate">
                            {formatCardCredit(art.author)}
                          </span>
                          <button
                            onClick={() => onOpenSwipe(art.id)}
                            className="inline-flex items-center gap-1 font-semibold text-[#F97316] hover:text-[#C81E1E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Zap className="h-3.5 w-3.5" />
                            <span>Baca Ringkas (Swipe)</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Pagination Controls: Load More from Supabase */}
                {!isDefaultHome && filteredArticles.length < filteredTotalCount && (
                  <div className="mt-6 flex justify-center">
                    <button
                      type="button"
                      disabled={remoteLoadingMore}
                      onClick={handleLoadMoreFiltered}
                      className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111827] px-5 py-2.5 text-xs font-bold text-neutral-800 dark:text-neutral-200 hover:border-[#C81E1E] hover:text-[#C81E1E] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {remoteLoadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>
                        {remoteLoadingMore
                          ? 'Memuat berita...'
                          : `Muat Lebih Banyak Berita (${filteredArticles.length.toLocaleString('id-ID')} / ${filteredTotalCount.toLocaleString('id-ID')})`}
                      </span>
                    </button>
                  </div>
                )}

                {isDefaultHome &&
                  homeHasMore &&
                  (articleStats?.published || publishedArticles.length) >
                    topLatestFeed.length + 1 && (
                    <div className="mt-6 flex justify-center">
                      <button
                        type="button"
                        disabled={homeLoadingMore}
                        onClick={handleLoadMoreHome}
                        className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111827] px-5 py-2.5 text-xs font-bold text-neutral-800 dark:text-neutral-200 hover:border-[#C81E1E] hover:text-[#C81E1E] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {homeLoadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <span>
                          {homeLoadingMore
                            ? 'Memuat berita terbaru...'
                            : `Muat Berita Terbaru Lainnya (${(
                                articleStats?.published || publishedArticles.length
                              ).toLocaleString('id-ID')} total tayang)`}
                        </span>
                      </button>
                    </div>
                  )}
              </section>
            )}
          </div>

          {/* Right 30% (4 cols) Sidebar */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Vertikal Banner Sponsor (Hanya gambar / video autoplay sesuai urutan) */}
            {sidebarBanners.length > 0 && (
              <div className="space-y-4">
                {sidebarBanners.map((banner) => (
                  <SponsorBannerMedia key={banner.id} banner={banner} />
                ))}
              </div>
            )}

            {/* Daftar Terpopuler 1-5 */}
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5">
              <div className="mb-4 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#C81E1E]" />
                  <h2 className="font-editorial text-lg font-bold text-neutral-900 dark:text-white">
                    Terpopuler Hari Ini
                  </h2>
                </div>
                <span className="text-[11px] text-neutral-400">
                  Berdasarkan Pembaca
                </span>
              </div>

              {popularArticles.length === 0 ? (
                <p className="py-4 text-center text-xs text-neutral-500">
                  Belum ada artikel tayang untuk diranking.
                </p>
              ) : (
                <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {popularArticles.map((art, index) => (
                    <button
                      key={art.id}
                      onClick={() => onSelectArticle(art)}
                      className="group flex w-full items-start gap-3.5 py-3.5 first:pt-0 last:pb-0 text-left cursor-pointer"
                    >
                      <span className="font-editorial font-mono-tabular text-2xl font-bold leading-none text-neutral-300 dark:text-neutral-700 group-hover:text-[#C81E1E] transition-colors shrink-0">
                        0{index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-[#C81E1E] dark:text-orange-400">
                          {art.category}
                        </p>
                        <h3 className="mt-0.5 text-sm font-semibold leading-snug text-neutral-900 dark:text-neutral-100 group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors line-clamp-2">
                          {art.title}
                        </h3>
                        <p className="mt-1 font-mono-tabular text-[11px] text-neutral-400">
                          {formatViewsLabel(getArticleTotalViews(art), 'full')}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

          </aside>
        </div>

        {/* Varied Category Grids Showcase (Full Width Sections per Category) */}
        {isDefaultHome && categorySections.length > 0 && (
          <div className="space-y-10 pt-2">
            {categorySections.map(({ category, items }, sectionIdx) => {
              const variant = sectionIdx % 4;

              return (
                <section
                  key={category}
                  aria-label={`Kanal ${category}`}
                  className="border-t border-neutral-200 dark:border-neutral-800 pt-7"
                >
                  <div className="mb-5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <h2 className="font-editorial text-xl sm:text-2xl font-bold text-neutral-900 dark:text-white">
                        {category}
                      </h2>
                      <span className="text-xs text-neutral-400 tabular-nums">
                        {(
                          articleStats?.categoryCounts?.[category] || items.length
                        ).toLocaleString('id-ID')}{' '}
                        berita
                      </span>
                    </div>
                    <button
                      onClick={() => handleSelectCategory(category)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#C81E1E] dark:text-orange-400 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      <span>Lihat Kanal</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Variasi 0: Editorial Bento Split (1 Besar Kiri + Stack Kompak Kanan) */}
                  {variant === 0 && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                      <article
                        className={`group overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] transition-shadow hover:shadow-md ${
                          items.length > 1
                            ? 'lg:col-span-7 flex flex-col justify-between'
                            : 'lg:col-span-12 grid grid-cols-1 md:grid-cols-12'
                        }`}
                      >
                        <div
                          onClick={() => onSelectArticle(items[0])}
                          className={`cursor-pointer ${
                            items.length === 1 ? 'md:col-span-5' : ''
                          }`}
                        >
                          <NewsVisual
                            article={items[0]}
                            aspectClass={
                              items.length === 1
                                ? 'aspect-[16/10] md:h-full'
                                : 'aspect-[16/9]'
                            }
                          />
                        </div>
                        <div
                          className={`p-5 flex flex-col justify-between ${
                            items.length === 1 ? 'md:col-span-7' : ''
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                              <span className="font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                                {items[0].category}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{items[0].publishedAt}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-mono-tabular">
                                <Eye className="h-3 w-3" />
                                <span>{formatViewsLabel(getArticleTotalViews(items[0]), 'compact')}</span>
                              </span>
                            </div>
                            <h3
                              onClick={() => onSelectArticle(items[0])}
                              className="mt-2 font-editorial text-xl sm:text-2xl font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors cursor-pointer [text-wrap:balance]"
                            >
                              {items[0].title}
                            </h3>
                            <p className="mt-2.5 news-excerpt-text text-neutral-600 dark:text-neutral-400 line-clamp-3">
                              {items[0].excerpt}
                            </p>
                          </div>
                          <div className="mt-4 flex items-center justify-between border-t border-neutral-100 dark:border-neutral-800 pt-3 text-xs">
                            <span className="text-neutral-500 dark:text-neutral-400">
                              {formatCardCredit(items[0].author)}
                            </span>
                            <button
                              onClick={() => onOpenSwipe(items[0].id)}
                              className="inline-flex items-center gap-1 font-semibold text-[#F97316] hover:text-[#C81E1E] cursor-pointer"
                            >
                              <Zap className="h-3.5 w-3.5" />
                              <span>Swipe</span>
                            </button>
                          </div>
                        </div>
                      </article>

                      {items.length > 1 && (
                        <div className="lg:col-span-5 flex flex-col divide-y divide-neutral-200 dark:divide-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] px-5">
                          {items.slice(1, 5).map((art) => (
                            <article
                              key={art.id}
                              onClick={() => onSelectArticle(art)}
                              className="group flex items-start gap-4 py-4 cursor-pointer"
                            >
                              <div className="w-24 sm:w-28 shrink-0 overflow-hidden rounded-lg">
                                <NewsVisual
                                  article={art}
                                  aspectClass="aspect-[4/3]"
                                  compact
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                                  {art.publishedAt}
                                </p>
                                <h3 className="mt-1 font-editorial text-sm sm:text-base font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors line-clamp-2">
                                  {art.title}
                                </h3>
                                <p className="mt-1.5 font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
                                  {formatCardCredit(art.author)} ·{' '}
                                  {formatViewsLabel(getArticleTotalViews(art), 'compact')}
                                </p>
                              </div>
                            </article>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Variasi 1: Asymmetric Mosaic (1 Lebar 6-col + Kartu 3-col / 6-col) */}
                  {variant === 1 && (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                      {items.slice(0, 5).map((art, idx) => {
                        const isLead = idx === 0 && items.length >= 2;
                        const colSpan =
                          items.length === 1
                            ? 'md:col-span-12'
                            : isLead
                            ? 'md:col-span-6'
                            : items.length === 2
                            ? 'md:col-span-6'
                            : idx <= 2
                            ? 'md:col-span-3'
                            : 'md:col-span-6';
                        return (
                          <article
                            key={art.id}
                            className={`group flex flex-col justify-between overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] transition-shadow hover:shadow-md ${colSpan}`}
                          >
                            <div>
                              <div
                                onClick={() => onSelectArticle(art)}
                                className="cursor-pointer"
                              >
                                <NewsVisual
                                  article={art}
                                  aspectClass={
                                    isLead ? 'aspect-[16/10]' : 'aspect-[4/3]'
                                  }
                                  compact={!isLead && idx <= 2 && items.length >= 3}
                                />
                              </div>
                              <div className="p-4">
                                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                                  {art.publishedAt} ·{' '}
                                  <span className="font-mono-tabular">
                                    {formatViewsLabel(getArticleTotalViews(art), 'compact')}
                                  </span>
                                </p>
                                <h3
                                  onClick={() => onSelectArticle(art)}
                                  className={`mt-1.5 font-editorial font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors cursor-pointer [text-wrap:balance] ${
                                    isLead ? 'text-xl' : 'text-base'
                                  }`}
                                >
                                  {art.title}
                                </h3>
                                {isLead && (
                                  <p className="mt-2 news-excerpt-text text-neutral-600 dark:text-neutral-400 line-clamp-2">
                                    {art.excerpt}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center justify-between border-t border-neutral-100 dark:border-neutral-800 px-4 py-2.5 text-[11px]">
                              <span className="text-neutral-500 dark:text-neutral-400 truncate">
                                {formatCardCredit(art.author)}
                              </span>
                              <button
                                onClick={() => onOpenSwipe(art.id)}
                                className="font-semibold text-[#F97316] hover:text-[#C81E1E] cursor-pointer"
                              >
                                Swipe →
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}

                  {/* Variasi 2: Grid 4-Kolom Kompak */}
                  {variant === 2 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                      {items.slice(0, 8).map((art) => (
                        <article
                          key={art.id}
                          className="group flex flex-col justify-between overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] transition-shadow hover:shadow-md"
                        >
                          <div>
                            <div
                              onClick={() => onSelectArticle(art)}
                              className="cursor-pointer"
                            >
                              <NewsVisual
                                article={art}
                                aspectClass="aspect-[4/3]"
                                compact
                              />
                            </div>
                            <div className="p-4">
                              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                                {art.publishedAt} ·{' '}
                                <span className="font-mono-tabular">
                                  {formatViewsLabel(getArticleTotalViews(art), 'compact')}
                                </span>
                              </p>
                              <h3
                                onClick={() => onSelectArticle(art)}
                                className="mt-1.5 font-editorial text-base font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors cursor-pointer line-clamp-3 [text-wrap:balance]"
                              >
                                {art.title}
                              </h3>
                            </div>
                          </div>
                          <div className="flex items-center justify-between border-t border-neutral-100 dark:border-neutral-800 px-4 py-2.5 text-[11px]">
                            <span className="text-neutral-500 dark:text-neutral-400 truncate">
                              {formatCardCredit(art.author)}
                            </span>
                            <button
                              onClick={() => onOpenSwipe(art.id)}
                              className="font-semibold text-[#F97316] hover:text-[#C81E1E] cursor-pointer"
                            >
                              Swipe
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}

                  {/* Variasi 3: 2-Kolom Medium + Daftar Tajuk Ringkas */}
                  {variant === 3 && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                      <div
                        className={`grid grid-cols-1 sm:grid-cols-2 gap-5 ${
                          items.length > 2 ? 'lg:col-span-7' : 'lg:col-span-12'
                        }`}
                      >
                        {items.slice(0, 2).map((art) => (
                          <article
                            key={art.id}
                            className="group flex flex-col justify-between overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] transition-shadow hover:shadow-md"
                          >
                            <div>
                              <div
                                onClick={() => onSelectArticle(art)}
                                className="cursor-pointer"
                              >
                                <NewsVisual
                                  article={art}
                                  aspectClass="aspect-[16/10]"
                                />
                              </div>
                              <div className="p-4">
                                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                                  {art.publishedAt} ·{' '}
                                  <span className="font-mono-tabular">
                                    {formatViewsLabel(getArticleTotalViews(art), 'compact')}
                                  </span>
                                </p>
                                <h3
                                  onClick={() => onSelectArticle(art)}
                                  className="mt-1.5 font-editorial text-lg font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors cursor-pointer [text-wrap:balance]"
                                >
                                  {art.title}
                                </h3>
                              </div>
                            </div>
                            <div className="flex items-center justify-between border-t border-neutral-100 dark:border-neutral-800 px-4 py-2.5 text-xs">
                              <span className="text-neutral-500 dark:text-neutral-400 truncate">
                                {formatCardCredit(art.author)}
                              </span>
                              <button
                                onClick={() => onOpenSwipe(art.id)}
                                className="font-semibold text-[#F97316] hover:text-[#C81E1E] cursor-pointer"
                              >
                                Swipe →
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>

                      {items.length > 2 && (
                        <div className="lg:col-span-5 divide-y divide-neutral-200 dark:divide-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] px-5">
                          {items.slice(2, 6).map((art) => (
                            <article
                              key={art.id}
                              onClick={() => onSelectArticle(art)}
                              className="group flex items-center gap-3.5 py-3.5 cursor-pointer"
                            >
                              <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg">
                                <NewsVisual
                                  article={art}
                                  aspectClass="h-full w-full"
                                  compact
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                                  {art.publishedAt} ·{' '}
                                  {formatCardCredit(art.author)} ·{' '}
                                  <span className="font-mono-tabular">
                                    {formatViewsLabel(getArticleTotalViews(art), 'compact')}
                                  </span>
                                </p>
                                <h3 className="mt-0.5 font-editorial text-sm font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors line-clamp-2">
                                  {art.title}
                                </h3>
                              </div>
                            </article>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* Footer Portal */}
      <footer className="mt-10 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827]">
        <div className="mx-auto flex max-w-[1280px] flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 py-6 text-xs text-neutral-500 dark:text-neutral-400">
          <div>
            <span className="font-editorial text-sm font-bold text-neutral-900 dark:text-white">
              Harian Dialog
            </span>{' '}
            · © {new Date().getFullYear()} hariandialog.co.id.
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <button
              onClick={() => onOpenInfoModal('kontak')}
              className="hover:text-[#C81E1E] cursor-pointer whitespace-nowrap"
            >
              Kontak Kami
            </button>
            <button
              onClick={() => onOpenInfoModal('pedoman')}
              className="hover:text-[#C81E1E] cursor-pointer whitespace-nowrap"
            >
              Pedoman Pemberitaan
            </button>
            <button
              onClick={() => onOpenInfoModal('redaksi')}
              className="hover:text-[#C81E1E] cursor-pointer whitespace-nowrap"
            >
              Redaksi
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
