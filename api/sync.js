const BLOCKED_DUP_TITLES = [
  'o cara que estou a fim nao e um cara',
  'o cara que estou a fim não é um cara',
  '幼稚園wars',
  'youchien wars',
];

function isBlockedDuplicateTitle(item) {
  const raw = `${item?.title || ''} ${item?.originalTitle || ''}`.toLowerCase();
  const clean = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]+/g, ' ').trim();
  if (raw.includes('幼稚園wars') || raw.includes('幼稚園')) return true;
  if (clean.includes('o cara que estou a fim nao e um cara')) return true;
  if (clean === 'ilusao' || clean === 'ilusao portraits of delusion') return true;
  if (clean.includes('hotel lauritz')) return true;
  return BLOCKED_DUP_TITLES.some(b => clean === b);
}

function normalizeBaseKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(([^)]*(?:temporada|temp\.?|season|parte|part|cour|estagios|stages|arco|arc|202\d|\d+[aa])[^)]*)\)/gi, ' ')
    .replace(/[-–—:]\s*(?:\d+[aa]?\s*)?(?:temporada|temp\.?|season|parte|part|cour|estagios|stages|arco|arc)\b.*$/gi, ' ')
    .replace(/\b(?:t\d+|s\d+|\d+(?:st|nd|rd|th)?\s*(?:temporada|temp\.?|season)|temporada\s*\d+|season\s*\d+|part\s*\d+|parte\s*\d+|cour\s*\d+)\b/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function getTitleKeys(item) {
  const keys = new Set();
  const add = (s) => {
    const k = normalizeBaseKey(s);
    if (k && k.length >= 2) keys.add(k);
  };
  add(item.title);
  add(item.originalTitle);
  // Extract non-season parenthetical alternative titles
  const parens = [...String(item.title || '').matchAll(/\(([^)]+)\)/g)].map(m => m[1].trim());
  parens.forEach(p => {
    if (!/(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc|202\d|\d+[ªº])/i.test(p)) {
      add(p);
    }
  });
  // Core before colon (e.g. "MASHLE: Magia e Músculos" -> "mashle")
  const rawMain = String(item.title || '').split(':')[0];
  if (rawMain && rawMain.trim().length >= 4) add(rawMain);
  return keys;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  const items = [];
  const tmdbKeys = new Set();
  const seenKeys = new Set();
  const tmdbKey = (process.env.TMDB_API_KEY || '').trim();

  const registerItem = (item, isFromTmdb) => {
    if (isBlockedDuplicateTitle(item)) return false;
    const keys = getTitleKeys(item);
    if (!isFromTmdb) {
      // Skip Jikan/MyAnimeList anime if TMDB already provided this title
      for (const k of keys) {
        if (tmdbKeys.has(k) || seenKeys.has(k)) return false;
      }
    } else {
      for (const k of keys) {
        if (seenKeys.has(k)) return false;
      }
    }
    keys.forEach(k => {
      seenKeys.add(k);
      if (isFromTmdb) tmdbKeys.add(k);
    });
    items.push(item);
    return true;
  };

  // 1. TMDB (movies & TV/anime for 2027 in pt-BR)
  if (tmdbKey) {
    const isBearer = tmdbKey.startsWith('eyJ') || tmdbKey.length > 60;
    const headers = isBearer ? { Authorization: `Bearer ${tmdbKey}` } : {};
    const keyParam = isBearer ? '' : `&api_key=${encodeURIComponent(tmdbKey)}`;
    try {
      const [mRes, tRes] = await Promise.all([
        fetch(`https://api.themoviedb.org/3/discover/movie?language=pt-BR&region=BR&sort_by=popularity.desc&primary_release_date.gte=2027-01-01&primary_release_date.lte=2027-12-31&page=1${keyParam}`, { headers }),
        fetch(`https://api.themoviedb.org/3/discover/tv?language=pt-BR&sort_by=popularity.desc&first_air_date.gte=2027-01-01&first_air_date.lte=2027-12-31&page=1${keyParam}`, { headers })
      ]);
      if (mRes.ok) {
        const mData = await mRes.json();
        (mData.results || []).slice(0, 20).forEach(m => {
          const isAnimeMovie = m.original_language === 'ja' && (m.genre_ids || []).includes(16);
          const imgUrl = m.backdrop_path
            ? `https://image.tmdb.org/t/p/w780${m.backdrop_path}`
            : (m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : '');
          registerItem({
            id: `tmdb-movie-${m.id}`,
            title: m.title || m.original_title || 'Sem título',
            originalTitle: m.original_title || '',
            type: isAnimeMovie ? 'anime' : 'filme',
            platform: isAnimeMovie ? 'Crunchyroll' : 'Cinema',
            date: m.release_date || '',
            dateLabel: m.release_date || '2027 (Sem data)',
            tag: isAnimeMovie ? 'TMDB · Filme Anime' : 'TMDB · Cinema',
            genre: isAnimeMovie ? 'Anime · Filme 2027' : 'Filme · Lançamento 2027',
            credits: 'Atualizado via TMDB',
            synopsis: m.overview || 'Sinopse ainda não disponível em português no TMDB.',
            note: 'Sincronizado automaticamente via servidor (TMDB).',
            posterUrl: imgUrl,
            sourceUrl: `https://www.themoviedb.org/movie/${m.id}`
          }, true);
        });
      }
      if (tRes.ok) {
        const tData = await tRes.json();
        (tData.results || []).slice(0, 20).forEach(tv => {
          const isAnimeTv = tv.original_language === 'ja' && (tv.genre_ids || []).includes(16);
          const imgUrl = tv.backdrop_path
            ? `https://image.tmdb.org/t/p/w780${tv.backdrop_path}`
            : (tv.poster_path ? `https://image.tmdb.org/t/p/w500${tv.poster_path}` : '');
          registerItem({
            id: `tmdb-tv-${tv.id}`,
            title: tv.name || tv.original_name || 'Sem título',
            originalTitle: tv.original_name || '',
            type: isAnimeTv ? 'anime' : 'serie',
            platform: isAnimeTv ? 'Crunchyroll' : 'Netflix',
            date: tv.first_air_date || '',
            dateLabel: tv.first_air_date || '2027 (Sem data)',
            tag: isAnimeTv ? 'TMDB · Anime' : 'TMDB · Série',
            genre: isAnimeTv ? 'Anime · Lançamento 2027' : 'Série · Lançamento 2027',
            credits: 'Atualizado via TMDB',
            synopsis: tv.overview || 'Sinopse ainda não disponível em português no TMDB.',
            note: 'Sincronizado automaticamente via servidor (TMDB).',
            posterUrl: imgUrl,
            sourceUrl: `https://www.themoviedb.org/tv/${tv.id}`
          }, true);
        });
      }
    } catch (e) {}
  }

  // 2. AniList GraphQL API (free, no key — crisp covers & official YouTube trailer IDs, skips titles already in TMDB)
  try {
    const gql = `query {
      Page(page: 1, perPage: 25) {
        media(type: ANIME, seasonYear: 2027, status: NOT_YET_RELEASED, sort: POPULARITY_DESC, isAdult: false) {
          id
          title { english romaji native }
          startDate { year month day }
          season
          genres
          format
          bannerImage
          coverImage { extraLarge large }
          description(asHtml: false)
          studios(isMain: true) { nodes { name } }
          trailer { id site }
          siteUrl
        }
      }
    }`;
    const aRes = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'User-Agent': 'StreamRadar/1.0' },
      body: JSON.stringify({ query: gql })
    });
    if (aRes.ok) {
      const aData = await aRes.json();
      const list = aData?.data?.Page?.media || [];
      list.forEach(a => {
        const y = a.startDate?.year;
        const m = a.startDate?.month;
        const d = a.startDate?.day;
        const dateStr = (y && m && d) ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
        const cleanDesc = a.description
          ? String(a.description).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260)
          : 'Sinopse disponível no AniList.';
        const aItem = {
          id: `anilist-${a.id}`,
          title: a.title?.english || a.title?.romaji || 'Anime sem título',
          originalTitle: a.title?.romaji || a.title?.native || '',
          type: 'anime',
          platform: 'Crunchyroll',
          date: dateStr,
          dateLabel: dateStr || (a.season ? `${a.season} ${y || '2027'}` : '2027 (Sem data)'),
          tag: a.format === 'MOVIE' ? 'Filme Anime' : 'AniList',
          genre: (a.genres || []).slice(0, 3).join(' · ') || 'Anime',
          credits: a.studios?.nodes?.[0]?.name || 'AniList',
          synopsis: cleanDesc + (a.description && a.description.length > 260 ? '…' : ''),
          note: 'Sincronizado automaticamente via servidor (AniList GraphQL API).',
          posterUrl: a.bannerImage || a.coverImage?.extraLarge || a.coverImage?.large || '',
          trailerId: (a.trailer?.site === 'youtube' && a.trailer?.id) ? a.trailer.id : '',
          sourceUrl: a.siteUrl || `https://anilist.co/anime/${a.id}`
        };
        registerItem(aItem, false);
      });
    }
  } catch (e) {}

  // 3. MyAnimeList via public Jikan API v4 (skip any title already returned by TMDB or AniList)
  try {
    const jRes = await fetch('https://api.jikan.moe/v4/seasons/upcoming?limit=25', {
      headers: { 'Accept': 'application/json', 'User-Agent': 'StreamRadar/1.0' }
    });
    if (jRes.ok) {
      const jData = await jRes.json();
      (jData.data || []).forEach(a => {
        const airedFrom = a.aired?.from ? a.aired.from.slice(0, 10) : '';
        const yearNum = a.year || (airedFrom ? parseInt(airedFrom.slice(0, 4), 10) : 0);
        if (yearNum && yearNum > 2027) return;
        const jItem = {
          id: `mal-${a.mal_id}`,
          title: a.title_english || a.title || 'Anime sem título',
          originalTitle: a.title || a.title_japanese || '',
          type: 'anime',
          platform: 'Crunchyroll',
          date: airedFrom,
          dateLabel: airedFrom || (a.season ? `${a.season} ${a.year || '2027'}` : '2027 (Sem data)'),
          tag: a.type === 'Movie' ? 'Filme Anime' : 'MyAnimeList',
          genre: (a.genres || []).slice(0, 3).map(g => g.name).join(' · ') || 'Anime',
          credits: a.studios?.[0]?.name || 'MyAnimeList',
          synopsis: a.synopsis ? a.synopsis.slice(0, 260) + (a.synopsis.length > 260 ? '…' : '') : 'Sinopse disponível no MyAnimeList.',
          note: 'Sincronizado automaticamente via servidor (Jikan/MyAnimeList).',
          posterUrl: a.images?.jpg?.large_image_url || a.images?.jpg?.image_url || '',
          sourceUrl: a.url || `https://myanimelist.net/anime/${a.mal_id}`
        };
        registerItem(jItem, false);
      });
    }
  } catch (e) {}

  return res.status(200).json({ updatedAt: new Date().toISOString(), count: items.length, items });
}
