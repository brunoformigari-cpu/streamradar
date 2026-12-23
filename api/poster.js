function buildSearchCandidates(title, originalTitle) {
  const seen = new Set();
  const out = [];
  const add = (s) => {
    const c = String(s || '').replace(/\s+/g, ' ').trim();
    if (c.length >= 2 && !seen.has(c.toLowerCase())) {
      seen.add(c.toLowerCase());
      out.push(c);
    }
  };

  const seasonParenRe = /\(([^)]*(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc|202\d|\d+[ªº])[^)]*)\)/gi;
  const cleanCore = (raw) => String(raw || '')
    .replace(seasonParenRe, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[-–—:]\s*(?:\d+[ªº]?\s*)?(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc)\b.*$/gi, ' ')
    .replace(/\b(?:T\d+|S\d+|\d+[ªº]\s*(?:temporada|temp\.?)|temporada\s*\d+|season\s*\d+|part\s*\d+|parte\s*\d+)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const parens = [...String(title || '').matchAll(/\(([^)]+)\)/g)].map(m => m[1].trim());
  const altTitles = parens.filter(
    p => !/(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc|202\d|\d+[ªº])/i.test(p) && p.length >= 3
  );

  const core = cleanCore(title);
  add(core);
  altTitles.forEach(add);
  if (originalTitle) add(cleanCore(originalTitle));

  if (core.includes(':')) {
    const parts = core.split(':').map(p => p.trim()).filter(p => p.length >= 3);
    if (parts.length >= 2) {
      add(parts[parts.length - 1]);
      add(parts[0]);
    }
  }
  return out;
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

function pickTmdbHit(results, type) {
  const list = results || [];
  if (type === 'filme') {
    return list.find(r => (r.media_type === 'movie' || !r.media_type) && (r.backdrop_path || r.poster_path))
      || list.find(r => r.backdrop_path || r.poster_path);
  }
  return list.find(r => (r.media_type === 'tv' || !r.media_type) && (r.backdrop_path || r.poster_path))
    || list.find(r => r.backdrop_path || r.poster_path);
}

async function fetchFromTMDB(query, endpoint, type, tmdbKey) {
  if (!tmdbKey || !query) return null;
  const isBearer = tmdbKey.startsWith('eyJ') || tmdbKey.length > 60;
  const headers = isBearer ? { Authorization: `Bearer ${tmdbKey}` } : {};
  const keyParam = isBearer ? '' : `&api_key=${encodeURIComponent(tmdbKey)}`;
  const url = `https://api.themoviedb.org/3/search/${endpoint}?language=pt-BR&query=${encodeURIComponent(query)}&page=1${keyParam}`;
  const data = await fetchJson(url, headers);
  const hit = pickTmdbHit(data.results, type);
  if (!hit) return null;
  const imgUrl = hit.backdrop_path
    ? `https://image.tmdb.org/t/p/w780${hit.backdrop_path}`
    : (hit.poster_path ? `https://image.tmdb.org/t/p/w500${hit.poster_path}` : '');
  if (!imgUrl) return null;
  return {
    posterUrl: imgUrl,
    titlePt: hit.title || hit.name || '',
    synopsis: hit.overview || '',
    source: 'tmdb'
  };
}

async function fetchFromAniList(query) {
  if (!query) return null;
  const gql = `query ($search: String) {
    Media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
      id
      title { romaji english }
      bannerImage
      coverImage { extraLarge large }
      description(asHtml: false)
      trailer { id site }
    }
  }`;
  const resp = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'User-Agent': 'StreamRadar/1.0' },
    body: JSON.stringify({ query: gql, variables: { search: query } })
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status} from graphql.anilist.co`);
  const data = await resp.json();
  const m = data?.data?.Media;
  if (!m) return null;
  const imgUrl = m.bannerImage || m.coverImage?.extraLarge || m.coverImage?.large || '';
  if (!imgUrl) return null;
  return {
    posterUrl: imgUrl,
    titlePt: '',
    synopsis: '',
    trailerId: m.trailer?.site === 'youtube' && m.trailer?.id ? m.trailer.id : '',
    source: 'anilist'
  };
}

async function fetchFromOMDb(query, type, omdbKey) {
  if (!omdbKey || !query) return null;
  const omdbType = type === 'filme' ? '&type=movie' : (type === 'serie' ? '&type=series' : '');
  const url = `https://www.omdbapi.com/?apikey=${encodeURIComponent(omdbKey)}&t=${encodeURIComponent(query)}${omdbType}`;
  const data = await fetchJson(url);
  if (!data || data.Response === 'False') return null;
  const imgUrl = data.Poster && data.Poster !== 'N/A' ? data.Poster : '';
  if (!imgUrl) return null;
  return {
    posterUrl: imgUrl,
    titlePt: '',
    synopsis: '',
    imdbRating: data.imdbRating && data.imdbRating !== 'N/A' ? data.imdbRating : '',
    source: 'omdb'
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

const PINNED_TMDB = {
  'criminal': { endpoint: 'tv', id: 243214 },
  'criminal: herança do crime': { endpoint: 'tv', id: 243214 },
  'criminal - herança do crime': { endpoint: 'tv', id: 243214 },
  'criminal heranca do crime': { endpoint: 'tv', id: 243214 },
  'criminal: heranca do crime': { endpoint: 'tv', id: 243214 },
  'criminal - heranca do crime': { endpoint: 'tv', id: 243214 },
  'vingadores: guerras secretas': { endpoint: 'movie', id: 1003598 },
  'avengers: secret wars': { endpoint: 'movie', id: 1003598 },
};

const TITLE_ALIASES = {
  'o senhor dos aneis: a cacada por gollum': ['The Lord of the Rings: The Hunt for Gollum', 'The Hunt for Gollum'],
  'a invocacao do mal: primeira comunhao': ['The Conjuring: First Communion', 'First Communion'],
  'vingadores: guerras secretas': ['Avengers: Secret Wars'],
  'interligados': ['Not Alone'],
  'a era do gelo: mundo de lava': ['Ice Age: Boiling Point'],
  'vermelho, branco e casamento real': ['Red, White & Royal Wedding'],
  'beekeeper 2: sem perdao': ['The Beekeeper 2'],
};

async function fetchPinnedTMDB(entry, tmdbKey) {
  if (!tmdbKey || !entry) return null;
  const isBearer = tmdbKey.startsWith('eyJ') || tmdbKey.length > 60;
  const headers = isBearer ? { Authorization: `Bearer ${tmdbKey}` } : {};
  const keyParam = isBearer ? '' : `?api_key=${encodeURIComponent(tmdbKey)}&language=pt-BR`;
  const url = isBearer
    ? `https://api.themoviedb.org/3/${entry.endpoint}/${entry.id}?language=pt-BR`
    : `https://api.themoviedb.org/3/${entry.endpoint}/${entry.id}${keyParam}`;
  const hit = await fetchJson(url, headers);
  const imgUrl = hit.backdrop_path
    ? `https://image.tmdb.org/t/p/w780${hit.backdrop_path}`
    : (hit.poster_path ? `https://image.tmdb.org/t/p/w500${hit.poster_path}` : '');
  if (!imgUrl) return null;
  return {
    posterUrl: imgUrl,
    titlePt: hit.title || hit.name || '',
    synopsis: hit.overview || '',
    source: 'tmdb'
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=604800, stale-while-revalidate=2592000');
  const title = (req.query?.title || '').trim();
  const originalTitle = (req.query?.originalTitle || '').trim();
  const type = (req.query?.type || 'serie').trim().toLowerCase();
  if (!title) return res.status(400).json({ error: 'Missing title' });

  const tmdbKey = (process.env.TMDB_API_KEY || '').trim();
  const omdbKey = (process.env.OMDB_API_KEY || '').trim();
  const aliasKey = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const extraAliases = TITLE_ALIASES[aliasKey] || [];
  const candidates = [...new Set([...extraAliases, ...buildSearchCandidates(title, originalTitle)])];
  const errors = [];

  // 0. Exact pinned TMDB ID for ambiguous titles (e.g. Criminal: Herança do Crime)
  const pinnedKey = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const pinnedEntry = PINNED_TMDB[title.toLowerCase().trim()] || PINNED_TMDB[pinnedKey];
  if (tmdbKey && pinnedEntry) {
    try {
      const hit = await fetchPinnedTMDB(pinnedEntry, tmdbKey);
      if (hit) return res.status(200).json(hit);
    } catch (e) {
      errors.push(`tmdb-pinned: ${e?.message || String(e)}`);
    }
  }

  // 1. TMDB first (fast, w780 landscape backdrops, works for movies, series AND most anime)
  if (tmdbKey) {
    const primaryEndpoint = type === 'filme' ? 'movie' : 'tv';
    for (const q of candidates) {
      try {
        const hit = await fetchFromTMDB(q, primaryEndpoint, type, tmdbKey);
        if (hit) return res.status(200).json(hit);
      } catch (e) {
        errors.push(`tmdb-${primaryEndpoint}: ${e?.message || String(e)}`);
      }
    }
    // Fallback to multi-search if primary type missed
    for (const q of candidates.slice(0, 2)) {
      try {
        const hit = await fetchFromTMDB(q, 'multi', type, tmdbKey);
        if (hit) return res.status(200).json(hit);
      } catch (e) {
        errors.push(`tmdb-multi: ${e?.message || String(e)}`);
      }
    }
  }

  // 2. Fallback to AniList (free, no key, crisp banners + YouTube trailers) then Jikan/MyAnimeList
  if (type === 'anime') {
    for (const q of candidates.slice(0, 2)) {
      try {
        const hit = await fetchFromAniList(q);
        if (hit) return res.status(200).json(hit);
      } catch (e) {
        errors.push(`anilist: ${e?.message || String(e)}`);
      }
    }
    for (const q of candidates.slice(0, 2)) {
      try {
        const hit = await fetchFromJikan(q);
        if (hit) return res.status(200).json(hit);
      } catch (e) {
        errors.push(`jikan: ${e?.message || String(e)}`);
      }
    }
  }

  // 3. Fallback to OMDb for movies/series when TMDB misses (optional OMDB_API_KEY)
  if (omdbKey && (type === 'filme' || type === 'serie')) {
    for (const q of candidates.slice(0, 2)) {
      try {
        const hit = await fetchFromOMDb(q, type, omdbKey);
        if (hit) return res.status(200).json(hit);
      } catch (e) {
        errors.push(`omdb: ${e?.message || String(e)}`);
      }
    }
  }

  return res.status(200).json({
    posterUrl: '',
    source: errors.length ? 'error' : (tmdbKey ? 'none' : 'missing_tmdb_key'),
    tried: candidates,
    detail: errors.slice(0, 2).join(' | ')
  });
}
