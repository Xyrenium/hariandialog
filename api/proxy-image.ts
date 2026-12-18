import net from 'node:net';

interface VercelReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
  send: (body: Buffer) => void;
  setHeader: (name: string, value: string) => void;
}

function isBlockedHost(hostname: string): boolean {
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
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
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

const MAX_BYTES = 10 * 1024 * 1024;

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawParam = req.query?.url;
  const rawUrl = Array.isArray(rawParam) ? rawParam[0] : rawParam;
  if (!rawUrl || typeof rawUrl !== 'string') {
    res.status(400).json({ error: 'Parameter url wajib diisi.' });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    res.status(400).json({ error: 'URL gambar tidak valid.' });
    return;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    res.status(400).json({ error: 'Protokol URL tidak didukung.' });
    return;
  }

  if (isBlockedHost(parsed.hostname)) {
    res.status(403).json({ error: 'Host gambar tidak diizinkan.' });
    return;
  }

  try {
    const baseHeaders = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
    };
    let upstream = await fetch(parsed.toString(), {
      headers: baseHeaders,
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });

    if (!upstream.ok && (upstream.status === 403 || upstream.status === 406)) {
      upstream = await fetch(parsed.toString(), {
        headers: {
          ...baseHeaders,
          Referer: `${parsed.origin}/`,
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(10000),
      });
    }

    if (!upstream.ok) {
      res.status(502).json({ error: 'Gagal mengunduh gambar dari sumber.' });
      return;
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const looksLikeImageExt = /\.(png|jpe?g|webp|gif|avif|bmp|svg)(\?|#|$)/i.test(
      parsed.pathname
    );
    if (!contentType.startsWith('image/') && !looksLikeImageExt) {
      res.status(415).json({ error: 'Konten bukan file gambar yang valid.' });
      return;
    }

    const arrayBuffer = await upstream.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_BYTES) {
      res.status(413).json({ error: 'Ukuran gambar melebihi batas.' });
      return;
    }

    res.setHeader(
      'Content-Type',
      contentType.startsWith('image/') ? contentType : 'image/jpeg'
    );
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(200).send(Buffer.from(arrayBuffer));
  } catch {
    res.status(502).json({ error: 'Gagal memuat gambar.' });
  }
}
