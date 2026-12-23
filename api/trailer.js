const OFFICIAL_CHANNEL_RE = /netflix|hbo\s*max|\bmax\b|prime\s*video|amazon\s*mgm|disney|star\s*wars|marvel|warner\s*bros|universal\s*pictures|paramount|sony\s*pictures|apple\s*tv|crunchyroll|rotten\s*tomatoes|searchlight|20th\s*century|illumination|pixar|dreamworks|lionsgate|a24|neon|mubi|focus\s*features|toho|bandai|aniplex|viz\s*media|pictures|studios|animation|brasil\s*oficial|kino\s*check/i;

const BLOCKED_TITLE_RE = /fan[\s-]?made|concept\s*trailer|fake\s*trailer|ai[\s-]?(?:generated|trailer)|parody|par[óo]dia|reaction|rea[cç][ãa]o|review|an[áa]lise|breakdown|explained|explicado|recap|resumo|easter\s*egg|teoria|theory|rumor|wraps?\s*filming|interview|entrevista|behind\s*the\s*scenes|bastidores|#shorts|\bshorts\b|soundtrack|trilha\s*sonora|\bost\b|music\s*video|tribute|homenagem|edit\b|ranking|top\s*\d+|live\s*stream|podcast|gameplay/i;

const TRAILER_INTENT_RE = /\b(?:trailer|teaser|pr[ée]via|first\s*look|official|oficial|sneak\s*peek|pv)\b/i;

const TITLE_ALIASES = {
  'o senhor dos aneis a cacada por gollum': 'The Lord of the Rings The Hunt for Gollum',
  'a invocacao do mal primeira comunhao': 'The Conjuring First Communion',
  'vingadores guerras secretas': 'Avengers Secret Wars',
  'diarios de uma apotecaria': 'The Apothecary Diaries',
  'frieren e a jornada para o alem': 'Frieren Beyond Journeys End',
  'a era do gelo mundo de lava': 'Ice Age Boiling Point',
  'vermelho branco e casamento real': 'Red White Royal Wedding',
  'interligados': 'Not Alone',
  'beekeeper 2 sem perdao': 'The Beekeeper 2',
  'o assalto': 'The Take',
  'vestigios': 'Remain',
  'adultos': 'Grown Ups',
  'delirio': 'Portraits of Delusion',
  'panico calculado': 'Panic Carefully',
  'seu amigao da vizinhanca homem aranha': 'Your Friendly Neighborhood Spider-Man',
  'samurai de olhos azuis': 'Blue Eye Samurai',
  'demolidor renascido': 'Daredevil Born Again',
  'o agente noturno': 'The Night Agent',
  'ruptura': 'Severance',
  'wandinha': 'Wednesday',
  'xogum a gloriosa saga do japao': 'Shogun',
  'narnia o sobrinho do mago': 'The Magicians Nephew Narnia',
  'melhor do que nos filmes': 'Better Than the Movies',
  'o cavaleiro dos sete reinos': 'A Knight of the Seven Kingdoms',
  'o problema dos 3 corpos': '3 Body Problem',
  'invencivel': 'Invincible',
  'o dono de kingstown': 'Mayor of Kingstown',
  'o estudio': 'The Studio',
  'manual de assassinato para boas garotas': 'A Good Girls Guide to Murder',
  'a guerra entre a terra e o mar': 'The War Between the Land and the Sea',
  'mashle magia e musculos': 'MASHLE Magic and Muscles',
  'criminal': 'Criminal Prime Video',
  'criminal heranca do crime': 'Criminal Prime Video'
};

const PINNED_TMDB = {
  'criminal': { endpoint: 'tv', id: 243214 },
  'criminal heranca do crime': { endpoint: 'tv', id: 243214 },
  'vingadores guerras secretas': { endpoint: 'movie', id: 1003598 },
  'avengers secret wars': { endpoint: 'movie', id: 1003598 }
};

function norm(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanTargetTitle(raw) {
  return String(raw || '')
    .replace(/\(([^)]*(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc|202\d|\d+[ªº])[^)]*)\)/gi, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[-–—:]\s*(?:\d+[ªº]?\s*)?(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc)\b.*$/gi, ' ')
    .replace(/\b(?:t\d+|s\d+|\d+[ªº]\s*(?:temporada|temp\.?)|temporada\s*\d+|season\s*\d+|part\s*\d+|parte\s*\d+|cour\s*\d+)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractParenAlt(raw) {
  const parens = [...String(raw || '').matchAll(/\(([^)]+)\)/g)].map(m => m[1].trim());
  return parens.filter(
    p => !/(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc|202\d|\d+[ªº])/i.test(p) && p.length >= 3
  );
}

function extractSeasonNumber(raw) {
  const m = String(raw || '').match(/\b(\d+)\s*[ªº]?\s*(?:temporada|temp\.?|season)\b/i)
    || String(raw || '').match(/\b[TS](\d+)\b/);
  return m ? m[1] : '';
}

function buildSeasonRegex(n) {
  return new RegExp(
    `(?:\\b(?:season|temporada|temp\\.?|s|t)\\s*0?${n}\\b|\\b${n}(?:st|nd|rd|th|[ªº])\\s*(?:season|temporada|temp\\.?)\\b)`,
    'i'
  );
}

function detectMentionedSeasons(vidTitleRaw) {
  const found = new Set();
  const re1 = /\b(?:season|temporada|temp\.?|s|t)\s*0?(\d+)\b/gi;
  const re2 = /\b(\d+)(?:st|nd|rd|th|[ªº])\s*(?:season|temporada|temp\.?)\b/gi;
  let m;
  while ((m = re1.exec(vidTitleRaw)) !== null) found.add(String(parseInt(m[1], 10)));
  while ((m = re2.exec(vidTitleRaw)) !== null) found.add(String(parseInt(m[1], 10)));
  return found;
}

function seasonOkForVideo(name, seasonNum) {
  if (!seasonNum) return true;
  const targetN = String(parseInt(seasonNum, 10));
  const mentioned = detectMentionedSeasons(name);
  if (parseInt(targetN, 10) >= 2) {
    if (!mentioned.has(targetN)) return false;
    for (const s of mentioned) {
      if (s !== targetN) return false;
    }
    return true;
  }
  return mentioned.size === 0 || mentioned.has('1');
}

function extractTokens(str) {
  const stop = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'no', 'na', 'um', 'uma', 'the', 'of', 'and', 'in', 'to', 'for', 'on', 'at', 'with', 'por', 'para', 'prime', 'video']);
  return norm(str).split(/\s+/).filter(w => w.length >= 2 && !stop.has(w));
}

function titleMatches(vidTitleNorm, candidates) {
  for (const cand of candidates) {
    const tokens = extractTokens(cand);
    if (!tokens.length) continue;
    const matched = tokens.filter(t => vidTitleNorm.includes(t)).length;
    if (tokens.length <= 2 && matched === tokens.length) return true;
    if (tokens.length > 2 && matched / tokens.length >= 0.6) return true;
  }
  return false;
}

function tmdbAuth(tmdbKey) {
  const isBearer = tmdbKey.startsWith('eyJ') || tmdbKey.length > 60;
  return {
    headers: isBearer ? { Authorization: `Bearer ${tmdbKey}`, 'Accept': 'application/json' } : { 'Accept': 'application/json' },
    keyParam: isBearer ? '' : `&api_key=${encodeURIComponent(tmdbKey)}`,
    firstKeyParam: isBearer ? '' : `?api_key=${encodeURIComponent(tmdbKey)}`
  };
}

function pickBestTmdbVideo(videos, seasonNum, itemType) {
  const isTv = itemType === 'serie' || itemType === 'anime';
  const yt = (videos || []).filter(v => {
    if (v.site !== 'YouTube' || !v.key || (v.type !== 'Trailer' && v.type !== 'Teaser')) return false;
    const nm = String(v.name || '');
    // Reject obvious movie trailers when item is a series/anime
    if (isTv && /\b(?:movie|film|theatrical|cinema)\s+(?:official\s+)?(?:trailer|teaser)\b/i.test(nm)) return false;
    return true;
  });
  if (!yt.length) return null;
  const filtered = yt.filter(v => seasonOkForVideo(v.name || '', seasonNum));
  const pool = filtered.length ? filtered : (seasonNum && parseInt(seasonNum, 10) >= 2 ? [] : yt);
  if (!pool.length) return null;
  pool.sort((a, b) => {
    const score = (v) => (v.official ? 40 : 0) + (v.type === 'Trailer' ? 20 : 10) + (v.iso_639_1 === 'pt' ? 10 : 0);
    return score(b) - score(a);
  });
  return pool[0];
}


// 0. OMDb / IMDb lookup FIRST (matches exact canonical title, type=movie|series, year & imdbID)
async function fetchImdbFromOMDb(candidates, itemType, omdbKey) {
  if (!omdbKey) return null;
  const omdbType = itemType === 'filme' ? 'movie' : ((itemType === 'serie' || itemType === 'anime') ? 'series' : '');
  for (const q of candidates.slice(0, 2)) {
    try {
      const typeParam = omdbType ? `&type=${omdbType}` : '';
      const url = `https://www.omdbapi.com/?apikey=${encodeURIComponent(omdbKey)}&t=${encodeURIComponent(q)}${typeParam}`;
      const resp = await fetch(url);
      if (!resp.ok) continue;
      const d = await resp.json();
      if (d && d.Response === 'True' && d.imdbID) {
        // Prevent old movies (e.g. 2016 Assassin's Creed) or mismatched types from leaking through
        if (omdbType && String(d.Type || '').toLowerCase() !== omdbType) continue;
        return {
          imdbID: d.imdbID,
          title: d.Title || q,
          year: d.Year || '',
          type: d.Type || ''
        };
      }
    } catch (e) {}
  }
  return null;
}

// 1. ZERO-QUOTA: TMDB /videos endpoint (official YouTube trailer keys, pt-BR then en-US)
async function fetchTrailerFromTMDB(candidates, seasonNum, tmdbKey, rawTitleNorm, itemType, imdbInfo = null) {
  if (!tmdbKey) return null;
  const { headers, keyParam, firstKeyParam } = tmdbAuth(tmdbKey);
  let target = PINNED_TMDB[rawTitleNorm] || null;
  const preferredMedia = itemType === 'filme' ? 'movie' : ((itemType === 'serie' || itemType === 'anime') ? 'tv' : '');

  // If OMDb/IMDb found an exact imdbID first, resolve via TMDB /find/{imdb_id}
  if (!target && imdbInfo && imdbInfo.imdbID) {
    try {
      const fUrl = `https://api.themoviedb.org/3/find/${encodeURIComponent(imdbInfo.imdbID)}${firstKeyParam}${firstKeyParam ? '&' : '?'}external_source=imdb_id&language=pt-BR`;
      const fResp = await fetch(fUrl, { headers });
      if (fResp.ok) {
        const fData = await fResp.json();
        const tvHit = (fData.tv_results || [])[0];
        const mvHit = (fData.movie_results || [])[0];
        if (preferredMedia === 'tv' && tvHit && tvHit.id) {
          target = { endpoint: 'tv', id: tvHit.id };
        } else if (preferredMedia === 'movie' && mvHit && mvHit.id) {
          target = { endpoint: 'movie', id: mvHit.id };
        } else if (!preferredMedia) {
          if (tvHit && tvHit.id) target = { endpoint: 'tv', id: tvHit.id };
          else if (mvHit && mvHit.id) target = { endpoint: 'movie', id: mvHit.id };
        }
      }
    } catch (e) {}
  }

  if (!target) {
    for (const q of candidates.slice(0, 2)) {
      const endpoint = preferredMedia || 'multi';
      const sUrl = `https://api.themoviedb.org/3/search/${endpoint}?language=pt-BR&query=${encodeURIComponent(q)}&page=1${keyParam}`;
      const sResp = await fetch(sUrl, { headers });
      if (!sResp.ok) continue;
      const sData = await sResp.json();
      const hit = (sData.results || []).find(r => {
        const mt = preferredMedia || r.media_type;
        return (mt === 'movie' || mt === 'tv') && r.id;
      });
      if (hit) {
        target = { endpoint: preferredMedia || hit.media_type, id: hit.id };
        break;
      }
    }
  }
  if (!target) return null;

  for (const lang of ['pt-BR', 'en-US']) {
    const sep = firstKeyParam ? '&' : '?';
    const vUrl = `https://api.themoviedb.org/3/${target.endpoint}/${target.id}/videos${firstKeyParam}${sep}language=${lang}`;
    const vResp = await fetch(vUrl, { headers });
    if (!vResp.ok) continue;
    const vData = await vResp.json();
    const best = pickBestTmdbVideo(vData.results || [], seasonNum, itemType);
    if (best) {
      return { videoId: best.key, title: best.name || '', channelTitle: 'TMDB Official', status: 'found', source: 'tmdb' };
    }
  }
  return null;
}

// 2. ZERO-QUOTA: AniList GraphQL trailer (exact official YouTube trailer ID for anime)
async function fetchTrailerFromAniList(candidates, seasonNum) {
  const q = candidates[0];
  if (!q) return null;
  const search = seasonNum && parseInt(seasonNum, 10) >= 2 ? `${q} Season ${seasonNum}` : q;
  const gql = `query ($search: String) {
    Media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
      title { romaji english }
      trailer { id site }
    }
  }`;
  const resp = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'User-Agent': 'StreamRadar/1.0' },
    body: JSON.stringify({ query: gql, variables: { search } })
  });
  if (!resp.ok) return null;
  const data = await resp.json();
  const m = data?.data?.Media;
  if (!m || m.trailer?.site !== 'youtube' || !m.trailer?.id) return null;
  const aniTitle = `${m.title?.english || ''} ${m.title?.romaji || ''}`;
  if (!seasonOkForVideo(aniTitle, seasonNum) && parseInt(seasonNum || '1', 10) >= 2) return null;
  return { videoId: m.trailer.id, title: m.title?.english || m.title?.romaji || '', channelTitle: 'AniList Official', status: 'found', source: 'anilist' };
}

function scoreYtCandidate(item, targetCandidates, seasonNum, itemType) {
  const vidTitleRaw = item?.snippet?.title || '';
  const channelRaw = item?.snippet?.channelTitle || '';
  const vidTitle = norm(vidTitleRaw);
  const channel = norm(channelRaw);

  if (!item?.id?.videoId) return -1;
  if (BLOCKED_TITLE_RE.test(vidTitleRaw)) return -1;
  if (!TRAILER_INTENT_RE.test(vidTitleRaw)) return -1;
  if (!titleMatches(vidTitle, targetCandidates)) return -1;
  if (!seasonOkForVideo(vidTitleRaw, seasonNum)) return -1;
  if ((itemType === 'serie' || itemType === 'anime') && /\b(?:movie|film|theatrical|nos\s+cinemas|only\s+in\s+theaters)\b/i.test(vidTitleRaw)) return -1;
  if (itemType === 'filme' && /\b(?:season\s*\d+|temporada\s*\d+|series\s+trailer|official\s+series)\b/i.test(vidTitleRaw)) return -1;

  let score = 0;
  if (OFFICIAL_CHANNEL_RE.test(channelRaw)) score += 50;
  if (/rotten\s*tomatoes/i.test(channelRaw)) score += 10;
  if (/\b(?:official|oficial)\b/i.test(vidTitleRaw)) score += 25;
  if (/\btrailer\b/i.test(vidTitleRaw)) score += 20;
  if (/\bteaser|pv\b/i.test(vidTitleRaw)) score += 12;
  if (/brasil|br\b|dublado|legendado/i.test(vidTitleRaw + ' ' + channelRaw)) score += 10;
  if (/2027/.test(vidTitleRaw)) score += 10;
  if (seasonNum && buildSeasonRegex(seasonNum).test(vidTitleRaw)) score += 20;
  if (/200\d|201\d/.test(vidTitleRaw) && !/202[5-7]/.test(vidTitleRaw)) score -= 40;
  if (channel.includes('trailer')) score += 5;

  if (!OFFICIAL_CHANNEL_RE.test(channelRaw) && !/\b(?:official|oficial)\s+(?:teaser|trailer)\b/i.test(vidTitleRaw)) {
    return -1;
  }
  return score;
}

export default async function handler(req, res) {
  const rawQ = String(req.query.q || '').trim();
  const rawTitle = String(req.query.title || rawQ.replace(/trailer.*$/i, '')).trim();
  const rawTag = String(req.query.tag || '').trim();
  const itemType = String(req.query.type || '').trim().toLowerCase();
  const apiKey = (process.env.YOUTUBE_API_KEY || '').trim();
  const tmdbKey = (process.env.TMDB_API_KEY || '').trim();
  const omdbKey = (process.env.OMDB_API_KEY || '').trim();
  const rawId = String(req.query.id || '').trim();

  if (!rawQ && !rawTitle) return res.status(400).json({ error: 'Missing query parameter q' });
  const PENDING_IDS = new Set(['frieren-s3', 'tensura-s4-p3', 'adultos-grown-ups-t1', 'overcompensating-t2', 'joseph-of-egypt-t1', 'assassins-creed-t1']);
  if (PENDING_IDS.has(String(req.query.id || '').trim())) {
    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=43200');
    return res.status(200).json({ videoId: null, status: 'pending' });
  }

  const cleanPt = cleanTargetTitle(rawTitle);
  const idSeasonMatch = rawId.match(/-(?:t|s)(\d+)(?:-|$)/i);
  const seasonNum = String(req.query.season || '').replace(/\D/g, '')
    || extractSeasonNumber(rawTitle)
    || extractSeasonNumber(rawTag)
    || (idSeasonMatch ? idSeasonMatch[1] : '');
  const parenAlts = extractParenAlt(rawTitle);
  const aliasEn = TITLE_ALIASES[norm(cleanPt)] || '';

  const matchCandidates = [...new Set([
    aliasEn,
    ...parenAlts,
    cleanPt,
    ...(cleanPt.includes(':') ? cleanPt.split(':').map(s => s.trim()).filter(s => s.length >= 4) : [])
  ].filter(Boolean))];

  // 1. Query IMDb / OMDb FIRST to lock exact canonical title, type (movie vs series) & imdbID
  let imdbInfo = null;
  if (omdbKey) {
    try {
      imdbInfo = await fetchImdbFromOMDb(matchCandidates, itemType, omdbKey);
    } catch (e) {}
  }

  // 2. Try TMDB /find/{imdbID} -> /videos (or typed TMDB search fallback; zero YouTube API quota!)
  try {
    const tmdbHit = await fetchTrailerFromTMDB(matchCandidates, seasonNum, tmdbKey, norm(cleanPt), itemType, imdbInfo);
    if (tmdbHit) {
      if (imdbInfo && imdbInfo.imdbID) tmdbHit.source = 'imdb-omdb+tmdb';
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      return res.status(200).json(tmdbHit);
    }
  } catch (e) {}

  // 2. Try AniList GraphQL trailer SECOND (zero YouTube API quota! Only for anime/unspecified)
  if (!itemType || itemType === 'anime') {
    try {
      const aniHit = await fetchTrailerFromAniList(matchCandidates, seasonNum);
      if (aniHit) {
        res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
        return res.status(200).json(aniHit);
      }
    } catch (e) {}
  }

  // 3. Fallback to YouTube Data API v3 (single query to conserve quota)
  if (!apiKey) {
    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=43200');
    return res.status(200).json({ videoId: null, status: 'pending' });
  }

  const seasonEn = seasonNum ? ` Season ${seasonNum}` : '';
  const singleQuery = `${aliasEn || parenAlts[0] || cleanPt}${seasonEn} official trailer`.replace(/\s+/g, ' ').trim();
  try {
    const url =
      'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&videoEmbeddable=true' +
      `&q=${encodeURIComponent(singleQuery)}&key=${encodeURIComponent(apiKey)}`;
    const r = await fetch(url);
    const data = await r.json();
    // If YouTube daily quota is exceeded, gracefully return pending instead of breaking the UI!
    if (!r.ok) {
      res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=21600');
      return res.status(200).json({ videoId: null, status: 'quota_exceeded' });
    }

    let best = null;
    let bestScore = -1;
    for (const item of (data.items || [])) {
      const s = scoreYtCandidate(item, matchCandidates, seasonNum, itemType);
      if (s > bestScore) {
        bestScore = s;
        best = item;
      }
    }

    if (!best || bestScore < 20) {
      res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=43200');
      return res.status(200).json({ videoId: null, status: 'pending' });
    }

    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({
      videoId: best.id.videoId,
      title: best.snippet?.title || '',
      channelTitle: best.snippet?.channelTitle || '',
      status: 'found',
      source: 'youtube'
    });
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ videoId: null, status: 'pending' });
  }
}
