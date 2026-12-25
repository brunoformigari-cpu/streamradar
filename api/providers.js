function normKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const PINNED_TMDB = {
  'criminal': { endpoint: 'tv', id: 243214 },
  'criminal heranca do crime': { endpoint: 'tv', id: 243214 },
  'vingadores guerras secretas': { endpoint: 'movie', id: 1003598 },
  'avengers secret wars': { endpoint: 'movie', id: 1003598 },
};

const TITLE_ALIASES = {
  'o dia': ['The Day'],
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
  'narnia o sobrinho do mago': ["The Magician's Nephew"],
  'homem aranha alem do aranhaverso': ['Spider-Man: Beyond the Spider-Verse'],
  'como treinar o seu dragao 2': ['How to Train Your Dragon 2'],
  'um lugar silencioso parte iii': ['A Quiet Place Part III'],
  'a mumia o livro dos mortos': ['The Mummy: Book of the Dead'],
  'as tartarugas ninja caos mutante 2': ['Teenage Mutant Ninja Turtles: Mutant Mayhem 2'],
  'a ressurreicao de cristo parte 1': ['The Resurrection of the Christ: Part One'],
  'superman o homem do amanha': ['Superman: Man of Tomorrow', 'Man of Tomorrow'],
  'o homem do amanha': ['Man of Tomorrow', 'Superman: Man of Tomorrow'],
  'o verao que mudou minha vida o filme': ['The Summer I Turned Pretty: The Movie'],
  'diarios de uma apotecaria': ['The Apothecary Diaries'],
  'frieren e a jornada para o alem': ["Frieren: Beyond Journey's End"],
  'o problema dos 3 corpos': ['3 Body Problem'],
  'o cavaleiro dos sete reinos': ['A Knight of the Seven Kingdoms'],
  'o dono de kingstown': ['Mayor of Kingstown'],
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

function cleanCore(raw) {
  return String(raw || '')
    .replace(/\(([^)]*(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc|reboot|spin-?off|202\d|\d+[ªº])[^)]*)\)/gi, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[-–—:]\s*(?:\d+[ªº]?\s*)?(?:temporada|temp\.?|season|parte|part|cour|est[aá]gios|stages|arco|arc)\b.*$/gi, ' ')
    .replace(/\b(?:T\d+|S\d+|\d+[ªº]\s*(?:temporada|temp\.?)|temporada\s*\d+|season\s*\d+|part\s*\d+|parte\s*\d+)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tmdbAuth(tmdbKey) {
  const isBearer = tmdbKey.startsWith('eyJ') || tmdbKey.length > 60;
  return {
    headers: isBearer ? { Authorization: `Bearer ${tmdbKey}`, 'Accept': 'application/json' } : { 'Accept': 'application/json' },
    keyParam: isBearer ? '' : `&api_key=${encodeURIComponent(tmdbKey)}`,
    firstKeyParam: isBearer ? '' : `?api_key=${encodeURIComponent(tmdbKey)}`,
  };
}

function mapList(arr) {
  const seen = new Set();
  const out = [];
  for (const p of (arr || [])) {
    if (!p || !p.provider_name) continue;
    if (seen.has(p.provider_id || p.provider_name)) continue;
    seen.add(p.provider_id || p.provider_name);
    out.push({
      id: p.provider_id,
      name: p.provider_name,
      logo: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : '',
    });
  }
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  const title = String(req.query?.title || '').trim();
  const originalTitle = String(req.query?.originalTitle || '').trim();
  const type = String(req.query?.type || 'serie').trim().toLowerCase();
  const rawId = String(req.query?.id || '').trim();
  const rawYear = String(req.query?.year || '').replace(/\D/g, '').slice(0, 4);
  const tmdbKey = (process.env.TMDB_API_KEY || '').trim();

  if (!tmdbKey) {
    return res.status(200).json({ available: false, reason: 'missing_tmdb_key' });
  }
  if (!title && !rawId) {
    return res.status(400).json({ error: 'Missing title or id' });
  }

  const { headers, keyParam, firstKeyParam } = tmdbAuth(tmdbKey);
  const endpoint = type === 'filme' ? 'movie' : 'tv';
  let tmdbTarget = null;

  // 1. Direct TMDB ID when item came from TMDB sync (e.g. tmdb-movie-123 or tmdb-tv-456)
  const idMatch = rawId.match(/^tmdb-(movie|tv)-(\d+)$/i);
  if (idMatch) {
    tmdbTarget = { endpoint: idMatch[1].toLowerCase(), id: idMatch[2] };
  }

  // 2. Pinned TMDB ID
  const nkTitle = normKey(title);
  if (!tmdbTarget) {
    const pinned = PINNED_TMDB[nkTitle] || PINNED_TMDB[normKey(originalTitle)];
    if (pinned) tmdbTarget = pinned;
  }

  // 3. Search TMDB by alias / originalTitle / title
  if (!tmdbTarget) {
    const aliases = TITLE_ALIASES[nkTitle] || [];
    const candidates = [...new Set([
      ...aliases,
      originalTitle ? cleanCore(originalTitle) : '',
      cleanCore(title),
    ].filter(s => s && s.length >= 2))];

    for (const q of candidates.slice(0, 3)) {
      try {
        const yearParam = rawYear
          ? (endpoint === 'movie' ? `&primary_release_year=${rawYear}` : `&first_air_date_year=${rawYear}`)
          : '';
        const sUrl = `https://api.themoviedb.org/3/search/${endpoint}?language=pt-BR&query=${encodeURIComponent(q)}${yearParam}&page=1${keyParam}`;
        const sResp = await fetch(sUrl, { headers });
        if (!sResp.ok) continue;
        const sData = await sResp.json();
        const hit = (sData.results || [])[0];
        if (hit && hit.id) {
          tmdbTarget = { endpoint, id: hit.id };
          break;
        }
      } catch (e) {}
    }

    // Retry without year filter for returning series (e.g. Season 2+)
    if (!tmdbTarget && endpoint === 'tv') {
      for (const q of candidates.slice(0, 2)) {
        try {
          const sUrl = `https://api.themoviedb.org/3/search/tv?language=pt-BR&query=${encodeURIComponent(q)}&page=1${keyParam}`;
          const sResp = await fetch(sUrl, { headers });
          if (!sResp.ok) continue;
          const sData = await sResp.json();
          const hit = (sData.results || [])[0];
          if (hit && hit.id) {
            tmdbTarget = { endpoint: 'tv', id: hit.id };
            break;
          }
        } catch (e) {}
      }
    }
  }

  if (!tmdbTarget) {
    return res.status(200).json({ available: false, reason: 'not_found' });
  }

  try {
    const wpUrl = `https://api.themoviedb.org/3/${tmdbTarget.endpoint}/${tmdbTarget.id}/watch/providers${firstKeyParam}`;
    const wpResp = await fetch(wpUrl, { headers });
    if (!wpResp.ok) {
      return res.status(200).json({ available: false, reason: `tmdb_${wpResp.status}` });
    }
    const wpData = await wpResp.json();
    const br = wpData?.results?.BR;
    if (!br) {
      return res.status(200).json({ available: false, tmdbId: tmdbTarget.id, reason: 'no_br_data' });
    }

    const flatrate = mapList(br.flatrate);
    const rent = mapList(br.rent);
    const buy = mapList(br.buy);
    const free = mapList([...(br.free || []), ...(br.ads || [])]);
    const hasAny = flatrate.length || rent.length || buy.length || free.length;

    return res.status(200).json({
      available: Boolean(hasAny),
      tmdbId: tmdbTarget.id,
      region: 'BR',
      link: br.link || `https://www.themoviedb.org/${tmdbTarget.endpoint}/${tmdbTarget.id}/watch?locale=BR`,
      flatrate,
      rent,
      buy,
      free,
    });
  } catch (e) {
    return res.status(200).json({ available: false, reason: 'fetch_error' });
  }
}
