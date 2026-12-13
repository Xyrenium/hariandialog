import React, { useEffect, useMemo, useState } from 'react';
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
} from 'lucide-react';
import { Article, ArticleStatus, UserRole } from '../../types/news';
import { NewsVisual } from '../NewsVisual';

interface ApprovalQueuePanelProps {
  articles: Article[];
  userRole: UserRole;
  onApproveAndPublish: (id: string, note: string) => void;
  onReturnToReporter: (id: string, note: string) => void;
  onResubmitForReview: (id: string) => void;
  onSchedule: (id: string, scheduledAt: string, note: string) => void;
  onToggleChecklist: (id: string, field: keyof Article['checklist']) => void;
  onEditArticle: (article: Article) => void;
  onDeleteArticle: (id: string) => void;
}

const STATUS_LABELS: Record<ArticleStatus, string> = {
  draft: 'Draft',
  pending_review: 'Menunggu Review',
  published: 'Tayang',
  rejected: 'Perlu Revisi',
};

export const ApprovalQueuePanel: React.FC<ApprovalQueuePanelProps> = ({
  articles,
  userRole,
  onApproveAndPublish,
  onReturnToReporter,
  onResubmitForReview,
  onSchedule,
  onToggleChecklist,
  onEditArticle,
  onDeleteArticle,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | ArticleStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(
    articles.find((a) => a.status === 'pending_review')?.id || articles[0]?.id || ''
  );
  const [draftNote, setDraftNote] = useState<string>('');
  const [scheduleTime, setScheduleTime] = useState<string>('2026-12-13T15:00');

  const canReview = userRole === 'redaktur' || userRole === 'super_admin';

  const filtered = useMemo(() => {
    return articles.filter((art) => {
      const matchStatus = statusFilter === 'all' || art.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        art.title.toLowerCase().includes(q) ||
        art.author.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [articles, statusFilter, search]);

  const selected =
    filtered.find((m) => m.id === selectedId) || filtered[0] || articles[0] || null;

  useEffect(() => {
    if (selected) {
      setDraftNote(selected.editorNote || '');
    }
  }, [selected?.id]);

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
      {/* Left: Queue List */}
      <div className="xl:col-span-7 flex flex-col rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="border-b border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-neutral-900 dark:text-white">
                Daftar Naskah & Antrean Redaksi
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Kelola status draft, antrean review, penolakan, dan publikasi langsung ke portal.
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              {filtered.length} naskah
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari judul naskah atau penulis..."
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 pl-8 pr-3 py-1.5 text-xs text-neutral-900 dark:text-white focus:border-[#C81E1E] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 p-1">
              {(
                [
                  ['all', 'Semua'],
                  ['pending_review', 'Menunggu Review'],
                  ['draft', 'Draft'],
                  ['rejected', 'Perlu Revisi'],
                  ['published', 'Tayang'],
                ] as const
              ).map(([st, label]) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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

        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="mx-auto h-8 w-8 text-neutral-300 dark:text-neutral-700" />
            <p className="mt-2 text-sm font-semibold text-neutral-800 dark:text-neutral-200">
              Tidak ada naskah pada status ini
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              Ubah filter status atau buat artikel baru melalui Editor Artikel.
            </p>
          </div>
        ) : (
          <div className="max-h-[620px] overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
            {filtered.map((item) => {
              const isSelected = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setSelectedId(item.id);
                    setDraftNote(item.editorNote || '');
                  }}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#C81E1E]/5 dark:bg-[#C81E1E]/15'
                      : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span className="font-bold text-[#C81E1E] dark:text-orange-400">
                          {item.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.author}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{item.publishedAt}</span>
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-neutral-900 dark:text-white leading-snug">
                        {item.title}
                      </h3>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-2 py-1 text-[11px] font-semibold ${statusStyle(
                        item.status
                      )}`}
                    >
                      {STATUS_LABELS[item.status]}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Preview & Role-Protected Actions */}
      <div className="xl:col-span-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 space-y-5">
        {selected ? (
          <>
            <div className="flex items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  Preview Naskah Redaksi
                </p>
                <p className="font-mono-tabular text-xs text-neutral-500 dark:text-neutral-400">
                  {selected.author} · {selected.readTime}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onEditArticle(selected)}
                  title="Edit Naskah"
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 dark:border-neutral-700 px-2.5 py-1 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                {canReview && (
                  <button
                    type="button"
                    onClick={() => onDeleteArticle(selected.id)}
                    title="Hapus Naskah"
                    className="inline-flex items-center justify-center rounded-md border border-rose-500/30 p-1.5 text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <NewsVisual
              article={selected}
              aspectClass="aspect-[16/9]"
              className="rounded-lg"
            />

            <div>
              <h3 className="font-editorial text-lg font-bold leading-snug text-neutral-900 dark:text-white">
                {selected.title}
              </h3>
              <div className="mt-3 max-h-40 overflow-y-auto space-y-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300 pr-1">
                {selected.content.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 mb-1">
                Ringkasan Swipe Berita ({selected.swipeSummary.length}/280 kar)
              </p>
              <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-200">
                {selected.swipeSummary}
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
                    ['photoCleared', 'Foto Bebas Hak Cipta'],
                    ['swipeLengthOk', 'Ringkasan Swipe <= 280 kar'],
                    ['seoTagsReady', 'Tag & Kategori SEO Lengkap'],
                  ] as const
                ).map(([key, label]) => {
                  const checked = selected.checklist[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!canReview}
                      onClick={() => canReview && onToggleChecklist(selected.id, key)}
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
                    onClick={() => onSchedule(selected.id, scheduleTime, draftNote)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 whitespace-nowrap cursor-pointer"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    <span>Jadwalkan</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onReturnToReporter(selected.id, draftNote)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Tolak / Perlu Revisi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onApproveAndPublish(selected.id, draftNote)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors shadow-sm cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Setujui & Tayangkan</span>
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
                    onClick={() => onResubmitForReview(selected.id)}
                    className="w-full rounded-lg bg-[#C81E1E] py-2.5 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors cursor-pointer"
                  >
                    Kirim Naskah ke Antrean Review
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="py-12 text-center text-xs text-neutral-500">
            <AlertCircle className="mx-auto h-7 w-7 text-neutral-400 mb-2" />
            Pilih salah satu naskah untuk meninjau.
          </div>
        )}
      </div>
    </div>
  );
};
