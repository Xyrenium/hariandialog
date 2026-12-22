interface VercelReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: { slug?: unknown; id?: unknown };
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

const KNOWN_CRAWLER_UA_REGEX =
  /googlebot|adsbot|mediapartners-google|apis-google|google-inspectiontool|storebot-google|bingbot|bingpreview|msnbot|adidxbot|facebookexternalhit|facebot|meta-externalagent|meta-externalfetcher|telegrambot|twitterbot|linkedinbot|discordbot|slackbot|skypeuripreview|pinterestbot|redditbot|vkshare|embedly|duckduckbot|yandex(?:bot|images|media)?|baiduspider|applebot|slurp|sogou|exabot|ia_archiver|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|gptbot|oai-searchbot|claudebot|anthropic-ai|perplexitybot|headlesschrome|phantomjs|slimerjs|puppeteer|playwright|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|curl\/|wget\/|python-requests|python-urllib|axios\/|go-http-client|node-fetch|undici|java\/|okhttp|libwww-perl|\b(?:web)?crawler\b|\bspider\b|\bscraper\b/i;

const MESSAGING_PREVIEW_UA_REGEX = /(?:whatsapp|telegram|line|viber|instagram)\//i;

function isCrawlerUserAgent(userAgent: string): boolean {
  const ua = userAgent.trim();
  if (!ua) return false;
  if (KNOWN_CRAWLER_UA_REGEX.test(ua)) return true;
  if (MESSAGING_PREVIEW_UA_REGEX.test(ua) && !/mozilla\/5\.0/i.test(ua)) {
    return true;
  }
  return false;
}

function safeDecodeSlug(value: string): string {
  if (!value.includes('%')) return value;
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value;
  }
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawUa = req.headers?.['user-agent'];
  const ua = Array.isArray(rawUa) ? rawUa[0] || '' : String(rawUa || '');
  if (isCrawlerUserAgent(ua)) {
    res.status(200).json({ skipped: true, reason: 'bot' });
    return;
  }

  const rawSlug = typeof req.body?.slug === 'string' ? req.body.slug.trim() : '';
  const rawId = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
  const decodedSlug = rawSlug ? safeDecodeSlug(rawSlug) : '';
  const candidates = Array.from(
    new Set([rawSlug, decodedSlug, rawId].filter((v) => Boolean(v)))
  );

  if (candidates.length === 0) {
    res.status(400).json({ error: 'Slug atau ID artikel wajib diisi.' });
    return;
  }

  const supabaseUrl = (
    process.env.VITE_SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    'https://opfepmzewugjruxjedks.supabase.co'
  ).replace(/\/+$/, '');

  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    '';

  if (!supabaseKey || supabaseKey.includes('MY_SUPABASE')) {
    res.status(200).json({ skipped: true, reason: 'not_configured' });
    return;
  }

  try {
    let matchedRow: Record<string, unknown> | null = null;
    for (const candidate of candidates) {
      const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/increment_article_views`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        body: JSON.stringify({ article_slug: candidate }),
        signal: AbortSignal.timeout(8000),
      });

      if (!rpcRes.ok) {
        const errText = await rpcRes.text().catch(() => '');
        res.status(502).json({
          error: 'Gagal mencatat pembacaan artikel.',
          detail: errText.slice(0, 200),
        });
        return;
      }

      const payload = await rpcRes.json().catch(() => null);
      const row = (Array.isArray(payload) ? payload[0] : payload) as Record<string, unknown> | null;
      if (row) {
        matchedRow = row;
        break;
      }
    }

    if (!matchedRow) {
      res.status(200).json({ ok: true, updated: false, reason: 'not_found' });
      return;
    }

    const views = Number(matchedRow.views ?? 0);
    const legacyViews = Number(matchedRow.legacy_views ?? 0);
    const totalViews =
      matchedRow.total_views !== undefined && matchedRow.total_views !== null
        ? Number(matchedRow.total_views)
        : legacyViews + views;

    res.status(200).json({
      ok: true,
      updated: true,
      id: matchedRow.id ? String(matchedRow.id) : rawId || undefined,
      slug: matchedRow.slug ? String(matchedRow.slug) : rawSlug || undefined,
      views,
      legacyViews,
      totalViews,
    });
  } catch {
    res.status(502).json({ error: 'Gagal menghubungi server statistik.' });
  }
}
