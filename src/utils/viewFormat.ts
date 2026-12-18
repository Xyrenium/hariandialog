import { Article } from '../types/news';

const BOT_USER_AGENT_REGEX =
  /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|twitterbot|linkedinbot|discordbot|headlesschrome|lighthouse|pagespeed|curl|wget|python-requests|axios|go-http-client|googlebot|adsbot|mediapartners-google|yandex|baidu|duckduckbot|applebot|semrush|ahrefs/i;

export function isCommonCrawlerUserAgent(userAgent?: string | null): boolean {
  if (!userAgent || typeof userAgent !== 'string') return false;
  return BOT_USER_AGENT_REGEX.test(userAgent);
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
