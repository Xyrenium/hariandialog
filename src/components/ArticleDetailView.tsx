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
  Eye,
} from 'lucide-react';
import { AdSettings, Article, FontSizeOption, NewsCategory } from '../types/news';
import { formatCardCredit } from '../data/editorialConfig';
import { cmsService, sortArticlesByNewest } from '../services/cmsService';
import { getActiveBannersByPosition } from '../utils/sponsorUtils';
import {
  formatViewsLabel,
  getArticleTotalViews,
} from '../utils/viewFormat';
import { parseArticleBlocks } from '../utils/articleFormat';
import { buildSmartSwipePoints } from '../utils/swipeSummary';
import { RichArticleContent } from './RichArticleContent';
import {
  ArticleViewTracker,
  TrackedViewsResult,
} from './ArticleViewTracker';
import { SponsorBannerMedia } from './SponsorBannerMedia';
import { NewsVisual } from './NewsVisual';
import { BrandLogo } from './BrandLogo';
import { FontSizeSelector } from './FontSizeSelector';

interface ArticleDetailViewProps {
  article: Article;
  allArticles: Article[];
  adSettings: AdSettings;
  darkMode: boolean;
  fontSize: FontSizeOption;
  onToggleDarkMode: () => void;
  onChangeFontSize: (size: FontSizeOption) => void;
  onBackHome: (category?: NewsCategory) => void;
  onSelectArticle: (article: Article) => void;
  onOpenSwipe: (articleId: string) => void;
  onNotify: (msg: string) => void;
  onArticleViewed?: (articleId: string, tracked?: TrackedViewsResult) => void;
}

export const ArticleDetailView: React.FC<ArticleDetailViewProps> = ({
  article,
  allArticles,
  adSettings,
  darkMode,
  fontSize,
  onToggleDarkMode,
  onChangeFontSize,
  onBackHome,
  onSelectArticle,
  onOpenSwipe,
  onNotify,
  onArticleViewed,
}) => {
  const [copied, setCopied] = useState(false);
  const [resolvedArticle, setResolvedArticle] = useState<Article>(article);
  const [remotePopular, setRemotePopular] = useState<Article[]>([]);

  useEffect(() => {
    setResolvedArticle(article);
    let cancelled = false;
    cmsService.fetchArticleBySlug(article.slug).then((fresh) => {
      if (!cancelled && fresh) {
        setResolvedArticle((curr) => ({
          ...fresh,
          views: Math.max(fresh.views, curr.id === fresh.id ? curr.views : 0),
          legacyViews: fresh.legacyViews ?? curr.legacyViews ?? 0,
          imageCaption: fresh.imageCaption || curr.imageCaption,
          totalViews: Math.max(
            getArticleTotalViews(fresh),
            curr.id === fresh.id ? getArticleTotalViews(curr) : 0
          ),
        }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [article.id]);

  useEffect(() => {
    let cancelled = false;
    cmsService.fetchPopularArticles(5).then((list) => {
      if (!cancelled && list.length > 0) {
        setRemotePopular(list);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const articleUrl = `${window.location.origin}/artikel/${encodeURIComponent(resolvedArticle.slug)}`;

  // SEO-Ready dynamic page title, description & OpenGraph tags
  useEffect(() => {
    const prevTitle = document.title;
    const pageTitle = `${resolvedArticle.title} — Harian Dialog`;
    document.title = pageTitle;

    const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let tag = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attr, key);
        document.head.appendChild(tag);
      }
      const prev = tag.getAttribute('content') || '';
      tag.setAttribute('content', content);
      return { tag, prev };
    };

    const rawThumb = resolvedArticle.imageUrl || resolvedArticle.imageUrls?.[0] || '';
    const ogImg =
      rawThumb && !rawThumb.startsWith('data:') && !rawThumb.startsWith('blob:')
        ? rawThumb
        : `${window.location.origin}/logo/logodialog.png`;

    const updates = [
      upsertMeta('name', 'description', resolvedArticle.excerpt),
      upsertMeta('property', 'og:type', 'article'),
      upsertMeta('property', 'og:url', articleUrl),
      upsertMeta('property', 'og:title', pageTitle),
      upsertMeta('property', 'og:description', resolvedArticle.excerpt),
      upsertMeta('property', 'og:image', ogImg),
      upsertMeta('name', 'twitter:title', pageTitle),
      upsertMeta('name', 'twitter:description', resolvedArticle.excerpt),
      upsertMeta('name', 'twitter:image', ogImg),
    ];

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const prevCanonical = canonical?.getAttribute('href') || '';
    if (canonical) canonical.setAttribute('href', articleUrl);

    window.scrollTo({ top: 0, behavior: 'smooth' });

    return () => {
      document.title = prevTitle;
      for (const { tag, prev } of updates) {
        if (prev) tag.setAttribute('content', prev);
      }
      if (canonical && prevCanonical) canonical.setAttribute('href', prevCanonical);
    };
  }, [resolvedArticle, articleUrl]);

  const relatedArticles = useMemo(() => {
    const others = sortArticlesByNewest(
      allArticles.filter((a) => a.id !== resolvedArticle.id && a.status === 'published')
    );
    const sameCat = others.filter((a) => a.category === resolvedArticle.category);
    const rest = others.filter((a) => a.category !== resolvedArticle.category);
    return [...sameCat, ...rest].slice(0, 4);
  }, [allArticles, resolvedArticle]);

  const popularArticles = useMemo(() => {
    const merged = new Map<string, Article>();
    for (const art of remotePopular) {
      if (art.status === 'published') merged.set(art.id, art);
    }
    for (const art of allArticles) {
      if (art.status === 'published') {
        const prev = merged.get(art.id);
        if (!prev || getArticleTotalViews(art) >= getArticleTotalViews(prev)) {
          merged.set(art.id, art);
        }
      }
    }
    return Array.from(merged.values())
      .sort((a, b) => getArticleTotalViews(b) - getArticleTotalViews(a))
      .slice(0, 5);
  }, [allArticles, remotePopular]);

  const sidebarBanners = useMemo(
    () => getActiveBannersByPosition(adSettings.sponsorBanners, 'sidebar'),
    [adSettings.sponsorBanners]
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

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(`${resolvedArticle.title}\n\n${articleUrl}`)}`;
  const xShareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(resolvedArticle.title)}&url=${encodeURIComponent(articleUrl)}`;

  // Group content into semantic blocks (headings, quotes, bullet lists, paragraphs)
  const contentBlocks = useMemo(
    () => parseArticleBlocks(resolvedArticle.content),
    [resolvedArticle.content]
  );
  const midIndex = Math.max(1, Math.floor(contentBlocks.length / 2));
  const firstHalfBlocks = contentBlocks.slice(0, midIndex);
  const secondHalfBlocks = contentBlocks.slice(midIndex);

  const smartSwipePoints = useMemo(
    () => buildSmartSwipePoints(resolvedArticle),
    [resolvedArticle]
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0F19] text-[#111827] dark:text-neutral-100 transition-colors">
      <ArticleViewTracker
        articleId={resolvedArticle.id}
        slug={resolvedArticle.slug}
        enabled={resolvedArticle.status === 'published'}
        onTracked={(tracked) => {
          setResolvedArticle((prev) => ({
            ...prev,
            views: tracked.views ?? prev.views,
            legacyViews: tracked.legacyViews ?? prev.legacyViews ?? 0,
            totalViews: tracked.totalViews ?? getArticleTotalViews(prev),
          }));
          onArticleViewed?.(resolvedArticle.id, tracked);
        }}
      />

      {/* Clean Sticky Reader Header */}
      <header className="sticky top-0 z-40 border-b border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 py-2.5 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
            <button
              onClick={() => onBackHome()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Beranda</span>
            </button>
            <button
              onClick={() => onBackHome()}
              aria-label="Harian Dialog"
              className="cursor-pointer shrink-0 flex items-center"
            >
              <BrandLogo size="reader" />
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              onClick={() => onOpenSwipe(resolvedArticle.id)}
              className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg bg-gradient-to-r from-[#C81E1E] to-[#F97316] px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:brightness-110 transition-all whitespace-nowrap cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5 fill-current" />
              <span className="hidden sm:inline">Buka dalam Mode Swipe</span>
              <span className="sm:hidden">Swipe</span>
            </button>
            <FontSizeSelector
              fontSize={fontSize}
              onChange={onChangeFontSize}
              compact
            />
            <button
              onClick={onToggleDarkMode}
              aria-label="Ganti Mode Gelap/Terang"
              className="flex h-[28px] w-[28px] sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-orange-400" /> : <Moon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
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
                <span className="inline-flex items-center gap-1 font-mono-tabular font-medium text-neutral-600 dark:text-neutral-300">
                  <Eye className="h-3.5 w-3.5 text-neutral-400" />
                  <span>{formatViewsLabel(getArticleTotalViews(resolvedArticle), 'full')}</span>
                </span>
              </div>

              {resolvedArticle.subtitle && (
                <p className="mt-3 font-editorial text-base sm:text-lg font-semibold leading-snug text-[#C81E1E] dark:text-orange-400">
                  {resolvedArticle.subtitle}
                </p>
              )}

              <h1 className={`${resolvedArticle.subtitle ? 'mt-1.5' : 'mt-3'} font-editorial text-2xl sm:text-4xl font-bold leading-tight text-neutral-900 dark:text-white [text-wrap:balance]`}>
                {resolvedArticle.title}
              </h1>

              <p className="mt-3 news-article-lead text-neutral-600 dark:text-neutral-300">
                {resolvedArticle.excerpt}
              </p>

              {/* Author & Quick Action Bar */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-y border-neutral-200 dark:border-neutral-800 py-3.5">
                <div className="text-xs text-neutral-600 dark:text-neutral-300">
                  <p className="font-bold text-neutral-900 dark:text-white">
                    {formatCardCredit(resolvedArticle.author)}
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{resolvedArticle.authorRole}</p>
                </div>

                {/* Share Buttons: WhatsApp, X, Copy Link + Swipe CTA */}
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={whatsappShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Bagikan ke WhatsApp"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={xShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Bagikan ke X"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 px-2.5 py-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Bagikan ke X</span>
                  </a>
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
                  {resolvedArticle.imageCaption?.trim() && (
                    <figcaption className="mt-2.5 text-[13px] italic leading-relaxed text-neutral-600 dark:text-neutral-400">
                      {resolvedArticle.imageCaption.trim()}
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
                <ul className="space-y-1.5 news-article-lead text-neutral-700 dark:text-neutral-300">
                  {smartSwipePoints.map((pt, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <Check className="mt-1 h-4 w-4 shrink-0 text-[#F97316]" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Article Body First Half */}
              <div className="mx-auto mt-7 max-w-2xl news-article-body text-neutral-800 dark:text-neutral-200">
                <RichArticleContent
                  blocks={firstHalfBlocks}
                  dropCapFirstParagraph
                  className="space-y-5"
                />
              </div>

              {/* Article Body Second Half */}
              {secondHalfBlocks.length > 0 && (
                <div className="mx-auto mt-5 max-w-2xl news-article-body text-neutral-800 dark:text-neutral-200">
                  <RichArticleContent
                    blocks={secondHalfBlocks}
                    className="space-y-5"
                  />
                </div>
              )}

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
            {sidebarBanners.length > 0 && (
              <div className="space-y-4">
                {sidebarBanners.map((banner) => (
                  <SponsorBannerMedia key={banner.id} banner={banner} />
                ))}
              </div>
            )}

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
                      <p className="mt-1 font-mono-tabular text-[11px] text-neutral-400">
                        {formatViewsLabel(getArticleTotalViews(art), 'compact')}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

          </aside>
        </div>
      </main>
    </div>
  );
};
