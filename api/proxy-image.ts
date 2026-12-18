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

function extractDriveIdFromUrl(parsed: URL): string | null {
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
}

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

    let upstream: Response | null = null;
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
      res.status(415).json({ error: 'Konten bukan file gambar yang valid atau akses Google Drive masih privat.' });
      return;
    }

    const contentType = resolvedContentType;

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
