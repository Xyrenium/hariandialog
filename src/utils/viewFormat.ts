import { Article } from '../types/news';

const KNOWN_CRAWLER_UA_REGEX =
  /googlebot|adsbot|mediapartners-google|apis-google|google-inspectiontool|storebot-google|bingbot|bingpreview|msnbot|adidxbot|facebookexternalhit|facebot|meta-externalagent|meta-externalfetcher|telegrambot|twitterbot|linkedinbot|discordbot|slackbot|skypeuripreview|pinterestbot|redditbot|vkshare|embedly|duckduckbot|yandex(?:bot|images|media)?|baiduspider|applebot|slurp|sogou|exabot|ia_archiver|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|gptbot|oai-searchbot|claudebot|anthropic-ai|perplexitybot|headlesschrome|phantomjs|slimerjs|puppeteer|playwright|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|curl\/|wget\/|python-requests|python-urllib|axios\/|go-http-client|node-fetch|undici|java\/|okhttp|libwww-perl|\b(?:web)?crawler\b|\bspider\b|\bscraper\b/i;

const MESSAGING_PREVIEW_UA_REGEX = /(?:whatsapp|telegram|line|viber|instagram)\//i;

export function isCommonCrawlerUserAgent(userAgent?: string | null): boolean {
  if (!userAgent || typeof userAgent !== 'string') return false;
  const ua = userAgent.trim();
  if (!ua) return false;
  if (KNOWN_CRAWLER_UA_REGEX.test(ua)) return true;
  // Preview bot (mis. WhatsApp/2.24.x tanpa Mozilla/5.0) diblokir;
  // browser in-app asli pembaca (mengirim Mozilla/5.0) tetap dihitung.
  if (MESSAGING_PREVIEW_UA_REGEX.test(ua) && !/mozilla\/5\.0/i.test(ua)) {
    return true;
  }
  return false;
}

/**
 * Mengembalikan total views gabungan (legacy_views + views) secara konsisten.
 */
export function getArticleTotalViews(
  article: Pick<Article, 'views' | 'legacyViews' | 'totalViews'> | null | undefined
): number {
  if (!article) return 0;
  if (typeof article.totalViews === 'number' && Number.isFinite(article.totalViews)) {
    return Math.max(0, Math.round(article.totalViews));
  }
  const legacy =
    typeof article.legacyViews === 'number' && Number.isFinite(article.legacyViews)
      ? Math.max(0, Math.round(article.legacyViews))
      : 0;
  const current =
    typeof article.views === 'number' && Number.isFinite(article.views)
      ? Math.max(0, Math.round(article.views))
      : 0;
  return legacy + current;
}

/**
 * Memformat angka views untuk pembaca Indonesia:
 * - 'full'    : "1.250"
 * - 'compact' : "1,3 rb", "12 rb", "1,2 jt"
 */
export function formatViewCount(
  rawCount: number,
  style: 'full' | 'compact' = 'full'
): string {
  const count = Number.isFinite(rawCount) ? Math.max(0, Math.round(rawCount)) : 0;

  if (style === 'full' || count < 1000) {
    return count.toLocaleString('id-ID');
  }

  if (count < 1_000_000) {
    const thousands = count / 1000;
    const formatted =
      thousands >= 100
        ? Math.round(thousands).toLocaleString('id-ID')
        : Number(thousands.toFixed(1)).toLocaleString('id-ID', {
            maximumFractionDigits: 1,
          });
    return `${formatted} rb`;
  }

  const millions = count / 1_000_000;
  const formatted = Number(millions.toFixed(1)).toLocaleString('id-ID', {
    maximumFractionDigits: 1,
  });
  return `${formatted} jt`;
}

export function formatViewsLabel(
  rawCount: number,
  style: 'full' | 'compact' = 'full',
  suffix: string = 'dibaca'
): string {
  return `${formatViewCount(rawCount, style)} ${suffix}`;
}
