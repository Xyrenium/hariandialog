import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import net from 'node:net';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { buildOgMetadata, extractSlugFromPath, injectOgMetaIntoHtml } from './api/og.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MAX_PROXY_IMAGE_BYTES = 10 * 1024 * 1024;

function isBlockedImageHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }

  if (net.isIPv4(host)) {
    const [a, b] = host.split('.').map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }

  if (net.isIPv6(host)) {
    if (
      host === '::' ||
      host === '::1' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80')
    ) {
      return true;
    }
  }

  return false;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Ensure /admindialog routes are never indexed by search engines
  app.use((req, res, next) => {
    if (/^\/admindialog(?:\/|$)/i.test(req.path)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
    }
    next();
  });

  // Health check endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'harian-dialog-cms' });
  });

  // Google AdSense ads.txt (always served as text/plain, never rewritten to HTML)
  app.get('/ads.txt', (_req, res) => {
    const adsTxtPath = path.resolve(__dirname, 'public', 'ads.txt');
    const fallback = 'google.com, pub-4453651327521844, DIRECT, f08c47fec0942fa0\n';
    try {
      const content = fs.existsSync(adsTxtPath)
        ? fs.readFileSync(adsTxtPath, 'utf8')
        : fallback;
      res
        .status(200)
        .set({
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        })
        .send(content);
    } catch {
      res
        .status(200)
        .set({ 'Content-Type': 'text/plain; charset=utf-8' })
        .send(fallback);
    }
  });

  // Public client configuration (never exposes private service_role or Gemini keys)
  app.get('/api/public-config', (_req, res) => {
    const supabaseUrl =
      process.env.VITE_SUPABASE_URL?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
      process.env.SUPABASE_URL?.trim() ||
      'https://opfepmzewugjruxjedks.supabase.co';
    const supabaseAnonKey =
      process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
      process.env.SUPABASE_ANON_KEY?.trim() ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
      '';

    res.json({
      supabaseUrl,
      supabaseAnonKey,
      supabaseConfigured: Boolean(
        supabaseUrl && supabaseAnonKey && !supabaseAnonKey.includes('MY_SUPABASE')
      ),
    });
  });

  // Atomic view counter endpoint calling Supabase RPC `increment_article_views`
  app.post('/api/articles/view', async (req, res) => {
    const ua = String(req.headers['user-agent'] || '').trim();
    const knownCrawlerRegex =
      /googlebot|adsbot|mediapartners-google|apis-google|google-inspectiontool|storebot-google|bingbot|bingpreview|msnbot|adidxbot|facebookexternalhit|facebot|meta-externalagent|meta-externalfetcher|telegrambot|twitterbot|linkedinbot|discordbot|slackbot|skypeuripreview|pinterestbot|redditbot|vkshare|embedly|duckduckbot|yandex(?:bot|images|media)?|baiduspider|applebot|slurp|sogou|exabot|ia_archiver|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|gptbot|oai-searchbot|claudebot|anthropic-ai|perplexitybot|headlesschrome|phantomjs|slimerjs|puppeteer|playwright|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|curl\/|wget\/|python-requests|python-urllib|axios\/|go-http-client|node-fetch|undici|java\/|okhttp|libwww-perl|\b(?:web)?crawler\b|\bspider\b|\bscraper\b/i;
    const messagingPreviewRegex = /(?:whatsapp|telegram|line|viber|instagram)\//i;
    const isBot =
      Boolean(ua) &&
      (knownCrawlerRegex.test(ua) ||
        (messagingPreviewRegex.test(ua) && !/mozilla\/5\.0/i.test(ua)));

    if (isBot) {
      return res.status(200).json({ skipped: true, reason: 'bot' });
    }

    const rawSlug = typeof req.body?.slug === 'string' ? req.body.slug.trim() : '';
    const rawId = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
    let decodedSlug = rawSlug;
    if (rawSlug.includes('%')) {
      try {
        decodedSlug = decodeURIComponent(rawSlug).trim();
      } catch {
        decodedSlug = rawSlug;
      }
    }
    const candidates = Array.from(
      new Set([rawSlug, decodedSlug, rawId].filter((v) => Boolean(v)))
    );
    if (candidates.length === 0) {
      return res.status(400).json({ error: 'Slug atau ID artikel wajib diisi.' });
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
      return res.status(200).json({ skipped: true, reason: 'not_configured' });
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
          return res.status(502).json({
            error: 'Gagal mencatat pembacaan artikel.',
            detail: errText.slice(0, 200),
          });
        }

        const payload = await rpcRes.json().catch(() => null);
        const row = (Array.isArray(payload) ? payload[0] : payload) as Record<string, unknown> | null;
        if (row) {
          matchedRow = row;
          break;
        }
      }

      if (!matchedRow) {
        return res.status(200).json({ ok: true, updated: false, reason: 'not_found' });
      }

      const views = Number(matchedRow.views ?? 0);
      const legacyViews = Number(matchedRow.legacy_views ?? 0);
      const totalViews =
        matchedRow.total_views !== undefined && matchedRow.total_views !== null
          ? Number(matchedRow.total_views)
          : legacyViews + views;

      return res.status(200).json({
        ok: true,
        updated: true,
        id: matchedRow.id ? String(matchedRow.id) : rawId || undefined,
        slug: matchedRow.slug ? String(matchedRow.slug) : rawSlug || undefined,
        views,
        legacyViews,
        totalViews,
      });
    } catch {
      return res.status(502).json({ error: 'Gagal menghubungi server statistik.' });
    }
  });

  // Same-origin image proxy for Canvas PNG export of external article background photos
  app.get('/api/proxy-image', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      return res.status(400).json({ error: 'Parameter url wajib diisi.' });
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: 'URL gambar tidak valid.' });
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return res.status(400).json({ error: 'Protokol URL tidak didukung.' });
    }

    if (isBlockedImageHost(parsed.hostname)) {
      return res.status(403).json({ error: 'Host gambar tidak diizinkan.' });
    }

    const extractDriveIdFromUrl = (u: URL): string | null => {
      const host = u.hostname.toLowerCase().replace(/^www\./, '');
      if (
        host !== 'drive.google.com' &&
        host !== 'docs.google.com' &&
        host !== 'drive.usercontent.google.com' &&
        host !== 'lh3.googleusercontent.com'
      ) {
        return null;
      }
      if (host === 'lh3.googleusercontent.com') {
        const m = u.pathname.match(/^\/d\/([a-zA-Z0-9_-]{10,})/);
        return m?.[1] || null;
      }
      const fileMatch = u.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
      if (fileMatch?.[1]) return fileMatch[1];
      const dMatch = u.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
      if (dMatch?.[1]) return dMatch[1];
      const qId = u.searchParams.get('id');
      return qId && /^[a-zA-Z0-9_-]{10,}$/.test(qId.trim()) ? qId.trim() : null;
    };

    try {
      const baseHeaders = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
      };

      const driveId = extractDriveIdFromUrl(parsed);
      const fetchTargets = driveId
        ? [
            `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=w1600`,
            `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`,
            `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1600`,
          ]
        : [parsed.toString()];

      let upstream: globalThis.Response | null = null;
      let resolvedContentType = '';

      for (const targetUrl of fetchTargets) {
        let candidateRes = await fetch(targetUrl, {
          headers: baseHeaders,
          redirect: 'follow',
          signal: AbortSignal.timeout(10000),
        });

        if (!candidateRes.ok && (candidateRes.status === 403 || candidateRes.status === 406)) {
          candidateRes = await fetch(targetUrl, {
            headers: {
              ...baseHeaders,
              Referer: `${new URL(targetUrl).origin}/`,
            },
            redirect: 'follow',
            signal: AbortSignal.timeout(10000),
          });
        }

        if (!candidateRes.ok) continue;
        const ct = (candidateRes.headers.get('content-type') || '').toLowerCase();
        const looksLikeExt = /\.(png|jpe?g|webp|gif|avif|bmp|svg)(\?|#|$)/i.test(
          new URL(targetUrl).pathname
        );
        if (ct.startsWith('image/') || (!driveId && looksLikeExt)) {
          upstream = candidateRes;
          resolvedContentType = ct;
          break;
        }
      }

      if (!upstream) {
        return res
          .status(415)
          .json({ error: 'Konten bukan file gambar yang valid atau akses Google Drive masih privat.' });
      }

      const contentType = resolvedContentType;

      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_PROXY_IMAGE_BYTES) {
        return res.status(413).json({ error: 'Ukuran gambar melebihi batas.' });
      }

      res.setHeader(
        'Content-Type',
        contentType.startsWith('image/') ? contentType : 'image/jpeg'
      );
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.status(200).send(Buffer.from(arrayBuffer));
    } catch {
      return res.status(502).json({ error: 'Gagal memuat gambar.' });
    }
  });

  // Server-side Gemini API route for IG Post Generator
  app.post('/api/gemini/ig-post', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.status(503).json({
        error: 'SERVICE_NOT_CONFIGURED',
        message: 'Layanan generator otomatis belum dikonfigurasi pada server.',
      });
    }

    const { title, category, content, summary } = req.body ?? {};
    if (
      typeof title !== 'string' ||
      !title.trim() ||
      (typeof content !== 'string' && typeof summary !== 'string')
    ) {
      return res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Judul dan teks berita wajib diisi.',
      });
    }

    const safeTitle = title.trim().slice(0, 300);
    const safeCategory =
      typeof category === 'string' && category.trim()
        ? category.trim().slice(0, 60)
        : 'NASIONAL';
    const sourceBody = (
      typeof content === 'string' && content.trim()
        ? content
        : typeof summary === 'string'
        ? summary
        : ''
    )
      .trim()
      .slice(0, 4000);

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `Anda adalah editor media sosial senior portal berita nasional Harian Dialog (hariandialog.co.id).
Buat konten Instagram Carousel dalam Bahasa Indonesia yang tajam, jurnalistik, dan menarik pembaca muda berdasarkan berita berikut:

Kategori: ${safeCategory}
Judul: ${safeTitle}
Isi Berita:
${sourceBody}

Ketentuan:
1. visualHeadline: Headline cover IG maksimal 10-12 kata, padat, tegas, tanpa clickbait berlebihan.
2. keyPoints: Tepat 3 poin fakta inti singkat (masing-masing maksimal 18 kata) untuk slide carousel kedua.
3. caption: Caption Instagram informatif 2-3 paragraf singkat dengan ajakan membaca lengkap di hariandialog.co.id.
4. hashtags: 6 sampai 8 hashtag relevan Bahasa Indonesia (diawali tanda #).`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              visualHeadline: { type: Type.STRING },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              caption: { type: Type.STRING },
              hashtags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['visualHeadline', 'keyPoints', 'caption', 'hashtags'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'EMPTY_GENERATOR_RESPONSE',
          message: 'Layanan generator otomatis tidak mengembalikan respons.',
        });
      }

      const parsed = JSON.parse(rawText);
      return res.json({
        source: 'gemini',
        visualHeadline:
          typeof parsed.visualHeadline === 'string' ? parsed.visualHeadline : safeTitle,
        keyPoints: Array.isArray(parsed.keyPoints)
          ? parsed.keyPoints.slice(0, 3).map(String)
          : [],
        caption: typeof parsed.caption === 'string' ? parsed.caption : '',
        hashtags: Array.isArray(parsed.hashtags)
          ? parsed.hashtags.map(String)
          : [],
      });
    } catch {
      return res.status(502).json({
        error: 'GENERATOR_UPSTREAM_ERROR',
        message: 'Gagal memproses generator konten otomatis.',
      });
    }
  });

  // Server-side AI news rewrite (paraphrase) route via Interactions API
  app.post('/api/gemini/rewrite', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.status(503).json({
        error: 'SERVICE_NOT_CONFIGURED',
        message: 'Layanan tulis ulang otomatis belum dikonfigurasi pada server.',
      });
    }

    const { title, subtitle, category, content } = req.body ?? {};
    if (typeof content !== 'string' || content.trim().length < 30) {
      return res.status(400).json({
        error: 'INVALID_INPUT',
        message: 'Tempel atau tulis isi naskah berita minimal 30 karakter terlebih dahulu.',
      });
    }

    const safeTitle = typeof title === 'string' ? title.trim().slice(0, 300) : '';
    const safeSubtitle = typeof subtitle === 'string' ? subtitle.trim().slice(0, 300) : '';
    const safeCategory =
      typeof category === 'string' && category.trim() ? category.trim().slice(0, 60) : '';
    const sourceBody = content.trim().slice(0, 12000);

    const contextParts: string[] = [];
    if (safeCategory) contextParts.push(`Kategori: ${safeCategory}`);
    if (safeSubtitle) contextParts.push(`Subjudul: ${safeSubtitle}`);
    if (safeTitle) contextParts.push(`Judul: ${safeTitle}`);

    const promptInput = `${
      contextParts.length > 0 ? `${contextParts.join('\n')}\n\n` : ''
    }Naskah sumber untuk ditulis ulang (parafrase):\n${sourceBody}`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'Anda adalah editor redaksi senior portal berita nasional Indonesia. Tugas Anda adalah menulis ulang (parafrase) naskah berita sumber menjadi artikel jurnalistik berbahasa Indonesia yang segar, orisinal, lugas, objektif, dan sesuai kaidah EYD/PUEBI. Pertahankan 100% seluruh fakta, angka, tanggal, lokasi, nama tokoh, lembaga, dan inti kutipan secara akurat tanpa menambah informasi atau opini baru. Susun output langsung berupa beberapa paragraf berita yang dipisahkan dengan satu baris kosong, tanpa menulis ulang judul, tanpa catatan pembuka/penutup, dan tanpa format markdown (tanpa tanda ** atau #).',
        input: promptInput,
        store: false,
      });

      const rawText = (interaction.output_text ?? '')
        .replace(/^```[\w-]*\n?/i, '')
        .replace(/\n?```$/i, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (!rawText) {
        return res.status(502).json({
          error: 'EMPTY_REWRITE_RESPONSE',
          message: 'Layanan tulis ulang otomatis tidak mengembalikan hasil.',
        });
      }

      return res.json({ rewrittenText: rawText });
    } catch {
      return res.status(502).json({
        error: 'REWRITE_UPSTREAM_ERROR',
        message: 'Gagal memproses penulisan ulang naskah. Silakan coba beberapa saat lagi.',
      });
    }
  });

  const resolveServerOrigin = (req: express.Request): string => {
    const envAppUrl = process.env.APP_URL?.trim();
    if (envAppUrl) return envAppUrl.replace(/\/+$/, '');
    const protoHeader = req.headers['x-forwarded-proto'];
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
    const proto = (Array.isArray(protoHeader) ? protoHeader[0] : protoHeader || req.protocol || 'http')
      .split(',')[0]
      .trim();
    const host = (Array.isArray(hostHeader) ? hostHeader[0] : hostHeader || `localhost:${PORT}`)
      .split(',')[0]
      .trim();
    return `${proto}://${host}`;
  };

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(async (req, res, next) => {
      const accept = String(req.headers.accept || '');
      const ua = String(req.headers['user-agent'] || '');
      const isHtmlPage =
        req.method === 'GET' &&
        !req.path.startsWith('/api/') &&
        !req.path.startsWith('/@') &&
        !req.path.startsWith('/src/') &&
        !req.path.startsWith('/node_modules/') &&
        !/\.[a-z0-9]{2,6}$/i.test(req.path) &&
        (typeof req.query.artikel === 'string' ||
          /^\/artikel\/[^/]+/i.test(req.path) ||
          accept.includes('text/html') ||
          /WhatsApp|facebookexternalhit|TelegramBot|Twitterbot|LinkedInBot|Slackbot|Discordbot/i.test(
            ua
          ));

      if (!isHtmlPage) {
        return next();
      }

      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const rawTemplate = fs.readFileSync(indexPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const artikelSlug =
          (typeof req.query.artikel === 'string' ? req.query.artikel : '') ||
          extractSlugFromPath(req.path);
        const meta = await buildOgMetadata(
          resolveServerOrigin(req),
          artikelSlug,
          req.path
        );
        const htmlWithOg = injectOgMetaIntoHtml(transformed, meta);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(htmlWithOg);
      } catch {
        return next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const distIndexPath = path.join(distPath, 'index.html');
    app.use(express.static(distPath, { index: false }));
    app.get('*', async (req, res) => {
      try {
        const rawHtml = fs.readFileSync(distIndexPath, 'utf8');
        const artikelSlug =
          (typeof req.query.artikel === 'string' ? req.query.artikel : '') ||
          extractSlugFromPath(req.path);
        const meta = await buildOgMetadata(
          resolveServerOrigin(req),
          artikelSlug,
          req.path
        );
        const htmlWithOg = injectOgMetaIntoHtml(rawHtml, meta);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(htmlWithOg);
      } catch {
        res.sendFile(distIndexPath);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Harian Dialog server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
