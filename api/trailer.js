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

function extractTokens(str) {
  const stop = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'no', 'na', 'um', 'uma', 'the', 'of', 'and', 'in', 'to', 'for', 'on', 'at', 'with', 'por', 'para', 'prime', 'video']);
  return norm(str)
    .split(/\s+/)
    .filter(w => w.length >= 2 && !stop.has(w));
}

function titleMatches(vidTitleNorm, candidates) {
  for (const cand of candidates) {
    const tokens = extractTokens(cand);
    if (!tokens.length) continue;
    const matched = tokens.filter(t => vidTitleNorm.includes(t)).length;
    const ratio = matched / tokens.length;
    if (tokens.length <= 2 && matched === tokens.length) return true;
    if (tokens.length > 2 && ratio >= 0.6) return true;
  }
  return false;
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

function scoreCandidate(item, targetCandidates, seasonNum) {
  const vidTitleRaw = item?.snippet?.title || '';
  const channelRaw = item?.snippet?.channelTitle || '';
  const vidTitle = norm(vidTitleRaw);
  const channel = norm(channelRaw);

  if (!item?.id?.videoId) return -1;
  if (BLOCKED_TITLE_RE.test(vidTitleRaw)) return -1;
  if (!TRAILER_INTENT_RE.test(vidTitleRaw)) return -1;
  if (!titleMatches(vidTitle, targetCandidates)) return -1;

  // STRICT SEASON VERIFICATION:
  // If requesting Season 2, 3, 4..., NEVER accept Season 1 or a generic season-less trailer!
  if (seasonNum) {
    const targetN = String(parseInt(seasonNum, 10));
    const mentioned = detectMentionedSeasons(vidTitleRaw);
    if (parseInt(targetN, 10) >= 2) {
      if (!mentioned.has(targetN)) return -1;
      for (const s of mentioned) {
        if (s !== targetN) return -1;
      }
    } else if (mentioned.size > 0 && !mentioned.has('1')) {
      return -1;
    }
  }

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

async function runYtSearch(query, apiKey) {
  const url =
    'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&videoEmbeddable=true' +
    `&q=${encodeURIComponent(query)}&key=${encodeURIComponent(apiKey)}`;
  const r = await fetch(url);
  const data = await r.json();
  if (!r.ok) throw new Error(data.error?.message || 'YouTube API error');
  return data.items || [];
}

export default async function handler(req, res) {
  const rawQ = String(req.query.q || '').trim();
  const rawTitle = String(req.query.title || rawQ.replace(/trailer.*$/i, '')).trim();
  const apiKey = process.env.YOUTUBE_API_KEY;

  if (!rawQ && !rawTitle) return res.status(400).json({ error: 'Missing query parameter q' });
  if (!apiKey) return res.status(503).json({ error: 'YOUTUBE_API_KEY not configured on server' });

  const cleanPt = cleanTargetTitle(rawTitle);
  const seasonNum = extractSeasonNumber(rawTitle);
  const parenAlts = extractParenAlt(rawTitle);
  const aliasEn = TITLE_ALIASES[norm(cleanPt)] || '';

  const matchCandidates = [...new Set([
    cleanPt,
    ...parenAlts,
    aliasEn,
    ...(cleanPt.includes(':') ? cleanPt.split(':').map(s => s.trim()).filter(s => s.length >= 4) : [])
  ].filter(Boolean))];

  const seasonEn = seasonNum ? ` Season ${seasonNum}` : '';
  const searchQueries = [...new Set([
    `${aliasEn || parenAlts[0] || cleanPt}${seasonEn} official trailer`,
    `${cleanPt} trailer oficial`
  ].map(q => q.replace(/\s+/g, ' ').trim()))];

  try {
    let best = null;
    let bestScore = -1;

    for (const q of searchQueries) {
      const items = await runYtSearch(q, apiKey);
      for (const item of items) {
        const s = scoreCandidate(item, matchCandidates, seasonNum);
        if (s > bestScore) {
          bestScore = s;
          best = item;
        }
      }
      // If we found a strong official match in Pass 1, return immediately to save quota
      if (best && bestScore >= 70) break;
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
      status: 'found'
    });
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
