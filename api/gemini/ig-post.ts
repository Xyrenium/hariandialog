import { GoogleGenAI, Type } from '@google/genai';

interface VercelReq {
  method?: string;
  body?: Record<string, unknown>;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error: 'GEMINI_API_KEY_NOT_CONFIGURED',
      message: 'GEMINI_API_KEY belum dikonfigurasi pada environment server.',
    });
    return;
  }

  const { title, category, content, summary } = req.body ?? {};
  if (
    typeof title !== 'string' ||
    !title.trim() ||
    (typeof content !== 'string' && typeof summary !== 'string')
  ) {
    res.status(400).json({
      error: 'INVALID_INPUT',
      message: 'Judul dan teks berita wajib diisi.',
    });
    return;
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
      res.status(502).json({
        error: 'EMPTY_AI_RESPONSE',
        message: 'Model Gemini tidak mengembalikan respons.',
      });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.status(200).json({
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
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Gagal menghubungi layanan Gemini API.';
    res.status(502).json({
      error: 'GEMINI_UPSTREAM_ERROR',
      message,
    });
  }
}
