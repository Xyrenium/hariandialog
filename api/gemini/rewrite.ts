import { GoogleGenAI } from '@google/genai';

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
      error: 'SERVICE_NOT_CONFIGURED',
      message: 'Layanan tulis ulang otomatis belum dikonfigurasi pada server.',
    });
    return;
  }

  const { title, subtitle, category, content } = req.body ?? {};
  if (typeof content !== 'string' || content.trim().length < 30) {
    res.status(400).json({
      error: 'INVALID_INPUT',
      message: 'Tempel atau tulis isi naskah berita minimal 30 karakter terlebih dahulu.',
    });
    return;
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
      res.status(502).json({
        error: 'EMPTY_REWRITE_RESPONSE',
        message: 'Layanan tulis ulang otomatis tidak mengembalikan hasil.',
      });
      return;
    }

    res.status(200).json({ rewrittenText: rawText });
  } catch {
    res.status(502).json({
      error: 'REWRITE_UPSTREAM_ERROR',
      message: 'Gagal memproses penulisan ulang naskah. Silakan coba beberapa saat lagi.',
    });
  }
}
