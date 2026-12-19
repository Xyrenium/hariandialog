import React, { useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Save,
  Zap,
  FileText,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { Article } from '../../types/news';
import { cmsService } from '../../services/cmsService';
import { buildSmartSummary } from '../../utils/swipeSummary';

interface SwipeManagerPanelProps {
  articles: Article[];
  onReorder: (id: string, direction: 'up' | 'down') => Promise<void>;
  onUpdateSwipe: (
    id: string,
    patch: { swipeSummary?: string; swipeActive?: boolean }
  ) => Promise<void>;
}

export const SwipeManagerPanel: React.FC<SwipeManagerPanelProps> = ({
  articles,
  onReorder,
  onUpdateSwipe,
}) => {
  const publishedSorted = [...articles]
    .filter((a) => a.status === 'published')
    .sort((a, b) => (a.swipeOrder || 999) - (b.swipeOrder || 999));

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftSummary, setDraftSummary] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [summarizingId, setSummarizingId] = useState<string | null>(null);

  const startEdit = (art: Article) => {
    setEditingId(art.id);
    setDraftSummary(art.swipeSummary);
    setEditError(null);
  };

  const handleAutoSummarize = async (art: Article) => {
    setSummarizingId(art.id);
    setEditError(null);
    try {
      let source = art;
      if (!Array.isArray(art.content) || art.content.length === 0) {
        const fresh = await cmsService.fetchArticleBySlug(art.slug);
        if (fresh) source = fresh;
      }
      const smart = buildSmartSummary(
        {
          title: source.title,
          subtitle: source.subtitle,
          content: source.content,
          fallbackText: source.excerpt || source.swipeSummary,
        },
        280
      );
      if (!smart) {
        setEditError('Belum ditemukan kalimat utuh untuk dirangkum otomatis.');
        return;
      }
      setDraftSummary(smart);
    } catch {
      setEditError('Gagal mengambil naskah lengkap artikel untuk dirangkum.');
    } finally {
      setSummarizingId(null);
    }
  };

  const saveEdit = async (id: string) => {
    if (!draftSummary.trim()) {
      setEditError('Ringkasan Swipe tidak boleh kosong.');
      return;
    }
    if (draftSummary.length > 280) {
      setEditError('Ringkasan Swipe maksimal 280 karakter.');
      return;
    }
    setBusyId(id);
    setEditError(null);
    try {
      await onUpdateSwipe(id, { swipeSummary: draftSummary.trim() });
      setEditingId(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Gagal menyimpan ringkasan Swipe.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = async (art: Article) => {
    setBusyId(art.id);
    try {
      await onUpdateSwipe(art.id, { swipeActive: !art.swipeActive });
    } finally {
      setBusyId(null);
    }
  };

  const handleReorder = async (id: string, dir: 'up' | 'down') => {
    setBusyId(id);
    try {
      await onReorder(id, dir);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] overflow-hidden">
      <div className="border-b border-neutral-200 dark:border-neutral-800 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#F97316]" />
            <h2 className="text-base font-bold text-neutral-900 dark:text-white">
              Manajemen Urutan & Ringkasan Swipe Berita
            </h2>
          </div>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Atur urutan tampil slide berita yang sudah Tayang (Published) di Mode Swipe Berita.
          </p>
        </div>
        <span className="font-mono-tabular text-xs font-semibold text-neutral-500">
          {publishedSorted.filter((a) => a.swipeActive).length} aktif dari {publishedSorted.length} tayang
        </span>
      </div>

      {publishedSorted.length === 0 ? (
        <div className="p-12 text-center">
          <FileText className="mx-auto h-8 w-8 text-neutral-300 dark:text-neutral-700" />
          <p className="mt-2 text-sm font-semibold text-neutral-800 dark:text-neutral-200">
            Belum ada artikel yang berstatus Tayang (Published)
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Publikasikan artikel terlebih dahulu melalui Editor Artikel atau Panel Approval.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {publishedSorted.map((art, idx) => {
            const isEditing = editingId === art.id;
            const isBusy = busyId === art.id;
            return (
              <div
                key={art.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <span className="font-mono-tabular text-sm font-bold text-neutral-400 pt-0.5 shrink-0">
                    #{String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-bold text-[#C81E1E] dark:text-orange-400">
                        {art.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={art.swipeActive ? 'text-emerald-600 font-semibold' : 'text-neutral-400'}>
                        {art.swipeActive ? 'Tampil di Swipe' : 'Disembunyikan'}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-neutral-900 dark:text-white leading-snug">
                      {art.title}
                    </h3>

                    {isEditing ? (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={2}
                          maxLength={280}
                          value={draftSummary}
                          onChange={(e) => {
                            setDraftSummary(e.target.value);
                            setEditError(null);
                          }}
                          className="w-full rounded-lg border border-[#F97316] bg-neutral-50 dark:bg-neutral-900 p-2.5 text-xs text-neutral-900 dark:text-white focus:outline-none"
                        />
                        {editError && (
                          <p className="text-xs font-semibold text-rose-600">{editError}</p>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono-tabular text-[11px] text-neutral-500">
                            {draftSummary.length} / 280 karakter
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy || summarizingId === art.id}
                              onClick={() => handleAutoSummarize(art)}
                              className="inline-flex items-center gap-1 rounded-md bg-orange-500/10 px-2.5 py-1 text-[11px] font-bold text-[#F97316] hover:bg-orange-500/20 cursor-pointer disabled:opacity-60"
                            >
                              {summarizingId === art.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Sparkles className="h-3 w-3" />
                              )}
                              <span>Rangkum Pintar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-md px-2.5 py-1 text-xs text-neutral-500 hover:text-neutral-800 cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => saveEdit(art.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#C81E1E] px-3 py-1 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                            >
                              <Save className="h-3 w-3" />
                              <span>{isBusy ? 'Menyimpan...' : 'Simpan Ringkasan'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                        {art.swipeSummary}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => startEdit(art)}
                      className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      Edit Ringkasan
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggle(art)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                      art.swipeActive
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : 'border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 text-neutral-500'
                    }`}
                  >
                    {art.swipeActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    <span>{art.swipeActive ? 'Aktif' : 'Nonaktif'}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0 || isBusy}
                      onClick={() => handleReorder(art.id, 'up')}
                      aria-label="Naikkan Urutan"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === publishedSorted.length - 1 || isBusy}
                      onClick={() => handleReorder(art.id, 'down')}
                      aria-label="Turunkan Urutan"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
