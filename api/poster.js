function cleanSearchTitle(raw) {
  return String(raw || '')
    .replace(/\((?:[^)]*202\d[^)]*|parte\s*\d+|temp\.?\s*\d+|t\d+|s\d+)\)/gi, ' ')
    .replace(/[-–—:]\s*(?:temporada|season|parte|part|estágios|stages|arco|arc)\s*\d.*$/gi, ' ')
    .replace(/\b(?:T\d+|S\d+|Temporada\s*\d+|Season\s*\d+|Part\s*\d+|Parte\s*\d+)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJson(url, extraHeaders = {}) {
  const resp = await fetch(url, {
    headers: {
      'Accept': 'application/json',
      'User-Agent': 'StreamRadar/1.0',
      ...extraHeaders
    }
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} from ${new URL(url).hostname}`);
  }
  return resp.json();
}

async function fetchFromTMDB(query, type, tmdbKey) {
  if (!tmdbKey || !query) return null;
  const isBearer = tmdbKey.startsWith('eyJ') || tmdbKey.length > 60;
  const headers = isBearer ? { Authorization: `Bearer ${tmdbKey}` } : {};
  const keyParam = isBearer ? '' : `&api_key=${encodeURIComponent(tmdbKey)}`;
  const endpoint = type === 'filme' ? 'movie' : 'tv';
  const url = `https://api.themoviedb.org/3/search/${endpoint}?language=pt-BR&query=${encodeURIComponent(query)}&page=1${keyParam}`;
  const data = await fetchJson(url, headers);
  const hit = (data.results || []).find(r => r.backdrop_path || r.poster_path);
  if (!hit) return null;
  const imgUrl = hit.backdrop_path
    ? `https://image.tmdb.org/t/p/w780${hit.backdrop_path}`
    : (hit.poster_path ? `https://image.tmdb.org/t/p/w500${hit.poster_path}` : '');
  return {
    posterUrl: imgUrl,
    titlePt: type === 'filme' ? (hit.title || '') : (hit.name || ''),
    synopsis: hit.overview || '',
    source: 'tmdb'
  };
}

async function fetchFromJikan(query) {
  if (!query) return null;
  const url = `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&limit=1`;
  const data = await fetchJson(url);
  const hit = (data.data || [])[0];
  if (!hit) return null;
  const imgUrl = hit.images?.jpg?.large_image_url || hit.images?.jpg?.image_url || '';
  if (!imgUrl) return null;
  return {
    posterUrl: imgUrl,
    titlePt: '',
    synopsis: '',
    source: 'mal'
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=604800, stale-while-revalidate=2592000');
  const title = (req.query?.title || '').trim();
  const originalTitle = (req.query?.originalTitle || '').trim();
  const type = (req.query?.type || 'serie').trim().toLowerCase();
  if (!title) return res.status(400).json({ error: 'Missing title' });

  const tmdbKey = (process.env.TMDB_API_KEY || '').trim();
  const cleaned = cleanSearchTitle(title);
  const cleanedOrig = cleanSearchTitle(originalTitle);
  const errors = [];

  if (type === 'anime') {
    try {
      let result = await fetchFromJikan(cleaned);
      if (!result && cleanedOrig && cleanedOrig !== cleaned) {
        result = await fetchFromJikan(cleanedOrig);
      }
      if (result) return res.status(200).json(result);
    } catch (e) {
      errors.push('jikan: ' + (e?.message || String(e)));
    }
    try {
      let result = await fetchFromTMDB(cleaned, 'serie', tmdbKey);
      if (!result && cleanedOrig && cleanedOrig !== cleaned) {
        result = await fetchFromTMDB(cleanedOrig, 'serie', tmdbKey);
      }
      if (result) return res.status(200).json(result);
    } catch (e) {
      errors.push('tmdb: ' + (e?.message || String(e)));
    }
    return res.status(200).json({ posterUrl: '', source: errors.length ? 'error' : 'none', detail: errors.join(' | ') });
  }

  try {
    let result = await fetchFromTMDB(cleaned, type, tmdbKey);
    if (!result && cleanedOrig && cleanedOrig !== cleaned) {
      result = await fetchFromTMDB(cleanedOrig, type, tmdbKey);
    }
    if (result) return res.status(200).json(result);
    return res.status(200).json({ posterUrl: '', source: tmdbKey ? 'none' : 'missing_tmdb_key' });
  } catch (e) {
    return res.status(200).json({ posterUrl: '', source: 'error', detail: e?.message || String(e) });
  }
}
