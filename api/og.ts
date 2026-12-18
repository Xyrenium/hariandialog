import fs from 'node:fs';
import path from 'node:path';
import { buildOgMetadata, injectOgMetaIntoHtml } from './_ogHelper';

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

function getHeader(req: VercelReq, name: string): string {
  const val = req.headers?.[name];
  return Array.isArray(val) ? val[0] || '' : String(val || '');
}

function resolveRequestOrigin(req: VercelReq): string {
  const envOrigin = process.env.APP_URL?.trim();
  const host = getHeader(req, 'x-forwarded-host') || getHeader(req, 'host');
  const proto = getHeader(req, 'x-forwarded-proto') || 'https';
  if (host) {
    const cleanProto = proto.split(',')[0].trim() || 'https';
    const cleanHost = host.split(',')[0].trim();
    return `${cleanProto}://${cleanHost}`;
  }
  return envOrigin ? envOrigin.replace(/\/+$/, '') : 'https://hariandialog.co.id';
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
    artikelSlug = parsedUrl.searchParams.get('artikel') || '';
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
