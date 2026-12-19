export type ArticleContentBlock =
  | { type: 'heading'; text: string }
  | { type: 'quote'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'paragraph'; text: string };

const HEADING_LINE_REGEX = /^#{1,3}\s+(.+)$/;
const QUOTE_LINE_REGEX = /^>\s?(.*)$/;
const BULLET_LINE_REGEX = /^(?:[-*•]\s+)(.+)$/;

/**
 * Menghapus penanda format markdown sederhana (**bold**, *italic*, ## H2, > quote, - poin)
 * menjadi teks polos bersih untuk ringkasan Swipe, excerpt, SEO, atau caption media sosial.
 */
export function stripFormattingMarkers(raw: string): string {
  if (!raw) return '';
  return raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^#{1,3}\s+/, '')
        .replace(/^>\s?/, '')
        .replace(/^(?:[-*•]\s+)/, '')
    )
    .join(' ')
    .replace(/\*\*\*([\s\S]+?)\*\*\*/g, '$1')
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1')
    .replace(/__([\s\S]+?)__/g, '$1')
    .replace(/(?<!\w)\*([^\s*](?:[^*]*?[^\s*])?)\*(?!\w)/g, '$1')
    .replace(/(?<!\w)_([^\s_](?:[^_]*?[^\s_])?)_(?!\w)/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * Mengelompokkan array paragraf mentah menjadi blok semantik:
 * heading (##), quote (>), list (- / • / *), atau paragraph biasa.
 * Daftar poin atau kutipan yang berurutan tetap digabung meskipun tersimpan terpisah.
 */
export function parseArticleBlocks(paragraphs: string[]): ArticleContentBlock[] {
  const blocks: ArticleContentBlock[] = [];
  const rawLines = paragraphs.flatMap((para) =>
    String(para ?? '')
      .split(/\r?\n/)
      .map((line) => line.trim())
  );

  let currentList: string[] | null = null;
  let currentQuote: string[] | null = null;

  const flushList = () => {
    if (currentList && currentList.length > 0) {
      blocks.push({ type: 'list', items: currentList });
    }
    currentList = null;
  };

  const flushQuote = () => {
    if (currentQuote && currentQuote.length > 0) {
      const joined = currentQuote.filter(Boolean).join('\n').trim();
      if (joined) {
        blocks.push({ type: 'quote', text: joined });
      }
    }
    currentQuote = null;
  };

  for (const line of rawLines) {
    if (!line) {
      flushList();
      flushQuote();
      continue;
    }

    const headingMatch = HEADING_LINE_REGEX.exec(line);
    if (headingMatch) {
      flushList();
      flushQuote();
      blocks.push({ type: 'heading', text: headingMatch[1].trim() });
      continue;
    }

    const quoteMatch = QUOTE_LINE_REGEX.exec(line);
    if (quoteMatch) {
      flushList();
      if (!currentQuote) currentQuote = [];
      const content = quoteMatch[1].trim();
      if (content) currentQuote.push(content);
      continue;
    }

    const bulletMatch = BULLET_LINE_REGEX.exec(line);
    if (bulletMatch) {
      flushQuote();
      if (!currentList) currentList = [];
      currentList.push(bulletMatch[1].trim());
      continue;
    }

    flushList();
    flushQuote();
    blocks.push({ type: 'paragraph', text: line });
  }

  flushList();
  flushQuote();
  return blocks;
}

/**
 * Mengonversi teks naskah dari <textarea> ke array paragraf untuk disimpan ke DB,
 * dengan tetap menjaga pengelompokan daftar poin & kutipan.
 */
export function serializeEditorBodyToContent(body: string): string[] {
  return body
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((chunk) =>
      chunk
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n')
    )
    .filter(Boolean);
}

/**
 * Memeriksa apakah karakter pertama paragraf adalah huruf/angka normal
 * sehingga aman diberi gaya drop cap.
 */
export function canUseDropCap(text: string): boolean {
  const plain = stripFormattingMarkers(text);
  if (!plain) return false;
  return /^[A-Za-z0-9]/.test(plain) && !/^(?:["“'‘(\[])/.test(plain);
}
