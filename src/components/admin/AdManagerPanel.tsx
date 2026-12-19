import React, { useEffect, useRef, useState } from 'react';
import {
  Megaphone,
  Upload,
  Plus,
  Trash2,
  Sliders,
  AlertTriangle,
  X,
  ArrowUp,
  ArrowDown,
  Link2,
  Youtube,
  Image as ImageIcon,
  Calendar,
} from 'lucide-react';
import { AdSettings, SponsorBanner } from '../../types/news';
import {
  getSponsorScheduleStatus,
  getWibTodayIso,
  parseYouTubeInfo,
  sanitizeSponsorHttpUrl,
  sanitizeSponsorImageUrl,
} from '../../utils/sponsorUtils';
import {
  buildImageCandidates,
  extractGoogleDriveFileId,
} from '../../utils/imageUtils';
import { isSupportedImageFile } from '../../lib/supabase';
import { SponsorBannerMedia } from '../SponsorBannerMedia';

const BannerListThumb: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const [attempt, setAttempt] = useState(0);
  const candidates = React.useMemo(() => buildImageCandidates(src), [src]);
  useEffect(() => {
    setAttempt(0);
  }, [src]);
  const activeSrc = candidates[attempt] || '';
  if (!activeSrc) {
    return (
      <div className="flex h-12 w-full items-center justify-center text-[10px] text-neutral-400">
        Media
      </div>
    );
  }
  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={(e) => {
        if (attempt >= candidates.length - 1) {
          e.currentTarget.onerror = null;
        }
        setAttempt((prev) => prev + 1);
      }}
      className="block w-full h-auto max-h-20 object-contain"
    />
  );
};

interface AdManagerPanelProps {
  adSettings: AdSettings;
  onSaveAdSettings: (next: AdSettings) => Promise<void>;
  onAddSponsor: (
    banner: Omit<SponsorBanner, 'id'>,
    bannerFile?: File | null
  ) => Promise<void>;
  onReorderSponsor: (id: string, direction: 'up' | 'down') => Promise<void>;
  onToggleSponsor: (id: string, active: boolean) => Promise<void>;
  onDeleteSponsor: (id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

const MAX_BANNER_BYTES = 12 * 1024 * 1024; // 12 MB (otomatis dikompres saat upload)

function addDaysIso(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + offsetDays));
  return dt.toISOString().slice(0, 10);
}

const POSITION_META: Record<
  SponsorBanner['position'],
  { label: string; desc: string }
> = {
  header: {
    label: 'Horizontal Banner (Header)',
    desc: 'Tampil di atas halaman di bawah header.',
  },
  sidebar: {
    label: 'Vertikal Banner (Sidebar)',
    desc: 'Tampil di kolom kanan beranda & artikel.',
  },
  swipe: {
    label: 'Banner Mode Swipe',
    desc: 'Tampil sebagai selingan kartu di Mode Swipe.',
  },
};

export const AdManagerPanel: React.FC<AdManagerPanelProps> = ({
  adSettings,
  onSaveAdSettings,
  onAddSponsor,
  onReorderSponsor,
  onToggleSponsor,
  onDeleteSponsor,
  onNotify,
}) => {
  const [draftSettings, setDraftSettings] = useState<AdSettings>(adSettings);

  // Sponsor Banner Form State
  const [position, setPosition] = useState<'header' | 'sidebar' | 'swipe'>('header');
  const [mediaSource, setMediaSource] = useState<'upload' | 'url' | 'youtube'>('upload');
  const [uploadedImage, setUploadedImage] = useState<string>('');
  const [externalImageUrl, setExternalImageUrl] = useState<string>('');
  const [youtubeUrl, setYoutubeUrl] = useState<string>('');
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [targetUrl, setTargetUrl] = useState('');
  const [internalLabel, setInternalLabel] = useState('');
  const [startDate, setStartDate] = useState(() => getWibTodayIso());
  const [endDate, setEndDate] = useState(() => addDaysIso(getWibTodayIso(), 30));

  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftSettings(adSettings);
  }, [adSettings]);

  const handleSaveAdSenseQuick = async (override: AdSettings, toastMessage: string) => {
    setIsSavingSettings(true);
    try {
      await onSaveAdSettings(override);
      onNotify(toastMessage);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan AdSense.'
      );
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleBannerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setFormError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isSupportedImageFile(file)) {
      setUploadError('File banner harus berupa gambar (JPG, PNG, WebP, atau GIF).');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_BANNER_BYTES) {
      setUploadError(
        `Ukuran banner terlalu besar (${(file.size / (1024 * 1024)).toFixed(
          2
        )} MB). Batas maksimal file adalah 12 MB.`
      );
      e.target.value = '';
      return;
    }

    setBannerFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedImage(reader.result);
      }
    };
    reader.onerror = () => {
      setUploadError('Gagal membaca file gambar banner.');
    };
    reader.readAsDataURL(file);
  };

  const parsedYouTube = parseYouTubeInfo(youtubeUrl);

  const previewBanner: SponsorBanner | null = (() => {
    if (mediaSource === 'upload' && uploadedImage) {
      return {
        id: 'preview',
        title: internalLabel,
        clientName: internalLabel,
        mediaType: 'image',
        imageUrl: uploadedImage,
        targetUrl,
        position,
        startDate,
        endDate,
        active: true,
      };
    }
    const normalizedExternalUrl = sanitizeSponsorImageUrl(externalImageUrl);
    if (mediaSource === 'url' && normalizedExternalUrl) {
      return {
        id: 'preview',
        title: internalLabel,
        clientName: internalLabel,
        mediaType: 'image',
        imageUrl: normalizedExternalUrl,
        targetUrl,
        position,
        startDate,
        endDate,
        active: true,
      };
    }
    if (mediaSource === 'youtube' && parsedYouTube) {
      return {
        id: 'preview',
        title: internalLabel,
        clientName: internalLabel,
        mediaType: 'youtube',
        imageUrl: parsedYouTube.thumbnailUrl,
        youtubeUrl: youtubeUrl.trim(),
        targetUrl,
        position,
        startDate,
        endDate,
        active: true,
      };
    }
    return null;
  })();

  const handleAddSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    if (mediaSource === 'upload' && !uploadedImage && !bannerFile) {
      setFormError('Silakan pilih file gambar banner terlebih dahulu.');
      return;
    }
    const cleanExternalImg =
      mediaSource === 'url' ? sanitizeSponsorImageUrl(externalImageUrl) : '';
    if (mediaSource === 'url' && !cleanExternalImg) {
      setFormError('Masukkan link gambar eksternal atau link Google Drive yang valid.');
      return;
    }
    if (mediaSource === 'youtube' && !parsedYouTube) {
      setFormError(
        'Link video YouTube tidak valid. Gunakan link youtube.com/watch?v=..., youtu.be/..., atau youtube.com/shorts/...'
      );
      return;
    }

    const cleanTargetUrl = targetUrl.trim();
    if (cleanTargetUrl && !sanitizeSponsorHttpUrl(cleanTargetUrl)) {
      setFormError('URL tujuan klik harus diawali http:// atau https://.');
      return;
    }

    if (startDate && endDate && startDate > endDate) {
      setFormError('Tanggal berakhir tayang tidak boleh lebih awal dari tanggal mulai.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onAddSponsor(
        {
          title: internalLabel.trim(),
          clientName: internalLabel.trim(),
          mediaType: mediaSource === 'youtube' ? 'youtube' : 'image',
          imageUrl:
            mediaSource === 'upload'
              ? uploadedImage
              : mediaSource === 'url'
              ? cleanExternalImg
              : parsedYouTube?.thumbnailUrl || '',
          youtubeUrl: mediaSource === 'youtube' ? youtubeUrl.trim() : '',
          targetUrl: cleanTargetUrl ? sanitizeSponsorHttpUrl(cleanTargetUrl) : '',
          position,
          startDate,
          endDate,
          active: true,
        },
        mediaSource === 'upload' ? bannerFile : null
      );

      setUploadedImage('');
      setExternalImageUrl('');
      setYoutubeUrl('');
      setBannerFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setTargetUrl('');
      setInternalLabel('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menambahkan banner sponsor.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMove = async (id: string, direction: 'up' | 'down') => {
    setBusyId(id);
    try {
      await onReorderSponsor(id, direction);
    } finally {
      setBusyId(null);
    }
  };

  const renderBannerSection = (pos: SponsorBanner['position']) => {
    const items = adSettings.sponsorBanners.filter((b) => b.position === pos);
    const meta = POSITION_META[pos];

    return (
      <div
        key={pos}
        className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
              {meta.label}
            </h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {meta.desc}
            </p>
          </div>
          <span className="rounded-md bg-neutral-100 dark:bg-neutral-800 px-2.5 py-1 font-mono-tabular text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            {items.length} banner
          </span>
        </div>

        {items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-4 text-center text-xs text-neutral-500">
            Belum ada banner terpasang pada posisi ini.
          </p>
        ) : (
          <div className="space-y-2.5">
            {items.map((b, idx) => {
              const status = getSponsorScheduleStatus(b);
              const isYoutube =
                b.mediaType === 'youtube' || Boolean(parseYouTubeInfo(b.youtubeUrl || b.imageUrl));
              const statusBadge = {
                active: {
                  label: 'Tayang',
                  cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
                },
                scheduled: {
                  label: 'Terjadwal',
                  cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                },
                expired: {
                  label: 'Berakhir',
                  cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-400',
                },
                paused: {
                  label: 'Dijeda',
                  cls: 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500',
                },
              }[status];

              return (
                <div
                  key={b.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/50 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Order badge + Up/Down controls */}
                    <div className="flex flex-col items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || busyId === b.id}
                        onClick={() => handleMove(b.id, 'up')}
                        aria-label="Naikkan urutan banner"
                        title="Naikkan posisi"
                        className="flex h-6 w-6 items-center justify-center rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:border-[#C81E1E] hover:text-[#C81E1E] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <span className="font-mono-tabular text-[11px] font-bold text-neutral-500">
                        #{idx + 1}
                      </span>
                      <button
                        type="button"
                        disabled={idx === items.length - 1 || busyId === b.id}
                        onClick={() => handleMove(b.id, 'down')}
                        aria-label="Turunkan urutan banner"
                        title="Turunkan posisi"
                        className="flex h-6 w-6 items-center justify-center rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:border-[#C81E1E] hover:text-[#C81E1E] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Proportional Media Thumbnail */}
                    <div className="relative w-24 sm:w-28 shrink-0 overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-950 flex items-center justify-center">
                      {b.imageUrl ? (
                        <BannerListThumb
                          src={b.imageUrl}
                          alt={b.clientName || 'Banner Sponsor'}
                        />
                      ) : (
                        <div className="flex h-12 w-full items-center justify-center text-[10px] text-neutral-400">
                          Media
                        </div>
                      )}
                      {isYoutube && (
                        <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-bold text-white shadow">
                          <Youtube className="h-2.5 w-2.5" />
                          YT
                        </span>
                      )}
                    </div>

                    {/* Info */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}
                        >
                          {statusBadge.label}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
                          {isYoutube ? (
                            <>
                              <Youtube className="h-3 w-3 text-red-500" />
                              Video Autoplay
                            </>
                          ) : (
                            <>
                              <ImageIcon className="h-3 w-3 text-[#C81E1E]" />
                              Gambar
                            </>
                          )}
                        </span>
                      </div>

                      {(b.clientName || b.title) && (
                        <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                          {b.clientName || b.title}
                        </p>
                      )}

                      <p className="flex items-center gap-1 font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
                        <Calendar className="h-3 w-3 shrink-0" />
                        <span>
                          {b.startDate || 'Sekarang'} s.d. {b.endDate || 'Tanpa batas'}
                        </span>
                      </p>

                      {b.targetUrl && (
                        <p className="truncate font-mono text-[10px] text-neutral-400">
                          → {b.targetUrl}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-2 shrink-0 pl-9 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => onToggleSponsor(b.id, !b.active)}
                      className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
                        b.active
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25'
                          : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-300'
                      }`}
                    >
                      {b.active ? 'Aktif' : 'Nonaktif'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSponsor(b.id)}
                      aria-label="Hapus Banner Sponsor"
                      className="rounded-md p-1.5 text-neutral-400 hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const hasSwipeBanners = adSettings.sponsorBanners.some((b) => b.position === 'swipe');

  return (
    <div className="space-y-6">
      {/* Compact AdSense Bar */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 dark:bg-neutral-800 text-[#C81E1E]">
            <Sliders className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-neutral-900 dark:text-white">
              AdSense & Frekuensi Mode Swipe
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Pengaturan ringkas iklan otomatis tanpa konfigurasi kode per slot.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Auto-Ads
            </span>
            <button
              type="button"
              role="switch"
              disabled={isSavingSettings}
              aria-checked={draftSettings.autoAdsEnabled}
              onClick={() => {
                const updated = {
                  ...draftSettings,
                  autoAdsEnabled: !draftSettings.autoAdsEnabled,
                };
                setDraftSettings(updated);
                handleSaveAdSenseQuick(
                  updated,
                  updated.autoAdsEnabled
                    ? 'AdSense Auto-Ads diaktifkan.'
                    : 'AdSense Auto-Ads dinonaktifkan.'
                );
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                draftSettings.autoAdsEnabled
                  ? 'bg-[#C81E1E]'
                  : 'bg-neutral-300 dark:bg-neutral-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                  draftSettings.autoAdsEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mr-1">
              Jeda Swipe:
            </span>
            {[2, 3, 4, 5].map((num) => (
              <button
                key={num}
                type="button"
                disabled={isSavingSettings}
                onClick={() => {
                  const updated = { ...draftSettings, swipeAdFrequency: num };
                  setDraftSettings(updated);
                  handleSaveAdSenseQuick(
                    updated,
                    `Frekuensi iklan Mode Swipe diatur tiap ${num} slide.`
                  );
                }}
                className={`rounded-lg border px-2.5 py-1 font-mono-tabular text-xs font-bold transition-colors cursor-pointer ${
                  draftSettings.swipeAdFrequency === num
                    ? 'border-[#C81E1E] bg-[#C81E1E] text-white'
                    : 'border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {num}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Sponsor Banner Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Add Sponsor Banner Form */}
        <form
          onSubmit={handleAddSponsor}
          className="xl:col-span-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 space-y-4"
        >
          <div className="border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#F97316]" />
              <h2 className="text-base font-bold text-neutral-900 dark:text-white">
                Tambah Banner Sponsor
              </h2>
            </div>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Tampil hanya gambar atau video YouTube autoplay sesuai rasio asli tanpa teks tambahan.
            </p>
          </div>

          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Position */}
          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
              Posisi Penayangan
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPosition('header')}
                className={`rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                  position === 'header'
                    ? 'border-[#C81E1E] bg-[#C81E1E]/5 text-[#C81E1E] dark:text-orange-400'
                    : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                <p className="text-xs font-bold">Horizontal Banner</p>
                <p className="text-[10px] opacity-80">Atas / Bagian Header</p>
              </button>
              <button
                type="button"
                onClick={() => setPosition('sidebar')}
                className={`rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                  position === 'sidebar'
                    ? 'border-[#C81E1E] bg-[#C81E1E]/5 text-[#C81E1E] dark:text-orange-400'
                    : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                <p className="text-xs font-bold">Vertikal Banner</p>
                <p className="text-[10px] opacity-80">Kolom Sidebar</p>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPosition('swipe')}
              className={`mt-2 w-full rounded-lg border px-3 py-1.5 text-left text-[11px] font-semibold transition-colors cursor-pointer ${
                position === 'swipe'
                  ? 'border-[#C81E1E] bg-[#C81E1E]/5 text-[#C81E1E] dark:text-orange-400'
                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400'
              }`}
            >
              Atau tampilkan di Mode Swipe Berita
            </button>
          </div>

          {/* Media Type Tabs */}
          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
              Sumber Media Banner *
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 p-1">
              <button
                type="button"
                onClick={() => {
                  setMediaSource('upload');
                  setFormError(null);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  mediaSource === 'upload'
                    ? 'bg-white dark:bg-[#1E293B] text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                <Upload className="h-3 w-3" />
                <span>Upload</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMediaSource('url');
                  setFormError(null);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  mediaSource === 'url'
                    ? 'bg-white dark:bg-[#1E293B] text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                <Link2 className="h-3 w-3" />
                <span>Link Gambar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMediaSource('youtube');
                  setFormError(null);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  mediaSource === 'youtube'
                    ? 'bg-white dark:bg-[#1E293B] text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                <Youtube className="h-3 w-3" />
                <span>YouTube</span>
              </button>
            </div>
          </div>

          {mediaSource === 'upload' && (
            <div className="space-y-2">
              {uploadError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}
              <label className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3.5 py-3 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer">
                <Upload className="h-4 w-4 text-[#C81E1E]" />
                <span>
                  {uploadedImage
                    ? `Ganti File Gambar (${bannerFile?.name || 'Terpilih'})`
                    : 'Pilih Gambar Banner (JPG, PNG, WebP, GIF)'}
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleBannerUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {mediaSource === 'url' && (
            <div className="space-y-1.5">
              <input
                type="url"
                value={externalImageUrl}
                onChange={(e) => setExternalImageUrl(e.target.value)}
                placeholder="Tempel link gambar atau link Google Drive (https://drive.google.com/file/d/...)"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 font-mono text-xs text-neutral-900 dark:text-white"
              />
              {extractGoogleDriveFileId(externalImageUrl) ? (
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  Link Google Drive terdeteksi — otomatis dikonversi menjadi gambar langsung. Pastikan akses file disetel ke &quot;Siapa saja yang memiliki link&quot;.
                </p>
              ) : (
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Mendukung URL gambar langsung maupun link berbagi Google Drive (pastikan akses file disetel ke &quot;Siapa saja yang memiliki link&quot;).
                </p>
              )}
            </div>
          )}

          {mediaSource === 'youtube' && (
            <div className="space-y-1">
              <input
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... atau /shorts/..."
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 font-mono text-xs text-neutral-900 dark:text-white"
              />
              <p className="text-[11px] text-neutral-500">
                Video akan otomatis diputar (autoplay, tanpa suara, berulang).
              </p>
            </div>
          )}

          {/* Natural Aspect Ratio Preview */}
          {previewBanner && (
            <div className="relative rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 p-2 space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-semibold text-neutral-500">
                  Preview (Rasio Asli)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedImage('');
                    setExternalImageUrl('');
                    setYoutubeUrl('');
                    setBannerFile(null);
                    if (fileInputRef.current) {
                      fileInputRef.current.value = '';
                    }
                  }}
                  aria-label="Hapus Preview Banner"
                  className="rounded-full bg-black/70 p-1 text-white hover:bg-[#C81E1E] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto rounded">
                <SponsorBannerMedia banner={previewBanner} />
              </div>
            </div>
          )}

          {/* Start & End Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                Tanggal Mulai Tayang
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 font-mono-tabular text-xs text-neutral-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                Tanggal Berakhir Tayang
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 font-mono-tabular text-xs text-neutral-900 dark:text-white"
              />
            </div>
          </div>

          {/* Optional Target URL & Internal Label */}
          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
              Link Tujuan Saat Diklik (Opsional)
            </label>
            <input
              type="url"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://situs-sponsor.co.id"
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 font-mono text-xs text-neutral-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
              Catatan / Nama Klien (Opsional, hanya di admin)
            </label>
            <input
              type="text"
              value={internalLabel}
              onChange={(e) => setInternalLabel(e.target.value)}
              placeholder="Tidak tampil di halaman publik..."
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#C81E1E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>{isSubmitting ? 'Menyimpan...' : 'Tambahkan Banner Sponsor'}</span>
          </button>
        </form>

        {/* Right: Ordered Banner Lists by Placement */}
        <div className="xl:col-span-7 space-y-5">
          {renderBannerSection('header')}
          {renderBannerSection('sidebar')}
          {hasSwipeBanners && renderBannerSection('swipe')}
        </div>
      </div>
    </div>
  );
};
