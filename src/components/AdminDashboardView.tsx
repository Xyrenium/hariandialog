import React, { useEffect, useState } from 'react';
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
  Database,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Copy,
  X,
} from 'lucide-react';
import {
  AdSettings,
  AdminMenu,
  Article,
  AuthUser,
  SponsorBanner,
} from '../types/news';
import { isSupabaseActive } from '../lib/supabase';
import { cmsService, SupabaseDiagnostics } from '../services/cmsService';
import { ApprovalQueuePanel } from './admin/ApprovalQueuePanel';
import { ArticleEditorPanel } from './admin/ArticleEditorPanel';
import { SwipeManagerPanel } from './admin/SwipeManagerPanel';
import { IgGeneratorPanel } from './admin/IgGeneratorPanel';
import { AdManagerPanel } from './admin/AdManagerPanel';
import { BrandLogo } from './BrandLogo';

interface AdminDashboardViewProps {
  currentUser: AuthUser;
  articles: Article[];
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
  const [diagOpen, setDiagOpen] = useState(false);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagnostics, setDiagnostics] = useState<SupabaseDiagnostics | null>(null);
  const supabaseConnected = isSupabaseActive();

  useEffect(() => {
    cmsService
      .checkSupabaseHealthAsync()
      .then((res) => setDiagnostics(res))
      .catch(() => {});
  }, [currentUser.id]);

  const runDiagnostics = async () => {
    setDiagOpen(true);
    setDiagLoading(true);
    try {
      const res = await cmsService.checkSupabaseHealthAsync();
      setDiagnostics(res);
    } finally {
      setDiagLoading(false);
    }
  };

  const publishedCount = articles.filter((a) => a.status === 'published').length;
  const pendingCount = articles.filter(
    (a) => a.status === 'pending_review' || a.status === 'rejected'
  ).length;
  const activeSwipeCount = articles.filter(
    (a) => a.status === 'published' && a.swipeActive
  ).length;
  const totalViews = articles.reduce((sum, a) => sum + (a.views || 0), 0);
  const activeAdSlotsCount =
    (adSettings.headerSlotActive ? 1 : 0) +
    (adSettings.sidebarSlotActive ? 1 : 0) +
    (adSettings.inArticleSlotActive ? 1 : 0) +
    adSettings.sponsorBanners.filter((b) => b.active).length;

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
      desc: 'Gemini AI & export PNG 4:5',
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
      sub: `Total ${articles.length} naskah tersimpan`,
      icon: <Newspaper className="h-4 w-4 text-[#C81E1E]" />,
    },
    {
      label: 'Antrean Review / Revisi',
      value: String(pendingCount),
      sub: `${articles.filter((a) => a.status === 'draft').length} draft tersimpan`,
      icon: <Clock className="h-4 w-4 text-[#F97316]" />,
    },
    {
      label: 'Slide Swipe Berita Aktif',
      value: String(activeSwipeCount),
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
      <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
        {/* Left Sidebar */}
        <aside className="w-full lg:w-[280px] shrink-0 border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4 sm:p-5 flex flex-col justify-between">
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
            {/* Live Supabase Status Badge */}
            <div
              className={`rounded-xl border p-3 text-xs ${
                supabaseConnected
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-bold">
                  <Database className="h-3.5 w-3.5 shrink-0" />
                  {supabaseConnected ? 'Supabase Aktif' : 'Mode Lokal (Offline DB)'}
                </span>
                <button
                  type="button"
                  onClick={runDiagnostics}
                  className="rounded px-2 py-0.5 text-[11px] font-bold underline hover:opacity-80 cursor-pointer"
                >
                  Cek Status
                </button>
              </div>
              <p className="mt-1 text-[11px] opacity-90 leading-snug">
                {supabaseConnected
                  ? 'Data artikel, iklan & auth terhubung ke project Supabase.'
                  : 'VITE_SUPABASE_ANON_KEY belum terpasang di Secrets/Environment.'}
              </p>
            </div>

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
        <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-4">
            <div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Ruang Redaksi /{' '}
                <span className="font-semibold text-neutral-900 dark:text-white">
                  {activeMenuInfo?.label}
                </span>
              </p>
              <h1 className="mt-1 font-editorial text-2xl font-bold text-neutral-900 dark:text-white">
                {activeMenuInfo?.label}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onToggleDarkMode}
                aria-label="Ganti Mode Terang/Gelap"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 cursor-pointer"
              >
                {darkMode ? <Sun className="h-4 w-4 text-orange-400" /> : <Moon className="h-4 w-4" />}
              </button>
              {confirmClear ? (
                <div className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs">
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
                  <span className="hidden sm:inline">Kosongkan Lokal</span>
                </button>
              )}
              <button
                onClick={() => {
                  setEditingArticle(null);
                  setActiveMenu('editor');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] dark:bg-[#C81E1E] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <PenSquare className="h-3.5 w-3.5" />
                <span>Tulis Berita Baru</span>
              </button>
            </div>
          </div>

          {(!supabaseConnected ||
            (diagnostics &&
              diagnostics.configured &&
              !diagnostics.authenticatedUserEmail)) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  {!supabaseConnected ? (
                    <p>
                      <strong>Mode Offline Browser:</strong> Environment variable{' '}
                      <code className="font-mono font-semibold">VITE_SUPABASE_ANON_KEY</code>{' '}
                      belum terpasang di Vercel/Secrets (jangan lupa <strong>Redeploy</strong> setelah menambahkan env).
                      Artikel baru belum dikirim ke Supabase.
                    </p>
                  ) : (
                    <p>
                      <strong>Sesi Supabase Auth Belum Aktif:</strong> Anda saat ini login secara lokal.
                      Agar penyimpanan ke tabel Supabase tidak ditolak RLS, klik <strong>Keluar Ruang Redaksi</strong> lalu daftar/masuk ulang lewat Supabase Auth.
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={runDiagnostics}
                className="shrink-0 rounded-lg border border-amber-400/60 bg-white/80 dark:bg-neutral-900 px-3 py-1.5 text-xs font-bold hover:bg-white cursor-pointer"
              >
                Cek Diagnostik
              </button>
            </div>
          )}

          {/* 4 Real Computed KPI Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {stats.map((st) => (
              <div
                key={st.label}
                className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    {st.label}
                  </span>
                  {st.icon}
                </div>
                <p className="mt-2 font-mono-tabular text-2xl font-bold text-neutral-900 dark:text-white">
                  {st.value}
                </p>
                <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                  {st.sub}
                </p>
              </div>
            ))}
          </div>

          {activeMenu === 'approval' && (
            <ApprovalQueuePanel
              articles={articles}
              userRole={currentUser.role}
              isLoadingData={isLoadingData}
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
              onToggleSponsor={onToggleSponsor}
              onDeleteSponsor={onDeleteSponsor}
              onNotify={onNotify}
            />
          )}
        </div>
      </div>

      {/* Modal Diagnostik Koneksi Supabase */}
      {diagOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setDiagOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-[#C81E1E]" />
                <h3 className="font-editorial text-lg font-bold">
                  Diagnostik Koneksi Supabase
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDiagOpen(false)}
                aria-label="Tutup"
                className="rounded-lg p-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {diagLoading || !diagnostics ? (
              <div className="flex items-center gap-2 py-8 justify-center text-xs text-neutral-500">
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>Memeriksa koneksi Supabase Auth, tabel, dan bucket...</span>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-3 space-y-1">
                  <p>
                    <span className="font-semibold">Project URL:</span>{' '}
                    <span className="font-mono">{diagnostics.supabaseUrl}</span>
                  </p>
                  <p>
                    <span className="font-semibold">Status Kunci Anon:</span>{' '}
                    {diagnostics.configured ? (
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        Terpasang
                      </span>
                    ) : (
                      <span className="font-bold text-rose-600 dark:text-rose-400">
                        Belum Terpasang (VITE_SUPABASE_ANON_KEY / SUPABASE_ANON_KEY kosong)
                      </span>
                    )}
                  </p>
                  <p>
                    <span className="font-semibold">Sesi Supabase Auth:</span>{' '}
                    {diagnostics.authenticatedUserEmail ? (
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        Aktif ({diagnostics.authenticatedUserEmail})
                      </span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400">
                        Belum login via Supabase Auth
                      </span>
                    )}
                  </p>
                </div>

                <div className="space-y-2">
                  {(
                    [
                      ['Tabel articles', diagnostics.tables.articles],
                      ['Tabel ads_slots', diagnostics.tables.ads_slots],
                      ['Tabel profiles', diagnostics.tables.profiles],
                      ['Storage news-media', diagnostics.tables.storage_news_media],
                    ] as const
                  ).map(([label, status]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 dark:border-neutral-800 px-3 py-2"
                    >
                      <span className="font-semibold">{label}</span>
                      <span
                        className={`flex items-center gap-1 text-right ${
                          status.ok
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {status.ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>{status.detail}</span>
                      </span>
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-3 text-[11px] text-neutral-600 dark:text-neutral-300 space-y-1.5">
                  <p className="font-bold text-neutral-800 dark:text-neutral-100">
                    Langkah jika status belum hijau semua:
                  </p>
                  <p>
                    1. Tambahkan <code className="font-mono font-semibold">VITE_SUPABASE_ANON_KEY</code> (atau{' '}
                    <code className="font-mono font-semibold">SUPABASE_ANON_KEY</code>) di panel{' '}
                    <strong>Secrets</strong> AI Studio lalu restart dev server.
                  </p>
                  <p>
                    2. Jalankan SQL dari file <code className="font-mono font-semibold">supabase/schema.sql</code> di{' '}
                    <strong>SQL Editor</strong> Supabase Dashboard.
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={runDiagnostics}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Uji Ulang</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard
                    .writeText('VITE_SUPABASE_ANON_KEY')
                    .then(() => onNotify('Nama variabel VITE_SUPABASE_ANON_KEY disalin.'))
                    .catch(() => {});
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] dark:bg-[#C81E1E] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Salin Nama Secret</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
