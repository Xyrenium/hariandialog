import React from 'react';
import { X, Share2, Zap, Check, MapPin, Mail, Phone, ShieldCheck, Users, Radio } from 'lucide-react';
import { Article } from '../types/news';
import { NewsVisual } from './NewsVisual';

export type InfoModalType = 'kontak' | 'pedoman' | 'redaksi' | 'live' | null;

interface ArticleReaderModalProps {
  article: Article | null;
  onClose: () => void;
  onOpenSwipe: (articleId: string) => void;
  onShare: (title: string) => void;
}

export const ArticleReaderModal: React.FC<ArticleReaderModalProps> = ({
  article,
  onClose,
  onOpenSwipe,
  onShare,
}) => {
  if (!article) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] text-neutral-900 dark:text-neutral-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 px-5 py-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#C81E1E] dark:text-orange-400">
            <span>{article.category}</span>
            <span aria-hidden="true" className="text-neutral-400">·</span>
            <span className="text-neutral-500 dark:text-neutral-400 font-normal">{article.publishedAt}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onOpenSwipe(article.id)}
              className="flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#C81E1E] to-[#F97316] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Baca di Swipe Berita</span>
            </button>
            <button
              onClick={() => onShare(article.title)}
              aria-label="Bagikan Artikel"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <Share2 className="h-4 w-4" />
            </button>
            <button
              onClick={onClose}
              aria-label="Tutup Artikel"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto px-5 sm:px-8 py-6">
          <div className="mx-auto max-w-2xl">
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight text-neutral-900 dark:text-white [text-wrap:balance]">
              {article.title}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-semibold text-neutral-800 dark:text-neutral-200">{article.author}</span>
              <span aria-hidden="true">·</span>
              <span>{article.authorRole}</span>
              <span aria-hidden="true">·</span>
              <span>{article.readTime}</span>
            </div>

            <div className="mt-5">
              <NewsVisual article={article} aspectClass="aspect-[16/9]" className="rounded-lg" />
              <p className="mt-2 text-xs italic text-neutral-500 dark:text-neutral-400">
                {article.imageCaption}
              </p>
            </div>

            <div className="mt-6 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400 mb-2">
                Intisari Berita
              </p>
              <ul className="space-y-1.5 text-sm text-neutral-700 dark:text-neutral-300">
                {article.swipePoints.map((pt, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F97316]" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 space-y-4 text-[15px] leading-[1.75] text-neutral-800 dark:text-neutral-200">
              {article.content.map((paragraph, i) => (
                <p
                  key={i}
                  className={
                    i === 0
                      ? 'first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-editorial first-letter:text-5xl first-letter:font-bold first-letter:text-[#C81E1E]'
                      : ''
                  }
                >
                  {paragraph}
                </p>
              ))}
            </div>

            <div className="mt-8 border-t border-neutral-200 dark:border-neutral-800 pt-4 flex flex-wrap items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-semibold text-neutral-700 dark:text-neutral-300">Topik Terkait:</span>
              {article.tags.map((tag) => (
                <span key={tag} className="font-medium text-[#C81E1E] dark:text-orange-400">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface EditorialInfoModalProps {
  type: InfoModalType;
  onClose: () => void;
  articles: Article[];
  onSelectArticle: (article: Article) => void;
}

export const EditorialInfoModal: React.FC<EditorialInfoModalProps> = ({
  type,
  onClose,
  articles,
  onSelectArticle,
}) => {
  if (!type) return null;

  const titles: Record<Exclude<InfoModalType, null>, string> = {
    kontak: 'Kontak Kami — Harian Dialog',
    pedoman: 'Pedoman Pemberitaan Media Siber',
    redaksi: 'Susunan Redaksi Harian Dialog',
    live: 'Siaran Langsung & Laporan Terkini (LIVE)',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] text-neutral-900 dark:text-neutral-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 px-5 py-4">
          <h2 className="font-editorial text-lg font-bold">{titles[type]}</h2>
          <button
            onClick={onClose}
            aria-label="Tutup Modal"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300 space-y-4">
          {type === 'kontak' && (
            <>
              <p>
                PT Dialog Media Nusantara (<strong>hariandialog.co.id</strong>) menerima masukan pembaca, rilis resmi instansi, serta kerja sama penayangan iklan komersial dan advertorial.
              </p>
              <div className="space-y-3 rounded-lg border border-neutral-200 dark:border-neutral-800 p-4">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 text-[#C81E1E] shrink-0" />
                  <span>Gedung Graha Dialog Lt. 4, Jl. Kebon Sirih Raya No. 88, Menteng, Jakarta Pusat 10340</span>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-[#C81E1E] shrink-0" />
                  <span>redaksi@hariandialog.co.id · iklan@hariandialog.co.id</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-[#C81E1E] shrink-0" />
                  <span className="font-mono-tabular">(021) 398-44120</span>
                </div>
              </div>
            </>
          )}

          {type === 'pedoman' && (
            <>
              <div className="flex items-center gap-2 font-semibold text-[#C81E1E] dark:text-orange-400">
                <ShieldCheck className="h-4 w-4" />
                <span>Mengacu Standar Dewan Pers Indonesia</span>
              </div>
              <p>
                Setiap berita yang dipublikasikan melalui portal Harian Dialog dan format Swipe Berita wajib melalui proses verifikasi dua sumber, berimbang, dan tidak mengandung unsur ujaran kebencian maupun disinformasi.
              </p>
              <p>
                Pembaca berhak mengajukan hak jawab dan koreksi faktual terhadap pemberitaan melalui kanal resmi redaksi maksimal 2x24 jam setelah publikasi.
              </p>
            </>
          )}

          {type === 'redaksi' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 font-semibold text-[#C81E1E] dark:text-orange-400">
                <Users className="h-4 w-4" />
                <span>Struktur Dewan Redaksi 2026</span>
              </div>
              <dl className="divide-y divide-neutral-200 dark:divide-neutral-800 border-y border-neutral-200 dark:border-neutral-800">
                <div className="flex justify-between py-2.5">
                  <dt className="text-neutral-500">Pemimpin Redaksi</dt>
                  <dd className="font-semibold">Arif Rahman Hakim</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-neutral-500">Redaktur Pelaksana</dt>
                  <dd className="font-semibold">Nadia Kusuma</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-neutral-500">Koordinator Daerah & Ibukota</dt>
                  <dd className="font-semibold">Raka Pradipta</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-neutral-500">Editor Ekonomi & Bisnis</dt>
                  <dd className="font-semibold">Bima Santoso</dd>
                </div>
              </dl>
            </div>
          )}

          {type === 'live' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 font-semibold text-[#C81E1E]">
                <Radio className="h-4 w-4" />
                <span>Liputan Langsung Redaksi — Jumat, 11 Des 2026</span>
              </div>
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                {articles.slice(0, 4).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      onClose();
                      onSelectArticle(item);
                    }}
                    className="w-full text-left p-3.5 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
                  >
                    <p className="font-mono-tabular text-[11px] font-semibold text-[#C81E1E] dark:text-orange-400">
                      {item.publishedAt} · {item.category}
                    </p>
                    <p className="mt-1 font-semibold text-neutral-900 dark:text-white leading-snug">
                      {item.title}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
