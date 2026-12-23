export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Gunakan POST.' });

  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY belum diatur.' });

  const messages = req.body?.messages;
  if (!Array.isArray(messages) || !messages.length) {
    return res.status(400).json({ error: 'Pertanyaan kosong.' });
  }

  const contents = messages
    .filter(m => m && String(m.text ?? '').trim())
    .slice(-7)
    .map(m => ({
      role: m.role === 'model' ? 'model' : 'user',
      parts: [{ text: String(m.text).trim().slice(0, 4000) }]
    }));

  while (contents.length && contents[0].role !== 'user') contents.shift();
  while (contents.length && contents[contents.length - 1].role !== 'user') contents.pop();

  if (!contents.length) {
    return res.status(400).json({ error: 'Pertanyaan kosong.' });
  }

  const model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const thinkingLevel = model.includes('hydrogen') ? 'low' : 'minimal';

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: 'Kamu adalah Can.I.Ask, asisten AI yang ramah dan sigap. Jawab dalam bahasa yang sama dengan pengguna secara ringkas, jelas, langsung ke inti, dan tanpa format Markdown (jangan pakai tanda bintang atau pagar). Gunakan daftar bernomor sederhana jika menjelaskan langkah-langkah. Jika tidak yakin atau tidak tahu faktanya, katakan terus terang tanpa mengarang.'
          }]
        },
        contents,
        generationConfig: {
          thinkingConfig: { thinkingLevel },
          maxOutputTokens: 1024
        }
      })
    });

    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts
      ?.filter(p => !p.thought)
      .map(p => p.text || '')
      .join('')
      .trim();

    if (!r.ok || !text) {
      return res.status(502).json({ error: data.error?.message || 'Tidak ada jawaban.' });
    }

    res.status(200).json({ text });
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      return res.status(504).json({ error: 'Waktu tunggu habis, silakan coba lagi.' });
    }
    res.status(502).json({ error: 'Gagal menghubungi layanan AI.' });
  }
}
