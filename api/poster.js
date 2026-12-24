function normKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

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

  const seasonParenRe = /\(([^)]*(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc|reboot|spin-?off|202\d|\d+[ªº])[^)]*)\)/gi;
  const cleanCore = (raw) => String(raw || '')
    .replace(seasonParenRe, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[-–—:]\s*(?:\d+[ªº]?\s*)?(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc)\b.*$/gi, ' ')
    .replace(/\b(?:T\d+|S\d+|\d+[ªº]\s*(?:temporada|temp\.?)|temporada\s*\d+|season\s*\d+|part\s*\d+|parte\s*\d+)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const parens = [...String(title || '').matchAll(/\(([^)]+)\)/g)].map(m => m[1].trim());
  const altTitles = parens.filter(
    p => !/(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc|reboot|spin-?off|202\d|\d+[ªº])/i.test(p) && p.length >= 3
  );

  // Prefer explicit originalTitle first when available (most accurate on TMDB/OMDb)
  if (originalTitle) add(cleanCore(originalTitle));
  altTitles.forEach(add);
  const core = cleanCore(title);
  add(core);

  if (core.includes(':')) {
    const parts = core.split(':').map(p => p.trim()).filter(p => p.length >= 4);
    if (parts.length >= 2) {
      add(parts[0]);
      add(parts[parts.length - 1]);
    }
  }
  return out;
}

const PINNED_TMDB = {
  'criminal': { endpoint: 'tv', id: 243214 },
  'criminal heranca do crime': { endpoint: 'tv', id: 243214 },
  'vingadores guerras secretas': { endpoint: 'movie', id: 1003598 },
  'avengers secret wars': { endpoint: 'movie', id: 1003598 },
};

const TITLE_ALIASES = {
  'o senhor dos aneis a cacada por gollum': ['The Lord of the Rings: The Hunt for Gollum', 'The Hunt for Gollum'],
  'a invocacao do mal primeira comunhao': ['The Conjuring: First Communion'],
  'vingadores guerras secretas': ['Avengers: Secret Wars'],
  'interligados': ['Not Alone'],
  'a era do gelo mundo de lava': ['Ice Age: Boiling Point'],
  'vermelho branco e casamento real': ['Red, White & Royal Wedding'],
  'beekeeper 2 sem perdao': ['The Beekeeper 2'],
  'o assalto': ['The Take'],
  'vestigios': ['Remain'],
  'panico calculado': ['Panic Carefully'],
  'adultos': ['Grown Ups'],
  'delirio': ['Portraits of Delusion'],
  'acima de qualquer suspeita': ['Presumed Innocent'],
  'o exorcista martires': ['The Exorcist: Martyrs'],
  'anjos da lei 3': ['24 Jump Street'],
  'narnia o sobrinho do mago': ["The Magician's Nephew", 'Narnia: The Magician\'s Nephew'],
  'homem aranha alem do aranhaverso': ['Spider-Man: Beyond the Spider-Verse'],
  'como treinar o seu dragao 2': ['How to Train Your Dragon 2'],
  'um lugar silencioso parte iii': ['A Quiet Place Part III'],
  'a mumia o livro dos mortos': ['The Mummy: Book of the Dead'],
  'as tartarugas ninja caos mutante 2': ['Teenage Mutant Ninja Turtles: Mutant Mayhem 2'],
  'a ressurreicao de cristo parte 1': ['The Resurrection of the Christ: Part One'],
  'superman o homem do amanha': ['Superman: Man of Tomorrow', 'Man of Tomorrow'],
  'o homem do amanha': ['Man of Tomorrow', 'Superman: Man of Tomorrow'],
  'o verao que mudou minha vida o filme': ['The Summer I Turned Pretty: The Movie'],
  'the summer i turned pretty the movie': ['The Summer I Turned Pretty: The Movie'],
  'melhor do que nos filmes': ['Better Than the Movies'],
  'diarios de uma apotecaria': ['The Apothecary Diaries'],
  'frieren e a jornada para o alem': ["Frieren: Beyond Journey's End"],
  'o problema dos 3 corpos': ['3 Body Problem'],
  'o cavaleiro dos sete reinos': ['A Knight of the Seven Kingdoms'],
  'o dono de kingstown': ['Mayor of Kingstown'],
  'o dia': ['The Day'],
  'samurai de olhos azuis': ['Blue Eye Samurai'],
  'invencivel': ['Invincible'],
  'muito esforcado': ['Overcompensating'],
  'demolidor renascido': ['Daredevil: Born Again'],
  'o agente noturno': ['The Night Agent'],
  'manual de assassinato para boas garotas': ["A Good Girl's Guide to Murder"],
  'xogum a gloriosa saga do japao': ['Shogun'],
  'ruptura': ['Severance'],
  'wandinha': ['Wednesday'],
  'o estudio': ['The Studio'],
  'rivalidade ardente': ['Heated Rivalry'],
  'seu amigao da vizinhanca homem aranha': ['Your Friendly Neighborhood Spider-Man'],
  'a guerra entre a terra e o mar': ['The War Between the Land and the Sea'],
  'mashle magia e musculos': ['MASHLE: Magic and Muscles'],
};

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

function isReturningSeries(tag) {
  const t = String(tag || '').toLowerCase();
  if (/temporada\s*[2-9]|temp\.?\s*[2-9]|temporada\s*final|s[2-9]|t[2-9]/i.test(t)) return true;
  return false;
}

function titleSimScore(candNorm, hitNorm) {
  if (!candNorm || !hitNorm) return 0;
  if (candNorm === hitNorm) return 50;
  if (hitNorm.startsWith(candNorm + ' ') || candNorm.startsWith(hitNorm + ' ')) return 35;
  const ct = candNorm.split(/\s+/).filter(w => w.length >= 2);
  const ht = new Set(hitNorm.split(/\s+/).filter(w => w.length >= 2));
  if (!ct.length) return 0;
  const matched = ct.filter(w => ht.has(w)).length;
  const ratio = matched / ct.length;
  if (ratio >= 0.8) return 28;
  if (ratio >= 0.5) return 15;
  return -25;
}

function scoreTmdbHit(hit, candidates, type, targetYear, tag) {
  const img = hit.backdrop_path || hit.poster_path;
  if (!img) return -999;

  // Strict media_type filter (never mix movie and tv!)
  if (hit.media_type) {
    if (type === 'filme' && hit.media_type !== 'movie') return -999;
    if ((type === 'serie' || type === 'anime') && hit.media_type !== 'tv') return -999;
  }

  const hitTitle = normKey(hit.title || hit.name || '');
  const hitOrig = normKey(hit.original_title || hit.original_name || '');
  let bestTitleScore = -25;
  for (const c of candidates) {
    const cn = normKey(c);
    const s = Math.max(titleSimScore(cn, hitTitle), titleSimScore(cn, hitOrig));
    if (s > bestTitleScore) bestTitleScore = s;
  }
  if (bestTitleScore < 0) return -999;

  let score = bestTitleScore;
  if (hit.backdrop_path) score += 12;

  const dateStr = hit.release_date || hit.first_air_date || '';
  const hitYear = dateStr ? parseInt(dateStr.slice(0, 4), 10) : 0;
  const returning = type !== 'filme' && isReturningSeries(tag);

  if (targetYear && hitYear) {
    const diff = Math.abs(hitYear - targetYear);
    if (diff === 0) {
      score += 65;
    } else if (diff === 1) {
      score += 35;
    } else if (type === 'filme') {
      // Strictly penalize old movies when looking for a 2027 cinema/streaming release!
      if (hitYear < targetYear - 2) return -999;
      score -= 40;
    } else if (!returning && hitYear < targetYear - 1) {
      // For a brand-new Season 1 series (especially generic titles like "O Dia"/"The Day"), reject old series!
      return -999;
    }
  } else if (!returning && hitYear && hitYear < 2025) {
    // Even without an explicit date, never return ancient movies or Season 1 shows for our 2026/2027 tracker!
    return -999;
  }

  if (hit.popularity) score += Math.min(10, Math.log10(hit.popularity + 1) * 4);
  return score;
}

function pickBestTmdbHit(results, candidates, type, targetYear, tag) {
  let best = null;
  let bestScore = -100;
  for (const hit of (results || [])) {
    const s = scoreTmdbHit(hit, candidates, type, targetYear, tag);
    if (s > bestScore) {
      bestScore = s;
      best = hit;
    }
  }
  return bestScore >= 10 ? best : null;
}

async function fetchFromTMDB(query, endpoint, type, tmdbKey, candidates, targetYear, tag, withYearParam) {
  if (!tmdbKey || !query) return null;
  const isBearer = tmdbKey.startsWith('eyJ') || tmdbKey.length > 60;
  const headers = isBearer ? { Authorization: `Bearer ${tmdbKey}` } : {};
  const keyParam = isBearer ? '' : `&api_key=${encodeURIComponent(tmdbKey)}`;
  let yearParam = '';
  if (withYearParam && targetYear) {
    if (endpoint === 'movie') yearParam = `&primary_release_year=${targetYear}`;
    else if (endpoint === 'tv' && !isReturningSeries(tag)) yearParam = `&first_air_date_year=${targetYear}`;
  }
  const url = `https://api.themoviedb.org/3/search/${endpoint}?language=pt-BR&query=${encodeURIComponent(query)}${yearParam}&page=1${keyParam}`;
  const data = await fetchJson(url, headers);
  const hit = pickBestTmdbHit(data.results, candidates, type, targetYear, tag);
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

async function fetchFromAniList(query) {
  if (!query) return null;
  const gql = `query ($search: String) {
    Media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
      id
      title { romaji english }
      bannerImage
      coverImage { extraLarge large }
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

async function fetchFromOMDb(query, type, targetYear, omdbKey, tag) {
  if (!omdbKey || !query) return null;
  const returning = type !== 'filme' && isReturningSeries(tag);
  const omdbType = type === 'filme' ? '&type=movie' : (type === 'serie' ? '&type=series' : '');
  const yearParam = (targetYear && (type === 'filme' || (type === 'serie' && !returning))) ? `&y=${targetYear}` : '';
  const url = `https://www.omdbapi.com/?apikey=${encodeURIComponent(omdbKey)}&t=${encodeURIComponent(query)}${omdbType}${yearParam}`;
  const data = await fetchJson(url);
  if (!data || data.Response === 'False') return null;
  const imgUrl = data.Poster && data.Poster !== 'N/A' ? data.Poster : '';
  if (!imgUrl) return null;
  // Guard against old movies or old Season 1 series even in OMDb
  if ((type === 'filme' || (type === 'serie' && !returning)) && targetYear && data.Year) {
    const dy = parseInt(String(data.Year).slice(0, 4), 10);
    if (dy && Math.abs(dy - targetYear) > 1) return null;
  }
  return {
    posterUrl: imgUrl,
    titlePt: '',
    synopsis: '',
    imdbRating: data.imdbRating && data.imdbRating !== 'N/A' ? data.imdbRating : '',
    source: 'omdb'
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=604800, stale-while-revalidate=2592000');
  const title = (req.query?.title || '').trim();
  const originalTitle = (req.query?.originalTitle || '').trim();
  const type = (req.query?.type || 'serie').trim().toLowerCase();
  const tag = (req.query?.tag || '').trim();
  const rawYear = String(req.query?.year || '').replace(/\D/g, '').slice(0, 4);
  const targetYear = rawYear ? parseInt(rawYear, 10) : 2027;
  if (!title) return res.status(400).json({ error: 'Missing title' });

  const tmdbKey = (process.env.TMDB_API_KEY || '').trim();
  const omdbKey = (process.env.OMDB_API_KEY || '').trim();
  const nkTitle = normKey(title);
  const extraAliases = TITLE_ALIASES[nkTitle] || [];
  const candidates = [...new Set([...extraAliases, ...buildSearchCandidates(title, originalTitle)])];
  const errors = [];

  // 0. Exact pinned TMDB ID for ambiguous titles
  const pinnedEntry = PINNED_TMDB[nkTitle] || PINNED_TMDB[normKey(originalTitle)];
  if (tmdbKey && pinnedEntry) {
    try {
      const hit = await fetchPinnedTMDB(pinnedEntry, tmdbKey);
      if (hit) return res.status(200).json(hit);
    } catch (e) {
      errors.push(`tmdb-pinned: ${e?.message || String(e)}`);
    }
  }

  // 1. TMDB strictly typed ('movie' for filme, 'tv' for serie/anime) — year-filtered FIRST, then scored fallback
  if (tmdbKey) {
    const primaryEndpoint = type === 'filme' ? 'movie' : 'tv';
    for (const withYear of [true, false]) {
      for (const q of candidates) {
        try {
          const hit = await fetchFromTMDB(q, primaryEndpoint, type, tmdbKey, candidates, targetYear, tag, withYear);
          if (hit) return res.status(200).json(hit);
        } catch (e) {
          errors.push(`tmdb-${primaryEndpoint}: ${e?.message || String(e)}`);
        }
      }
    }
  }

  // 2. For anime TV series (or Filme Anime), fallback to MyAnimeList (Jikan) then AniList
  if (type === 'anime' || /filme\s*anime/i.test(tag)) {
    for (const q of candidates.slice(0, 2)) {
      try {
        const hit = await fetchFromJikan(q);
        if (hit) return res.status(200).json(hit);
      } catch (e) {
        errors.push(`jikan: ${e?.message || String(e)}`);
      }
    }
    for (const q of candidates.slice(0, 2)) {
      try {
        const hit = await fetchFromAniList(q);
        if (hit) return res.status(200).json(hit);
      } catch (e) {
        errors.push(`anilist: ${e?.message || String(e)}`);
      }
    }
  }

  // 3. Fallback to OMDb for movies/series with strict year/type check
  if (omdbKey && (type === 'filme' || type === 'serie')) {
    for (const q of candidates.slice(0, 2)) {
      try {
        const hit = await fetchFromOMDb(q, type, targetYear, omdbKey, tag);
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
