import React from 'react';
import { X, Share2, Zap, Check, MapPin, Mail, Phone, ShieldCheck, Users, Radio } from 'lucide-react';
import { Article } from '../types/news';
import { formatCardCredit, formatIndonesianDate } from '../data/editorialConfig';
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
            {article.subtitle && (
              <p className="mb-1.5 font-editorial text-sm sm:text-base font-semibold leading-snug text-[#C81E1E] dark:text-orange-400">
                {article.subtitle}
              </p>
            )}
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight text-neutral-900 dark:text-white [text-wrap:balance]">
              {article.title}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                {formatCardCredit(article.author)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{article.authorRole}</span>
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
        className={`w-full ${
          type === 'redaksi' ? 'max-w-3xl' : 'max-w-xl'
        } overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] text-neutral-900 dark:text-neutral-100 shadow-2xl`}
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
                Portal <strong>hariandialog.co.id</strong> menerima masukan pembaca, rilis resmi instansi, serta kerja sama penayangan iklan komersial.
              </p>
              <div className="space-y-3 rounded-lg border border-neutral-200 dark:border-neutral-800 p-4">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 text-[#C81E1E] shrink-0" />
                  <span>Redaksi Harian Dialog — Indonesia</span>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-[#C81E1E] shrink-0" />
                  <span>redaksi@hariandialog.co.id</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-[#C81E1E] shrink-0" />
                  <span>Hubungi melalui email resmi redaksi untuk informasi nomor desk liputan.</span>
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
                Setiap berita yang dipublikasikan melalui portal Harian Dialog dan format Swipe Berita wajib melalui proses verifikasi sumber, berimbang, dan tidak mengandung disinformasi.
              </p>
              <p>
                Pembaca berhak mengajukan hak jawab dan koreksi faktual terhadap pemberitaan melalui kanal resmi redaksi.
              </p>
            </>
          )}

          {type === 'redaksi' && (
            <div className="space-y-6">
              {/* 2 Sertifikat Bersebelahan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <figure className="overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-2">
                  <img
                    src="https://hariandialog.co.id/wp-content/uploads/2026/03/Sertifikat-hariandialog.co_.id_.jpg"
                    alt="Sertifikat hariandialog.co.id"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto rounded object-contain"
                  />
                </figure>
                <figure className="overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-2">
                  <img
                    src="https://hariandialog.co.id/wp-content/uploads/2026/03/Sertifikat-Surat-Kabar-Dialog.jpg"
                    alt="Sertifikat Surat Kabar Dialog"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto rounded object-contain"
                  />
                </figure>
              </div>

              {/* Legalitas Kemenkumham */}
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4 text-center space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  KEPUTUSAN MENTERI HUKUM DAN HAK ASASI MANUSIA REPUBLIK INDONESIA
                </p>
                <p className="font-mono-tabular text-xs font-bold text-neutral-900 dark:text-white">
                  NOMOR AH-0012827.AH.01.10.TAHUN 2021
                </p>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-300">
                  TENTANG PERSETUJUAN PENYESUAIAN ANGGARAN DASAR PERSEROAN TERBATAS
                </p>
                <p className="pt-1 font-editorial text-base font-bold text-neutral-900 dark:text-white">
                  PT ARAH MEDIALOG PEMBANGUNAN
                </p>
              </div>

              {/* Box Redaksi */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-2 font-bold text-[#C81E1E] dark:text-orange-400">
                  <Users className="h-4 w-4 shrink-0" />
                  <span>Box Redaksi hariandialogonline</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs leading-relaxed">
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Direktur Utama:</span>{' '}
                    <span>Zakaria Brahmana SH.,CiA.,CLI.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Penasihat Hukum:</span>{' '}
                    <span>Hartono Tanuwidjaja, SH, MSi, MH,CB L,</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Pemimpin Perusahaan:</span>{' '}
                    <span>Zakaria Brahmana. SH.,CiA.,CLI</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Management:</span>{' '}
                    <span>Muhammad Fatur Rochman.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Keuangan:</span>{' '}
                    <span>Firly Rayka Dewanti</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Iklan / Adm Iklan:</span>{' '}
                    <span>-</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Account Executive / Grafis/Masterface:</span>{' '}
                    <span>Denny SL.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Pemimpin Redaksi/Penanggung Jawab:</span>{' '}
                    <span>James Tobing</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="font-bold text-neutral-900 dark:text-white">Sidang Redaksi:</span>{' '}
                    <span>Hendry Edward Tampubolon, James Tobing, Mulyanto SH, Rizal Fachranie</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Redaktur Eksekutif:</span>{' '}
                    <span>Mulyanto SH.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Redaktur/Editing:</span>{' '}
                    <span>Henri Edward Tampubolon.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Sekretariat Redaksi:</span>{' '}
                    <span>Muhammad Faturohman</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Wartawan Jakarta:</span>{' '}
                    <span>Rizal Fachranie, Ramal Siburian, Henri Edward Tampubolon</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">IT:</span>{' '}
                    <span>Muhammad Fatur Rochman.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Produksi:</span>{' '}
                    <span>Widodo.</span>
                  </div>
                </div>
              </div>

              {/* Perwakilan & Biro Daerah */}
              <div className="space-y-3">
                <h3 className="border-b border-neutral-200 dark:border-neutral-800 pb-2 text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  DAERAH
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs leading-relaxed">
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Sumatera Utara:</span>{' '}
                    <span>Emmar Pasaribu (KA Perwakilan), Jhonny Adolf Pasaribu, Sahat Silalahi.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Deli Serdang:</span>{' '}
                    <span>Hanter Manalu</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Kab. Pakpak Bharat:</span>{' '}
                    <span>–</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Langkat:</span>{' '}
                    <span>Gopal Hutabarat</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Labuhan Batu:</span>{' '}
                    <span>Khairul Amri (Kabiro Kab Batubara).</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">TabagSel (Kabiro Padang Sidempuan):</span>{' '}
                    <span>Rivool Weyn A,Md.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Doloksangul:</span>{' '}
                    <span>-</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Jambi:</span>{' '}
                    <span>Riden Sirait. BE.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Sumatera Selatan/Ogan Komering:</span>{' '}
                    <span>Toyo Ciputra</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Musirawas:</span>{' '}
                    <span>–.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Wajo:</span>{' '}
                    <span>Eddy Wulyawan</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Padang:</span>{' '}
                    <span>Mulhidin (Ka Perwakilan)</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Bengkulu:</span>{' '}
                    <span>–</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Belitung:</span>{' '}
                    <span>Fibin Aquarius Jayasyah SE (Ka. Biro)</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Banten:</span>{' '}
                    <span>(Kabiro Banten).</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Tangerang:</span>{' '}
                    <span>Andy Wijaya.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Tangerang Selatan:</span>{' '}
                    <span>Agus.Pasaribu.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Kab Tigaraksa (Kab Bogor):</span>{' '}
                    <span>Lakmin Mulak Boang Manalu.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Biro Bekasi Kota:</span>{' '}
                    <span>Malih.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Indramayu:</span>{' '}
                    <span>Dadang</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Kab Bandung:</span>{' '}
                    <span>-</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Bandung Barat:</span>{' '}
                    <span>Nandang Sutasoma, Muhamad Septyan Permana</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Kab Cirebon:</span>{' '}
                    <span>Budhi S Pratomo</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Majalengka:</span>{' '}
                    <span>–</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Bogor Kota:</span>{' '}
                    <span>–</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Kab Bogor:</span>{' '}
                    <span>Lakmin Mulak Manalu.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Depok:</span>{' '}
                    <span>–</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Karawang:</span>{' '}
                    <span>Anton Suhendra</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Demak/Grobogan:</span>{' '}
                    <span>A. Subekani.</span>
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white">Bali:</span>{' '}
                    <span>Simon Sanur Rykkoh, Nani Laksmy.</span>
                  </div>
                </div>
              </div>

              {/* Alamat Redaksi, Rekening, Penerbit & Ketentuan */}
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4 space-y-2.5 text-xs leading-relaxed">
                <p className="font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  ALAMAT REDAKSI / TATA USAHA / IKLAN
                </p>
                <p className="text-neutral-800 dark:text-neutral-200">
                  Jl Binawarga No 4 Kalibata, Jakarta Selatan 12750 · Telp. (021) 79193461 · Faks (021) 7946448 · WA 0852-1954-4881 · Mandiri Norek 124-00-1310665-4
                </p>
                <p className="font-semibold text-neutral-900 dark:text-white">
                  Penerbit: PT Arah Medialog Pembangunan
                </p>
                <p className="text-neutral-600 dark:text-neutral-300">
                  Wartawan hariandialog.co.id dibekali Kartu Pers dan tercantum namanya di Boks Redaksi. Semua naskah yang dikirim ke Redaksi menjadi milik Dialog. Semua isi artikel/tulisan yang berasal dari luar sepenuhnya tanggung jawab penulis.
                </p>
              </div>
            </div>
          )}

          {type === 'live' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 font-semibold text-[#C81E1E]">
                <Radio className="h-4 w-4" />
                <span>
                  Berita Terkini — {formatIndonesianDate(new Date())}
                </span>
              </div>
              {articles.length === 0 ? (
                <p className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-6 text-center text-xs text-neutral-500">
                  Belum ada berita tayang saat ini.
                </p>
              ) : (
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
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
