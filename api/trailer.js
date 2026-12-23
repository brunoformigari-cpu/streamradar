export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  const q = String(req.query.q || '').trim();
  const apiKey = process.env.YOUTUBE_API_KEY;

  if (!q) return res.status(400).json({ error: 'Missing query parameter q' });
  if (!apiKey) return res.status(503).json({ error: 'YOUTUBE_API_KEY not configured on server' });

  try {
    const url =
      'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=1&videoEmbeddable=true' +
      `&q=${encodeURIComponent(q)}&key=${encodeURIComponent(apiKey)}`;
    const r = await fetch(url);
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: data.error?.message || 'YouTube API error' });
    const videoId = data.items?.[0]?.id?.videoId || null;
    return res.status(200).json({ videoId });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
