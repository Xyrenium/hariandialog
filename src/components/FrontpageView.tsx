import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Sun,
  Moon,
  Zap,
  Radio,
  ArrowRight,
  Layers,
  X,
  ExternalLink,
  TrendingUp,
  PenSquare,
  Loader2,
} from 'lucide-react';
import { AdSettings, Article, AuthUser, NewsCategory } from '../types/news';
import { formatIndonesianDate, NEWS_CATEGORIES } from '../data/editorialConfig';
import { sanitizeHttpUrl } from '../services/cmsService';
import { NewsVisual } from './NewsVisual';
import { InfoModalType } from './EditorialModals';
import { BrandLogo } from './BrandLogo';

interface FrontpageViewProps {
  articles: Article[];
  adSettings: AdSettings;
  isLoadingData?: boolean;
  darkMode: boolean;
  currentUser: AuthUser | null;
  initialCategory?: NewsCategory | 'SEMUA';
  onToggleDarkMode: () => void;
  onOpenSwipe: (articleId?: string) => void;
  onOpenAdmin: () => void;
  onSelectArticle: (article: Article) => void;
  onOpenInfoModal: (type: InfoModalType) => void;
}

export const FrontpageView: React.FC<FrontpageViewProps> = ({
  articles,
  adSettings,
  isLoadingData = false,
  darkMode,
  currentUser,
  initialCategory = 'SEMUA',
  onToggleDarkMode,
  onOpenSwipe,
  onOpenAdmin,
  onSelectArticle,
  onOpenInfoModal,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<NewsCategory | 'SEMUA'>(
    initialCategory
  );
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setSelectedCategory(initialCategory);
  }, [initialCategory]);

  const publishedArticles = useMemo(
    () => articles.filter((a) => a.status === 'published'),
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

  const filteredArticles = useMemo(() => {
    return publishedArticles.filter((art) => {
      const matchCat = selectedCategory === 'SEMUA' || art.category === selectedCategory;
      const matchTag =
        !selectedTag ||
        art.tags.some((t) => t.toLowerCase() === selectedTag.toLowerCase());
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        art.title.toLowerCase().includes(q) ||
        art.excerpt.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q) ||
        art.author.toLowerCase().includes(q);
      return matchCat && matchTag && matchSearch;
    });
  }, [publishedArticles, selectedCategory, selectedTag, searchQuery]);

  const heroArticle = filteredArticles.find((a) => a.isHero) || filteredArticles[0] || null;
  const gridArticles = filteredArticles.filter((a) => a.id !== heroArticle?.id);
  const swipeHighlights = useMemo(
    () =>
      publishedArticles
        .filter((a) => a.swipeActive)
        .sort((a, b) => (a.swipeOrder || 999) - (b.swipeOrder || 999))
        .slice(0, 8),
    [publishedArticles]
  );
  const popularArticles = useMemo(
    () => [...publishedArticles].sort((a, b) => b.views - a.views).slice(0, 5),
    [publishedArticles]
  );
  const breakingArticles = useMemo(
    () => publishedArticles.filter((a) => a.isBreaking || a.isHero),
    [publishedArticles]
  );

  const headerSponsor = adSettings.sponsorBanners.find(
    (b) => b.active && b.position === 'header'
  );
  const sidebarSponsor = adSettings.sponsorBanners.find(
    (b) => b.active && b.position === 'sidebar'
  );

  const resetFilters = () => {
    setSelectedCategory('SEMUA');
    setSelectedTag(null);
    setSearchQuery('');
  };

  const todayFormatted = useMemo(() => formatIndonesianDate(), []);

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0F19] text-[#111827] dark:text-neutral-100 transition-colors">
      {/* Top Utility Bar */}
      <div className="border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2 text-xs">
          <div className="flex items-center gap-3 text-neutral-600 dark:text-neutral-400">
            <span className="font-semibold text-neutral-900 dark:text-neutral-200">
              {todayFormatted}
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-neutral-300 dark:text-neutral-700">|</span>
            <span className="hidden sm:inline">hariandialog.co.id · Edisi Nasional</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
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
            <button
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 rounded border border-[#C81E1E]/30 bg-[#C81E1E]/10 px-2.5 py-1 font-semibold text-[#C81E1E] dark:text-orange-400 dark:border-orange-500/30 hover:bg-[#C81E1E] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>
                {currentUser
                  ? `Ruang Redaksi (${currentUser.name.split(' ')[0]})`
                  : 'Masuk Ruang Redaksi'}
              </span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Header Utama: Brand Logo + 728x90 Leaderboard Ad Slot */}
      <header className="bg-white dark:bg-[#111827] border-b border-neutral-200 dark:border-neutral-800">
        <div className="mx-auto flex max-w-[1280px] flex-col lg:flex-row lg:items-center lg:justify-between gap-5 px-4 sm:px-6 py-5">
          <button
            onClick={resetFilters}
            aria-label="Harian Dialog — Kembali ke Beranda"
            className="flex items-center text-left group cursor-pointer shrink-0"
          >
            <BrandLogo size="lg" />
          </button>

          {/* Slot Leaderboard 728x90 */}
          <div className="w-full lg:w-[728px] shrink-0">
            <div className="mb-1 flex items-center justify-between text-[10px] tracking-wider uppercase text-neutral-400">
              <span>Advertisement / Space Iklan</span>
              <span className="font-mono-tabular">728 × 90</span>
            </div>
            {headerSponsor ? (
              <a
                href={sanitizeHttpUrl(headerSponsor.targetUrl) || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-[90px] w-full items-center justify-between overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700 bg-gradient-to-r from-[#111827] via-[#1E293B] to-[#C81E1E] px-5 text-white hover:opacity-95 transition-opacity"
              >
                {headerSponsor.imageUrl ? (
                  <img
                    src={headerSponsor.imageUrl}
                    alt={headerSponsor.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-300">
                        Sponsor · {headerSponsor.clientName}
                      </p>
                      <p className="font-editorial text-base sm:text-lg font-bold">
                        {headerSponsor.title}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded bg-white px-3 py-1.5 text-xs font-bold text-[#111827] shrink-0">
                      Selengkapnya <ExternalLink className="h-3 w-3" />
                    </span>
                  </>
                )}
              </a>
            ) : adSettings.headerSlotActive ? (
              <div className="flex h-[90px] w-full items-center justify-between rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-100/80 dark:bg-neutral-900/70 px-5">
                <div>
                  <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                    Google AdSense Leaderboard · Slot Header Aktif
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {adSettings.headerScript.trim()
                      ? 'Skrip Google AdSense terpasang dari Dashboard Iklan.'
                      : 'Slot aktif — tempel kode script AdSense di menu Manajemen Iklan.'}
                  </p>
                </div>
                <span className="rounded bg-neutral-200 dark:bg-neutral-800 px-2.5 py-1 font-mono-tabular text-[11px] text-neutral-600 dark:text-neutral-300 shrink-0">
                  728×90
                </span>
              </div>
            ) : (
              <div className="flex h-[90px] w-full items-center justify-center rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 text-xs text-neutral-400">
                Slot Iklan Header 728×90 belum diaktifkan
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Navbar Kategori Gelap (#111827) */}
      <nav
        aria-label="Kategori Berita"
        className="bg-[#111827] text-white border-b border-neutral-800"
      >
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-2.5">
            <button
              onClick={() => setSelectedCategory('SEMUA')}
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
                  onClick={() => setSelectedCategory(cat)}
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
            <button
              onClick={onToggleDarkMode}
              aria-label="Ganti Tema Terang atau Gelap"
              className="flex h-8 w-8 items-center justify-center rounded border border-neutral-700 text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="h-4 w-4 text-orange-400" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => onOpenInfoModal('live')}
              className="flex items-center gap-1.5 rounded bg-neutral-800 border border-neutral-700 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-neutral-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Radio className="h-3.5 w-3.5 text-[#C81E1E]" />
              <span>LIVE</span>
            </button>
            <button
              onClick={() => onOpenSwipe(heroArticle?.id)}
              className="flex items-center gap-1.5 rounded bg-gradient-to-r from-[#C81E1E] to-[#F97316] px-3 py-1.5 text-xs font-bold text-white shadow-md shadow-orange-950/30 hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5 fill-current" />
              <span>SWIPE BERITA</span>
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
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

      {/* Story Highlight Strip (Pintu Masuk Swipe Berita) */}
      {swipeHighlights.length > 0 && (
        <section
          aria-label="Ringkasan Story Berita Hari Ini"
          className="border-b border-neutral-200 dark:border-neutral-800 bg-white/70 dark:bg-[#0F172A]/50"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 py-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-[#F97316]" />
                <h2 className="text-sm font-bold tracking-tight text-neutral-900 dark:text-white">
                  Sorotan Kilas Berita (Mode Swipe)
                </h2>
                <span className="hidden sm:inline text-xs text-neutral-500 dark:text-neutral-400">
                  · Ketuk kartu untuk membaca ringkas bergaya Story
                </span>
              </div>
              <button
                onClick={() => onOpenSwipe(swipeHighlights[0]?.id)}
                className="text-xs font-semibold text-[#C81E1E] dark:text-orange-400 hover:underline whitespace-nowrap cursor-pointer"
              >
                Putar Semua Story →
              </button>
            </div>

            <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1">
              {swipeHighlights.map((art, index) => (
                <button
                  key={art.id}
                  onClick={() => onOpenSwipe(art.id)}
                  className="group flex w-[132px] sm:w-[144px] shrink-0 flex-col text-left cursor-pointer"
                >
                  <div className="relative rounded-xl p-[2px] bg-gradient-to-tr from-[#C81E1E] via-[#F97316] to-amber-400 transition-transform duration-200 group-hover:-translate-y-0.5">
                    <div className="overflow-hidden rounded-[10px] bg-neutral-900">
                      <NewsVisual
                        article={art}
                        aspectClass="aspect-[3/4]"
                        compact
                        className="rounded-[10px]"
                      />
                      <div className="pointer-events-none absolute inset-[2px] rounded-[10px] bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                      <div className="pointer-events-none absolute top-2 left-2 rounded bg-black/60 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-white">
                        0{index + 1}
                      </div>
                      <div className="pointer-events-none absolute bottom-2 left-2 right-2">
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
        </section>
      )}

      {/* Breaking News Ticker (Only when real breaking/hero articles exist) */}
      {breakingArticles.length > 0 && (
        <div className="bg-[#C81E1E] text-white">
          <div className="mx-auto flex max-w-[1280px] items-center overflow-hidden px-4 sm:px-6">
            <div className="z-10 flex items-center gap-2 bg-[#991B1B] px-3 py-2 text-xs font-extrabold tracking-widest uppercase shrink-0">
              <span>EXCLUSIVE</span>
            </div>
            <div className="relative flex-1 overflow-hidden py-2">
              <div className="animate-ticker flex items-center gap-10 whitespace-nowrap pl-6">
                {[...breakingArticles, ...breakingArticles].map((item, idx) => (
                  <button
                    key={`${item.id}-${idx}`}
                    onClick={() => onSelectArticle(item)}
                    className="inline-flex items-center gap-2 text-xs font-medium text-white/95 hover:text-orange-200 transition-colors cursor-pointer"
                  >
                    <span className="font-mono-tabular text-orange-200">[{item.category}]</span>
                    <span>{item.title}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Grid: Left 70% + Right 30% */}
      <main className="mx-auto max-w-[1280px] px-4 sm:px-6 py-7">
        {(selectedCategory !== 'SEMUA' || selectedTag || searchQuery) && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div className="text-sm text-neutral-600 dark:text-neutral-300">
              Menampilkan <strong className="tabular-nums text-neutral-900 dark:text-white">{filteredArticles.length}</strong> berita
              {selectedCategory !== 'SEMUA' && <span> · Kategori: <strong>{selectedCategory}</strong></span>}
              {selectedTag && <span> · Tag: <strong>{selectedTag}</strong></span>}
              {searchQuery && <span> · Kata kunci: <strong>“{searchQuery}”</strong></span>}
            </div>
            <button
              onClick={resetFilters}
              className="text-xs font-semibold text-[#C81E1E] dark:text-orange-400 hover:underline cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left 70% (8 cols) */}
          <div className="lg:col-span-8 space-y-8">
            {isLoadingData && publishedArticles.length === 0 ? (
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-12 text-center">
                <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#C81E1E]" />
                <p className="mt-2 text-sm font-medium text-neutral-600 dark:text-neutral-300">
                  Memuat berita terbaru dari server...
                </p>
              </div>
            ) : heroArticle ? (
              <article className="group overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] transition-shadow hover:shadow-md">
                <div
                  onClick={() => onSelectArticle(heroArticle)}
                  className="cursor-pointer"
                >
                  <NewsVisual article={heroArticle} aspectClass="aspect-[16/9]" />
                </div>
                <div className="p-5 sm:p-7">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                    <span className="font-bold tracking-wider uppercase text-[#C81E1E] dark:text-orange-400">
                      {heroArticle.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{heroArticle.publishedAt}</span>
                    <span aria-hidden="true">·</span>
                    <span>{heroArticle.readTime}</span>
                  </div>

                  <h1
                    onClick={() => onSelectArticle(heroArticle)}
                    className="mt-2.5 font-editorial text-2xl sm:text-3xl font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors cursor-pointer [text-wrap:balance]"
                  >
                    {heroArticle.title}
                  </h1>

                  <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-neutral-600 dark:text-neutral-300">
                    {heroArticle.excerpt}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 dark:border-neutral-800 pt-4">
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                      Oleh <strong className="text-neutral-800 dark:text-neutral-200">{heroArticle.author}</strong> · {heroArticle.authorRole}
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
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-10 text-center space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#C81E1E]/10 text-[#C81E1E]">
                  <PenSquare className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-editorial text-xl font-bold text-neutral-900 dark:text-white">
                    Belum Ada Berita yang Diterbitkan
                  </h2>
                  <p className="mt-1.5 mx-auto max-w-md text-sm text-neutral-500 dark:text-neutral-400">
                    Portal ini siap digunakan dengan data nyata. Masuk ke Ruang Redaksi untuk menulis, mengunggah foto, dan menayangkan artikel pertama Anda.
                  </p>
                </div>
                <button
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#C81E1E] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors cursor-pointer"
                >
                  <PenSquare className="h-4 w-4" />
                  <span>Masuk Ruang Redaksi & Upload Artikel</span>
                </button>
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

            {/* Grid Kartu Berita */}
            {gridArticles.length > 0 && (
              <section aria-label="Berita Terbaru Pilihan Redaksi">
                <div className="mb-4 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2.5">
                  <h2 className="font-editorial text-xl font-bold text-neutral-900 dark:text-white">
                    Berita Terbaru & Liputan Daerah
                  </h2>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    {gridArticles.length} artikel lainnya
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {gridArticles.map((art) => (
                    <article
                      key={art.id}
                      className="group flex flex-col justify-between overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] transition-shadow hover:shadow-md"
                    >
                      <div>
                        <div
                          onClick={() => onSelectArticle(art)}
                          className="cursor-pointer"
                        >
                          <NewsVisual article={art} aspectClass="aspect-[16/10]" />
                        </div>
                        <div className="p-4 sm:p-5">
                          <div className="flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                            <span className="font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                              {art.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{art.publishedAt}</span>
                          </div>
                          <h3
                            onClick={() => onSelectArticle(art)}
                            className="mt-2 font-editorial text-lg font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 transition-colors cursor-pointer [text-wrap:balance]"
                          >
                            {art.title}
                          </h3>
                          <p className="mt-2 text-xs sm:text-sm leading-relaxed text-neutral-600 dark:text-neutral-400 line-clamp-2">
                            {art.excerpt}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-neutral-100 dark:border-neutral-800 px-4 sm:px-5 py-3 text-xs">
                        <span className="text-neutral-500 dark:text-neutral-400 truncate">
                          {art.author}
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
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right 30% (4 cols) Sidebar */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Slot Google AdSense Square 300x250 */}
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4">
              <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-400">
                <span>Advertisement / Google AdSense</span>
                <span className="font-mono-tabular">300 × 250</span>
              </div>
              {adSettings.sidebarSlotActive ? (
                <div className="flex h-[250px] flex-col items-center justify-center rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900/70 p-5 text-center">
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Space Iklan Sidebar Aktif
                  </p>
                  <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                    {adSettings.sidebarScript.trim()
                      ? 'Unit iklan AdSense 300×250 telah dikonfigurasi.'
                      : 'Tempel kode script AdSense 300×250 melalui Dashboard Manajemen Iklan.'}
                  </p>
                </div>
              ) : (
                <div className="flex h-[250px] items-center justify-center rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 text-xs text-neutral-400 text-center p-4">
                  Slot Sidebar 300×250 belum diaktifkan
                </div>
              )}
            </div>

            {/* Daftar Terpopuler 1-5 */}
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5">
              <div className="mb-4 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#C81E1E]" />
                  <h2 className="font-editorial text-lg font-bold text-neutral-900 dark:text-white">
                    Terpopuler Hari Ini
                  </h2>
                </div>
                <span className="text-[11px] text-neutral-400">Berdasarkan Pembaca</span>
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
                          {art.views.toLocaleString('id-ID')} pembaca
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Slot Banner Iklan Sponsor Kedua */}
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4">
              <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-400">
                <span>Partner Sponsor Mandiri</span>
                <span>Native Banner</span>
              </div>
              {sidebarSponsor ? (
                <a
                  href={sanitizeHttpUrl(sidebarSponsor.targetUrl) || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700 bg-gradient-to-br from-[#111827] via-[#1F2937] to-[#9A3412] p-5 text-white hover:opacity-95 transition-opacity"
                >
                  {sidebarSponsor.imageUrl ? (
                    <img
                      src={sidebarSponsor.imageUrl}
                      alt={sidebarSponsor.title}
                      className="h-44 w-full rounded object-cover mb-3"
                    />
                  ) : null}
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-300">
                    {sidebarSponsor.clientName}
                  </p>
                  <p className="mt-1.5 font-editorial text-lg font-bold leading-snug">
                    {sidebarSponsor.title}
                  </p>
                  <p className="mt-2 text-xs text-neutral-300">
                    Periode tayang: {sidebarSponsor.startDate} s.d. {sidebarSponsor.endDate}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1.5 rounded bg-[#F97316] px-3 py-1.5 text-xs font-bold text-white">
                    <span>Kunjungi Penawaran</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </span>
                </a>
              ) : (
                <div className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 p-6 text-center text-xs text-neutral-500">
                  Belum ada banner sponsor aktif untuk posisi sidebar. Atur melalui menu Manajemen Iklan di Ruang Redaksi.
                </div>
              )}
            </div>
          </aside>
        </div>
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
          <div className="flex items-center gap-5">
            <button onClick={() => onOpenInfoModal('redaksi')} className="hover:text-[#C81E1E] cursor-pointer">
              Tentang Redaksi
            </button>
            <button onClick={() => onOpenInfoModal('pedoman')} className="hover:text-[#C81E1E] cursor-pointer">
              Pedoman Siber
            </button>
            <button onClick={() => onOpenInfoModal('kontak')} className="hover:text-[#C81E1E] cursor-pointer">
              Pasang Iklan
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
