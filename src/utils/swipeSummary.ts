import { Article } from '../types/news';
import { cleanMigratedPlainText, decodeHtmlEntities } from './htmlClean';

export { decodeHtmlEntities };

/**
 * Daftar kota/wilayah umum yang sering muncul di awalan dateline berita Indonesia.
 */
const INDONESIAN_CITIES_PATTERN =
  '(?:jakarta(?:\\s+(?:selatan|utara|barat|timur|pusat))?|bogor|depok|tangerang(?:\\s+selatan)?|bekasi|bandung|surabaya|medan|semarang|makassar|yogyakarta|jogja|solo|surakarta|denpasar|bali|palembang|balikpapan|samarinda|batam|pekanbaru|banjarmasin|pontianak|manado|padang|bandar\\s+lampung|lampung|serang|cilegon|cirebon|karawang|purwakarta|subang|sukabumi|garut|tasikmalaya|malang|sidoarjo|gresik|kediri|jember|banyuwangi|banda\\s+aceh|aceh|papua|jayapura|ambon|kupang|mataram|lombok|nusantara|ikn|palangkaraya|palu|kendari|gorontalo|ternate|sorong|manokwari|jambi|bengkulu|pangkalpinang|tanjungpinang|indonesia)';

/**
 * Kata-kata yang menandakan frasa tersebut adalah awal kalimat jurnalistik sungguhan
 * (bukan dateline), supaya tidak salah terpotong.
 */
const SENTENCE_STARTER_GUARD =
  /\b(?:menurut|kata|dari|oleh|di|pada|untuk|bahwa|tentang|dalam|pihak|tim|pengurus|pemimpin|wartawan|kepala|ketua|wakil|menteri|presiden|gubernur|bupati|wali|polisi|warga|masyarakat|pemerintah|dinas|kementerian|badan|komisi|mengatakan|menjelaskan|mengungkapkan|menegaskan|menyampaikan|menyebutkan|melaporkan|memastikan|menilai|menduga)\b/i;

/**
 * Daftar nama media/portal yang sering menempel pada dateline berita.
 */
const OUTLET_DATELINE_REGEX = new RegExp(
  `^\\s*(?:\\(\\s*)?([^.!?\\n]{0,58}?)?(?:www\\.)?(?:harian\\s*dialog(?:\\.(?:co\\.id|com|id))?|hariandialog(?:\\.(?:co\\.id|com|id))?|redaksi\\s+harian\\s+dialog)\\s*(?:\\)\\s*)?(?:[-–—:|,.]+\\s*|\\s+)`,
  'i'
);

const GENERAL_DOMAIN_DATELINE_REGEX = new RegExp(
  `^\\s*(?:\\(\\s*)?([A-Za-zÀ-ÿ0-9\\s.,/|\\-–—()]{0,48}?)?(?:www\\.)?[a-z0-9-]+\\.(?:co\\.id|com|id|net|org)\\s*(?:\\)\\s*)?(?:[-–—:|,]+\\s*|\\s+)`,
  'i'
);

const CITY_WITH_DATE_OR_OUTLET_REGEX = new RegExp(
  `^\\s*${INDONESIAN_CITIES_PATTERN}\\s*(?:,\\s*(?:\\(\\s*\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?\\s*\\)|\\d{1,2}\\s+[A-Za-z]+(?:\\s+\\d{2,4})?))?\\s*(?:,\\s*)?(?:(?:ANTARA|REDAKSI|KOMPAS\\.COM|DETIK\\.COM|LIPUTAN6\\.COM|TRIBUNNEWS\\.COM)\\s*)?(?:[-–—:|]+\\s*)`,
  'i'
);

const ALL_CAPS_CITY_DATELINE_REGEX =
  /^\s*[A-Z]{2,}(?:\s+[A-Z]{2,}){0,2}(?:\s*,\s*[A-Z]{2,}(?:\s+[A-Z]{2,})?)?\s*(?:[-–—:|]+\s+)/;

const DATE_PREFIX_REGEX =
  /^\s*(?:(?:senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu)\s*,\s*)?(?:\(\s*)?\d{1,2}(?:\s+[A-Za-z]+(?:\s+\d{2,4})?|[/-]\d{1,2}(?:[/-]\d{2,4})?)\s*(?:\)\s*)?(?:[-–—:|]+\s+)/i;

const EDITORIAL_PREFIX_REGEX =
  /^\s*(?:REDAKSI|ANTARA|BREAKING(?:\s+NEWS)?|LIPUTAN\s+KHUSUS|LAPORAN\s+REDAKSI|JURNALIS|WARTAWAN|REPORTER|PENULIS|PEWARTA|EDITOR)\s*(?:[-–—:|]+\s*)/;

const LEADING_RELATED_LINK_REGEX =
  /^\s*(?:baca\s+juga|lihat\s+juga|simak\s+juga|artikel\s+terkait|berita\s+terkait|ikuti\s+juga)\s*:\s*[^.!?\n]+[.!?]?/i;

const TRAILING_NEWSROOM_CREDIT_REGEX =
  /\s*(?:\(\s*(?:red|hd|ant|adm|rep|edt|\*)\s*(?:\/\s*[a-z0-9*]+)?\s*\)|(?:editor|pewarta|penulis|reporter|sumber|foto|ilustrasi|koresponden)\s*:\s*[^.\n]+)\s*([.!?])?\s*$/i;

function canStripPrefix(prefixBeforeMatch: string | undefined): boolean {
  const cleanPrefix = (prefixBeforeMatch || '').trim();
  if (!cleanPrefix) return true;
  // Jangan hapus jika awalan sebelum nama media tampak seperti kalimat jurnalistik normal
  if (SENTENCE_STARTER_GUARD.test(cleanPrefix)) return false;
  // Hanya izinkan jika awalan pendek seperti nama kota, tanggal, tanda baca dateline
  return cleanPrefix.split(/\s+/).length <= 5;
}

/**
 * Menghapus awalan dateline berita (seperti "Jakarta-hariandialog.co.id -",
 * "Jakarta, hariandialog.co.id —", "BANDUNG -", "Baca juga: ...") serta
 * kredit redaksi di akhir paragraf tanpa merusak kalimat berita asli.
 */
export function stripNewsDatelineAndNoise(raw: string): string {
  let text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return '';

  // Jalankan maksimal 4 iterasi untuk menangani prefix bertumpuk
  for (let pass = 0; pass < 4; pass += 1) {
    const before = text;

    text = text.replace(LEADING_RELATED_LINK_REGEX, '').trim();

    const outletMatch = OUTLET_DATELINE_REGEX.exec(text);
    if (outletMatch && canStripPrefix(outletMatch[1])) {
      text = text.slice(outletMatch[0].length).trim();
    } else {
      const domainMatch = GENERAL_DOMAIN_DATELINE_REGEX.exec(text);
      if (domainMatch && canStripPrefix(domainMatch[1])) {
        text = text.slice(domainMatch[0].length).trim();
      }
    }

    text = text.replace(EDITORIAL_PREFIX_REGEX, '').trim();
    text = text.replace(DATE_PREFIX_REGEX, '').trim();

    // Hapus dateline kota seperti "JAKARTA -", "Jakarta, 18 Des 2026 -", "Bandung —"
    if (CITY_WITH_DATE_OR_OUTLET_REGEX.test(text)) {
      text = text.replace(CITY_WITH_DATE_OR_OUTLET_REGEX, '').trim();
    } else if (ALL_CAPS_CITY_DATELINE_REGEX.test(text)) {
      text = text.replace(ALL_CAPS_CITY_DATELINE_REGEX, '').trim();
    }

    // Bersihkan tanda pemisah sisa di awal kalimat (misal "- ", "— ", ": ", "| ")
    text = text.replace(/^[-–—:|,•·]+\s*/, '').trim();

    if (text === before) break;
  }

  // Hapus kredit redaksi singkat di ujung kalimat/paragraf (misal "(red/hd)", "Editor: ...")
  // sambil mempertahankan tanda titik/seru/tanya penutup kalimat jika ada.
  for (let pass = 0; pass < 2; pass += 1) {
    const before = text;
    text = text
      .replace(TRAILING_NEWSROOM_CREDIT_REGEX, (_match, endPunct?: string) =>
        endPunct ? endPunct : ''
      )
      .replace(/\s+([.!?])$/, '$1')
      .trim();
    if (text === before) break;
  }

  return text;
}

export function cleanArticlePlainText(raw: string): string {
  if (!raw) return '';
  let text = cleanMigratedPlainText(raw)
    .replace(/\[\s*(?:\.{2,}|…)\s*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  text = stripNewsDatelineAndNoise(text);
  // Hapus sisipan "Baca juga: ..." di tengah paragraf jika berdiri sebagai klausa sendiri
  text = text
    .replace(/(?:^|\s+)(?:baca\s+juga|lihat\s+juga|simak\s+juga)\s*:\s*[^.!?\n]+[.!?]?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

export function isTruncatedText(raw: string): boolean {
  const trimmed = decodeHtmlEntities(raw || '').trim();
  if (!trimmed) return true;
  if (/(?:\[\s*(?:\.{2,}|…)\s*\]|\.{3}|…)\s*$/.test(trimmed)) {
    return true;
  }
  return false;
}

const ABBREVIATIONS = new Set([
  'dr',
  'drs',
  'drg',
  'prof',
  'ir',
  'h',
  'hj',
  'kh',
  'ust',
  'sh',
  'mh',
  'se',
  'skm',
  'ssi',
  'msi',
  'mm',
  'mt',
  'pd',
  'spd',
  'mpd',
  'sn',
  'st',
  'ip',
  'akp',
  'akbp',
  'kombes',
  'irjen',
  'brigjen',
  'mayjen',
  'letjen',
  'jend',
  'purn',
  'pol',
  'tni',
  'rp',
  'usd',
  'no',
  'jl',
  'jln',
  'kec',
  'kab',
  'prov',
  'kel',
  'ds',
  'kp',
  'rt',
  'rw',
  'pt',
  'cv',
  'tbk',
  'ud',
  'dkk',
  'dll',
  'dst',
  'tsb',
  'yg',
  'dgn',
  'sbg',
  'kpd',
  'utk',
  'thd',
  'dlm',
  'tgl',
  'bln',
  'thn',
  'hal',
  'hlm',
  'vol',
  'ed',
  'cet',
  'tel',
  'telp',
  'hp',
  'ext',
  'pres',
  'kep',
  'uu',
  'pp',
  'perpres',
  'perda',
  'bpk',
  'ibu',
  'sdr',
  'sdri',
  'ny',
  'tn',
  'mr',
  'mrs',
  'ms',
  'vs',
  'jr',
  'sr',
  'a.n',
  'u.p',
  's.d',
  'wib',
  'wita',
  'wit',
  'jan',
  'feb',
  'mar',
  'apr',
  'agu',
  'ags',
  'sep',
  'sept',
  'okt',
  'nov',
  'des',
]);

const DANGLING_END_WORDS = new Set([
  'dan',
  'atau',
  'yang',
  'di',
  'ke',
  'dari',
  'pada',
  'untuk',
  'dengan',
  'oleh',
  'bahwa',
  'karena',
  'sebagai',
  'adalah',
  'merupakan',
  'akan',
  'telah',
  'sudah',
  'saat',
  'ketika',
  'hingga',
  'sampai',
  'agar',
  'sehingga',
  'dalam',
  'tentang',
  'terhadap',
  'serta',
  'namun',
  'tetapi',
  'tapi',
  'seperti',
  'antara',
  'menurut',
  'yakni',
  'yaitu',
  'sejumlah',
  'para',
  'jika',
  'apabila',
  'bila',
]);

const WEAK_LEAD_CONNECTORS =
  /^(?:namun|tetapi|akan\s+tetapi|selain\s+itu|sementara\s+itu|oleh\s+karena\s+itu|dengan\s+demikian|tak\s+hanya\s+itu|ia\s+(?:juga\s+)?(?:menambahkan|mengatakan|menjelaskan|menegaskan)|dia\s+(?:juga\s+)?(?:menambahkan|mengatakan|menjelaskan)|hal\s+(?:itu|tersebut)|mereka\s+(?:juga\s+)?)/i;

const NOISE_SENTENCE_REGEX =
  /^(?:baca\s+juga|lihat\s+juga|simak\s+juga|ikuti\s+berita|penulis\s*:|editor\s*:|pewarta\s*:|sumber\s*:|foto\s*:|ilustrasi\s*:|reporter\s*:|copyright|all\s+rights\s+reserved|selengkapnya\s+(?:baca|lihat|simak))/i;

const IMPORTANT_FACT_REGEX =
  /\b(?:menetapkan|mengatakan|menjelaskan|mengungkapkan|menegaskan|menyampaikan|mengumumkan|menyebutkan|memutuskan|mengimbau|menargetkan|mencapai|meningkat|menurun|resmi|pemerintah|anggaran|kebijakan|tersangka|korban|kasus|warga|masyarakat|ekonomi|pendidikan|sekolah|kampus|persen|juta|miliar|triliun|ribu|tahun|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\b/i;

/**
 * Mengecek apakah sebuah teks tampak terpotong atau bukan kalimat utuh.
 */
export function isIncompleteSentence(raw: string): boolean {
  const s = (raw || '').trim();
  if (!s) return true;
  if (isTruncatedText(s)) return true;
  if (/[,;:/\-–—]\s*$/.test(s)) return true;
  if (!/[.!?]["”')]*$/.test(s)) return true;

  const core = s.replace(/[.!?]["”')]*$/, '').trim();
  if (!core) return true;

  const words = core.split(/\s+/).filter(Boolean);
  if (words.length < 5 || core.length < 26) return true;

  const lastWord = words[words.length - 1]
    .replace(/^["“‘'(\[]+|[)\]"”’']+$/g, '')
    .toLowerCase();
  if (DANGLING_END_WORDS.has(lastWord)) return true;
  if (ABBREVIATIONS.has(lastWord.replace(/\./g, ''))) return true;

  // Deteksi sisa potongan dateline saja (misal "Jakarta-hariandialog.co.id.")
  if (/hariandialog|harian\s+dialog/i.test(core) && words.length <= 4) return true;

  return false;
}

export function splitCompleteSentences(text: string): string[] {
  const cleaned = cleanArticlePlainText(text);
  if (!cleaned) return [];

  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;

    // Skip ellipsis (...)
    if (ch === '.' && (cleaned[i + 1] === '.' || cleaned[i - 1] === '.')) {
      continue;
    }

    // Skip decimals or numbers like 3.5 or 1.000.000
    const prevCh = cleaned[i - 1] || '';
    const nextCh = cleaned[i + 1] || '';
    if (ch === '.' && /\d/.test(prevCh) && /\d/.test(nextCh)) {
      continue;
    }

    // Skip domains/URLs like hariandialog.co.id
    if (ch === '.' && /[a-zA-Z0-9]/.test(prevCh) && /[a-zA-Z0-9]/.test(nextCh)) {
      continue;
    }

    // Include closing quote or bracket if immediately following sentence punctuation
    let endIdx = i + 1;
    while (
      endIdx < cleaned.length &&
      (cleaned[endIdx] === '"' ||
        cleaned[endIdx] === "'" ||
        cleaned[endIdx] === '”' ||
        cleaned[endIdx] === ')')
    ) {
      endIdx += 1;
    }

    // Check if followed by end of string or whitespace + uppercase/quote/digit
    const afterBoundary = cleaned.slice(endIdx);
    const isBoundaryEnd =
      afterBoundary.length === 0 || /^\s+["“‘'(\[]?[A-Z0-9]/.test(afterBoundary);
    if (!isBoundaryEnd) continue;

    // Check abbreviation before period
    if (ch === '.') {
      const beforeDot = cleaned.slice(start, i);
      const tokenMatch = /([a-zA-Z.]+)$/.exec(beforeDot);
      if (tokenMatch) {
        const tokenLower = tokenMatch[1].replace(/\./g, '').toLowerCase();
        if (ABBREVIATIONS.has(tokenLower) || tokenMatch[1].length <= 1) {
          continue;
        }
        // Handle multi-part academic/honorific abbreviations like S.H., M.Si., a.n.
        if (/^(?:[a-zA-Z]{1,3}\.)+[a-zA-Z]{1,3}$/.test(tokenMatch[1])) {
          continue;
        }
      }
    }

    const candidate = stripNewsDatelineAndNoise(cleaned.slice(start, endIdx).trim());
    if (candidate && !isIncompleteSentence(candidate)) {
      sentences.push(candidate);
    }
    start = endIdx;
    while (start < cleaned.length && /\s/.test(cleaned[start])) {
      start += 1;
    }
  }

  return sentences;
}

function normalizeForCompare(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isTooSimilarToTitle(sentence: string, title: string): boolean {
  const s = normalizeForCompare(sentence);
  const t = normalizeForCompare(title);
  if (!s || !t) return false;
  if (s === t || (s.includes(t) && s.length < t.length + 18)) return true;

  const sWords = new Set(s.split(' ').filter((w) => w.length > 2));
  const tWords = t.split(' ').filter((w) => w.length > 2);
  if (tWords.length === 0) return false;
  const overlap = tWords.filter((w) => sWords.has(w)).length;
  return overlap / tWords.length >= 0.85 && s.length <= t.length * 1.3;
}

function scoreSentence(
  sentence: string,
  indexInArticle: number,
  totalSentences: number
): number {
  let score = 0;

  // Position weighting: lead 5W+1H sentences carry highest importance
  if (indexInArticle === 0) score += 5.5;
  else if (indexInArticle === 1) score += 3.5;
  else if (indexInArticle === 2) score += 2;
  else if (indexInArticle === totalSentences - 1 && totalSentences > 4) score += 1;

  // Kurangi skor jika kalimat diawali kata sambung yang butuh konteks kalimat sebelumnya
  if (indexInArticle === 0 && WEAK_LEAD_CONNECTORS.test(sentence)) {
    score -= 2.5;
  }

  // Quantitative / factual specificity
  if (/\d/.test(sentence)) score += 2.5;
  if (/(?:rp\s?\d|\d+\s?%|persen|miliar|triliun|juta)/i.test(sentence)) score += 2;

  // Journalistic action & substance keywords
  if (IMPORTANT_FACT_REGEX.test(sentence)) score += 2.5;

  // Clarity & ideal length for concise news summary
  const len = sentence.length;
  if (len >= 55 && len <= 175) score += 2.5;
  else if (len > 175 && len <= 225) score += 1;
  else if (len < 38) score -= 3;
  else if (len > 260) score -= 2.5;

  return score;
}

function collectCandidateSentences(
  paragraphs: string[],
  title: string,
  extraFallbacks: string[] = []
): string[] {
  const candidates: string[] = [];
  const seenNormalized = new Set<string>();

  const pushFromText = (rawText: string) => {
    const sentences = splitCompleteSentences(rawText);
    for (const s of sentences) {
      if (isIncompleteSentence(s)) continue;
      if (NOISE_SENTENCE_REGEX.test(s)) continue;
      if (s.length < 30 || s.split(/\s+/).length < 5) continue;
      if (title && isTooSimilarToTitle(s, title)) continue;
      const norm = normalizeForCompare(s);
      if (!norm || seenNormalized.has(norm)) continue;
      seenNormalized.add(norm);
      candidates.push(s);
    }
  };

  for (const para of paragraphs) {
    const cleanedPara = cleanArticlePlainText(para);
    if (!cleanedPara || NOISE_SENTENCE_REGEX.test(cleanedPara)) continue;
    pushFromText(cleanedPara);
    if (candidates.length >= 16) break;
  }

  if (candidates.length < 2) {
    for (const fb of extraFallbacks) {
      if (!fb) continue;
      pushFromText(fb);
      if (candidates.length >= 4) break;
    }
  }

  return candidates;
}

/**
 * Menghasilkan ringkasan utuh berbahasa Indonesia (bebas dateline seperti
 * "Jakarta-hariandialog.co.id" dan tidak pernah memotong kalimat di tengah kata).
 * Cocok untuk auto-generate di Editor Admin, excerpt, maupun caption IG.
 */
export function buildSmartSummary(
  input: {
    title?: string;
    subtitle?: string;
    content?: string[] | string;
    fallbackText?: string;
  },
  maxChars = 280
): string {
  const title = cleanArticlePlainText(input.title || '');
  const rawParagraphs = Array.isArray(input.content)
    ? input.content
    : typeof input.content === 'string'
    ? input.content.split(/\n+/)
    : [];

  const cleanParagraphs = rawParagraphs
    .map((p) => cleanArticlePlainText(p))
    .filter((p) => p.length > 0 && !NOISE_SENTENCE_REGEX.test(p));

  const fallbacks = [input.fallbackText || '', input.subtitle || ''];
  const candidates = collectCandidateSentences(cleanParagraphs, title, fallbacks);

  if (candidates.length > 0) {
    const scored = candidates.map((sentence, idx) => ({
      sentence,
      idx,
      score: scoreSentence(sentence, idx, candidates.length),
    }));

    // Utamakan kombinasi 1-3 kalimat UTUH terbaik yang muat di dalam maxChars
    const ranked = [...scored].sort((a, b) => b.score - a.score);
    const picked: typeof scored = [];
    let currentLen = 0;

    for (const item of ranked) {
      if (picked.length >= 3) break;
      const neededLen = picked.length === 0 ? item.sentence.length : currentLen + 1 + item.sentence.length;
      if (neededLen > maxChars) continue;
      // Hindari kalimat kedua yang cuma mengulang konteks lemah bila sudah punya ringkasan padat
      if (picked.length >= 1 && currentLen >= Math.floor(maxChars * 0.72) && WEAK_LEAD_CONNECTORS.test(item.sentence)) {
        continue;
      }
      picked.push(item);
      currentLen = neededLen;
    }

    if (picked.length > 0) {
      // Pastikan kalimat pertama bukan kalimat lanjutan lemah bila kita memilih >1 kalimat
      picked.sort((a, b) => a.idx - b.idx);
      return picked.map((p) => p.sentence).join(' ');
    }

    // Jika kalimat skor tertinggi lebih panjang dari maxChars, cari kalimat utuh lain yang muat
    const fittingComplete = scored
      .filter((item) => item.sentence.length <= maxChars)
      .sort((a, b) => b.score - a.score);
    if (fittingComplete.length > 0) {
      return fittingComplete[0].sentence;
    }

    // Upaya terakhir jika semua kalimat sangat panjang: potong di batas klausa (titik koma / pisah)
    // tanpa memotong kata, hanya jika hasilnya masih bermakna dan utuh.
    const shortestLead = candidates[0];
    const clauseMatch = /^(.{50,}?)[;—–](?=\s)/.exec(shortestLead);
    if (clauseMatch && clauseMatch[1].length + 1 <= maxChars) {
      const clause = clauseMatch[1].trim().replace(/[,;:\s]+$/, '');
      if (clause.length >= 45 && !isIncompleteSentence(`${clause}.`)) {
        return `${clause}.`;
      }
    }
  }

  // Fallback aman terakhir: gunakan kalimat lengkap dari subtitle/judul bila naskah tidak berisi kalimat utuh
  const subtitleClean = cleanArticlePlainText(input.subtitle || '');
  if (subtitleClean && subtitleClean.length <= maxChars && !isTruncatedText(subtitleClean)) {
    return /[.!?]["”']?$/.test(subtitleClean) ? subtitleClean : `${subtitleClean}.`;
  }

  if (title && title.length <= maxChars) {
    return title;
  }

  return '';
}

/**
 * Mengecek apakah sebuah artikel ringan (tanpa `content`) perlu mengambil
 * naskah lengkap 1x agar ringkasan Mode Swipe tetap utuh dan tidak terpotong.
 */
export function needsFullContentForSummary(article: Article): boolean {
  const hasContent =
    Array.isArray(article.content) &&
    article.content.some((p) => cleanArticlePlainText(p).length >= 30);
  if (hasContent) return false;

  const cleanSummary = cleanArticlePlainText(article.swipeSummary || '');
  const cleanExcerpt = cleanArticlePlainText(article.excerpt || '');

  if (
    isTruncatedText(article.swipeSummary || '') ||
    isTruncatedText(article.excerpt || '')
  ) {
    return true;
  }

  const completeFromMeta = [
    ...splitCompleteSentences(cleanSummary),
    ...splitCompleteSentences(cleanExcerpt),
  ].filter((s) => !isIncompleteSentence(s));

  return completeFromMeta.length < 2;
}

export function buildSmartSwipePoints(article: Article, maxPoints = 3): string[] {
  // 1. Gunakan swipePoints manual HANYA jika benar-benar utuh, bebas dateline, dan bukan potongan 120 karakter
  const cleanManualPoints = (article.swipePoints || [])
    .map((pt) => cleanArticlePlainText(pt))
    .filter(
      (pt) =>
        pt.length >= 28 &&
        !isIncompleteSentence(pt) &&
        !NOISE_SENTENCE_REGEX.test(pt) &&
        !isTooSimilarToTitle(pt, article.title)
    );

  if (cleanManualPoints.length >= 2) {
    const deduped: string[] = [];
    const seen = new Set<string>();
    for (const pt of cleanManualPoints) {
      const norm = normalizeForCompare(pt);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        deduped.push(pt);
      }
      if (deduped.length >= maxPoints) break;
    }
    if (deduped.length >= 2) {
      return deduped;
    }
  }

  // 2. Ekstrak kalimat utuh dari naskah lengkap (diutamakan), lalu swipeSummary & excerpt
  const bodyParagraphs = (article.content || [])
    .map((p) => cleanArticlePlainText(p))
    .filter((p) => p.length > 0 && !NOISE_SENTENCE_REGEX.test(p));

  const candidateSentences = collectCandidateSentences(
    bodyParagraphs,
    cleanArticlePlainText(article.title || ''),
    [article.swipeSummary || '', article.excerpt || '']
  );

  if (candidateSentences.length > 0) {
    const scored = candidateSentences.map((sentence, idx) => ({
      sentence,
      idx,
      score: scoreSentence(sentence, idx, candidateSentences.length),
    }));

    const ranked = [...scored].sort((a, b) => b.score - a.score);
    const picked: typeof scored = [];
    let totalChars = 0;

    for (const item of ranked) {
      if (picked.length >= maxPoints) break;
      if (picked.length >= 2 && totalChars + item.sentence.length > 360) continue;
      if (picked.length >= 1 && item.sentence.length > 260 && totalChars > 140) continue;
      picked.push(item);
      totalChars += item.sentence.length;
    }

    picked.sort((a, b) => a.idx - b.idx);
    if (picked.length > 0) {
      return picked.map((p) => p.sentence);
    }
  }

  // 3. Fallback aman: hanya gunakan kalimat utuh (JANGAN menempelkan titik ke potongan teks yang terpotong)
  const safeSingle =
    splitCompleteSentences(article.swipeSummary || '')[0] ||
    splitCompleteSentences(article.excerpt || '')[0] ||
    splitCompleteSentences(bodyParagraphs[0] || '')[0] ||
    splitCompleteSentences(article.subtitle || '')[0];

  if (safeSingle && !isIncompleteSentence(safeSingle)) {
    return [safeSingle];
  }

  // Jika hanya ada fragmen tanpa tanda akhir namun tidak mengandung ellipsis/kata menggantung, tetap aman dipakai
  const cleanSubtitle = cleanArticlePlainText(article.subtitle || '');
  if (cleanSubtitle && !isTruncatedText(cleanSubtitle) && cleanSubtitle.length >= 20) {
    return [/[.!?]["”']?$/.test(cleanSubtitle) ? cleanSubtitle : `${cleanSubtitle}.`];
  }

  return [
    cleanArticlePlainText(article.title) ||
      'Simak laporan lengkap dan fakta terverifikasi di artikel utama.',
  ];
}
