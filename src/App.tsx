/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import {
  AdSettings,
  Article,
  AuthUser,
  NewsCategory,
  SponsorBanner,
  ViewMode,
} from './types/news';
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

export default function App() {
  const [activeView, setActiveView] = useState<ViewMode>('frontpage');
  const [darkMode, setDarkMode] = useState<boolean>(false);

  // Persistent CMS state loaded via services/cmsService.ts
  const [articles, setArticles] = useState<Article[]>(() => cmsService.getAllArticles());
  const [adSettings, setAdSettings] = useState<AdSettings>(() =>
    cmsService.getAdSettings()
  );

  // Role-based session state (held in memory)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState<boolean>(false);

  // Navigation & reader state
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [frontpageCategory, setFrontpageCategory] = useState<NewsCategory | 'SEMUA'>(
    'SEMUA'
  );
  const [swipeStartArticleId, setSwipeStartArticleId] = useState<string | null>(null);
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Hydrate articles & ads_slots from Supabase (safe fallback to localStorage/dummy data)
  useEffect(() => {
    let active = true;
    cmsService.fetchArticles().then(({ articles: loaded }) => {
      if (active) setArticles(loaded);
    });
    cmsService.fetchAdSettings().then(({ adSettings: loadedAds }) => {
      if (active) setAdSettings(loadedAds);
    });
    return () => {
      active = false;
    };
  }, []);

  // Support deep-linking via ?artikel=slug (with Supabase slug lookup)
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

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const activeSwipeArticles = articles
    .filter((a) => a.status === 'published' && a.swipeActive)
    .sort((a, b) => (a.swipeOrder || 999) - (b.swipeOrder || 999));

  const selectedArticle =
    articles.find((a) => a.id === selectedArticleId) ||
    articles.find((a) => a.status === 'published') ||
    articles[0];

  const handleOpenArticle = (article: Article) => {
    setSelectedArticleId(article.id);
    setActiveView('article');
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

  // CMS CRUD Handlers powered by cmsService (Supabase + safe fallback)
  const handleApproveAndPublish = async (id: string, note: string) => {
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
  };

  const handleReturnToReporter = async (id: string, note: string) => {
    const { articles: next } = await cmsService.updateArticleStatusAsync(
      id,
      'rejected',
      {
        editorNote: note || 'Mohon lengkapi verifikasi narasumber sebelum tayang.',
      }
    );
    setArticles(next);
    showToast('Naskah dikembalikan ke wartawan dengan catatan revisi.');
  };

  const handleResubmitForReview = async (id: string) => {
    const { articles: next } = await cmsService.updateArticleStatusAsync(
      id,
      'pending_review'
    );
    setArticles(next);
    showToast('Naskah dikirim kembali ke antrean review redaktur.');
  };

  const handleSchedule = async (id: string, scheduledAt: string, note: string) => {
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
    showToast(`Naskah dijadwalkan tayang pada ${scheduledAt.replace('T', ' ')}.`);
  };

  const handleToggleChecklist = async (
    id: string,
    field: keyof Article['checklist']
  ) => {
    const target = articles.find((a) => a.id === id);
    if (!target) return;
    const { articles: next } = await cmsService.updateArticleAsync(id, {
      checklist: {
        ...target.checklist,
        [field]: !target.checklist[field],
      },
    });
    setArticles(next);
  };

  const handleSaveArticle = async (
    payload: Omit<Article, 'id' | 'slug' | 'updatedAt' | 'views' | 'swipeOrder'>,
    editingId?: string,
    thumbnailFile?: File | null
  ) => {
    try {
      if (editingId) {
        const { articles: next, syncedToSupabase } =
          await cmsService.updateArticleAsync(editingId, payload, thumbnailFile);
        setArticles(next);
        showToast(
          syncedToSupabase
            ? 'Perubahan artikel tersimpan ke Supabase.'
            : 'Perubahan artikel berhasil disimpan ke penyimpanan lokal.'
        );
      } else {
        const { articles: next, syncedToSupabase } =
          await cmsService.createArticleAsync(payload, thumbnailFile);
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
      showToast(
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah gambar atau menyimpan artikel.'
      );
    }
  };

  const handleDeleteArticle = async (id: string) => {
    const next = await cmsService.deleteArticleAsync(id);
    setArticles(next);
    showToast('Artikel telah dihapus dari penyimpanan.');
  };

  const handleReorderSwipe = async (id: string, direction: 'up' | 'down') => {
    const next = await cmsService.reorderSwipeArticleAsync(id, direction);
    setArticles(next);
    showToast('Urutan slide Swipe Berita diperbarui.');
  };

  const handleUpdateSwipe = async (
    id: string,
    patch: { swipeSummary?: string; swipeActive?: boolean }
  ) => {
    const next = await cmsService.updateSwipeConfigAsync(id, patch);
    setArticles(next);
    showToast('Konfigurasi slide Swipe Berita disimpan.');
  };

  const handleSaveAdSettings = async (next: AdSettings) => {
    setAdSettings(next);
    const saved = await cmsService.saveAdSettingsAsync(next);
    setAdSettings(saved);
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
      showToast(
        err instanceof Error ? err.message : 'Gagal mengunggah gambar banner sponsor.'
      );
    }
  };

  const handleToggleSponsor = async (id: string, active: boolean) => {
    const saved = await cmsService.updateSponsorBannerAsync(id, { active });
    setAdSettings(saved);
  };

  const handleDeleteSponsor = async (id: string) => {
    const saved = await cmsService.deleteSponsorBannerAsync(id);
    setAdSettings(saved);
    showToast('Banner sponsor dihapus.');
  };

  const handleResetDemoData = () => {
    const restored = cmsService.resetAllDemoData();
    setArticles(restored.articles);
    setAdSettings(restored.adSettings);
    showToast('Seluruh data artikel dan iklan dikembalikan ke setelan awal.');
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0F19]">
      {/* 1. Halaman Utama Portal Berita (Public Frontpage) */}
      {activeView === 'frontpage' && (
        <FrontpageView
          articles={articles}
          adSettings={adSettings}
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
          onNotify={showToast}
        />
      )}

      {/* 3. Mode Swipe Berita (IG Story News Experience) */}
      {activeView === 'swipe' && (
        <SwipeNewsView
          articles={activeSwipeArticles.length > 0 ? activeSwipeArticles : articles}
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
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onLogout={() => {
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
          onResetDemoData={handleResetDemoData}
          onNotify={showToast}
        />
      )}

      {/* Role Simulation Login Modal */}
      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLogin={(user) => {
          setCurrentUser(user);
          setLoginModalOpen(false);
          setActiveView('admin');
          showToast(`Masuk sebagai ${user.name} (${user.title}).`);
        }}
      />

      {/* Editorial Info Modals */}
      <EditorialInfoModal
        type={infoModal}
        onClose={() => setInfoModal(null)}
        articles={articles.filter((a) => a.status === 'published')}
        onSelectArticle={handleOpenArticle}
      />

      {/* Confirmation Toast */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-[60] flex max-w-sm items-center gap-3 rounded-xl border border-neutral-800 bg-[#111827] px-4 py-3 text-xs font-medium text-white shadow-xl"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="flex-1 leading-snug">{toastMsg}</span>
          <button
            onClick={() => setToastMsg(null)}
            aria-label="Tutup Notifikasi"
            className="text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
