/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import {
  AdSettings,
  Article,
  AuthUser,
  NewsCategory,
  SponsorBanner,
  ViewMode,
} from './types/news';
import { initSupabaseRuntime } from './lib/supabase';
import { cmsService } from './services/cmsService';
import { FrontpageView } from './components/FrontpageView';
import { ArticleDetailView } from './components/ArticleDetailView';
import { SwipeNewsView } from './components/SwipeNewsView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { LoginModal } from './components/LoginModal';
import {
  EditorialInfoModal,
  InfoModalType,
} from './components/EditorialModals';

interface ToastState {
  message: string;
  variant: 'success' | 'error';
}

export default function App() {
  const [activeView, setActiveView] = useState<ViewMode>('frontpage');
  const [darkMode, setDarkMode] = useState<boolean>(false);

  // Persistent CMS state loaded via services/cmsService.ts (zero mock data)
  const [articles, setArticles] = useState<Article[]>(() =>
    cmsService.getAllArticles()
  );
  const [adSettings, setAdSettings] = useState<AdSettings>(() =>
    cmsService.getAdSettings()
  );
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [dataError, setDataError] = useState<string | null>(null);

  // Persisted editorial session
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() =>
    cmsService.getSavedSession()
  );
  const [loginModalOpen, setLoginModalOpen] = useState<boolean>(false);

  // Navigation & reader state
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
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

  // Hydrate runtime Supabase config, auth session, articles & ads_slots
  useEffect(() => {
    let active = true;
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
        setAdSettings(adsRes.adSettings);
        const errs = [articlesRes.error, adsRes.error].filter(Boolean);
        setDataError(errs.length > 0 ? errs.join(' • ') : null);
      })
      .catch((err) => {
        if (!active) return;
        setDataError(
          err instanceof Error ? err.message : 'Gagal memuat data redaksi.'
        );
      })
      .finally(() => {
        if (active) setIsLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Support deep-linking via ?artikel=slug
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('artikel');
    if (slug) {
      cmsService.fetchArticleBySlug(slug).then((found) => {
        if (found && found.status === 'published') {
          setArticles((prev) =>
            prev.some((a) => a.id === found.id) ? prev : [found, ...prev]
          );
          setSelectedArticleId(found.id);
          setActiveView('article');
        }
      });
    }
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

  const activeSwipeArticles = articles
    .filter((a) => a.status === 'published' && a.swipeActive)
    .sort((a, b) => (a.swipeOrder || 999) - (b.swipeOrder || 999));

  const publishedArticles = articles.filter((a) => a.status === 'published');

  const selectedArticle =
    articles.find((a) => a.id === selectedArticleId) ||
    publishedArticles[0] ||
    articles[0];

  const handleOpenArticle = (article: Article) => {
    setSelectedArticleId(article.id);
    setActiveView('article');
  };

  const handleArticleViewed = (articleId: string) => {
    cmsService
      .incrementArticleViewsAsync(articleId)
      .then((next) => setArticles(next))
      .catch(() => {
        // Non-critical analytics error
      });
  };

  const handleOpenSwipe = (articleId?: string) => {
    setSwipeStartArticleId(articleId || activeSwipeArticles[0]?.id || null);
    setActiveView('swipe');
  };

  const handleOpenAuthOrAdmin = () => {
    if (currentUser) {
      setActiveView('admin');
    } else {
      setLoginModalOpen(true);
    }
  };

  const handleShareArticle = async (title: string) => {
    const shareUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(`${title} — ${shareUrl}`);
    } catch {
      // Clipboard fallback
    }
    showToast(`Tautan berita "${title.slice(0, 42)}..." siap dibagikan.`);
  };

  // CMS CRUD Handlers (re-throw errors so calling forms keep user input and display inline errors)
  const handleApproveAndPublish = async (id: string, note: string) => {
    try {
      const { articles: next, syncedToSupabase } =
        await cmsService.updateArticleStatusAsync(id, 'published', {
          editorNote: note,
          publishedAt: 'Baru Tayang',
        });
      setArticles(next);
      showToast(
        syncedToSupabase
          ? 'Naskah disetujui, tersimpan ke Supabase & tayang di Portal!'
          : 'Naskah disetujui dan langsung tayang di Portal & Mode Swipe Berita!'
      );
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
    const target = articles.find((a) => a.id === id);
    if (!target) return;
    try {
      const { articles: next } = await cmsService.updateArticleAsync(id, {
        checklist: {
          ...target.checklist,
          [field]: !target.checklist[field],
        },
      });
      setArticles(next);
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
        const { articles: next, syncedToSupabase } =
          await cmsService.updateArticleAsync(editingId, payload, thumbnailFiles);
        setArticles(next);
        showToast(
          syncedToSupabase
            ? 'Perubahan artikel tersimpan ke Supabase.'
            : 'Perubahan artikel berhasil disimpan ke penyimpanan lokal.'
        );
      } else {
        const { articles: next, syncedToSupabase } =
          await cmsService.createArticleAsync(payload, thumbnailFiles);
        setArticles(next);
        const suffix = syncedToSupabase ? ' (Tersinkron ke Supabase)' : '';
        showToast(
          payload.status === 'published'
            ? `Artikel baru berhasil diterbitkan ke Portal & Swipe Berita!${suffix}`
            : payload.status === 'draft'
            ? `Draft artikel berhasil disimpan.${suffix}`
            : `Artikel baru berhasil dikirim ke Antrean Review Redaksi.${suffix}`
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
      if (selectedArticleId === id) {
        setSelectedArticleId(null);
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
      showToast(
        `Banner sponsor "${banner.clientName}" aktif di posisi ${banner.position.toUpperCase()}.`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah gambar banner sponsor.';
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
      {/* Surface real backend/connection errors instead of failing silently */}
      {dataError && (
        <div
          role="alert"
          className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
        >
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Sinkronisasi server tertunda ({dataError}). Menampilkan data yang
                tersimpan di browser.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDataError(null)}
              aria-label="Tutup peringatan"
              className="rounded p-1 hover:bg-amber-200/50 dark:hover:bg-amber-900/50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 1. Halaman Utama Portal Berita (Public Frontpage) */}
      {activeView === 'frontpage' && (
        <FrontpageView
          articles={articles}
          adSettings={adSettings}
          isLoadingData={isLoadingData}
          darkMode={darkMode}
          currentUser={currentUser}
          initialCategory={frontpageCategory}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onOpenSwipe={handleOpenSwipe}
          onOpenAdmin={handleOpenAuthOrAdmin}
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
          currentUser={currentUser}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onBackHome={(cat) => {
            setFrontpageCategory(cat || 'SEMUA');
            setActiveView('frontpage');
          }}
          onSelectArticle={handleOpenArticle}
          onOpenSwipe={handleOpenSwipe}
          onOpenAuthOrAdmin={handleOpenAuthOrAdmin}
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
          adSettings={adSettings}
          initialArticleId={swipeStartArticleId}
          onClose={() => setActiveView('frontpage')}
          onReadFullArticle={handleOpenArticle}
          onShare={handleShareArticle}
        />
      )}

      {/* 4. Dashboard Admin & Ruang Redaksi (Role-Protected CMS) */}
      {activeView === 'admin' && currentUser && (
        <AdminDashboardView
          currentUser={currentUser}
          articles={articles}
          adSettings={adSettings}
          isLoadingData={isLoadingData}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onLogout={() => {
            cmsService.signOutEditorialAsync();
            setCurrentUser(null);
            setActiveView('frontpage');
            showToast('Anda telah keluar dari Ruang Redaksi.');
          }}
          onPreviewPortal={() => {
            setFrontpageCategory('SEMUA');
            setActiveView('frontpage');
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
          onToggleSponsor={handleToggleSponsor}
          onDeleteSponsor={handleDeleteSponsor}
          onClearLocalData={handleClearLocalData}
          onNotify={(msg) => showToast(msg)}
        />
      )}

      {/* Editorial Login Modal */}
      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLogin={(user, syncedToSupabase) => {
          cmsService.saveSession(user);
          setCurrentUser(user);
          setLoginModalOpen(false);
          setActiveView('admin');
          showToast(
            syncedToSupabase
              ? `Terautentikasi ke Supabase sebagai ${user.name} (${user.title}).`
              : `Masuk Mode Lokal sebagai ${user.name} (${user.title}) — Anon Key Supabase belum terpasang.`
          );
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
