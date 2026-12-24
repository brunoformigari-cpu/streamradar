const BLOCKED_DUP_TITLES = [
  'o cara que estou a fim nao e um cara',
  'o cara que estou a fim não é um cara',
  '幼稚園wars',
  'youchien wars',
  'ilusao',
  'hotel lauritz',
];

// Cross-language alias groups (PT-BR <-> EN <-> Romaji / Japanese)
const CANON_ALIAS_GROUPS = [
  ['the worlds finest assassin', 'the worlds finest assassin gets reincarnated in another world as an aristocrat', 'sekai saikou no ansatsusha isekai kizoku ni tensei suru', '世界最高の暗殺者 異世界貴族に転生する'],
  ['diarios de uma apotecaria', 'the apothecary diaries', 'kusuriya no hitorigoto', '薬屋のひとりごと'],
  ['frieren e a jornada para o alem', 'frieren beyond journeys end', 'sousou no frieren', '葬送のフリーレン'],
  ['that time i got reincarnated as a slime', 'tensura', 'tensei shitara slime datta ken', '転生したらスライムだった件'],
  ['delicious in dungeon', 'dungeon meshi', 'ダンジョン飯'],
  ['mashle magia e musculos', 'mashle magic and muscles', 'mashle'],
  ['the guy she was interested in wasnt a guy at all', 'ki ni natteru hito ga otoko ja nakatta', 'o cara que estou a fim nao e um cara'],
  ['kindergarten wars', 'youchien wars', '幼稚園wars'],
  ['steel ball run jojos', 'steel ball run', 'jojos bizarre adventure steel ball run', 'jojo no kimyou na bouken steel ball run'],
  ['mushoku tensei', 'mushoku tensei jobless reincarnation', '無職転生'],
  ['spice and wolf', 'ookami to koushinryou', '狼と香辛料'],
  ['dandadan', 'dan da dan', 'ダンダダン'],
  ['o problema dos 3 corpos', '3 body problem', 'three body problem'],
  ['o cavaleiro dos sete reinos', 'a knight of the seven kingdoms'],
  ['o dono de kingstown', 'mayor of kingstown'],
  ['samurai de olhos azuis', 'blue eye samurai'],
  ['invencivel', 'invincible'],
  ['muito esforcado', 'overcompensating'],
  ['adultos', 'grown ups'],
  ['delirio', 'portraits of delusion'],
  ['o agente noturno', 'the night agent'],
  ['manual de assassinato para boas garotas', 'a good girls guide to murder'],
  ['demolidor renascido', 'daredevil born again'],
  ['xogum a gloriosa saga do japao', 'xogum', 'shogun'],
  ['ruptura', 'severance'],
  ['wandinha', 'wednesday'],
  ['acima de qualquer suspeita', 'presumed innocent'],
  ['a guerra entre a terra e o mar', 'the war between the land and the sea'],
  ['seu amigao da vizinhanca homem aranha', 'your friendly neighborhood spider man'],
  ['vingadores guerras secretas', 'avengers secret wars'],
  ['o senhor dos aneis a cacada por gollum', 'the lord of the rings the hunt for gollum'],
  ['a invocacao do mal primeira comunhao', 'the conjuring first communion'],
  ['a era do gelo mundo de lava', 'ice age boiling point'],
  ['vermelho branco e casamento real', 'red white royal wedding'],
  ['homem aranha alem do aranhaverso', 'spider man beyond the spider verse'],
  ['como treinar o seu dragao 2', 'how to train your dragon 2'],
  ['um lugar silencioso parte iii', 'a quiet place part iii'],
  ['a mumia o livro dos mortos', 'the mummy book of the dead'],
  ['o exorcista martires', 'the exorcist martyrs'],
  ['as tartarugas ninja caos mutante 2', 'teenage mutant ninja turtles mutant mayhem 2'],
  ['anjos da lei 3', '24 jump street'],
  ['narnia o sobrinho do mago', 'the magicians nephew'],
  ['panico calculado', 'panic carefully'],
  ['vestigios', 'remain'],
  ['o assalto', 'the take'],
  ['interligados', 'not alone'],
  ['melhor do que nos filmes', 'better than the movies'],
  ['o estudio', 'the studio'],
  ['rivalidade ardente', 'heated rivalry'],
  ['a ressurreicao de cristo parte 1', 'the resurrection of the christ part one'],
  ['superman o homem do amanha', 'o homem do amanha', 'superman man of tomorrow', 'man of tomorrow'],
  ['beekeeper 2 sem perdao', 'the beekeeper 2'],
];

const ALIAS_TO_CANON = new Map();
CANON_ALIAS_GROUPS.forEach((group, idx) => {
  const canonId = `alias_${idx}`;
  group.forEach(g => {
    const nk = normalizeBaseKey(g);
    if (nk) ALIAS_TO_CANON.set(nk, canonId);
  });
});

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
    .replace(/\(([^)]*(?:temporada|temp\.?|season|parte|part|cour|estagios|stages|arco|arc|202\d|\d+[aa]|movie|filme|live-action|spin-off)[^)]*)\)/gi, ' ')
    .replace(/[-–—:]\s*(?:\d+[aa]?\s*)?(?:temporada|temp\.?|season|parte|part|cour|estagios|stages|arco|arc)\b.*$/gi, ' ')
    .replace(/\b(?:t\d+|s\d+|\d+(?:st|nd|rd|th)?\s*(?:temporada|temp\.?|season)|temporada\s*\d+|season\s*\d+|part\s*\d+|parte\s*\d+|cour\s*\d+)\b/gi, ' ')
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]+/g, ' ')
    .trim();
}

function getTitleKeys(item) {
  const exact = new Set();
  const add = (s) => {
    const k = normalizeBaseKey(s);
    if (!k || k.length < 2) return;
    exact.add(k);
    if (ALIAS_TO_CANON.has(k)) exact.add(ALIAS_TO_CANON.get(k));
  };
  add(item.title);
  add(item.originalTitle);
  add(item.nativeTitle);
  const parens = [...String(item.title || '').matchAll(/\(([^)]+)\)/g)].map(m => m[1].trim());
  parens.forEach(p => {
    if (!/(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc|202\d|\d+[ªº])/i.test(p)) {
      add(p);
    }
  });
  return exact;
}


// Official Brazilian Portuguese titles for automatic localization of TMDB/MAL/AniList results
const OFFICIAL_PT_TITLES = {
  'diarios de uma apotecaria': 'Diários de uma Apotecária',
  'the apothecary diaries': 'Diários de uma Apotecária',
  'kusuriya no hitorigoto': 'Diários de uma Apotecária',
  'frieren beyond journeys end': 'Frieren e a Jornada para o Além',
  'sousou no frieren': 'Frieren e a Jornada para o Além',
  'mashle magic and muscles': 'MASHLE: Magia e Músculos',
  '3 body problem': 'O Problema dos 3 Corpos',
  'three body problem': 'O Problema dos 3 Corpos',
  'a knight of the seven kingdoms': 'O Cavaleiro dos Sete Reinos',
  'mayor of kingstown': 'O Dono de Kingstown',
  'blue eye samurai': 'Samurai de Olhos Azuis',
  'invincible': 'Invencível',
  'overcompensating': 'Muito Esforçado',
  'grown ups': 'Adultos',
  'portraits of delusion': 'Delírio',
  'the night agent': 'O Agente Noturno',
  'a good girls guide to murder': 'Manual de Assassinato para Boas Garotas',
  'daredevil born again': 'Demolidor: Renascido',
  'shogun': 'Xógum: A Gloriosa Saga do Japão',
  'severance': 'Ruptura',
  'wednesday': 'Wandinha',
  'presumed innocent': 'Acima de Qualquer Suspeita',
  'the war between the land and the sea': 'A Guerra Entre a Terra e o Mar',
  'your friendly neighborhood spider man': 'Seu Amigão da Vizinhança Homem-Aranha',
  'avengers secret wars': 'Vingadores: Guerras Secretas',
  'the lord of the rings the hunt for gollum': 'O Senhor dos Anéis: A Caçada por Gollum',
  'the conjuring first communion': 'A Invocação do Mal: Primeira Comunhão',
  'ice age boiling point': 'A Era do Gelo: Mundo de Lava',
  'red white royal wedding': 'Vermelho, Branco e Casamento Real',
  'spider man beyond the spider verse': 'Homem-Aranha: Além do Aranhaverso',
  'how to train your dragon 2': 'Como Treinar o Seu Dragão 2',
  'a quiet place part iii': 'Um Lugar Silencioso: Parte III',
  'the mummy book of the dead': 'A Múmia: O Livro dos Mortos',
  'the exorcist martyrs': 'O Exorcista: Mártires',
  'teenage mutant ninja turtles mutant mayhem 2': 'As Tartarugas Ninja: Caos Mutante 2',
  '24 jump street': 'Anjos da Lei 3',
  'the magicians nephew': 'Nárnia: O Sobrinho do Mago',
  'panic carefully': 'Pânico Calculado',
  'remain': 'Vestígios',
  'the take': 'O Assalto',
  'not alone': 'Interligados',
  'better than the movies': 'Melhor Do Que Nos Filmes',
  'the studio': 'O Estúdio',
  'heated rivalry': 'Rivalidade Ardente',
  'the resurrection of the christ part one': 'A Ressurreição de Cristo: Parte 1',
  'superman man of tomorrow': 'Superman: O Homem do Amanhã',
  'man of tomorrow': 'Superman: O Homem do Amanhã',
  'o homem do amanha': 'Superman: O Homem do Amanhã',
  'the beekeeper 2': 'Beekeeper 2: Sem Perdão',
  'the summer i turned pretty the movie': 'O Verão que Mudou Minha Vida: O Filme',
};

const KEEP_PAREN_RE = /(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc|reboot|spin-?off|prequel|live-action|202\d|\d+[ªº])/i;

function stripForeignParens(rawTitle, existingOriginal = '') {
  let title = String(rawTitle || '').trim();
  const extracted = [];
  title = title.replace(/\s*\(([^)]+)\)/g, (full, inner) => {
    const cleanInner = inner.trim();
    if (KEEP_PAREN_RE.test(cleanInner)) return full;
    extracted.push(cleanInner);
    return '';
  });
  title = title.replace(/\s{2,}/g, ' ').trim();
  const originalTitle = existingOriginal || extracted[0] || '';
  return { title, originalTitle, extracted };
}

function toOfficialPtTitle(rawTitle, existingOriginal = '') {
  const { title: stripped, originalTitle } = stripForeignParens(rawTitle, existingOriginal);
  const seasonSuffixMatch = stripped.match(/(\s*\((?:[^)]*(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc|reboot|spin-?off|202\d|\d+[ªº])[^)]*)\))\s*$/i);
  const seasonSuffix = seasonSuffixMatch ? seasonSuffixMatch[1] : '';
  const baseKey = normalizeBaseKey(stripped);
  const origKey = normalizeBaseKey(originalTitle);
  const official = OFFICIAL_PT_TITLES[baseKey] || OFFICIAL_PT_TITLES[origKey] || '';
  if (official) {
    // Avoid duplicating suffix if already included
    const hasSuffix = seasonSuffix && official.toLowerCase().includes(seasonSuffix.toLowerCase().trim());
    return { title: hasSuffix ? official : (official + seasonSuffix).trim(), originalTitle: originalTitle || stripped };
  }
  return { title: stripped, originalTitle };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  const items = [];
  const seenByType = {
    filme: new Set(),
    serie: new Set(),
    anime: new Set(),
  };
  const sourceRank = { tmdb: 1, mal: 2, anilist: 3 };
  const tmdbKey = (process.env.TMDB_API_KEY || '').trim();

  const registerItem = (item, sourceName) => {
    if (isBlockedDuplicateTitle(item)) return false;
    const loc = toOfficialPtTitle(item.title, item.originalTitle || '');
    item.title = loc.title;
    if (loc.originalTitle && !item.originalTitle) item.originalTitle = loc.originalTitle;
    const keys = getTitleKeys(item);
    if (!keys.size) return false;
    const bucket = seenByType[item.type] || seenByType.serie;

    // Cross-source dedup: if already found in an earlier API for the same type (or exact match for same alias), skip!
    for (const k of keys) {
      if (bucket.has(k)) return false;
    }

    // Strict series/anime overlap prevention (episodic anime shouldn't duplicate in both serie and anime)
    if (item.type === 'anime' || item.type === 'serie') {
      const otherBucket = item.type === 'anime' ? seenByType.serie : seenByType.anime;
      for (const k of keys) {
        if (otherBucket.has(k)) return false;
      }
    }

    keys.forEach(k => bucket.add(k));
    item.syncSource = sourceName;
    item.syncRank = sourceRank[sourceName] || 9;
    items.push(item);
    return true;
  };

  // 1. TMDB (priority 1: movies — including anime movies — go to 'filme', Japanese animation TV goes to 'anime', live-action/western TV goes to 'serie')
  if (tmdbKey) {
    const isBearer = tmdbKey.startsWith('eyJ') || tmdbKey.length > 60;
    const headers = isBearer ? { Authorization: `Bearer ${tmdbKey}` } : {};
    const keyParam = isBearer ? '' : `&api_key=${encodeURIComponent(tmdbKey)}`;
    try {
      const [mRes1, mRes2, tRes1, tRes2] = await Promise.all([
        fetch(`https://api.themoviedb.org/3/discover/movie?language=pt-BR&region=BR&sort_by=popularity.desc&primary_release_date.gte=2027-01-01&primary_release_date.lte=2027-12-31&page=1${keyParam}`, { headers }),
        fetch(`https://api.themoviedb.org/3/discover/movie?language=pt-BR&region=BR&sort_by=popularity.desc&primary_release_date.gte=2027-01-01&primary_release_date.lte=2027-12-31&page=2${keyParam}`, { headers }),
        fetch(`https://api.themoviedb.org/3/discover/tv?language=pt-BR&sort_by=popularity.desc&first_air_date.gte=2027-01-01&first_air_date.lte=2027-12-31&page=1${keyParam}`, { headers }),
        fetch(`https://api.themoviedb.org/3/discover/tv?language=pt-BR&sort_by=popularity.desc&first_air_date.gte=2027-01-01&first_air_date.lte=2027-12-31&page=2${keyParam}`, { headers })
      ]);

      const movieResults = [];
      for (const mr of [mRes1, mRes2]) {
        if (mr.ok) {
          const d = await mr.json();
          movieResults.push(...(d.results || []));
        }
      }
      movieResults.slice(0, 40).forEach(m => {
        const isAnimeMovie = m.original_language === 'ja' && (m.genre_ids || []).includes(16);
        const imgUrl = m.backdrop_path
          ? `https://image.tmdb.org/t/p/w780${m.backdrop_path}`
          : (m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : '');
        registerItem({
          id: `tmdb-movie-${m.id}`,
          title: m.title || m.original_title || 'Sem título',
          originalTitle: m.original_title || '',
          type: 'filme', // Anime movies ALWAYS stay in Filmes tab
          platform: 'Cinema',
          date: m.release_date || '',
          dateLabel: m.release_date || '2027 (Sem data)',
          tag: isAnimeMovie ? 'Filme Anime' : 'TMDB · Cinema',
          genre: isAnimeMovie ? 'Anime · Filme 2027' : 'Filme · Lançamento 2027',
          credits: 'Atualizado via TMDB',
          synopsis: m.overview || 'Sinopse ainda não disponível em português no TMDB.',
          note: 'Sincronizado automaticamente via servidor (TMDB).',
          posterUrl: imgUrl,
          sourceUrl: `https://www.themoviedb.org/movie/${m.id}`
        }, 'tmdb');
      });

      const tvResults = [];
      for (const tr of [tRes1, tRes2]) {
        if (tr.ok) {
          const d = await tr.json();
          tvResults.push(...(d.results || []));
        }
      }
      tvResults.slice(0, 40).forEach(tv => {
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
        }, 'tmdb');
      });
    } catch (e) {}
  }

  // 2. MyAnimeList via public Jikan API v4 (priority 2: runs BEFORE AniList; skips any title already found in TMDB; anime movies go to 'filme')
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
        const isMovie = a.type === 'Movie';
        registerItem({
          id: `mal-${a.mal_id}`,
          title: a.title_english || a.title || 'Anime sem título',
          originalTitle: a.title || '',
          nativeTitle: a.title_japanese || '',
          type: isMovie ? 'filme' : 'anime',
          platform: isMovie ? 'Cinema' : 'Crunchyroll',
          date: airedFrom,
          dateLabel: airedFrom || (a.season ? `${a.season} ${a.year || '2027'}` : '2027 (Sem data)'),
          tag: isMovie ? 'Filme Anime' : 'MyAnimeList',
          genre: (a.genres || []).slice(0, 3).map(g => g.name).join(' · ') || (isMovie ? 'Anime · Filme' : 'Anime'),
          credits: a.studios?.[0]?.name || 'MyAnimeList',
          synopsis: a.synopsis ? a.synopsis.slice(0, 260) + (a.synopsis.length > 260 ? '…' : '') : 'Sinopse disponível no MyAnimeList.',
          note: 'Sincronizado automaticamente via servidor (Jikan/MyAnimeList).',
          posterUrl: a.images?.jpg?.large_image_url || a.images?.jpg?.image_url || '',
          sourceUrl: a.url || `https://myanimelist.net/anime/${a.mal_id}`
        }, 'mal');
      });
    }
  } catch (e) {}

  // 3. AniList GraphQL API (priority 3: LAST — skips any title already found in TMDB or MyAnimeList/Jikan; anime movies go to 'filme')
  try {
    const gql = `query {
      Page(page: 1, perPage: 40) {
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
        const isMovie = a.format === 'MOVIE';
        const cleanDesc = a.description
          ? String(a.description).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260)
          : 'Sinopse disponível no AniList.';
        registerItem({
          id: `anilist-${a.id}`,
          title: a.title?.english || a.title?.romaji || 'Anime sem título',
          originalTitle: a.title?.romaji || '',
          nativeTitle: a.title?.native || '',
          type: isMovie ? 'filme' : 'anime',
          platform: isMovie ? 'Cinema' : 'Crunchyroll',
          date: dateStr,
          dateLabel: dateStr || (a.season ? `${a.season} ${y || '2027'}` : '2027 (Sem data)'),
          tag: isMovie ? 'Filme Anime' : 'AniList',
          genre: (a.genres || []).slice(0, 3).join(' · ') || (isMovie ? 'Anime · Filme' : 'Anime'),
          credits: a.studios?.nodes?.[0]?.name || 'AniList',
          synopsis: cleanDesc + (a.description && a.description.length > 260 ? '…' : ''),
          note: 'Sincronizado automaticamente via servidor (AniList GraphQL API).',
          posterUrl: a.bannerImage || a.coverImage?.extraLarge || a.coverImage?.large || '',
          trailerId: (a.trailer?.site === 'youtube' && a.trailer?.id) ? a.trailer.id : '',
          sourceUrl: a.siteUrl || `https://anilist.co/anime/${a.id}`
        }, 'anilist');
      });
    }
  } catch (e) {}

  return res.status(200).json({ updatedAt: new Date().toISOString(), count: items.length, items });
}
