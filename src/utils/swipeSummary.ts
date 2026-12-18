import { Article } from '../types/news';

const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#34;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
  '&ndash;': '-',
  '&#8211;': '-',
  '&mdash;': '—',
  '&#8212;': '—',
  '&lsquo;': "'",
  '&#8216;': "'",
  '&rsquo;': "'",
  '&#8217;': "'",
  '&ldquo;': '"',
  '&#8220;': '"',
  '&rdquo;': '"',
  '&#8221;': '"',
  '&hellip;': '...',
  '&#8230;': '...',
};

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&[a-zA-Z0-9#]+;/g, (entity) => {
      if (HTML_ENTITY_MAP[entity]) return HTML_ENTITY_MAP[entity];
      const numMatch = /^&#(\d+);$/.exec(entity);
      if (numMatch) {
        const code = Number(numMatch[1]);
        return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
      }
      const hexMatch = /^&#x([0-9a-fA-F]+);$/.exec(entity);
      if (hexMatch) {
        const code = parseInt(hexMatch[1], 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
      }
      return entity;
    })
    .replace(/\u00a0/g, ' ');
}

export function cleanArticlePlainText(raw: string): string {
  if (!raw) return '';
  let text = decodeHtmlEntities(raw)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[\s*(?:\.{2,}|…)\s*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip common WordPress/newsroom editorial tags and datelines at start
  text = text
    .replace(
      /^(?:[A-Z][A-Z\s.,/()]{1,35}\s*(?:-|–|—|:)\s*)+(?:hariandialog\.co\.id\s*(?:-|–|—|:)\s*)?/i,
      (match) => {
        // Only strip if it looks like a dateline/outlet prefix, not a normal acronym starting a sentence
        if (
          /hariandialog|redaksi|jakarta|surabaya|bandung|medan|semarang|makassar|antara|berita/i.test(
            match
          ) ||
          /^[A-Z\s,]+(?:-|–|—)\s*$/.test(match)
        ) {
          return '';
        }
        return match;
      }
    )
    .replace(/^(?:Baca\s+juga|Lihat\s+juga|Simak\s+juga)\s*:\s*[^.!?]+[.!?]?/gi, '')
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
  'prof',
  'ir',
  'h',
  'hj',
  'kh',
  'ust',
  'sh',
  'mh',
  'se',
  'msi',
  'mm',
  'pd',
  'mpd',
  'rp',
  'no',
  'jl',
  'jln',
  'kec',
  'kab',
  'prov',
  'kel',
  'ds',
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
  'tgl',
  'hal',
  'hlm',
  'vol',
  'telp',
  'pres',
  'kep',
  'uu',
  'pp',
  'perpres',
  'perda',
  'a.n',
  'u.p',
  's.d',
  'st',
  'ny',
  'tn',
]);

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

    const candidate = cleaned.slice(start, endIdx).trim();
    if (candidate) {
      sentences.push(candidate);
    }
    start = endIdx;
    while (start < cleaned.length && /\s/.test(cleaned[start])) {
      start += 1;
    }
  }

  return sentences;
}

const NOISE_SENTENCE_REGEX =
  /^(?:baca\s+juga|lihat\s+juga|simak\s+juga|ikuti\s+berita|penulis\s*:|editor\s*:|pewarta\s*:|sumber\s*:|foto\s*:|ilustrasi\s*:|reporter\s*:|copyright|all rights reserved)/i;

const IMPORTANT_FACT_REGEX =
  /\b(?:menetapkan|mengatakan|menjelaskan|mengungkapkan|menegaskan|menyampaikan|mengumumkan|menyebutkan|memutuskan|mengimbau|menargetkan|mencapai|meningkat|menurun|resmi|pemerintah|anggaran|kebijakan|tersangka|korban|kasus|warga|masyarakat|ekonomi|persen|juta|miliar|triliun|ribu|tahun|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\b/i;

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
  if (indexInArticle === 0) score += 5;
  else if (indexInArticle === 1) score += 3.5;
  else if (indexInArticle === 2) score += 2;
  else if (indexInArticle === totalSentences - 1 && totalSentences > 4) score += 1;

  // Quantitative / factual specificity
  if (/\d/.test(sentence)) score += 2.5;
  if (/(?:rp\s?\d|\d+\s?%|persen|miliar|triliun|juta)/i.test(sentence)) score += 2;

  // Journalistic action & substance keywords
  if (IMPORTANT_FACT_REGEX.test(sentence)) score += 2.5;

  // Clarity & ideal length for Story bullet readability (65–185 chars)
  const len = sentence.length;
  if (len >= 60 && len <= 185) score += 2.5;
  else if (len > 185 && len <= 235) score += 1;
  else if (len < 40) score -= 3;
  else if (len > 260) score -= 2.5;

  return score;
}

export function buildSmartSwipePoints(article: Article): string[] {
  // 1. If editor manually entered clean, complete, non-truncated swipePoints, keep them!
  const cleanManualPoints = (article.swipePoints || [])
    .map((pt) => cleanArticlePlainText(pt))
    .filter(
      (pt) =>
        pt.length >= 28 &&
        !isTruncatedText(pt) &&
        /[.!?]["”']?$/.test(pt) &&
        !NOISE_SENTENCE_REGEX.test(pt)
    );

  if (cleanManualPoints.length >= 2) {
    return cleanManualPoints.slice(0, 3);
  }

  // 2. Gather full body text (prefer full content paragraphs first so nothing is truncated)
  const bodyParagraphs = (article.content || [])
    .map((p) => cleanArticlePlainText(p))
    .filter((p) => p.length > 0 && !NOISE_SENTENCE_REGEX.test(p));

  const candidateSentences: string[] = [];
  const seenNormalized = new Set<string>();

  const pushSentencesFrom = (rawText: string) => {
    const sentences = splitCompleteSentences(rawText);
    for (const s of sentences) {
      if (isTruncatedText(s)) continue;
      if (NOISE_SENTENCE_REGEX.test(s)) continue;
      if (s.length < 32 || s.split(/\s+/).length < 5) continue;
      if (isTooSimilarToTitle(s, article.title)) continue;
      const norm = normalizeForCompare(s);
      if (seenNormalized.has(norm)) continue;
      seenNormalized.add(norm);
      candidateSentences.push(s);
    }
  };

  // Extract complete sentences from full article paragraphs
  for (const para of bodyParagraphs) {
    pushSentencesFrom(para);
    if (candidateSentences.length >= 14) break;
  }

  // Supplement with non-truncated swipeSummary or excerpt if body had few sentences
  if (candidateSentences.length < 2 && article.swipeSummary) {
    pushSentencesFrom(article.swipeSummary);
  }
  if (candidateSentences.length < 2 && article.excerpt) {
    pushSentencesFrom(article.excerpt);
  }

  if (candidateSentences.length > 0) {
    const scored = candidateSentences.map((sentence, idx) => ({
      sentence,
      idx,
      score: scoreSentence(sentence, idx, candidateSentences.length),
    }));

    // Pick top 2-3 highest-signal complete sentences within a comfortable reading budget (~320 chars)
    const ranked = [...scored].sort((a, b) => b.score - a.score);
    const picked: typeof scored = [];
    let totalChars = 0;

    for (const item of ranked) {
      if (picked.length >= 3) break;
      if (picked.length >= 2 && totalChars + item.sentence.length > 340) continue;
      if (picked.length >= 1 && item.sentence.length > 260 && totalChars > 140) continue;
      picked.push(item);
      totalChars += item.sentence.length;
    }

    // Restore chronological narrative order from the article
    picked.sort((a, b) => a.idx - b.idx);
    if (picked.length > 0) {
      return picked.map((p) => p.sentence);
    }
  }

  // 3. Last-resort safe complete fallback if the entire article only had a single sentence or short snippet
  const singleComplete =
    splitCompleteSentences(article.swipeSummary || '')[0] ||
    splitCompleteSentences(article.excerpt || '')[0] ||
    splitCompleteSentences(bodyParagraphs[0] || '')[0];

  if (singleComplete) {
    return [singleComplete];
  }

  const cleanFallback = cleanArticlePlainText(
    article.swipeSummary || article.excerpt || bodyParagraphs[0] || ''
  ).replace(/\.{3,}$/, '').trim();

  if (cleanFallback && cleanFallback.length >= 20 && !isTooSimilarToTitle(cleanFallback, article.title)) {
    return [/[.!?]$/.test(cleanFallback) ? cleanFallback : `${cleanFallback}.`];
  }

  return [
    cleanArticlePlainText(article.title) ||
      'Simak laporan lengkap dan fakta terverifikasi di artikel utama.',
  ];
}
