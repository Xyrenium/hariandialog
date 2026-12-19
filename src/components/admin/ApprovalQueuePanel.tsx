import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  CalendarClock,
  Search,
  FileText,
  CheckSquare,
  Square,
  AlertCircle,
  Trash2,
  Edit3,
  Lock,
  Plus,
  Loader2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import {
  Article,
  ArticleStatus,
  NewsCategory,
  UserRole,
} from '../../types/news';
import { NEWS_CATEGORIES } from '../../data/editorialConfig';
import { cmsService } from '../../services/cmsService';
import { getArticleTotalViews } from '../../utils/viewFormat';
import { NewsVisual } from '../NewsVisual';
import { RichArticleContent } from '../RichArticleContent';

interface ApprovalQueuePanelProps {
  articles: Article[];
  userRole: UserRole;
  isLoadingData?: boolean;
  refreshToken?: number;
  onCreateNew: () => void;
  onApproveAndPublish: (id: string, note: string) => Promise<void>;
  onReturnToReporter: (id: string, note: string) => Promise<void>;
  onResubmitForReview: (id: string) => Promise<void>;
  onSchedule: (id: string, scheduledAt: string, note: string) => Promise<void>;
  onToggleChecklist: (id: string, field: keyof Article['checklist']) => Promise<void>;
  onEditArticle: (article: Article) => void;
  onDeleteArticle: (id: string) => Promise<void>;
}

const STATUS_LABELS: Record<ArticleStatus, string> = {
  draft: 'Draft',
  pending_review: 'Menunggu Review',
  published: 'Tayang',
  rejected: 'Perlu Revisi',
};

function getDefaultScheduleDateTime(): string {
  const nextHour = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${nextHour.getFullYear()}-${pad(nextHour.getMonth() + 1)}-${pad(
    nextHour.getDate()
  )}T${pad(nextHour.getHours())}:${pad(nextHour.getMinutes())}`;
}

const PAGE_SIZE = 50;

export const ApprovalQueuePanel: React.FC<ApprovalQueuePanelProps> = ({
  articles,
  userRole,
  isLoadingData = false,
  refreshToken = 0,
  onCreateNew,
  onApproveAndPublish,
  onReturnToReporter,
  onResubmitForReview,
  onSchedule,
  onToggleChecklist,
  onEditArticle,
  onDeleteArticle,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | ArticleStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | NewsCategory>('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageItems, setPageItems] = useState<Article[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loadingPage, setLoadingPage] = useState<boolean>(false);
  const [selectedId, setSelectedId] = useState<string>('');
  const [draftNote, setDraftNote] = useState<string>('');
  const [scheduleTime, setScheduleTime] = useState<string>(getDefaultScheduleDateTime);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const previewPanelRef = useRef<HTMLDivElement | null>(null);
  const fullArticleCacheRef = useRef<Map<string, Article>>(new Map());
  const [hydratedMap, setHydratedMap] = useState<Record<string, Article>>({});
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const [deleteModalError, setDeleteModalError] = useState<string | null>(null);

  const canReview = userRole === 'redaktur' || userRole === 'super_admin';

  // Bersihkan cache detail saat daftar disegarkan (misal setelah edit / hapus / simpan)
  useEffect(() => {
    fullArticleCacheRef.current.clear();
    setHydratedMap({});
  }, [refreshToken]);

  useEffect(() => {
    if (!deleteTarget) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && busyAction !== 'delete') {
        setDeleteTarget(null);
        setDeleteModalError(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [deleteTarget, busyAction]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 260);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoadingPage(true);

    cmsService
      .queryAdminArticlesPage({
        status: statusFilter,
        category: categoryFilter,
        search: debouncedSearch,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((res) => {
        if (cancelled) return;
        setPageItems(res.articles);
        setTotalCount(res.totalCount);
      })
      .catch(() => {
        if (cancelled) return;
        setPageItems([]);
        setTotalCount(0);
      })
      .finally(() => {
        if (!cancelled) setLoadingPage(false);
      });

    return () => {
      cancelled = true;
    };
  }, [statusFilter, categoryFilter, debouncedSearch, page, refreshToken]);

  const localFallback = useMemo(() => {
    return articles.filter((art) => {
      const matchStatus = statusFilter === 'all' || art.status === statusFilter;
      const matchCat = categoryFilter === 'ALL' || art.category === categoryFilter;
      const q = debouncedSearch.toLowerCase();
      const matchSearch =
        !q ||
        art.title.toLowerCase().includes(q) ||
        art.author.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q);
      return matchStatus && matchCat && matchSearch;
    });
  }, [articles, statusFilter, categoryFilter, debouncedSearch]);

  const filtered = pageItems.length > 0 || !loadingPage ? pageItems : localFallback;
  const effectiveTotalCount =
    totalCount > 0 || !loadingPage ? totalCount : localFallback.length;
  const totalPages = Math.max(1, Math.ceil(effectiveTotalCount / PAGE_SIZE));

  const selectedSummary =
    filtered.find((m) => m.id === selectedId) || filtered[0] || null;
  const selected = selectedSummary
    ? hydratedMap[selectedSummary.id] || selectedSummary
    : null;

  useEffect(() => {
    if (selectedSummary) {
      setDraftNote(selected?.editorNote || selectedSummary.editorNote || '');
      setActionError(null);
    }
  }, [selectedSummary?.id, selected?.editorNote]);

  // Ambil naskah lengkap artikel saat dipilih di panel preview (hemat query tabel utama)
  useEffect(() => {
    if (!selectedSummary) return;
    const hasBody =
      Array.isArray(selectedSummary.content) && selectedSummary.content.length > 0;
    if (hasBody || fullArticleCacheRef.current.has(selectedSummary.id)) return;

    let cancelled = false;
    setLoadingPreviewId(selectedSummary.id);
    cmsService
      .fetchArticleById(selectedSummary.id)
      .then((fresh) => {
        if (!fresh || cancelled) return;
        fullArticleCacheRef.current.set(selectedSummary.id, fresh);
        setHydratedMap((prev) => ({ ...prev, [selectedSummary.id]: fresh }));
      })
      .catch(() => {
        // Diam-diam pertahankan ringkasan daftar bila gagal memuat naskah penuh
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingPreviewId((curr) => (curr === selectedSummary.id ? null : curr));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedSummary?.id, refreshToken]);

  const handleEditClick = async (item: Article) => {
    if (loadingEditId || busyAction) return;
    setActionError(null);

    const cached = fullArticleCacheRef.current.get(item.id);
    if (cached && Array.isArray(cached.content) && cached.content.length > 0) {
      onEditArticle(cached);
      return;
    }

    if (Array.isArray(item.content) && item.content.length > 0) {
      onEditArticle(item);
      return;
    }

    setLoadingEditId(item.id);
    try {
      let full = await cmsService.fetchArticleById(item.id);
      if ((!full || !Array.isArray(full.content) || full.content.length === 0) && item.slug) {
        const bySlug = await cmsService.fetchArticleBySlug(item.slug);
        if (bySlug) full = bySlug;
      }
      const target = full || item;
      fullArticleCacheRef.current.set(item.id, target);
      setHydratedMap((prev) => ({ ...prev, [item.id]: target }));
      onEditArticle(target);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat isi lengkap artikel untuk diedit.'
      );
    } finally {
      setLoadingEditId(null);
    }
  };

  const openDeletePopup = (item: Article) => {
    if (busyAction) return;
    setDeleteModalError(null);
    setDeleteTarget(item);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || busyAction) return;
    const targetId = deleteTarget.id;
    setDeleteModalError(null);
    setActionError(null);
    setBusyAction('delete');
    try {
      await onDeleteArticle(targetId);
      fullArticleCacheRef.current.delete(targetId);
      setHydratedMap((prev) => {
        if (!(targetId in prev)) return prev;
        const copy = { ...prev };
        delete copy[targetId];
        return copy;
      });
      setPageItems((prev) => {
        const next = prev.filter((a) => a.id !== targetId);
        if (next.length === 0 && page > 1) {
          setPage((p) => Math.max(1, p - 1));
        }
        return next;
      });
      setTotalCount((c) => Math.max(0, c - 1));
      if (selectedId === targetId) setSelectedId('');
      setDeleteTarget(null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus artikel.';
      setDeleteModalError(msg);
      setActionError(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const runAction = async (label: string, fn: () => Promise<void>) => {
    if (busyAction) return;
    setActionError(null);
    setBusyAction(label);
    try {
      await fn();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal memproses aksi artikel.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const statusStyle = (status: ArticleStatus) => {
    if (status === 'published') {
      return 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
    }
    if (status === 'rejected') {
      return 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/30';
    }
    if (status === 'draft') {
      return 'text-neutral-700 dark:text-neutral-300 bg-neutral-500/10 border-neutral-500/30';
    }
    return 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/30';
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left: Real Article Data Table */}
      <div className="xl:col-span-7 flex flex-col rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="border-b border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-neutral-900 dark:text-white">
                Tabel Artikel & Antrean Redaksi
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Menampilkan seluruh artikel tersimpan secara real-time beserta status publikasinya.
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              {effectiveTotalCount.toLocaleString('id-ID')} artikel
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
            <div className="relative w-full sm:flex-1 sm:min-w-[180px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari judul, kategori, atau penulis..."
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 pl-8 pr-3 py-2 text-xs text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter Kategori Artikel"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as 'ALL' | NewsCategory);
                setPage(1);
              }}
              className="w-full sm:w-auto rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200 focus:border-[#C81E1E] focus:outline-none cursor-pointer"
            >
              <option value="ALL">Semua Kategori</option>
              {NEWS_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-lg bg-neutral-100 dark:bg-neutral-900 p-1 w-full sm:w-auto">
              {(
                [
                  ['all', 'Semua'],
                  ['pending_review', 'Review'],
                  ['draft', 'Draft'],
                  ['rejected', 'Revisi'],
                  ['published', 'Tayang'],
                ] as const
              ).map(([st, label]) => (
                <button
                  key={st}
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`flex-1 sm:flex-none rounded-md px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white dark:bg-[#1E293B] text-neutral-900 dark:text-white shadow-xs'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {(isLoadingData || loadingPage) && filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#C81E1E]" />
            <p className="mt-2 text-xs text-neutral-500">Memuat daftar artikel...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <FileText className="mx-auto h-9 w-9 text-neutral-300 dark:text-neutral-700" />
            <div>
              <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
                {effectiveTotalCount === 0 && !debouncedSearch && statusFilter === 'all' && categoryFilter === 'ALL'
                  ? 'Belum ada artikel tersimpan'
                  : 'Tidak ada artikel yang cocok dengan filter'}
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                {effectiveTotalCount === 0 && !debouncedSearch && statusFilter === 'all' && categoryFilter === 'ALL'
                  ? 'Tambahkan artikel pertama Anda melalui Editor Artikel agar langsung tampil di tabel ini.'
                  : 'Coba ubah kata kunci pencarian, kategori, atau filter status.'}
              </p>
            </div>
            {effectiveTotalCount === 0 && !debouncedSearch && statusFilter === 'all' && categoryFilter === 'ALL' && (
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C81E1E] px-4 py-2 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tulis & Upload Artikel Pertama</span>
              </button>
            )}
          </div>
        ) : (
          <div className="max-h-[640px] overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                <tr>
                  <th className="py-2.5 px-4">Artikel</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">Status</th>
                  <th className="py-2.5 px-3 hidden md:table-cell text-right">Pembaca</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
                {filtered.map((item) => {
                  const isSelected = selected?.id === item.id;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => {
                        setSelectedId(item.id);
                        if (window.innerWidth < 1280) {
                          window.setTimeout(() => {
                            previewPanelRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }, 50);
                        }
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#C81E1E]/5 dark:bg-[#C81E1E]/15'
                          : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-3">
                          <div className="h-12 w-16 shrink-0 overflow-hidden rounded-md border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800">
                            <NewsVisual article={item} aspectClass="h-full w-full" compact />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-neutral-500 dark:text-neutral-400">
                              <span className="font-bold text-[#C81E1E] dark:text-orange-400">
                                {item.category}
                              </span>
                              <span>·</span>
                              <span>{item.author}</span>
                              <span className="sm:hidden">· {STATUS_LABELS[item.status]}</span>
                            </div>
                            <p className="mt-0.5 font-bold text-neutral-900 dark:text-white line-clamp-2 leading-snug">
                              {item.title}
                            </p>
                            <p className="mt-0.5 font-mono-tabular text-[10px] text-neutral-400">
                              {item.publishedAt}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 hidden sm:table-cell align-top">
                        <span
                          className={`inline-block whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusStyle(
                            item.status
                          )}`}
                        >
                          {STATUS_LABELS[item.status]}
                        </span>
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell align-top text-right font-mono-tabular text-neutral-600 dark:text-neutral-300">
                        {getArticleTotalViews(item).toLocaleString('id-ID')}
                      </td>
                      <td
                        className="py-3 px-4 align-top text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={loadingEditId === item.id || Boolean(busyAction)}
                            onClick={() => handleEditClick(item)}
                            title="Edit Artikel"
                            aria-label={`Edit ${item.title}`}
                            className="rounded-md border border-neutral-200 dark:border-neutral-700 p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
                          >
                            {loadingEditId === item.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Edit3 className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {canReview && (
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() => openDeletePopup(item)}
                              title="Hapus Artikel"
                              aria-label={`Hapus ${item.title}`}
                              className="rounded-md border border-rose-500/30 p-1.5 text-rose-600 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {effectiveTotalCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 px-4 py-2.5 text-xs">
            <span className="font-mono-tabular text-neutral-600 dark:text-neutral-300">
              Halaman <strong>{page}</strong> / {totalPages.toLocaleString('id-ID')} ·{' '}
              {(
                (page - 1) * PAGE_SIZE +
                1
              ).toLocaleString('id-ID')}
              –
              {Math.min(page * PAGE_SIZE, effectiveTotalCount).toLocaleString('id-ID')}{' '}
              dari {effectiveTotalCount.toLocaleString('id-ID')}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1 || loadingPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-2.5 py-1 font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages || loadingPage}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-2.5 py-1 font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 disabled:opacity-40 cursor-pointer"
              >
                <span>Berikutnya</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right: Preview & Role-Protected Actions */}
      <div
        ref={previewPanelRef}
        className="xl:col-span-5 scroll-mt-32 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4 sm:p-5 space-y-5"
      >
        {selected ? (
          <>
            <div className="flex items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  Preview Naskah Redaksi
                </p>
                <p className="font-mono-tabular text-xs text-neutral-500 dark:text-neutral-400">
                  {selected.author}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={loadingEditId === selected.id || Boolean(busyAction)}
                  onClick={() => handleEditClick(selected)}
                  title="Edit Naskah"
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 dark:border-neutral-700 px-2.5 py-1 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
                >
                  {loadingEditId === selected.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Edit3 className="h-3.5 w-3.5" />
                  )}
                  <span>{loadingEditId === selected.id ? 'Memuat...' : 'Edit'}</span>
                </button>
                {canReview && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => openDeletePopup(selected)}
                    title="Hapus Naskah"
                    aria-label="Hapus Naskah"
                    className="inline-flex items-center justify-center rounded-md border border-rose-500/30 p-1.5 text-rose-600 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {actionError && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <NewsVisual
              article={selected}
              aspectClass="aspect-[16/9]"
              className="rounded-lg"
            />

            <div>
              <h3 className="font-editorial text-lg font-bold leading-snug text-neutral-900 dark:text-white">
                {selected.title}
              </h3>
              <div className="mt-3 max-h-48 overflow-y-auto text-xs leading-relaxed text-neutral-600 dark:text-neutral-300 pr-1">
                {loadingPreviewId === selected.id &&
                (!selected.content || selected.content.length === 0) ? (
                  <div className="flex items-center gap-2 py-3 text-neutral-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C81E1E]" />
                    <span>Memuat isi naskah...</span>
                  </div>
                ) : (
                  <RichArticleContent
                    paragraphs={selected.content}
                    compact
                    className="space-y-2"
                  />
                )}
              </div>
            </div>

            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 mb-1">
                Ringkasan Swipe Berita ({selected.swipeSummary.length}/280 kar)
              </p>
              <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-200">
                {selected.swipeSummary || '-'}
              </p>
            </div>

            {/* Checklist Kelayakan */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-neutral-900 dark:text-white">
                Checklist Kelayakan Tayang
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {(
                  [
                    ['fiveWOneH', 'Unsur 5W+1H & Verifikasi'],
                    ['photoCleared', 'Foto Terverifikasi'],
                    ['swipeLengthOk', 'Ringkasan Swipe <= 280 kar'],
                    ['seoTagsReady', 'Tag & Kategori Lengkap'],
                  ] as const
                ).map(([key, label]) => {
                  const checked = selected.checklist[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!canReview || Boolean(busyAction)}
                      onClick={() =>
                        canReview &&
                        runAction(`check-${key}`, () => onToggleChecklist(selected.id, key))
                      }
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        canReview ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
                      } ${
                        checked
                          ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-800 dark:text-emerald-300'
                          : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Square className="h-4 w-4 text-neutral-400 shrink-0" />
                      )}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Catatan Editor */}
            <div>
              <label className="block text-xs font-bold text-neutral-900 dark:text-white mb-1.5">
                Catatan Editor Redaksi
              </label>
              <textarea
                rows={2}
                readOnly={!canReview}
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="Tambahkan catatan revisi atau persetujuan..."
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
              />
            </div>

            {canReview ? (
              <div className="space-y-2.5 border-t border-neutral-200 dark:border-neutral-800 pt-4">
                <div className="flex items-center gap-2">
                  <input
                    type="datetime-local"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="flex-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1.5 font-mono-tabular text-xs text-neutral-800 dark:text-neutral-200"
                  />
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction('schedule', () =>
                        onSchedule(selected.id, scheduleTime, draftNote)
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    <span>{busyAction === 'schedule' ? 'Menyimpan...' : 'Jadwalkan'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction('reject', () =>
                        onReturnToReporter(selected.id, draftNote)
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{busyAction === 'reject' ? 'Memproses...' : 'Tolak / Perlu Revisi'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction('approve', () =>
                        onApproveAndPublish(selected.id, draftNote)
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{busyAction === 'approve' ? 'Menayangkan...' : 'Setujui & Tayangkan'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 border-t border-neutral-200 dark:border-neutral-800 pt-4">
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Peran <strong>Wartawan</strong> hanya dapat menulis, mengedit draft, dan mengirim ke antrean review. Persetujuan tayang dilakukan oleh Redaktur atau Super Admin.
                  </span>
                </div>
                {(selected.status === 'draft' || selected.status === 'rejected') && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction('resubmit', () => onResubmitForReview(selected.id))
                    }
                    className="w-full rounded-lg bg-[#C81E1E] py-2.5 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === 'resubmit'
                      ? 'Mengirim...'
                      : 'Kirim Naskah ke Antrean Review'}
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="py-12 text-center text-xs text-neutral-500">
            <AlertCircle className="mx-auto h-7 w-7 text-neutral-400 mb-2" />
            Belum ada naskah dipilih untuk ditinjau.
          </div>
        )}
      </div>

      {/* Popup Konfirmasi Hapus Artikel */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-article-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => {
            if (busyAction !== 'delete') {
              setDeleteTarget(null);
              setDeleteModalError(null);
            }
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#111827] p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <Trash2 className="h-5 w-5" />
                </span>
                <div>
                  <h3
                    id="delete-article-dialog-title"
                    className="text-base font-bold text-neutral-900 dark:text-white"
                  >
                    Hapus Artikel Permanen?
                  </h3>
                  <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                    Tindakan ini tidak dapat dibatalkan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyAction === 'delete'}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteModalError(null);
                }}
                aria-label="Tutup dialog"
                className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200 cursor-pointer disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 p-3.5 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                {deleteTarget.category} · {STATUS_LABELS[deleteTarget.status]}
              </p>
              <p className="text-sm font-bold leading-snug text-neutral-900 dark:text-white line-clamp-3">
                {deleteTarget.title}
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Oleh {deleteTarget.author} · {deleteTarget.publishedAt}
              </p>
            </div>

            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              Artikel ini akan dihapus permanen dari database portal berita dan tidak akan tampil lagi di beranda maupun Mode Swipe.
            </p>

            {deleteModalError && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{deleteModalError}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busyAction === 'delete'}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteModalError(null);
                }}
                className="w-full sm:w-auto rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-4 py-2 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyAction === 'delete'}
                onClick={handleConfirmDelete}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-60"
              >
                {busyAction === 'delete' ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Menghapus...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Ya, Hapus Permanen</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
