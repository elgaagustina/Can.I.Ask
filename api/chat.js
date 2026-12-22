export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Gunakan POST.' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY belum diatur.' });
  const messages = req.body?.messages;
  if (!Array.isArray(messages) || !messages.length) return res.status(400).json({ error: 'Pertanyaan kosong.' });
  const contents = messages.slice(-9).map(m => ({
    role: m.role === 'model' ? 'model' : 'user',
    parts: [{ text: String(m.text).slice(0, 4000) }]
  }));
  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Kamu TanyaAja, asisten AI yang ramah. Jawab dalam bahasa pengguna, ringkas dan jelas, tanpa Markdown. Jika tidak yakin, katakan terus terang.' }] },
        contents
      })
    });
    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('');
    if (!r.ok || !text) return res.status(502).json({ error: data.error?.message || 'Tidak ada jawaban.' });
    res.status(200).json({ text });
  } catch {
    res.status(502).json({ error: 'Gagal menghubungi layanan AI.' });
  }
}
