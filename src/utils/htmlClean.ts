import { stripFormattingMarkers } from './articleFormat';

const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#34;': '"',
  '&#39;': "'",
  '&#039;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
  '&ensp;': ' ',
  '&emsp;': ' ',
  '&thinsp;': ' ',
  '&ndash;': '–',
  '&#8211;': '–',
  '&mdash;': '—',
  '&#8212;': '—',
  '&lsquo;': '‘',
  '&#8216;': '‘',
  '&rsquo;': '’',
  '&#8217;': '’',
  '&ldquo;': '“',
  '&#8220;': '“',
  '&rdquo;': '”',
  '&#8221;': '”',
  '&sbquo;': '‚',
  '&bdquo;': '„',
  '&laquo;': '«',
  '&raquo;': '»',
  '&hellip;': '...',
  '&#8230;': '...',
  '&bull;': '•',
  '&middot;': '·',
  '&copy;': '©',
  '&reg;': '®',
  '&trade;': '™',
  '&deg;': '°',
  '&plusmn;': '±',
  '&times;': '×',
  '&divide;': '÷',
  '&prime;': '′',
  '&Prime;': '″',
};

function decodeSingleEntityPass(input: string): string {
  return input
    .replace(/&[a-zA-Z0-9#]+;/g, (entity) => {
      const mapped = HTML_ENTITY_MAP[entity] ?? HTML_ENTITY_MAP[entity.toLowerCase()];
      if (mapped !== undefined) return mapped;

      const numMatch = /^&#(\d+);$/.exec(entity);
      if (numMatch) {
        const code = Number(numMatch[1]);
        if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
          return String.fromCodePoint(code);
        }
        return entity;
      }

      const hexMatch = /^&#x([0-9a-fA-F]+);$/.exec(entity);
      if (hexMatch) {
        const code = parseInt(hexMatch[1], 16);
        if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
          return String.fromCodePoint(code);
        }
        return entity;
      }

      return entity;
    })
    .replace(/[\u00a0]/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '');
}

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  let decoded = decodeSingleEntityPass(input);
  // Tangani entitas yang ter-encode dua kali (mis. &amp;ldquo; atau &amp;#8211;)
  if (/&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z]+);/.test(decoded)) {
    decoded = decodeSingleEntityPass(decoded);
  }
  return decoded;
}

const DOUBLE_ESCAPED_HTML_REGEX =
  /&lt;(?:!--|\/?(?:p|div|span|strong|b|em|i|u|a|br|h[1-6]|ul|ol|li|figure|figcaption|blockquote|img|table|tr|td|th)\b)/i;

const WP_SHORTCODE_REGEX =
  /\[\/?(?:caption|wp_caption|gallery|playlist|audio|video|embed|more|nextpage|vc_[a-z0-9_-]+|et_pb_[a-z0-9_-]+|fusion_[a-z0-9_-]+|su_[a-z0-9_-]+|td_block_[a-z0-9_-]+|tdb_[a-z0-9_-]+|mk_[a-z0-9_-]+|elementor-template|contact-form-7|rev_slider|layerslider)(?:\s+[^\]]*)?\]/gi;

const HTML_OR_WP_MARKER_REGEX =
  /<\/?[a-zA-Z!][^>]*>|<!--[\s\S]*?-->|\[\s*\/?(?:caption|wp_caption|gallery|embed|vc_|et_pb_|su_|td_block_)/i;

const BLOCK_TAG_BREAK_REGEX =
  /<\/?(?:p|div|h[1-6]|blockquote|section|article|header|footer|aside|figure|figcaption|ul|ol|table|thead|tbody|tr|hr)\b[^>]*>|<\/li>/gi;

const BR_SENTINEL = '\u0007';

function stripSingleBlockToParagraphs(raw: string): string[] {
  if (!raw || !raw.trim()) return [];

  let text = raw;

  // Unescape HTML yang ter-encode dua kali dari migrasi XML/JSON WordPress
  if (DOUBLE_ESCAPED_HTML_REGEX.test(text)) {
    text = text
      .replace(/&amp;(lt|gt|quot|#0?39|apos);/gi, '&$1;')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#0?39;|&apos;/gi, "'");
  }

  const hasMarkup = HTML_OR_WP_MARKER_REGEX.test(text);

  // Hapus blok non-konten (script, style, noscript, svg, iframe)
  text = text
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '');

  // Hapus komentar Gutenberg (<!-- wp:paragraph -->, <!-- /wp:paragraph -->, dll) & komentar HTML
  text = text
    .replace(/<!--[\s\S]*?-->/g, '\n\n')
    .replace(/<!--\s*\/?wp:[^\n>]*$/gi, '');

  // Hapus shortcode WordPress ([caption ...], [embed], [vc_row], dll)
  text = text
    .replace(/\[caption[^\]]*\]([\s\S]*?)\[\/caption\]/gi, '$1')
    .replace(/\[embed[^\]]*\][\s\S]*?\[\/embed\]/gi, '')
    .replace(WP_SHORTCODE_REGEX, '');

  if (hasMarkup) {
    text = text
      .replace(/(?:<br\s*\/?>\s*){2,}/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, BR_SENTINEL)
      .replace(/<\/(?:td|th)>/gi, ' ')
      .replace(/<li\b[^>]*>/gi, '\n\n• ')
      .replace(BLOCK_TAG_BREAK_REGEX, '\n\n')
      // Hapus sisa tag HTML inline (<a href="...">, <strong>, <span>, <img>, dll)
      .replace(/<\/?[a-zA-Z!][^>]*>/g, '')
      // Hapus tag HTML terpotong di akhir teks (jika excerpt/paragraf terpotong)
      .replace(/<\/?[a-zA-Z!][^>]*$/g, '');
  }

  text = decodeHtmlEntities(text);

  if (!hasMarkup) {
    return text
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/)
      .map((block) =>
        block
          .split('\n')
          .map((line) => line.replace(/[ \t]+/g, ' ').trim())
          .filter(Boolean)
          .join('\n')
      )
      .filter(Boolean);
  }

  return text
    .split(/\n{2,}/)
    .map((p) =>
      p
        .replace(/[ \t\r\n]+/g, ' ')
        .replace(new RegExp(`\\s*${BR_SENTINEL}\\s*`, 'g'), '\n')
        .replace(/\n{3,}/g, '\n\n')
        .replace(/\s*\[\s*(?:\.{2,}|…)\s*\]\s*$/g, '...')
        .trim()
    )
    .filter((p) => {
      if (!p) return false;
      // Abaikan sisa titik ellipsis atau tanda kurung kosong hasil strip caption/gambar
      if (/^(?:\[\s*(?:\.{2,}|…)\s*\]|\.{3})$/.test(p)) return false;
      return true;
    });
}

/**
 * Membersihkan konten artikel hasil migrasi WordPress/Gutenberg/HTML
 * menjadi array paragraf teks bersih yang siap ditampilkan.
 */
export function cleanMigratedHtmlToParagraphs(
  value: unknown,
  fallback: string[] = []
): string[] {
  if (Array.isArray(value)) {
    const cleaned = value.flatMap((item) =>
      stripSingleBlockToParagraphs(String(item ?? ''))
    );
    return cleaned.length > 0 ? cleaned : fallback;
  }

  if (typeof value === 'string' && value.trim()) {
    const trimmed = value.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.flatMap((item) =>
            stripSingleBlockToParagraphs(String(item ?? ''))
          );
          return cleaned.length > 0 ? cleaned : fallback;
        }
      } catch {
        // Lanjutkan sebagai string HTML/teks biasa
      }
    }

    const cleaned = stripSingleBlockToParagraphs(trimmed);
    return cleaned.length > 0 ? cleaned : fallback;
  }

  return fallback;
}

/**
 * Membersihkan string tunggal (judul, subjudul, ringkasan/excerpt, caption)
 * dari komentar WordPress, tag HTML, dan entitas HTML.
 */
export function cleanMigratedPlainText(raw: unknown): string {
  if (typeof raw !== 'string') {
    if (Array.isArray(raw)) {
      return raw
        .flatMap((item) => stripSingleBlockToParagraphs(String(item ?? '')))
        .map((p) => stripFormattingMarkers(p))
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    }
    return '';
  }

  const paragraphs = stripSingleBlockToParagraphs(raw);
  if (paragraphs.length === 0) return '';

  return paragraphs
    .map((p) => stripFormattingMarkers(p))
    .filter(Boolean)
    .join(' ')
    .replace(/\s*\[\s*(?:\.{2,}|…)\s*\]\s*$/g, '...')
    .replace(/\s+/g, ' ')
    .trim();
}
