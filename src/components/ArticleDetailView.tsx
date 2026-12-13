import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Zap,
  Share2,
  Copy,
  Check,
  MessageCircle,
  Sun,
  Moon,
  TrendingUp,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { AdSettings, Article, AuthUser, NewsCategory } from '../types/news';
import { cmsService, sanitizeHttpUrl } from '../services/cmsService';
import { NewsVisual } from './NewsVisual';
import { BrandLogo } from './BrandLogo';

interface ArticleDetailViewProps {
  article: Article;
  allArticles: Article[];
  adSettings: AdSettings;
  darkMode: boolean;
  currentUser: AuthUser | null;
  onToggleDarkMode: () => void;
  onBackHome: (category?: NewsCategory) => void;
  onSelectArticle: (article: Article) => void;
  onOpenSwipe: (articleId: string) => void;
  onOpenAuthOrAdmin: () => void;
  onNotify: (msg: string) => void;
  onArticleViewed?: (articleId: string) => void;
}

export const ArticleDetailView: React.FC<ArticleDetailViewProps> = ({
  article,
  allArticles,
  adSettings,
  darkMode,
  currentUser,
  onToggleDarkMode,
  onBackHome,
  onSelectArticle,
  onOpenSwipe,
  onOpenAuthOrAdmin,
  onNotify,
  onArticleViewed,
}) => {
  const [copied, setCopied] = useState(false);
  const [resolvedArticle, setResolvedArticle] = useState<Article>(article);

  useEffect(() => {
    setResolvedArticle(article);
    onArticleViewed?.(article.id);
    let cancelled = false;
    cmsService.fetchArticleBySlug(article.slug).then((fresh) => {
      if (!cancelled && fresh) {
        setResolvedArticle(fresh);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [article.id]);

  // SEO-Ready dynamic page title & meta description
  useEffect(() => {
    const prevTitle = document.title;
    document.title = `${resolvedArticle.title} — Harian Dialog`;
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') || '';
    if (metaDesc) {
      metaDesc.setAttribute('content', resolvedArticle.excerpt);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });

    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc) {
        metaDesc.setAttribute('content', prevDesc);
      }
    };
  }, [resolvedArticle]);

  const articleUrl = `${window.location.origin}/?artikel=${encodeURIComponent(resolvedArticle.slug)}`;

  const relatedArticles = useMemo(() => {
    const others = allArticles.filter((a) => a.id !== resolvedArticle.id && a.status === 'published');
    const sameCat = others.filter((a) => a.category === resolvedArticle.category);
    const rest = others.filter((a) => a.category !== resolvedArticle.category);
    return [...sameCat, ...rest].slice(0, 4);
  }, [allArticles, resolvedArticle]);

  const popularArticles = useMemo(
    () =>
      allArticles
        .filter((a) => a.status === 'published')
        .sort((a, b) => b.views - a.views)
        .slice(0, 5),
    [allArticles]
  );

  const sidebarSponsor = adSettings.sponsorBanners.find(
    (b) => b.active && b.position === 'sidebar'
  );

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(articleUrl);
    } catch {
      // Fallback ignored in restricted iframe
    }
    setCopied(true);
    onNotify('Tautan artikel berhasil disalin ke clipboard.');
    window.setTimeout(() => setCopied(false), 2000);
  };

  const shareWhatsApp = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(`${resolvedArticle.title} — Baca selengkapnya: ${articleUrl}`)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const shareX = () => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(resolvedArticle.title)}&url=${encodeURIComponent(articleUrl)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Split content to inject In-Article AdSense slot safely in the middle
  const midIndex = Math.max(1, Math.floor(resolvedArticle.content.length / 2));
  const firstHalf = resolvedArticle.content.slice(0, midIndex);
  const secondHalf = resolvedArticle.content.slice(midIndex);

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0F19] text-[#111827] dark:text-neutral-100 transition-colors">
      {/* Clean Sticky Reader Header */}
      <header className="sticky top-0 z-40 border-b border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => onBackHome()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Beranda</span>
            </button>
            <button
              onClick={() => onBackHome()}
              aria-label="Harian Dialog"
              className="cursor-pointer shrink-0"
            >
              <BrandLogo size="sm" />
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onOpenSwipe(resolvedArticle.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#C81E1E] to-[#F97316] px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:brightness-110 transition-all whitespace-nowrap cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5 fill-current" />
              <span>Buka dalam Mode Swipe</span>
            </button>
            <button
              onClick={onToggleDarkMode}
              aria-label="Ganti Mode Gelap/Terang"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              {darkMode ? <Sun className="h-4 w-4 text-orange-400" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={onOpenAuthOrAdmin}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[#C81E1E]/30 bg-[#C81E1E]/10 px-3 py-1.5 text-xs font-semibold text-[#C81E1E] dark:text-orange-400 hover:bg-[#C81E1E] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>{currentUser ? `Redaksi (${currentUser.name.split(' ')[0]})` : 'Masuk Ruang Redaksi'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-4 sm:px-6 py-7">
        {/* Breadcrumb SEO */}
        <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
          <button
            onClick={() => onBackHome()}
            className="hover:text-[#C81E1E] dark:hover:text-orange-400 transition-colors cursor-pointer"
          >
            Beranda
          </button>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          <button
            onClick={() => onBackHome(resolvedArticle.category)}
            className="font-semibold text-[#C81E1E] dark:text-orange-400 hover:underline cursor-pointer"
          >
            {resolvedArticle.category}
          </button>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate max-w-xs sm:max-w-md text-neutral-700 dark:text-neutral-300">
            {resolvedArticle.title}
          </span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left 70%: Full Article */}
          <article className="lg:col-span-8 space-y-6">
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 sm:p-8">
              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                <span className="font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  {resolvedArticle.category}
                </span>
                <span aria-hidden="true">·</span>
                <span>{resolvedArticle.publishedAt}</span>
                <span aria-hidden="true">·</span>
                <span>{resolvedArticle.readTime}</span>
              </div>

              <h1 className="mt-3 font-editorial text-2xl sm:text-4xl font-bold leading-tight text-neutral-900 dark:text-white [text-wrap:balance]">
                {resolvedArticle.title}
              </h1>

              <p className="mt-3 text-base leading-relaxed text-neutral-600 dark:text-neutral-300">
                {resolvedArticle.excerpt}
              </p>

              {/* Author & Quick Action Bar */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-y border-neutral-200 dark:border-neutral-800 py-3.5">
                <div className="text-xs text-neutral-600 dark:text-neutral-300">
                  <p className="font-bold text-neutral-900 dark:text-white">{resolvedArticle.author}</p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{resolvedArticle.authorRole}</p>
                </div>

                {/* Share Buttons: WhatsApp, X, Copy Link + Swipe CTA */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={shareWhatsApp}
                    aria-label="Bagikan ke WhatsApp"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    onClick={shareX}
                    aria-label="Bagikan ke X"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 px-2.5 py-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Bagikan ke X</span>
                  </button>
                  <button
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 px-2.5 py-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Tersalin' : 'Salin Tautan'}</span>
                  </button>
                </div>
              </div>

              {/* Main Photo / Auto-Sliding Gallery (hanya tampil jika artikel memiliki foto) */}
              {(resolvedArticle.imageUrl ||
                (resolvedArticle.imageUrls && resolvedArticle.imageUrls.length > 0)) && (
                <figure className="mt-6">
                  <NewsVisual
                    article={resolvedArticle}
                    aspectClass="aspect-[16/9]"
                    className="rounded-xl"
                    autoSlide
                  />
                  {resolvedArticle.imageCaption && (
                    <figcaption className="mt-2.5 text-xs italic text-neutral-500 dark:text-neutral-400">
                      {resolvedArticle.imageCaption}
                    </figcaption>
                  )}
                </figure>
              )}

              {/* Editorial Summary Box */}
              <div className="mt-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                    Poin Ringkas Redaksi
                  </p>
                  <button
                    onClick={() => onOpenSwipe(resolvedArticle.id)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#F97316] hover:underline cursor-pointer"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>Buka dalam Mode Swipe →</span>
                  </button>
                </div>
                <ul className="space-y-1.5 text-sm text-neutral-700 dark:text-neutral-300">
                  {resolvedArticle.swipePoints.map((pt, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F97316]" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Article Body First Half */}
              <div className="mx-auto mt-7 max-w-2xl space-y-5 text-base leading-[1.8] text-neutral-800 dark:text-neutral-200">
                {firstHalf.map((paragraph, i) => (
                  <p
                    key={i}
                    className={
                      i === 0
                        ? 'first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-editorial first-letter:text-5xl first-letter:font-bold first-letter:text-[#C81E1E]'
                        : ''
                    }
                  >
                    {paragraph}
                  </p>
                ))}
              </div>

              {/* In-Article Google AdSense Slot in the Middle of Paragraphs */}
              {adSettings.inArticleSlotActive && (
                <div className="my-8 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900/70 p-4 sm:p-5">
                  <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-400">
                    <span>Advertisement / Google AdSense In-Article</span>
                    <span className="font-mono-tabular">Fluid Native</span>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-lg bg-white dark:bg-[#111827] border border-neutral-200 dark:border-neutral-800 p-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                        Slot Iklan In-Article Aktif
                      </p>
                      <p className="mt-1 text-sm font-semibold text-neutral-900 dark:text-white">
                        Penempatan Iklan Kontekstual di Tengah Berita
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                        {adSettings.inArticleScript.trim()
                          ? 'Skrip Google AdSense In-Article telah terpasang dari Dashboard Iklan.'
                          : 'Slot aktif — tempel kode unit iklan In-Article di menu Manajemen Iklan.'}
                      </p>
                    </div>
                    <span className="rounded bg-neutral-100 dark:bg-neutral-800 px-3 py-1.5 font-mono-tabular text-[11px] text-neutral-600 dark:text-neutral-300 shrink-0">
                      In-Article
                    </span>
                  </div>
                </div>
              )}

              {/* Article Body Second Half */}
              <div className="mx-auto max-w-2xl space-y-5 text-base leading-[1.8] text-neutral-800 dark:text-neutral-200">
                {secondHalf.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </div>

              {/* Tags (Opsional) + Bottom Swipe CTA */}
              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 dark:border-neutral-800 pt-5">
                {resolvedArticle.tags.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-neutral-700 dark:text-neutral-300">Topik:</span>
                    {resolvedArticle.tags.map((t) => (
                      <span key={t} className="font-semibold text-[#C81E1E] dark:text-orange-400">
                        {t}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div />
                )}
                <button
                  onClick={() => onOpenSwipe(resolvedArticle.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] dark:bg-[#C81E1E] px-4 py-2 text-xs font-bold text-white hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <Zap className="h-3.5 w-3.5 text-orange-400" />
                  <span>Lanjut Baca di Mode Swipe</span>
                </button>
              </div>
            </div>

            {/* Related News ("Berita Terkait") */}
            <section aria-label="Berita Terkait" className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h2 className="font-editorial text-xl font-bold text-neutral-900 dark:text-white">
                  Berita Terkait
                </h2>
                <button
                  onClick={() => onBackHome(resolvedArticle.category)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#C81E1E] dark:text-orange-400 hover:underline cursor-pointer"
                >
                  <span>Lihat Kanal {resolvedArticle.category}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {relatedArticles.map((rel) => (
                  <button
                    key={rel.id}
                    onClick={() => onSelectArticle(rel)}
                    className="group flex items-start gap-3.5 text-left rounded-lg p-2 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
                  >
                    <div className="w-24 shrink-0 overflow-hidden rounded-lg">
                      <NewsVisual article={rel} aspectClass="aspect-[4/3]" compact />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold uppercase text-[#C81E1E] dark:text-orange-400">
                        {rel.category}
                      </p>
                      <h3 className="mt-1 text-sm font-bold leading-snug text-neutral-900 dark:text-white group-hover:text-[#C81E1E] dark:group-hover:text-orange-400 line-clamp-2">
                        {rel.title}
                      </h3>
                      <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                        {rel.publishedAt}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </article>

          {/* Right 30% Sidebar */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Sidebar 300x250 AdSense */}
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4">
              <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-400">
                <span>Advertisement / Google AdSense</span>
                <span className="font-mono-tabular">300 × 250</span>
              </div>
              {adSettings.sidebarSlotActive ? (
                <div className="flex h-[250px] flex-col items-center justify-center rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900/70 p-5 text-center">
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Space Iklan Sidebar (300×250)
                  </p>
                  <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                    Slot iklan halaman baca terhubung ke Google AdSense.
                  </p>
                </div>
              ) : (
                <div className="flex h-[250px] items-center justify-center rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 text-xs text-neutral-400">
                  Slot Sidebar dinonaktifkan
                </div>
              )}
            </div>

            {/* Terpopuler */}
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5">
              <div className="mb-4 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#C81E1E]" />
                  <h2 className="font-editorial text-lg font-bold text-neutral-900 dark:text-white">
                    Terpopuler Hari Ini
                  </h2>
                </div>
              </div>
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {popularArticles.map((art, idx) => (
                  <button
                    key={art.id}
                    onClick={() => onSelectArticle(art)}
                    className="group flex w-full items-start gap-3.5 py-3 first:pt-0 last:pb-0 text-left cursor-pointer"
                  >
                    <span className="font-editorial font-mono-tabular text-2xl font-bold leading-none text-neutral-300 dark:text-neutral-700 group-hover:text-[#C81E1E] shrink-0">
                      0{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-[#C81E1E] dark:text-orange-400">
                        {art.category}
                      </p>
                      <h3 className="mt-0.5 text-sm font-semibold leading-snug text-neutral-900 dark:text-neutral-100 group-hover:text-[#C81E1E] line-clamp-2">
                        {art.title}
                      </h3>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {sidebarSponsor && (
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4">
                <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-400">
                  <span>Partner Sponsor Mandiri</span>
                  <span>Native Banner</span>
                </div>
                <a
                  href={sanitizeHttpUrl(sidebarSponsor.targetUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-lg bg-gradient-to-br from-[#111827] via-[#1F2937] to-[#9A3412] p-5 text-white"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-300">
                    {sidebarSponsor.clientName}
                  </p>
                  <p className="mt-1 font-editorial text-lg font-bold leading-snug">
                    {sidebarSponsor.title}
                  </p>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-orange-300">
                    Selengkapnya <ExternalLink className="h-3 w-3" />
                  </span>
                </a>
              </div>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
};
