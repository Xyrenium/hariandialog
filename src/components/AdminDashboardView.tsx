import React, { useEffect, useRef, useState } from 'react';
import {
  ClipboardCheck,
  PenSquare,
  Instagram,
  Megaphone,
  Newspaper,
  Clock,
  Smartphone,
  Eye,
  ArrowUpRight,
  Zap,
  LogOut,
  Trash2,
  Sun,
  Moon,
  ChevronDown,
  Check,
} from 'lucide-react';
import {
  AdSettings,
  AdminMenu,
  Article,
  ArticleStats,
  AuthUser,
  SponsorBanner,
} from '../types/news';
import { getArticleTotalViews } from '../utils/viewFormat';
import { ApprovalQueuePanel } from './admin/ApprovalQueuePanel';
import { ArticleEditorPanel } from './admin/ArticleEditorPanel';
import { SwipeManagerPanel } from './admin/SwipeManagerPanel';
import { IgGeneratorPanel } from './admin/IgGeneratorPanel';
import { AdManagerPanel } from './admin/AdManagerPanel';
import { BrandLogo } from './BrandLogo';

interface AdminDashboardViewProps {
  currentUser: AuthUser;
  articles: Article[];
  articleStats?: ArticleStats;
  refreshToken?: number;
  adSettings: AdSettings;
  isLoadingData?: boolean;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onLogout: () => void;
  onPreviewPortal: () => void;
  onApproveAndPublish: (id: string, note: string) => Promise<void>;
  onReturnToReporter: (id: string, note: string) => Promise<void>;
  onResubmitForReview: (id: string) => Promise<void>;
  onSchedule: (id: string, scheduledAt: string, note: string) => Promise<void>;
  onToggleChecklist: (id: string, field: keyof Article['checklist']) => Promise<void>;
  onSaveArticle: (
    payload: Omit<Article, 'id' | 'slug' | 'updatedAt' | 'views' | 'swipeOrder'>,
    editingId?: string,
    thumbnailFiles?: File | null | (File | null)[]
  ) => Promise<void>;
  onDeleteArticle: (id: string) => Promise<void>;
  onReorderSwipe: (id: string, direction: 'up' | 'down') => Promise<void>;
  onUpdateSwipe: (
    id: string,
    patch: { swipeSummary?: string; swipeActive?: boolean }
  ) => Promise<void>;
  onSaveAdSettings: (next: AdSettings) => Promise<void>;
  onAddSponsor: (
    banner: Omit<SponsorBanner, 'id'>,
    bannerFile?: File | null
  ) => Promise<void>;
  onReorderSponsor: (id: string, direction: 'up' | 'down') => Promise<void>;
  onToggleSponsor: (id: string, active: boolean) => Promise<void>;
  onDeleteSponsor: (id: string) => Promise<void>;
  onClearLocalData: () => void;
  onNotify: (msg: string) => void;
}

const ROLE_LABELS = {
  wartawan: 'Wartawan',
  redaktur: 'Redaktur / Editor',
  super_admin: 'Super Admin',
};

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  currentUser,
  articles,
  articleStats,
  refreshToken = 0,
  adSettings,
  isLoadingData = false,
  darkMode,
  onToggleDarkMode,
  onLogout,
  onPreviewPortal,
  onApproveAndPublish,
  onReturnToReporter,
  onResubmitForReview,
  onSchedule,
  onToggleChecklist,
  onSaveArticle,
  onDeleteArticle,
  onReorderSwipe,
  onUpdateSwipe,
  onSaveAdSettings,
  onAddSponsor,
  onReorderSponsor,
  onToggleSponsor,
  onDeleteSponsor,
  onClearLocalData,
  onNotify,
}) => {
  const defaultMenu: AdminMenu =
    currentUser.role === 'wartawan' ? 'editor' : 'approval';
  const [activeMenu, setActiveMenu] = useState<AdminMenu>(defaultMenu);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        mobileDropdownRef.current &&
        !mobileDropdownRef.current.contains(e.target as Node)
      ) {
        setMobileMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [mobileMenuOpen]);

  const hasDbStats = Boolean(articleStats && articleStats.total > 0);
  const totalArticleCount = hasDbStats ? articleStats!.total : articles.length;
  const publishedCount = hasDbStats
    ? articleStats!.published
    : articles.filter((a) => a.status === 'published').length;
  const pendingCount = hasDbStats
    ? articleStats!.pending + articleStats!.rejected
    : articles.filter(
        (a) => a.status === 'pending_review' || a.status === 'rejected'
      ).length;
  const draftCount = hasDbStats
    ? articleStats!.draft
    : articles.filter((a) => a.status === 'draft').length;
  const activeSwipeCount = hasDbStats
    ? articleStats!.swipeActive
    : articles.filter((a) => a.status === 'published' && a.swipeActive).length;
  const totalViews = articles.reduce((sum, a) => sum + getArticleTotalViews(a), 0);
  const activeAdSlotsCount =
    adSettings.sponsorBanners.filter((b) => b.active).length +
    (adSettings.autoAdsEnabled ? 1 : 0);

  const allMenuItems: {
    id: AdminMenu;
    label: string;
    desc: string;
    icon: React.ReactNode;
    roles: AuthUser['role'][];
  }[] = [
    {
      id: 'approval',
      label: 'Tabel Artikel & Antrean Redaksi',
      desc: 'Daftar artikel, review & status',
      icon: <ClipboardCheck className="h-4 w-4 shrink-0" />,
      roles: ['wartawan', 'redaktur', 'super_admin'],
    },
    {
      id: 'editor',
      label: 'Editor Artikel & Swipe Summary',
      desc: 'Tambah & unggah berita baru',
      icon: <PenSquare className="h-4 w-4 shrink-0" />,
      roles: ['wartawan', 'redaktur', 'super_admin'],
    },
    {
      id: 'swipe-manager',
      label: 'Kelola Swipe Berita',
      desc: 'Urutan & status slide aktif',
      icon: <Zap className="h-4 w-4 shrink-0" />,
      roles: ['redaktur', 'super_admin'],
    },
    {
      id: 'ig-generator',
      label: 'Generator Artikel ke IG Post',
      desc: 'Desain carousel & export PNG 4:5',
      icon: <Instagram className="h-4 w-4 shrink-0" />,
      roles: ['redaktur', 'super_admin'],
    },
    {
      id: 'ads',
      label: 'Manajemen Iklan & AdSense',
      desc: 'Slot AdSense & banner sponsor',
      icon: <Megaphone className="h-4 w-4 shrink-0" />,
      roles: ['super_admin'],
    },
  ];

  const allowedMenuItems = allMenuItems.filter((item) =>
    item.roles.includes(currentUser.role)
  );

  useEffect(() => {
    if (!allowedMenuItems.some((m) => m.id === activeMenu)) {
      setActiveMenu(defaultMenu);
    }
  }, [currentUser.role]);

  const stats = [
    {
      label: 'Artikel Tayang (Published)',
      value: publishedCount.toLocaleString('id-ID'),
      sub: `Total ${totalArticleCount.toLocaleString('id-ID')} naskah tersimpan`,
      icon: <Newspaper className="h-4 w-4 text-[#C81E1E]" />,
    },
    {
      label: 'Antrean Review / Revisi',
      value: pendingCount.toLocaleString('id-ID'),
      sub: `${draftCount.toLocaleString('id-ID')} draft tersimpan`,
      icon: <Clock className="h-4 w-4 text-[#F97316]" />,
    },
    {
      label: 'Slide Swipe Berita Aktif',
      value: activeSwipeCount.toLocaleString('id-ID'),
      sub: `Iklan tiap ${adSettings.swipeAdFrequency} slide`,
      icon: <Smartphone className="h-4 w-4 text-emerald-600" />,
    },
    {
      label: 'Total Pembaca Artikel',
      value: totalViews.toLocaleString('id-ID'),
      sub: `${activeAdSlotsCount} slot/sponsor iklan aktif`,
      icon: <Eye className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
    },
  ];

  const activeMenuInfo = allowedMenuItems.find((m) => m.id === activeMenu);

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0F19] text-[#111827] dark:text-neutral-100">
      {/* Mobile & Tablet Sticky Top Bar + Menu Dropdown */}
      <header className="sticky top-0 z-40 border-b border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md lg:hidden">
        <div className="px-3.5 py-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo size="sm" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-neutral-900 dark:text-white leading-tight">
                  {currentUser.name}
                </p>
                <span className="inline-block rounded bg-[#C81E1E]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#C81E1E] dark:text-orange-400">
                  {ROLE_LABELS[currentUser.role]}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onPreviewPortal}
                title="Lihat Portal Publik"
                aria-label="Lihat Portal Publik"
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-2.5 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 hover:border-[#C81E1E] cursor-pointer"
              >
                <span>Portal</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label="Ganti Mode Terang/Gelap"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 cursor-pointer"
              >
                {darkMode ? <Sun className="h-4 w-4 text-orange-400" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onLogout}
                title="Keluar Ruang Redaksi"
                aria-label="Keluar Ruang Redaksi"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mobile Menu Dropdown */}
          <div ref={mobileDropdownRef} className="relative">
            <button
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-haspopup="listbox"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3.5 py-2.5 text-left transition-colors hover:border-[#C81E1E]/60 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#C81E1E] text-white">
                  {activeMenuInfo?.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Menu Ruang Redaksi
                  </p>
                  <p className="truncate text-xs font-bold text-neutral-900 dark:text-white">
                    {activeMenuInfo?.label}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-neutral-500 transition-transform ${
                  mobileMenuOpen ? 'rotate-180 text-[#C81E1E]' : ''
                }`}
              />
            </button>

            {mobileMenuOpen && (
              <div
                role="listbox"
                aria-label="Pilih Menu Ruang Redaksi"
                className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#111827] p-1.5 shadow-xl space-y-1 max-h-[70vh] overflow-y-auto"
              >
                {allowedMenuItems.map((item) => {
                  const isActive = activeMenu === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => {
                        setActiveMenu(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#C81E1E] text-white'
                          : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-0.5 shrink-0">{item.icon}</span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold leading-snug">{item.label}</p>
                          <p
                            className={`text-[11px] truncate ${
                              isActive ? 'text-white/80' : 'text-neutral-500 dark:text-neutral-400'
                            }`}
                          >
                            {item.desc}
                          </p>
                        </div>
                      </div>
                      {isActive && <Check className="h-4 w-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:flex w-[280px] shrink-0 border-r border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 flex-col justify-between">
          <div>
            <div className="mb-5 flex flex-col items-start gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-4">
              <BrandLogo size="md" />
              <div className="flex w-full items-center justify-between">
                <p className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  Ruang Redaksi CMS
                </p>
                <span className="rounded bg-[#C81E1E]/10 px-2 py-0.5 text-[10px] font-bold text-[#C81E1E] dark:text-orange-400">
                  {ROLE_LABELS[currentUser.role]}
                </span>
              </div>
            </div>

            <nav aria-label="Menu Ruang Redaksi" className="space-y-1.5">
              {allowedMenuItems.map((item) => {
                const isActive = activeMenu === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveMenu(item.id)}
                    className={`w-full flex items-start gap-3 rounded-xl px-3.5 py-3 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#C81E1E] text-white shadow-sm'
                        : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    <span className="mt-0.5">{item.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold leading-snug">{item.label}</p>
                      <p
                        className={`mt-0.5 text-[11px] truncate ${
                          isActive ? 'text-white/80' : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-6 space-y-3">
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-4 space-y-3">
              <div>
                <p className="text-xs font-bold text-neutral-900 dark:text-white">
                  {currentUser.name}
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {currentUser.title}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  onClick={onPreviewPortal}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:border-[#C81E1E] hover:text-[#C81E1E] transition-colors cursor-pointer"
                >
                  <span>Lihat Portal Publik</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={onLogout}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-500/20 transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Keluar Ruang Redaksi</span>
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
            <div className="min-w-0">
              <p className="hidden sm:block text-xs text-neutral-500 dark:text-neutral-400">
                Ruang Redaksi /{' '}
                <span className="font-semibold text-neutral-900 dark:text-white">
                  {activeMenuInfo?.label}
                </span>
              </p>
              <h1 className="font-editorial text-xl sm:text-2xl font-bold text-neutral-900 dark:text-white truncate">
                {activeMenuInfo?.label}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onToggleDarkMode}
                aria-label="Ganti Mode Terang/Gelap"
                className="hidden lg:flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 cursor-pointer"
              >
                {darkMode ? <Sun className="h-4 w-4 text-orange-400" /> : <Moon className="h-4 w-4" />}
              </button>
              {confirmClear ? (
                <div className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      onClearLocalData();
                      setConfirmClear(false);
                    }}
                    className="font-bold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                  >
                    Konfirmasi Kosongkan
                  </button>
                  <span className="text-neutral-400">|</span>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="text-neutral-600 dark:text-neutral-300 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmClear(true)}
                  title="Kosongkan penyimpanan lokal browser"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Kosongkan Lokal</span>
                </button>
              )}
              <button
                onClick={() => {
                  setEditingArticle(null);
                  setActiveMenu('editor');
                }}
                className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg bg-[#111827] dark:bg-[#C81E1E] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <PenSquare className="h-3.5 w-3.5" />
                <span>Tulis Berita Baru</span>
              </button>
            </div>
          </div>

          {/* 4 Real Computed KPI Stat Cards — Hanya di halaman utama dashboard admin */}
          {activeMenu === 'approval' && (
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
              {stats.map((st) => (
                <div
                  key={st.label}
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-3.5 sm:p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] sm:text-xs font-medium text-neutral-500 dark:text-neutral-400 leading-snug">
                      {st.label}
                    </span>
                    <span className="shrink-0 mt-0.5">{st.icon}</span>
                  </div>
                  <p className="mt-1.5 sm:mt-2 font-mono-tabular text-xl sm:text-2xl font-bold text-neutral-900 dark:text-white">
                    {st.value}
                  </p>
                  <p className="mt-1 text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 line-clamp-1">
                    {st.sub}
                  </p>
                </div>
              ))}
            </div>
          )}

          {activeMenu === 'approval' && (
            <ApprovalQueuePanel
              articles={articles}
              userRole={currentUser.role}
              isLoadingData={isLoadingData}
              refreshToken={refreshToken}
              onCreateNew={() => {
                setEditingArticle(null);
                setActiveMenu('editor');
              }}
              onApproveAndPublish={onApproveAndPublish}
              onReturnToReporter={onReturnToReporter}
              onResubmitForReview={onResubmitForReview}
              onSchedule={onSchedule}
              onToggleChecklist={onToggleChecklist}
              onEditArticle={(art) => {
                setEditingArticle(art);
                setActiveMenu('editor');
              }}
              onDeleteArticle={onDeleteArticle}
            />
          )}

          {activeMenu === 'editor' && (
            <ArticleEditorPanel
              userRole={currentUser.role}
              defaultAuthor={currentUser.name}
              editingArticle={editingArticle}
              onCancelEdit={() => setEditingArticle(null)}
              onSaveArticle={async (payload, editingId, thumbnailFile) => {
                await onSaveArticle(payload, editingId, thumbnailFile);
                setEditingArticle(null);
                setActiveMenu('approval');
              }}
            />
          )}

          {activeMenu === 'swipe-manager' && (
            <SwipeManagerPanel
              articles={articles}
              onReorder={onReorderSwipe}
              onUpdateSwipe={onUpdateSwipe}
            />
          )}

          {activeMenu === 'ig-generator' && (
            <IgGeneratorPanel articles={articles} onNotify={onNotify} />
          )}

          {activeMenu === 'ads' && (
            <AdManagerPanel
              adSettings={adSettings}
              onSaveAdSettings={onSaveAdSettings}
              onAddSponsor={onAddSponsor}
              onReorderSponsor={onReorderSponsor}
              onToggleSponsor={onToggleSponsor}
              onDeleteSponsor={onDeleteSponsor}
              onNotify={onNotify}
            />
          )}
        </div>
      </div>
    </div>
  );
};
