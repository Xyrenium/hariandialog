import React from 'react';
import { X, Share2, Zap, Check, MapPin, Mail, Phone, ShieldCheck, Users, Radio } from 'lucide-react';
import { Article } from '../types/news';
import { formatCardCredit, formatIndonesianDate } from '../data/editorialConfig';
import { BrandLogo } from './BrandLogo';
import { NewsVisual } from './NewsVisual';

export type InfoModalType = 'kontak' | 'pedoman' | 'redaksi' | 'live' | null;

interface ArticleReaderModalProps {
  article: Article | null;
  onClose: () => void;
  onOpenSwipe: (articleId: string) => void;
  onShare: (title: string, slug?: string) => void;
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
              onClick={() => onShare(article.title, article.slug)}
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
          type === 'redaksi' || type === 'pedoman' ? 'max-w-3xl' : 'max-w-xl'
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
            <div className="space-y-5">
              <div className="flex flex-col items-center text-center space-y-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 px-5 py-6">
                <BrandLogo size="lg" />
                <p className="font-editorial text-base font-semibold italic text-neutral-800 dark:text-neutral-200">
                  “Menyuarakan Hati Nurani Rakyat Berdasarkan Pancasila”
                </p>
              </div>

              <div className="space-y-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5 text-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  ALAMAT REDAKSI / TATA USAHA / IKLAN :
                </p>
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 text-[#C81E1E] shrink-0" />
                  <span className="font-medium text-neutral-800 dark:text-neutral-200">
                    Jl Binawarga No 4 Kalibata, Jakarta Selatan 12750
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="mt-0.5 h-4 w-4 text-[#C81E1E] shrink-0" />
                  <span>
                    Telp. (021) 79193461, Fax. (021) 7946448, HP. 0852-1954-4881
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-4 w-4 text-[#C81E1E] shrink-0" />
                  <span>
                    Email :{' '}
                    <a
                      href="mailto:redaksi@hariandialog.co.id"
                      className="font-semibold text-[#C81E1E] dark:text-orange-400 hover:underline"
                    >
                      redaksi@hariandialog.co.id
                    </a>{' '}
                    dan{' '}
                    <a
                      href="mailto:hariandialog@gmail.com"
                      className="font-semibold text-[#C81E1E] dark:text-orange-400 hover:underline"
                    >
                      hariandialog@gmail.com
                    </a>
                  </span>
                </div>
              </div>
            </div>
          )}

          {type === 'pedoman' && (
            <div className="space-y-5 text-[13px] leading-relaxed text-neutral-700 dark:text-neutral-300">
              <div className="flex items-center gap-2 font-semibold text-[#C81E1E] dark:text-orange-400">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Mengacu Standar Dewan Pers Indonesia</span>
              </div>

              <div className="space-y-3">
                <p>
                  KEMERDEKAAN berpendapat, kemerdekaan berekspresi, dan kemerdekaan pers adalah hak asasi manusia yang dilindungi Pancasila, Undang-Undang Dasar 1945, dan Deklarasi Universal Hak Asasi Manusia PBB. Keberadaan media siber di Indonesia juga merupakan bagian dari kemerdekaan berpendapat, kemerdekaan berekspresi, dan kemerdekaan pers.
                </p>
                <p>
                  Media siber memiliki karakter khusus sehingga memerlukan pedoman agar pengelolaannya dapat dilaksanakan secara profesional, memenuhi fungsi, hak, dan kewajibannya sesuai Undang-Undang Nomor 40 Tahun 1999 tentang Pers dan Kode Etik Jurnalistik. Untuk itu Dewan Pers bersama organisasi pers, pengelola media siber, dan masyarakat menyusun Pedoman Pemberitaan Media Siber sebagai berikut:
                </p>
              </div>

              <section className="space-y-2">
                <h3 className="border-b border-neutral-200 dark:border-neutral-800 pb-1.5 text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  1. Ruang Lingkup
                </h3>
                <ol className="list-[lower-alpha] pl-5 space-y-1.5">
                  <li>
                    Media siber adalah segala bentuk media yang menggunakan wahana internet dan melaksanakan kegiatan jurnalistik, serta memenuhi persyaratan Undang-Undang Pers dan Standar Perusahaan Pers yang ditetapkan Dewan Pers.
                  </li>
                  <li>
                    Isi buatan pengguna (user generated content) adalah segala isi yang dibuat dan atau dipublikasikan oleh pengguna media siber, antara lain, artikel, gambar, komentar, suara, video dan berbagai bentuk unggahan yang melekat pada media siber, seperti blog, forum, komentar pembaca atau pemirsa, dan bentuk lain.
                  </li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="border-b border-neutral-200 dark:border-neutral-800 pb-1.5 text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  2. Verifikasi dan Keberimbangan Berita
                </h3>
                <ol className="list-[lower-alpha] pl-5 space-y-1.5">
                  <li>Pada prinsipnya setiap berita harus melalui verifikasi.</li>
                  <li>
                    Berita yang dapat merugikan pihak lain memerlukan verifikasi pada berita yang sama untuk memenuhi prinsip akurasi dan keberimbangan.
                  </li>
                  <li>
                    Ketentuan dalam butir (a) di atas dikecualikan, dengan syarat:
                    <ol className="list-decimal pl-5 mt-1.5 space-y-1">
                      <li>Berita benar-benar mengandung kepentingan publik yang bersifat mendesak;</li>
                      <li>
                        Sumber berita yang pertama adalah sumber yang jelas disebutkan identitasnya, kredibel, dan kompeten;
                      </li>
                      <li>
                        Subyek berita yang harus dikonfirmasi tidak diketahui keberadaannya dan atau tidak dapat diwawancarai;
                      </li>
                      <li>
                        Media memberikan penjelasan kepada pembaca bahwa berita tersebut masih memerlukan verifikasi lebih lanjut yang diupayakan dalam waktu secepatnya. Penjelasan dimuat pada bagian akhir dari berita yang sama, di dalam kurung dan menggunakan huruf miring.
                      </li>
                    </ol>
                  </li>
                  <li>
                    Setelah memuat berita sesuai dengan butir (c), media wajib meneruskan upaya verifikasi, dan setelah verifikasi didapatkan, hasil verifikasi dicantumkan pada berita pemutakhiran (update) dengan tautan pada berita yang belum terverifikasi.
                  </li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="border-b border-neutral-200 dark:border-neutral-800 pb-1.5 text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  3. Isi Buatan Pengguna (User Generated Content)
                </h3>
                <ol className="list-[lower-alpha] pl-5 space-y-1.5">
                  <li>
                    Media siber wajib mencantumkan syarat dan ketentuan mengenai Isi Buatan Pengguna yang tidak bertentangan dengan Undang-Undang No. 40 Tahun 1999 tentang Pers dan Kode Etik Jurnalistik, yang ditempatkan secara terang dan jelas.
                  </li>
                  <li>
                    Media siber mewajibkan setiap pengguna untuk melakukan registrasi keanggotaan dan melakukan proses log-in terlebih dahulu untuk dapat mempublikasikan semua bentuk Isi Buatan Pengguna. Ketentuan mengenai log-in akan diatur lebih lanjut.
                  </li>
                  <li>
                    Dalam registrasi tersebut, media siber mewajibkan pengguna memberi persetujuan tertulis bahwa Isi Buatan Pengguna yang dipublikasikan:
                    <ol className="list-decimal pl-5 mt-1.5 space-y-1">
                      <li>Tidak memuat isi bohong, fitnah, sadis dan cabul;</li>
                      <li>
                        Tidak memuat isi yang mengandung prasangka dan kebencian terkait dengan suku, agama, ras, dan antargolongan (SARA), serta menganjurkan tindakan kekerasan;
                      </li>
                      <li>
                        Tidak memuat isi diskriminatif atas dasar perbedaan jenis kelamin dan bahasa, serta tidak merendahkan martabat orang lemah, miskin, sakit, cacat jiwa, atau cacat jasmani.
                      </li>
                    </ol>
                  </li>
                  <li>
                    Media siber memiliki kewenangan mutlak untuk mengedit atau menghapus Isi Buatan Pengguna yang bertentangan dengan butir (c).
                  </li>
                  <li>
                    Media siber wajib menyediakan mekanisme pengaduan Isi Buatan Pengguna yang dinilai melanggar ketentuan pada butir (c). Mekanisme tersebut harus disediakan di tempat yang dengan mudah dapat diakses pengguna.
                  </li>
                  <li>
                    Media siber wajib menyunting, menghapus, dan melakukan tindakan koreksi setiap Isi Buatan Pengguna yang dilaporkan dan melanggar ketentuan butir (c), sesegera mungkin secara proporsional selambat-lambatnya 2 x 24 jam setelah pengaduan diterima.
                  </li>
                  <li>
                    Media siber yang telah memenuhi ketentuan pada butir (a), (b), (c), dan (f) tidak dibebani tanggung jawab atas masalah yang ditimbulkan akibat pemuatan isi yang melanggar ketentuan pada butir (c).
                  </li>
                  <li>
                    Media siber bertanggung jawab atas Isi Buatan Pengguna yang dilaporkan bila tidak mengambil tindakan koreksi setelah batas waktu sebagaimana tersebut pada butir (f).
                  </li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="border-b border-neutral-200 dark:border-neutral-800 pb-1.5 text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  4. Ralat, Koreksi, dan Hak Jawab
                </h3>
                <ol className="list-[lower-alpha] pl-5 space-y-1.5">
                  <li>
                    Ralat, koreksi, dan hak jawab mengacu pada Undang-Undang Pers, Kode Etik Jurnalistik, dan Pedoman Hak Jawab yang ditetapkan Dewan Pers.
                  </li>
                  <li>
                    Ralat, koreksi dan atau hak jawab wajib ditautkan pada berita yang diralat, dikoreksi atau yang diberi hak jawab.
                  </li>
                  <li>
                    Di setiap berita ralat, koreksi, dan hak jawab wajib dicantumkan waktu pemuatan ralat, koreksi, dan atau hak jawab tersebut.
                  </li>
                  <li>
                    Bila suatu berita media siber tertentu disebarluaskan media siber lain, maka:
                    <ol className="list-decimal pl-5 mt-1.5 space-y-1">
                      <li>
                        Tanggung jawab media siber pembuat berita terbatas pada berita yang dipublikasikan di media siber tersebut atau media siber yang berada di bawah otoritas teknisnya;
                      </li>
                      <li>
                        Koreksi berita yang dilakukan oleh sebuah media siber, juga harus dilakukan oleh media siber lain yang mengutip berita dari media siber yang dikoreksi itu;
                      </li>
                      <li>
                        Media yang menyebarluaskan berita dari sebuah media siber dan tidak melakukan koreksi atas berita sesuai yang dilakukan oleh media siber pemilik dan atau pembuat berita tersebut, bertanggung jawab penuh atas semua akibat hukum dari berita yang tidak dikoreksinya itu.
                      </li>
                    </ol>
                  </li>
                  <li>
                    Sesuai dengan Undang-Undang Pers, media siber yang tidak melayani hak jawab dapat dijatuhi sanksi hukum pidana denda paling banyak Rp 500.000.000 (lima ratus juta rupiah).
                  </li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="border-b border-neutral-200 dark:border-neutral-800 pb-1.5 text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  5. Pencabutan Berita
                </h3>
                <ol className="list-[lower-alpha] pl-5 space-y-1.5">
                  <li>
                    Berita yang sudah dipublikasikan tidak dapat dicabut karena alasan penyensoran dari pihak luar redaksi, kecuali terkait masalah SARA, kesusilaan, masa depan anak, pengalaman traumatik korban atau berdasarkan pertimbangan khusus lain yang ditetapkan Dewan Pers.
                  </li>
                  <li>
                    Media siber lain wajib mengikuti pencabutan kutipan berita dari media asal yang telah dicabut.
                  </li>
                  <li>
                    Pencabutan berita wajib disertai dengan alasan pencabutan dan diumumkan kepada publik.
                  </li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="border-b border-neutral-200 dark:border-neutral-800 pb-1.5 text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  6. Iklan
                </h3>
                <ol className="list-[lower-alpha] pl-5 space-y-1.5">
                  <li>Media siber wajib membedakan dengan tegas antara produk berita dan iklan.</li>
                  <li>
                    Setiap berita/artikel/isi yang merupakan iklan dan atau isi berbayar wajib mencantumkan keterangan ‘advertorial’, ‘iklan’, ‘ads’, ‘sponsored’, atau kata lain yang menjelaskan bahwa berita/artikel/isi tersebut adalah iklan.
                  </li>
                </ol>
              </section>

              <section className="space-y-1.5">
                <h3 className="border-b border-neutral-200 dark:border-neutral-800 pb-1.5 text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  7. Hak Cipta
                </h3>
                <p>
                  Media siber wajib menghormati hak cipta sebagaimana diatur dalam peraturan perundang-undangan yang berlaku.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="border-b border-neutral-200 dark:border-neutral-800 pb-1.5 text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  8. Pencantuman Pedoman
                </h3>
                <p>
                  Media siber wajib mencantumkan Pedoman Pemberitaan Media Siber ini di medianya secara terang dan jelas.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="border-b border-neutral-200 dark:border-neutral-800 pb-1.5 text-xs font-bold uppercase tracking-wider text-[#C81E1E] dark:text-orange-400">
                  9. Sengketa
                </h3>
                <p>
                  Penilaian akhir atas sengketa mengenai pelaksanaan Pedoman Pemberitaan Media Siber ini diselesaikan oleh Dewan Pers.
                </p>
              </section>

              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4 text-xs space-y-1">
                <p className="font-semibold text-neutral-900 dark:text-white">
                  Jakarta, 3 Februari 2012
                </p>
                <p className="italic text-neutral-600 dark:text-neutral-300">
                  (Pedoman ini ditandatangani oleh Dewan Pers dan komunitas pers di Jakarta, 3 Februari 2012).
                </p>
                <p className="pt-1 font-semibold text-[#C81E1E] dark:text-orange-400">
                  Sumber: Dewan Pers
                </p>
              </div>
            </div>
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
