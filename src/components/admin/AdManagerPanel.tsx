import React, { useState } from 'react';
import {
  Megaphone,
  Upload,
  Plus,
  Trash2,
  CheckCircle2,
  Code2,
  Sliders,
  AlertTriangle,
  X,
} from 'lucide-react';
import { AdSettings, SponsorBanner } from '../../types/news';

interface AdManagerPanelProps {
  adSettings: AdSettings;
  onSaveAdSettings: (next: AdSettings) => void;
  onAddSponsor: (
    banner: Omit<SponsorBanner, 'id'>,
    bannerFile?: File | null
  ) => Promise<void> | void;
  onToggleSponsor: (id: string, active: boolean) => void;
  onDeleteSponsor: (id: string) => void;
  onNotify: (msg: string) => void;
}

const MAX_BANNER_BYTES = 2 * 1024 * 1024; // 2 MB

export const AdManagerPanel: React.FC<AdManagerPanelProps> = ({
  adSettings,
  onSaveAdSettings,
  onAddSponsor,
  onToggleSponsor,
  onDeleteSponsor,
  onNotify,
}) => {
  const [bannerTitle, setBannerTitle] = useState(
    'Promo Akhir Tahun Bank Digital — Cashback QRIS 25%'
  );
  const [clientName, setClientName] = useState('Bank Nusantara Digital');
  const [targetUrl, setTargetUrl] = useState('https://hariandialog.co.id/sponsor-promo');
  const [position, setPosition] = useState<'header' | 'sidebar' | 'swipe'>('header');
  const [startDate, setStartDate] = useState('2026-12-11');
  const [endDate, setEndDate] = useState('2026-12-31');
  const [uploadedImage, setUploadedImage] = useState<string>('');
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const handleBannerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('File banner harus berupa gambar (JPG, PNG, atau WebP).');
      return;
    }

    if (file.size > MAX_BANNER_BYTES) {
      setUploadError(
        `Ukuran banner terlalu besar (${(file.size / (1024 * 1024)).toFixed(
          2
        )} MB). Batas maksimal file adalah 2 MB.`
      );
      return;
    }

    setBannerFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);
    if (!bannerTitle.trim() || !clientName.trim()) {
      setFormError('Nama klien dan pesan kampanye wajib diisi.');
      return;
    }
    const cleanUrl = targetUrl.trim() || 'https://hariandialog.co.id';
    if (!/^https?:\/\//i.test(cleanUrl)) {
      setFormError('URL tujuan harus menggunakan protokol http:// atau https:// yang valid.');
      return;
    }
    if (startDate > endDate) {
      setFormError('Tanggal berakhir tayang tidak boleh lebih awal dari tanggal mulai.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onAddSponsor(
        {
          title: bannerTitle.trim(),
          clientName: clientName.trim(),
          imageUrl: uploadedImage,
          targetUrl: cleanUrl,
          position,
          startDate,
          endDate,
          active: true,
        },
        bannerFile
      );
      setUploadedImage('');
      setBannerFile(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left: Google AdSense Controls */}
      <div className="xl:col-span-6 space-y-6">
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[#C81E1E]" />
              <h2 className="text-base font-bold text-neutral-900 dark:text-white">
                Pengaturan Google AdSense & Frekuensi Swipe
              </h2>
            </div>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              Tersimpan Persisten
            </span>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-4">
            <div>
              <p className="text-sm font-bold text-neutral-900 dark:text-white">
                Google AdSense Auto-Ads
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Otomatis menempatkan iklan responsif sesuai tata letak pembaca.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={adSettings.autoAdsEnabled}
              onClick={() =>
                onSaveAdSettings({
                  ...adSettings,
                  autoAdsEnabled: !adSettings.autoAdsEnabled,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                adSettings.autoAdsEnabled ? 'bg-[#C81E1E]' : 'bg-neutral-300 dark:bg-neutral-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                  adSettings.autoAdsEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          <div className="rounded-lg border border-orange-500/30 bg-orange-500/5 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-neutral-900 dark:text-white">
                Frekuensi Slide Iklan di Mode Swipe Berita
              </label>
              <span className="font-mono-tabular text-xs font-bold text-[#C81E1E] dark:text-orange-400">
                Tiap {adSettings.swipeAdFrequency} Slide Berita
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 pt-1">
              {[2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    onSaveAdSettings({ ...adSettings, swipeAdFrequency: num });
                    onNotify(`Frekuensi iklan Mode Swipe diatur menjadi setiap ${num} slide.`);
                  }}
                  className={`rounded-lg border py-2 font-mono-tabular text-xs font-bold transition-colors cursor-pointer ${
                    adSettings.swipeAdFrequency === num
                      ? 'border-[#C81E1E] bg-[#C81E1E] text-white'
                      : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  Tiap {num} Slide
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-neutral-800 dark:text-neutral-200">
                  <Code2 className="h-3.5 w-3.5 text-[#C81E1E]" />
                  <span>Slot Header Leaderboard (728×90)</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSaveAdSettings({
                      ...adSettings,
                      headerSlotActive: !adSettings.headerSlotActive,
                    })
                  }
                  className={`rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                    adSettings.headerSlotActive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
                  }`}
                >
                  {adSettings.headerSlotActive ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
              <textarea
                rows={2}
                value={adSettings.headerScript}
                onChange={(e) =>
                  onSaveAdSettings({ ...adSettings, headerScript: e.target.value })
                }
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 p-2.5 font-mono text-[11px] text-neutral-700 dark:text-neutral-300"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-neutral-800 dark:text-neutral-200">
                  <Code2 className="h-3.5 w-3.5 text-[#C81E1E]" />
                  <span>Slot Sidebar Square (300×250)</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSaveAdSettings({
                      ...adSettings,
                      sidebarSlotActive: !adSettings.sidebarSlotActive,
                    })
                  }
                  className={`rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                    adSettings.sidebarSlotActive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
                  }`}
                >
                  {adSettings.sidebarSlotActive ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
              <textarea
                rows={2}
                value={adSettings.sidebarScript}
                onChange={(e) =>
                  onSaveAdSettings({ ...adSettings, sidebarScript: e.target.value })
                }
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 p-2.5 font-mono text-[11px] text-neutral-700 dark:text-neutral-300"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-neutral-800 dark:text-neutral-200">
                  <Code2 className="h-3.5 w-3.5 text-[#C81E1E]" />
                  <span>Slot In-Article Fluid Ad (Halaman Baca)</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSaveAdSettings({
                      ...adSettings,
                      inArticleSlotActive: !adSettings.inArticleSlotActive,
                    })
                  }
                  className={`rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                    adSettings.inArticleSlotActive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
                  }`}
                >
                  {adSettings.inArticleSlotActive ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
              <textarea
                rows={2}
                value={adSettings.inArticleScript}
                onChange={(e) =>
                  onSaveAdSettings({ ...adSettings, inArticleScript: e.target.value })
                }
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 p-2.5 font-mono text-[11px] text-neutral-700 dark:text-neutral-300"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNotify('Konfigurasi Google AdSense tersimpan ke penyimpanan persisten.')}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#111827] dark:bg-neutral-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-[#C81E1E] transition-colors cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Simpan Konfigurasi AdSense</span>
          </button>
        </div>
      </div>

      {/* Right: Paid Sponsor Banner Form & List */}
      <div className="xl:col-span-6 space-y-6">
        <form
          onSubmit={handleAddSponsor}
          className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 space-y-4"
        >
          <div className="border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#F97316]" />
              <h2 className="text-base font-bold text-neutral-900 dark:text-white">
                Pasang Banner Sponsor Mandiri (Paid Ad)
              </h2>
            </div>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Unggah gambar banner (maks 2 MB), atur URL tujuan, dan jadwalkan posisi penayangan.
            </p>
          </div>

          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                Nama Klien / Sponsor *
              </label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                Posisi Penayangan
              </label>
              <select
                value={position}
                onChange={(e) =>
                  setPosition(e.target.value as 'header' | 'sidebar' | 'swipe')
                }
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs font-semibold text-neutral-900 dark:text-white"
              >
                <option value="header">Header Leaderboard (728×90)</option>
                <option value="sidebar">Sidebar Square (300×250)</option>
                <option value="swipe">Slide Native Mode Swipe</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
              Judul / Pesan Banner Kampanye *
            </label>
            <input
              type="text"
              value={bannerTitle}
              onChange={(e) => setBannerTitle(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
              URL Tujuan (Landing Page Klien)
            </label>
            <input
              type="url"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 font-mono text-xs text-neutral-900 dark:text-white"
            />
          </div>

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

          {uploadError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadedImage && (
            <div className="relative overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 p-2">
              <img
                src={uploadedImage}
                alt="Preview Banner Sponsor"
                className="h-24 w-full rounded object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setUploadedImage('');
                  setBannerFile(null);
                }}
                aria-label="Hapus Preview Banner"
                className="absolute top-3 right-3 rounded-full bg-black/70 p-1 text-white hover:bg-[#C81E1E] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer">
              <Upload className="h-3.5 w-3.5 text-[#C81E1E]" />
              <span>{uploadedImage ? 'Ganti Gambar Banner' : 'Upload Banner (Maks 2 MB)'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleBannerUpload}
                className="hidden"
              />
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C81E1E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#991B1B] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              <span>{isSubmitting ? 'Mengunggah...' : 'Terbitkan Banner Sponsor'}</span>
            </button>
          </div>
        </form>

        {/* Active Sponsor List */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
              Daftar Kampanye Sponsor Terpasang
            </h3>
            <span className="font-mono-tabular text-xs text-neutral-500">
              {adSettings.sponsorBanners.length} kampanye
            </span>
          </div>

          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {adSettings.sponsorBanners.map((b) => (
              <div key={b.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="font-bold uppercase text-[#C81E1E] dark:text-orange-400">
                      {b.position}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                      {b.clientName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-neutral-500">
                      {b.startDate} s.d. {b.endDate}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-neutral-900 dark:text-white truncate">
                    {b.title}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleSponsor(b.id, !b.active)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      b.active
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                        : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
                    }`}
                  >
                    {b.active ? 'Tayang' : 'Dijeda'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSponsor(b.id)}
                    aria-label="Hapus Sponsor"
                    className="rounded-md p-1.5 text-neutral-400 hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
