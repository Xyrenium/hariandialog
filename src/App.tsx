/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import {
  AdSettings,
  Article,
  ArticleStats,
  AuthUser,
  FontSizeOption,
  NewsCategory,
  SponsorBanner,
  ViewMode,
} from './types/news';
import { initSupabaseRuntime } from './lib/supabase';
import {
  cmsService,
  createEmptyArticleStats,
  sortArticlesByNewest,
} from './services/cmsService';
import { FrontpageView } from './components/FrontpageView';
import { ArticleDetailView } from './components/ArticleDetailView';
import { TrackedViewsResult } from './components/ArticleViewTracker';
import { SwipeNewsView } from './components/SwipeNewsView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { LoginModal } from './components/LoginModal';
import { BrandLogo } from './components/BrandLogo';
import {
  EditorialInfoModal,
  InfoModalType,
} from './components/EditorialModals';

interface ToastState {
  message: string;
  variant: 'success' | 'error';
}

function isAdminRoutePath(pathname: string = window.location.pathname): boolean {
  return pathname.toLowerCase().replace(/\/+$/, '') === '/admindialog';
}

function getArticleSlugFromLocation(): string | null {
  const pathMatch = window.location.pathname.match(/^\/artikel\/([^/?#]+)/i);
  if (pathMatch?.[1]) {
    try {
      return decodeURIComponent(pathMatch[1]).trim() || null;
    } catch {
      return pathMatch[1].trim() || null;
    }
  }
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('artikel');
  return querySlug ? querySlug.trim() : null;
}

export default function App() {
  const [activeView, setActiveView] = useState<ViewMode>(() =>
    isAdminRoutePath() ? 'admin' : 'frontpage'
  );
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<FontSizeOption>(() => {
    try {
      const saved = localStorage.getItem('hd_font_size');
      if (saved === 'kecil' || saved === 'sedang' || saved === 'besar') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'sedang';
  });

  // Persistent CMS state loaded via services/cmsService.ts (zero mock data)
  const [articles, setArticles] = useState<Article[]>(() =>
    cmsService.getAllArticles()
  );
  const [articleStats, setArticleStats] = useState<ArticleStats>(() =>
    createEmptyArticleStats()
  );
  const [adminRefreshToken, setAdminRefreshToken] = useState<number>(0);
  const [adSettings, setAdSettings] = useState<AdSettings>(() =>
    cmsService.getAdSettings()
  );
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);

  // Persisted editorial session
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() =>
    cmsService.getSavedSession()
  );
  const [loginModalOpen, setLoginModalOpen] = useState<boolean>(
    () => isAdminRoutePath() && !cmsService.getSavedSession()
  );

  // Navigation & reader state
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [selectedArticleObj, setSelectedArticleObj] = useState<Article | null>(null);
  const [frontpageCategory, setFrontpageCategory] = useState<
    NewsCategory | 'SEMUA'
  >('SEMUA');
  const [swipeStartArticleId, setSwipeStartArticleId] = useState<string | null>(
    null
  );
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const isAdminPage = activeView === 'admin' || isAdminRoutePath();
    const upsertMeta = (name: string, content: string) => {
      let tag = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
      if (!tag) {
        tag = document.createElement('meta');
        tag.name = name;
        document.head.appendChild(tag);
      }
      tag.content = content;
    };

    if (isAdminPage) {
      upsertMeta('robots', 'noindex, nofollow, noarchive, nosnippet');
      upsertMeta('googlebot', 'noindex, nofollow, noarchive, nosnippet');
      document.title = 'Ruang Redaksi — Harian Dialog';
    } else {
      upsertMeta('robots', 'index, follow, max-image-preview:large');
      const googlebotTag = document.querySelector<HTMLMetaElement>('meta[name="googlebot"]');
      if (googlebotTag) {
        googlebotTag.remove();
      }
      if (activeView !== 'article') {
        document.title =
          'Harian Dialog — Menyuarakan Hati Nurani Rakyat dengan Nilai Pancasila';
      }
    }
  }, [activeView]);

  useEffect(() => {
    try {
      localStorage.setItem('hd_font_size', fontSize);
    } catch {
      // Ignore storage errors
    }
    if (activeView === 'admin') {
      delete document.documentElement.dataset.fontSize;
    } else {
      document.documentElement.dataset.fontSize = fontSize;
    }
  }, [fontSize, activeView]);

  // Hydrate runtime Supabase config, auth session, articles & ads_slots
  useEffect(() => {
    let active = true;
    let retryTimer: number | undefined;
    setIsLoadingData(true);

    initSupabaseRuntime()
      .then(() =>
        Promise.all([
          cmsService.restoreSupabaseSessionAsync(),
          cmsService.fetchArticles(),
          cmsService.fetchAdSettings(),
        ])
      )
      .then(([restoredUser, articlesRes, adsRes]) => {
        if (!active) return;
        if (restoredUser) {
          setCurrentUser(restoredUser);
        }
        setArticles(articlesRes.articles);
        setArticleStats(articlesRes.stats);
        setAdSettings(adsRes.adSettings);

        if (articlesRes.error) {
          console.warn('[HarianDialog] Background article sync retry scheduled:', articlesRes.error);
          retryTimer = window.setTimeout(() => {
            if (!active) return;
            cmsService
              .fetchArticles()
              .then((retryRes) => {
                if (!active || retryRes.error) return;
                setArticles(retryRes.articles);
                setArticleStats(retryRes.stats);
              })
              .catch(() => {});
          }, 2500);
        }
        if (adsRes.error) {
          console.warn('[HarianDialog] Ads sync fallback active:', adsRes.error);
        }
      })
      .catch((err) => {
        if (!active) return;
        console.warn('[HarianDialog] Initial sync deferred:', err);
      })
      .finally(() => {
        if (active) setIsLoadingData(false);
      });

    return () => {
      active = false;
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, []);

  // Support deep-linking via /artikel/:slug, ?artikel=slug, and /admindialog route
  useEffect(() => {
    const handlePopState = () => {
      if (isAdminRoutePath()) {
        setActiveView('admin');
        if (!cmsService.getSavedSession()) {
          setLoginModalOpen(true);
        }
        return;
      }

      setLoginModalOpen(false);
      const nextSlug = getArticleSlugFromLocation();
      if (nextSlug) {
        cmsService.fetchArticleBySlug(nextSlug).then((found) => {
          if (found && found.status === 'published') {
            setSelectedArticleId(found.id);
            setSelectedArticleObj(found);
            setActiveView('article');
          } else {
            setActiveView('frontpage');
          }
        });
      } else {
        setActiveView('frontpage');
      }
    };
    window.addEventListener('popstate', handlePopState);

    const slug = getArticleSlugFromLocation();
    if (slug && !isAdminRoutePath()) {
      cmsService.fetchArticleBySlug(slug).then((found) => {
        if (found && found.status === 'published') {
          setArticles((prev) =>
            prev.some((a) => a.id === found.id) ? prev : sortArticlesByNewest([found, ...prev])
          );
          setSelectedArticleId(found.id);
          setActiveView('article');
        }
      });
    }

    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const showToast = (
    message: string,
    variant: 'success' | 'error' = 'success'
  ) => {
    setToast({ message, variant });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4000);
  };

  const publishedArticles = sortArticlesByNewest(
    articles.filter((a) => a.status === 'published')
  );

  const activeSwipeArticles = publishedArticles.filter((a) => a.swipeActive);

  const refreshStatsAndTable = () => {
    setAdminRefreshToken((t) => t + 1);
    cmsService
      .fetchArticleStats(true)
      .then((stats) => setArticleStats(stats))
      .catch(() => {});
  };

  const selectedArticle =
    articles.find((a) => a.id === selectedArticleId) ||
    selectedArticleObj ||
    publishedArticles[0] ||
    articles[0];

  const navigateToPortal = (category: NewsCategory | 'SEMUA' = 'SEMUA') => {
    if (
      isAdminRoutePath() ||
      window.location.search.includes('artikel=') ||
      /^\/artikel\//i.test(window.location.pathname)
    ) {
      window.history.pushState(null, '', '/');
    }
    setLoginModalOpen(false);
    setFrontpageCategory(category);
    setActiveView('frontpage');
  };

  const handleOpenArticle = (article: Article) => {
    setSelectedArticleId(article.id);
    setSelectedArticleObj(article);
    setArticles((prev) =>
      prev.some((a) => a.id === article.id) ? prev : [article, ...prev]
    );
    if (!isAdminRoutePath()) {
      const targetUrl = `/artikel/${encodeURIComponent(article.slug)}`;
      if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }
    }
    setActiveView('article');
  };

  const handleArticleViewed = (
    articleId: string,
    tracked?: TrackedViewsResult
  ) => {
    if (!tracked || tracked.totalViews === undefined) return;

    const applyPatch = (art: Article): Article => ({
      ...art,
      views: tracked.views ?? art.views,
      legacyViews: tracked.legacyViews ?? art.legacyViews ?? 0,
      totalViews: tracked.totalViews,
    });

    setArticles((prev) =>
      prev.map((a) => (a.id === articleId ? applyPatch(a) : a))
    );
    setSelectedArticleObj((prev) =>
      prev && prev.id === articleId ? applyPatch(prev) : prev
    );
  };

  const handleOpenSwipe = (articleId?: string) => {
    setSwipeStartArticleId(articleId || null);
    setActiveView('swipe');
  };

  const handleShareArticle = async (title: string, slug?: string) => {
    const shareUrl = slug
      ? `${window.location.origin}/artikel/${encodeURIComponent(slug)}`
      : window.location.href;
    try {
      await navigator.clipboard.writeText(`${title}\n\n${shareUrl}`);
    } catch {
      // Clipboard fallback
    }
    showToast(`Tautan berita "${title.slice(0, 42)}..." siap dibagikan.`);
  };

  // CMS CRUD Handlers (re-throw errors so calling forms keep user input and display inline errors)
  const handleApproveAndPublish = async (id: string, note: string) => {
    try {
      const { articles: next } =
        await cmsService.updateArticleStatusAsync(id, 'published', {
          editorNote: note,
          publishedAt: 'Baru Tayang',
        });
      setArticles(next);
      refreshStatsAndTable();
      showToast('Naskah disetujui dan langsung tayang di Portal & Mode Swipe Berita!');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyetujui naskah.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleReturnToReporter = async (id: string, note: string) => {
    try {
      const { articles: next } = await cmsService.updateArticleStatusAsync(
        id,
        'rejected',
        {
          editorNote:
            note || 'Mohon lengkapi verifikasi narasumber sebelum tayang.',
        }
      );
      setArticles(next);
      refreshStatsAndTable();
      showToast('Naskah dikembalikan ke wartawan dengan catatan revisi.');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengembalikan naskah.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleResubmitForReview = async (id: string) => {
    try {
      const { articles: next } = await cmsService.updateArticleStatusAsync(
        id,
        'pending_review'
      );
      setArticles(next);
      refreshStatsAndTable();
      showToast('Naskah dikirim kembali ke antrean review redaktur.');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengirim ulang naskah.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleSchedule = async (
    id: string,
    scheduledAt: string,
    note: string
  ) => {
    try {
      const { articles: next } = await cmsService.updateArticleStatusAsync(
        id,
        'published',
        {
          scheduledAt,
          editorNote: note,
          publishedAt: `Terjadwal (${scheduledAt.replace('T', ' ')})`,
        }
      );
      setArticles(next);
      refreshStatsAndTable();
      showToast(
        `Naskah dijadwalkan tayang pada ${scheduledAt.replace('T', ' ')}.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menjadwalkan naskah.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleToggleChecklist = async (
    id: string,
    field: keyof Article['checklist']
  ) => {
    const target =
      articles.find((a) => a.id === id) || (await cmsService.fetchArticleById(id));
    if (!target) return;
    try {
      const { articles: next } = await cmsService.updateArticleAsync(id, {
        checklist: {
          ...target.checklist,
          [field]: !target.checklist[field],
        },
      });
      setArticles(next);
      refreshStatsAndTable();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memperbarui checklist.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleSaveArticle = async (
    payload: Omit<Article, 'id' | 'slug' | 'updatedAt' | 'views' | 'swipeOrder'>,
    editingId?: string,
    thumbnailFiles?: File | null | (File | null)[]
  ) => {
    try {
      if (editingId) {
        const { articles: next } =
          await cmsService.updateArticleAsync(editingId, payload, thumbnailFiles);
        setArticles(next);
        refreshStatsAndTable();
        showToast('Perubahan artikel berhasil disimpan.');
      } else {
        const { articles: next } =
          await cmsService.createArticleAsync(payload, thumbnailFiles);
        setArticles(next);
        refreshStatsAndTable();
        showToast(
          payload.status === 'published'
            ? 'Artikel baru berhasil diterbitkan ke Portal & Swipe Berita!'
            : payload.status === 'draft'
            ? 'Draft artikel berhasil disimpan.'
            : 'Artikel baru berhasil dikirim ke Antrean Review Redaksi.'
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah gambar atau menyimpan artikel.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleDeleteArticle = async (id: string) => {
    try {
      const next = await cmsService.deleteArticleAsync(id);
      setArticles(next);
      refreshStatsAndTable();
      if (selectedArticleId === id) {
        setSelectedArticleId(null);
        setSelectedArticleObj(null);
      }
      showToast('Artikel telah dihapus dari penyimpanan.');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus artikel.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleReorderSwipe = async (id: string, direction: 'up' | 'down') => {
    try {
      const next = await cmsService.reorderSwipeArticleAsync(id, direction);
      setArticles(next);
      showToast('Urutan slide Swipe Berita diperbarui.');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengubah urutan Swipe Berita.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleUpdateSwipe = async (
    id: string,
    patch: { swipeSummary?: string; swipeActive?: boolean }
  ) => {
    try {
      const next = await cmsService.updateSwipeConfigAsync(id, patch);
      setArticles(next);
      showToast('Konfigurasi slide Swipe Berita disimpan.');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan konfigurasi Swipe Berita.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleSaveAdSettings = async (next: AdSettings) => {
    try {
      const saved = await cmsService.saveAdSettingsAsync(next);
      setAdSettings(saved);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pengaturan iklan.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleAddSponsor = async (
    banner: Omit<SponsorBanner, 'id'>,
    bannerFile?: File | null
  ) => {
    try {
      const saved = await cmsService.addSponsorBannerAsync(banner, bannerFile);
      setAdSettings(saved);
      const posLabel =
        banner.position === 'header'
          ? 'Horizontal Banner (Header)'
          : banner.position === 'sidebar'
          ? 'Vertikal Banner (Sidebar)'
          : 'Mode Swipe';
      showToast(`Banner sponsor ditambahkan ke ${posLabel}.`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menambahkan banner sponsor.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleReorderSponsor = async (id: string, direction: 'up' | 'down') => {
    try {
      const saved = await cmsService.reorderSponsorBannerAsync(id, direction);
      setAdSettings(saved);
      showToast('Urutan banner sponsor diperbarui.');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengubah urutan banner sponsor.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleToggleSponsor = async (id: string, active: boolean) => {
    try {
      const saved = await cmsService.updateSponsorBannerAsync(id, { active });
      setAdSettings(saved);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui status banner sponsor.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleDeleteSponsor = async (id: string) => {
    try {
      const saved = await cmsService.deleteSponsorBannerAsync(id);
      setAdSettings(saved);
      showToast('Banner sponsor dihapus.');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menghapus banner sponsor.';
      showToast(msg, 'error');
      throw err;
    }
  };

  const handleClearLocalData = () => {
    const cleared = cmsService.clearAllLocalData();
    setArticles(cleared.articles);
    setAdSettings(cleared.adSettings);
    setSelectedArticleId(null);
    showToast('Penyimpanan lokal browser telah dikosongkan.');
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0F19]">
      {/* 1. Halaman Utama Portal Berita (Public Frontpage) */}
      {activeView === 'frontpage' && (
        <FrontpageView
          articles={articles}
          articleStats={articleStats}
          adSettings={adSettings}
          isLoadingData={isLoadingData}
          darkMode={darkMode}
          fontSize={fontSize}
          initialCategory={frontpageCategory}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onChangeFontSize={setFontSize}
          onOpenSwipe={handleOpenSwipe}
          onSelectArticle={handleOpenArticle}
          onOpenInfoModal={(type) => setInfoModal(type)}
        />
      )}

      {/* 2. Halaman Detail Baca Artikel Lengkap & SEO-Ready */}
      {activeView === 'article' && selectedArticle && (
        <ArticleDetailView
          article={selectedArticle}
          allArticles={articles}
          adSettings={adSettings}
          darkMode={darkMode}
          fontSize={fontSize}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onChangeFontSize={setFontSize}
          onBackHome={(cat) => {
            navigateToPortal(cat || 'SEMUA');
          }}
          onSelectArticle={handleOpenArticle}
          onOpenSwipe={handleOpenSwipe}
          onNotify={(msg) => showToast(msg)}
          onArticleViewed={handleArticleViewed}
        />
      )}

      {/* 3. Mode Swipe Berita (IG Story News Experience) */}
      {activeView === 'swipe' && (
        <SwipeNewsView
          articles={
            activeSwipeArticles.length > 0
              ? activeSwipeArticles
              : publishedArticles
          }
          articleStats={articleStats}
          adSettings={adSettings}
          initialArticleId={swipeStartArticleId}
          onClose={() => navigateToPortal(frontpageCategory)}
          onReadFullArticle={handleOpenArticle}
          onShare={handleShareArticle}
          onArticleViewed={handleArticleViewed}
        />
      )}

      {/* 4. Dashboard Admin & Ruang Redaksi (/admindialog, Role-Protected CMS) */}
      {activeView === 'admin' && currentUser && (
        <AdminDashboardView
          currentUser={currentUser}
          articles={articles}
          articleStats={articleStats}
          refreshToken={adminRefreshToken}
          adSettings={adSettings}
          isLoadingData={isLoadingData}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onLogout={() => {
            cmsService.signOutEditorialAsync();
            setCurrentUser(null);
            navigateToPortal('SEMUA');
            showToast('Anda telah keluar dari Ruang Redaksi.');
          }}
          onPreviewPortal={() => {
            navigateToPortal('SEMUA');
          }}
          onApproveAndPublish={handleApproveAndPublish}
          onReturnToReporter={handleReturnToReporter}
          onResubmitForReview={handleResubmitForReview}
          onSchedule={handleSchedule}
          onToggleChecklist={handleToggleChecklist}
          onSaveArticle={handleSaveArticle}
          onDeleteArticle={handleDeleteArticle}
          onReorderSwipe={handleReorderSwipe}
          onUpdateSwipe={handleUpdateSwipe}
          onSaveAdSettings={handleSaveAdSettings}
          onAddSponsor={handleAddSponsor}
          onReorderSponsor={handleReorderSponsor}
          onToggleSponsor={handleToggleSponsor}
          onDeleteSponsor={handleDeleteSponsor}
          onClearLocalData={handleClearLocalData}
          onNotify={(msg) => showToast(msg)}
        />
      )}

      {/* Gerbang Login Khusus /admindialog ketika belum masuk */}
      {activeView === 'admin' && !currentUser && (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] dark:bg-[#0B0F19] p-6 text-center">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-8 shadow-sm space-y-5">
            <div className="flex justify-center">
              <BrandLogo size="md" />
            </div>
            <div>
              <h1 className="font-editorial text-2xl font-bold text-neutral-900 dark:text-white">
                Ruang Redaksi Harian Dialog
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                Halaman khusus redaksi. Silakan masuk dengan akun redaksi terdaftar untuk mengelola berita dan iklan.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className="w-full rounded-xl bg-[#C81E1E] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors cursor-pointer"
              >
                Buka Form Masuk Redaksi
              </button>
              <button
                type="button"
                onClick={() => navigateToPortal('SEMUA')}
                className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 px-5 py-2.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                Kembali ke Portal Berita
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Editorial Login Modal */}
      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLogin={(user) => {
          cmsService.saveSession(user);
          setCurrentUser(user);
          setLoginModalOpen(false);
          setActiveView('admin');
          showToast(`Selamat datang di Ruang Redaksi, ${user.name} (${user.title}).`);
        }}
      />

      {/* Editorial Info Modals */}
      <EditorialInfoModal
        type={infoModal}
        onClose={() => setInfoModal(null)}
        articles={publishedArticles}
        onSelectArticle={handleOpenArticle}
      />

      {/* Confirmation / Error Toast */}
      {toast && (
        <div
          role={toast.variant === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-4 right-4 z-[60] flex max-w-sm items-center gap-3 rounded-xl border px-4 py-3 text-xs font-medium text-white shadow-xl ${
            toast.variant === 'error'
              ? 'border-rose-700 bg-rose-900'
              : 'border-neutral-800 bg-[#111827]'
          }`}
        >
          {toast.variant === 'error' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            aria-label="Tutup Notifikasi"
            className="text-neutral-300 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
