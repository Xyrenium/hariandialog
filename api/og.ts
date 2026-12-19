import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_WP_ORIGIN = 'https://hariandialog.co.id';
const DEFAULT_SUPABASE_ORIGIN = 'https://opfepmzewugjruxjedks.supabase.co';
const DEFAULT_SITE_TITLE =
  'Harian Dialog — Menyuarakan Hati Nurani Rakyat dengan Nilai Pancasila';
const DEFAULT_SITE_DESC =
  'Harian Dialog — Menyuarakan Hati Nurani Rakyat dengan Nilai Pancasila. Portal berita nasional terpercaya dengan Mode Swipe Berita modern.';

export interface OgMetadata {
  type: 'website' | 'article';
  title: string;
  description: string;
  url: string;
  imageUrl: string;
  imageAlt: string;
  author?: string;
  publishedIso?: string;
  category?: string;
  noindex?: boolean;
}

interface VercelReq {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  send: (body: string) => void;
  setHeader: (name: string, value: string) => void;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function stripMarkupToPlainText(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  let text = Array.isArray(raw) ? raw.map((v) => String(v ?? '')).join(' ') : String(raw);
  text = text
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\[\/?[a-zA-Z_][^\]]*\]/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/(?:^|\n)\s*(?:#{1,3}\s+|>\s?|[-*•]\s+)/g, ' ')
    .replace(/\*\*\*([\s\S]+?)\*\*\*/g, '$1')
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1')
    .replace(/(?<!\w)\*([^\s*](?:[^*]*?[^\s*])?)\*(?!\w)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

function extractDriveId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (
      host !== 'drive.google.com' &&
      host !== 'docs.google.com' &&
      host !== 'drive.usercontent.google.com' &&
      host !== 'lh3.googleusercontent.com'
    ) {
      return null;
    }
    if (host === 'lh3.googleusercontent.com') {
      const m = parsed.pathname.match(/^\/d\/([a-zA-Z0-9_-]{10,})/);
      return m?.[1] || null;
    }
    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
    if (fileMatch?.[1]) return fileMatch[1];
    const dMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
    if (dMatch?.[1]) return dMatch[1];
    const qId = parsed.searchParams.get('id');
    return qId && /^[a-zA-Z0-9_-]{10,}$/.test(qId.trim()) ? qId.trim() : null;
  } catch {
    return null;
  }
}

function isPlaceholderImageUrl(url: string): boolean {
  return /(?:^|\/)placeholder\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(url);
}

function normalizeCandidateImageUrl(raw: unknown, supabaseUrl: string): string {
  if (typeof raw !== 'string') return '';
  let val = raw.trim().replace(/^['"]+|['"]+$/g, '').trim();
  if (
    !val ||
    /^(null|undefined|false|none|nan|data:|blob:)$/i.test(val) ||
    val.startsWith('data:') ||
    val.startsWith('blob:') ||
    isPlaceholderImageUrl(val)
  ) {
    return '';
  }
  if (val.startsWith('//')) val = `https:${val}`;
  if (/^\/?wp-content\//i.test(val)) {
    return `${DEFAULT_WP_ORIGIN}/${val.replace(/^\/+/, '')}`;
  }
  if (!/^https?:\/\//i.test(val) && /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(val)) {
    const cleaned = val.replace(/^\/+/, '');
    if (cleaned.startsWith('storage/v1/object/')) {
      return `${supabaseUrl}/${cleaned}`;
    }
    if (cleaned.startsWith('news-media/')) {
      return `${supabaseUrl}/storage/v1/object/public/${cleaned}`;
    }
    return `${supabaseUrl}/storage/v1/object/public/news-media/${cleaned}`;
  }
  if (/^http:\/\/(www\.)?hariandialog\.co\.id\//i.test(val)) {
    val = val.replace(/^http:\/\//i, 'https://');
  } else if (/^http:\/\/[^/]+\.supabase\.co\//i.test(val)) {
    val = val.replace(/^http:\/\//i, 'https://');
  }
  try {
    const u = new URL(val);
    if ((u.protocol === 'http:' || u.protocol === 'https:') && !isPlaceholderImageUrl(u.pathname)) {
      return u.toString();
    }
  } catch {
    try {
      const u = new URL(encodeURI(val));
      if ((u.protocol === 'http:' || u.protocol === 'https:') && !isPlaceholderImageUrl(u.pathname)) {
        return u.toString();
      }
    } catch {
      // Ignore invalid URL
    }
  }
  return '';
}

function extractFirstImageFromRow(row: Record<string, unknown>, supabaseUrl: string): string {
  const candidates = [
    row.image_url,
    row.imageUrl,
    row.thumbnail_url,
    row.thumbnailUrl,
    row.featured_image,
    row.featured_image_url,
    row.featuredImage,
    row.featured_media_url,
    row.cover_image,
    row.cover_url,
    row.og_image,
    row.image_urls,
    row.imageUrls,
    row.images,
  ];

  for (const cand of candidates) {
    if (!cand) continue;
    if (Array.isArray(cand)) {
      for (const item of cand) {
        const norm = normalizeCandidateImageUrl(
          typeof item === 'object' && item !== null
            ? (item as Record<string, unknown>).url ?? (item as Record<string, unknown>).src
            : item,
          supabaseUrl
        );
        if (norm) return norm;
      }
    } else if (typeof cand === 'string') {
      const trimmed = cand.trim();
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            for (const item of parsed) {
              const norm = normalizeCandidateImageUrl(item, supabaseUrl);
              if (norm) return norm;
            }
          }
        } catch {
          // Ignore JSON error
        }
      }
      const norm = normalizeCandidateImageUrl(trimmed, supabaseUrl);
      if (norm) return norm;
    }
  }

  // Fallback: extract <img src="..."> from HTML content/body
  const htmlSources = [row.content, row.body, row.excerpt, row.summary];
  const imgRegex = /<img[^>]+(?:data-src|data-lazy-src|data-original|src)\s*=\s*["']([^"']+)["']/gi;
  for (const src of htmlSources) {
    if (!src) continue;
    const text = Array.isArray(src) ? src.map((x) => String(x ?? '')).join('\n') : String(src);
    imgRegex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = imgRegex.exec(text)) !== null) {
      const norm = normalizeCandidateImageUrl(m[1], supabaseUrl);
      if (norm) return norm;
    }
  }

  return '';
}

function resolveShareableOgImageUrl(rawImageUrl: string, origin: string): string {
  const fallback = `${origin}/logo/logodialog.png`;
  if (!rawImageUrl) return fallback;

  // WhatsApp membutuhkan HTTPS & header Content-Type: image/* langsung.
  // Untuk Google Drive atau link http:// biasa, arahkan lewat same-origin /api/proxy-image.
  const driveId = extractDriveId(rawImageUrl);
  if (driveId) {
    return `${origin}/api/proxy-image?url=${encodeURIComponent(
      `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=w1200`
    )}`;
  }

  if (/^http:\/\//i.test(rawImageUrl)) {
    return `${origin}/api/proxy-image?url=${encodeURIComponent(rawImageUrl)}`;
  }

  return rawImageUrl;
}

export function getSupabaseServerConfig() {
  const supabaseUrl = (
    process.env.VITE_SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    DEFAULT_SUPABASE_ORIGIN
  ).replace(/\/+$/, '');

  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    '';

  return { supabaseUrl, supabaseKey };
}

export function extractSlugFromPath(pathname: string): string {
  const match = pathname.match(/^\/artikel\/([^/?#]+)/i);
  if (!match?.[1]) return '';
  try {
    return decodeURIComponent(match[1]).trim();
  } catch {
    return match[1].trim();
  }
}

export async function buildOgMetadata(
  origin: string,
  artikelSlug?: string | null,
  pathname: string = '/'
): Promise<OgMetadata> {
  const isAdmin = /^\/admindialog(?:\/|$)/i.test(pathname);
  const cleanOrigin = origin.replace(/\/+$/, '');
  const defaultMeta: OgMetadata = {
    type: 'website',
    title: isAdmin ? 'Ruang Redaksi — Harian Dialog' : DEFAULT_SITE_TITLE,
    description: DEFAULT_SITE_DESC,
    url: `${cleanOrigin}${pathname === '/' ? '/' : pathname}`,
    imageUrl: `${cleanOrigin}/logo/logodialog.png`,
    imageAlt: 'Harian Dialog — Portal Berita Nasional',
    noindex: isAdmin,
  };

  const slug = (artikelSlug || extractSlugFromPath(pathname) || '').trim();
  if (!slug || isAdmin) {
    return defaultMeta;
  }

  const canonicalArticleUrl = `${cleanOrigin}/artikel/${encodeURIComponent(slug)}`;
  const { supabaseUrl, supabaseKey } = getSupabaseServerConfig();
  if (!supabaseKey || supabaseKey.includes('MY_SUPABASE')) {
    return {
      ...defaultMeta,
      url: canonicalArticleUrl,
    };
  }

  const fetchRow = async (filter: string): Promise<Record<string, unknown> | null> => {
    try {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/articles?${filter}&status=eq.published&select=id,slug,title,excerpt,category,author,thumbnail_url,image_url,image_urls,swipe_summary,published_at,created_at,content&limit=1`,
        {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
          signal: AbortSignal.timeout(4500),
        }
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as unknown;
      if (Array.isArray(rows) && rows.length > 0 && typeof rows[0] === 'object' && rows[0] !== null) {
        return rows[0] as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  };

  let row = await fetchRow(`slug=eq.${encodeURIComponent(slug)}`);
  if (!row && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug)) {
    row = await fetchRow(`id=eq.${encodeURIComponent(slug)}`);
  }

  if (!row) {
    return {
      ...defaultMeta,
      url: canonicalArticleUrl,
    };
  }

  const cleanTitle = stripMarkupToPlainText(row.title) || DEFAULT_SITE_TITLE;
  const rawDesc =
    stripMarkupToPlainText(row.excerpt) ||
    stripMarkupToPlainText(row.swipe_summary) ||
    stripMarkupToPlainText(row.content) ||
    DEFAULT_SITE_DESC;
  const cleanDesc =
    rawDesc.length > 160 ? `${rawDesc.slice(0, 157).trimEnd()}...` : rawDesc;

  const rawImg = extractFirstImageFromRow(row, supabaseUrl);
  const ogImageUrl = resolveShareableOgImageUrl(rawImg, cleanOrigin);
  const resolvedSlug = String(row.slug || slug);
  const publishedIso =
    typeof row.published_at === 'string' && row.published_at
      ? row.published_at
      : typeof row.created_at === 'string' && row.created_at
      ? row.created_at
      : undefined;

  return {
    type: 'article',
    title: `${cleanTitle} — Harian Dialog`,
    description: cleanDesc,
    url: `${cleanOrigin}/artikel/${encodeURIComponent(resolvedSlug)}`,
    imageUrl: ogImageUrl,
    imageAlt: cleanTitle,
    author: stripMarkupToPlainText(row.author) || 'Redaksi Harian Dialog',
    publishedIso,
    category: stripMarkupToPlainText(row.category) || 'NASIONAL',
  };
}

export function injectOgMetaIntoHtml(html: string, meta: OgMetadata): string {
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeUrl = escapeHtmlAttr(meta.url);
  const safeImg = escapeHtmlAttr(meta.imageUrl);
  const safeAlt = escapeHtmlAttr(meta.imageAlt);

  const cleaned = html
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/<link[^>]+rel=["']canonical["'][^>]*>/gi, '')
    .replace(/<meta[^>]+name=["']title["'][^>]*>/gi, '')
    .replace(/<meta[^>]+name=["']description["'][^>]*>/gi, '')
    .replace(/<meta[^>]+property=["']og:[^"']+["'][^>]*>/gi, '')
    .replace(/<meta[^>]+name=["']twitter:[^"']+["'][^>]*>/gi, '')
    .replace(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, '');

  const jsonLd =
    meta.type === 'article'
      ? {
          '@context': 'https://schema.org',
          '@type': 'NewsArticle',
          headline: meta.imageAlt,
          description: meta.description,
          image: [meta.imageUrl],
          mainEntityOfPage: meta.url,
          ...(meta.publishedIso ? { datePublished: meta.publishedIso } : {}),
          author: {
            '@type': 'Person',
            name: meta.author || 'Redaksi Harian Dialog',
          },
          publisher: {
            '@type': 'Organization',
            name: 'Harian Dialog',
          },
        }
      : {
          '@context': 'https://schema.org',
          '@type': 'NewsMediaOrganization',
          name: 'Harian Dialog',
          url: meta.url,
          logo: meta.imageUrl,
          description: meta.description,
        };

  const inferImageMime = (url: string): string => {
    if (/\.png(\?|#|$)/i.test(url)) return 'image/png';
    if (/\.webp(\?|#|$)/i.test(url)) return 'image/webp';
    if (/\.gif(\?|#|$)/i.test(url)) return 'image/gif';
    return 'image/jpeg';
  };

  const headTags = [
    `<title>${safeTitle}</title>`,
    `<meta name="title" content="${safeTitle}" />`,
    `<meta name="description" content="${safeDesc}" />`,
    `<link rel="canonical" href="${safeUrl}" />`,
    ...(meta.noindex
      ? [
          `<meta name="robots" content="noindex, nofollow, noarchive, nosnippet" />`,
          `<meta name="googlebot" content="noindex, nofollow, noarchive, nosnippet" />`,
        ]
      : []),
    `<meta property="og:site_name" content="Harian Dialog" />`,
    `<meta property="og:locale" content="id_ID" />`,
    `<meta property="og:type" content="${meta.type}" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:image" content="${safeImg}" />`,
    `<meta property="og:image:secure_url" content="${safeImg}" />`,
    `<meta property="og:image:type" content="${inferImageMime(meta.imageUrl)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${safeAlt}" />`,
    ...(meta.type === 'article' && meta.publishedIso
      ? [`<meta property="article:published_time" content="${escapeHtmlAttr(meta.publishedIso)}" />`]
      : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeImg}" />`,
    `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/<\/script>/gi, '<\\/script>')}</script>`,
  ].join('\n    ');

  if (cleaned.includes('</head>')) {
    return cleaned.replace('</head>', `    ${headTags}\n  </head>`);
  }
  return `${headTags}\n${cleaned}`;
}

function getHeader(req: VercelReq, name: string): string {
  const val = req.headers?.[name];
  return Array.isArray(val) ? val[0] || '' : String(val || '');
}

function resolveRequestOrigin(req: VercelReq): string {
  const host = getHeader(req, 'x-forwarded-host') || getHeader(req, 'host');
  const proto = getHeader(req, 'x-forwarded-proto') || 'https';
  if (host) {
    const cleanProto = proto.split(',')[0].trim() || 'https';
    const cleanHost = host.split(',')[0].trim();
    return `${cleanProto}://${cleanHost}`;
  }
  const envOrigin = process.env.APP_URL?.trim();
  return envOrigin ? envOrigin.replace(/\/+$/, '') : 'https://www.hariandialog.co.id';
}

async function loadSpaHtmlShell(origin: string): Promise<string> {
  const candidatePaths = [
    path.join(process.cwd(), 'dist', 'index.html'),
    path.join(process.cwd(), 'index.html'),
  ];
  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8');
        if (content.includes('<div id="root">')) {
          return content;
        }
      }
    } catch {
      // Ignore fs error in serverless sandbox
    }
  }

  try {
    const res = await fetch(`${origin}/index.html`, {
      headers: {
        'User-Agent': 'HarianDialog-OG-Shell/1.0',
      },
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) {
      return await res.text();
    }
  } catch {
    // Fallback minimal HTML shell below
  }

  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Harian Dialog</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const origin = resolveRequestOrigin(req);
  const rawUrl = req.url || '/';
  let pathname = '/';
  let artikelSlug = '';

  try {
    const parsedUrl = new URL(rawUrl, origin);
    pathname = parsedUrl.pathname || '/';
    artikelSlug = parsedUrl.searchParams.get('artikel') || extractSlugFromPath(pathname);
  } catch {
    // Fallback to query
  }

  if (!artikelSlug) {
    const qVal = req.query?.artikel;
    artikelSlug = Array.isArray(qVal) ? qVal[0] || '' : String(qVal || '');
  }

  const [meta, shellHtml] = await Promise.all([
    buildOgMetadata(origin, artikelSlug, pathname),
    loadSpaHtmlShell(origin),
  ]);

  const finalHtml = injectOgMetaIntoHtml(shellHtml, meta);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.status(200).send(finalHtml);
}
