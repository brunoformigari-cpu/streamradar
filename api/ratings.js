function cleanTitle(raw) {
  return String(raw || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(?:t\d+|s\d+|\d+[ªº]?\s*(?:temporada|temp\.?)|temporada\s*\d+|season\s*\d+|part\s*\d+|parte\s*\d+)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  const omdbKey = (process.env.OMDB_API_KEY || '').trim();
  if (!omdbKey) {
    return res.status(200).json({ available: false, reason: 'missing_omdb_key' });
  }

  const title = cleanTitle(req.query?.title || '');
  const type = String(req.query?.type || '').toLowerCase();
  if (!title) return res.status(400).json({ error: 'Missing title' });

  const omdbType = type === 'filme' ? '&type=movie' : (type === 'serie' ? '&type=series' : '');
  try {
    const url = `https://www.omdbapi.com/?apikey=${encodeURIComponent(omdbKey)}&t=${encodeURIComponent(title)}${omdbType}`;
    const resp = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!resp.ok) return res.status(200).json({ available: false });
    const data = await resp.json();
    if (!data || data.Response === 'False') return res.status(200).json({ available: false });

    const rating = data.imdbRating && data.imdbRating !== 'N/A' ? data.imdbRating : '';
    const rated = data.Rated && data.Rated !== 'N/A' ? data.Rated : '';
    const runtime = data.Runtime && data.Runtime !== 'N/A' ? data.Runtime : '';
    const imdbId = data.imdbID && data.imdbID !== 'N/A' ? data.imdbID : '';
    const poster = data.Poster && data.Poster !== 'N/A' ? data.Poster : '';

    return res.status(200).json({
      available: Boolean(rating || rated || runtime || poster),
      imdbRating: rating,
      imdbVotes: data.imdbVotes && data.imdbVotes !== 'N/A' ? data.imdbVotes : '',
      rated,
      runtime,
      imdbId,
      poster,
      source: 'omdb'
    });
  } catch (e) {
    return res.status(200).json({ available: false });
  }
}
