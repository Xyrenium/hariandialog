interface VercelReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: { slug?: unknown; id?: unknown };
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

const BOT_UA_REGEX =
  /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|twitterbot|linkedinbot|discordbot|headlesschrome|lighthouse|pagespeed|curl|wget|python-requests|axios|go-http-client|googlebot|adsbot|mediapartners-google|yandex|baidu|duckduckbot|applebot|semrush|ahrefs/i;

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawUa = req.headers?.['user-agent'];
  const ua = Array.isArray(rawUa) ? rawUa[0] || '' : String(rawUa || '');
  if (BOT_UA_REGEX.test(ua)) {
    res.status(200).json({ skipped: true, reason: 'bot' });
    return;
  }

  const rawSlug = typeof req.body?.slug === 'string' ? req.body.slug.trim() : '';
  const rawId = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
  const targetKey = rawSlug || rawId;

  if (!targetKey) {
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
    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/increment_article_views`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      body: JSON.stringify({ article_slug: targetKey }),
      signal: AbortSignal.timeout(5000),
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
    const row = Array.isArray(payload) ? payload[0] : payload;
    if (!row) {
      res.status(200).json({ ok: true, updated: false });
      return;
    }

    const views = Number(row.views ?? 0);
    const legacyViews = Number(row.legacy_views ?? 0);
    const totalViews =
      row.total_views !== undefined && row.total_views !== null
        ? Number(row.total_views)
        : legacyViews + views;

    res.status(200).json({
      ok: true,
      updated: true,
      id: row.id ? String(row.id) : rawId || undefined,
      slug: row.slug ? String(row.slug) : rawSlug || undefined,
      views,
      legacyViews,
      totalViews,
    });
  } catch {
    res.status(502).json({ error: 'Gagal menghubungi server statistik.' });
  }
}
