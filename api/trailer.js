const OFFICIAL_CHANNEL_RE = /netflix|hbo\s*max|\bmax\b|prime\s*video|amazon\s*mgm|disney|star\s*wars|marvel|warner\s*bros|universal\s*pictures|paramount|sony\s*pictures|apple\s*tv|crunchyroll|searchlight|20th\s*century|illumination|pixar|dreamworks|lionsgate|a24|neon|mubi|focus\s*features|toho|bandai|aniplex|viz\s*media|pictures|studios|animation|brasil\s*oficial/i;

const BLOCKED_TITLE_RE = /fan[\s-]?made|concept\s*trailer|fake\s*trailer|ai[\s-]?(?:generated|trailer)|parody|par[óo]dia|reaction|rea[cç][ãa]o|review|an[áa]lise|breakdown|explained|explicado|recap|resumo|easter\s*egg|teoria|theory|rumor|wraps?\s*filming|interview|entrevista|behind\s*the\s*scenes|bastidores|#shorts|\bshorts\b|soundtrack|trilha\s*sonora|\bost\b|music\s*video|tribute|homenagem|edit\b|ranking|top\s*\d+|live\s*stream|podcast|gameplay/i;

const TRAILER_INTENT_RE = /\b(?:trailer|teaser|pr[ée]via|first\s*look|official|oficial|sneak\s*peek)\b/i;

function norm(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanTargetTitle(raw) {
  return norm(
    String(raw || '')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\b(?:t\d+|s\d+|temporada\s*\d+|season\s*\d+|parte?\s*\d+)\b/gi, ' ')
  );
}

function extractTokens(str) {
  const stop = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'no', 'na', 'um', 'uma', 'the', 'of', 'and', 'in', 'to', 'for', 'on', 'at', 'with', 'por', 'para']);
  return cleanTargetTitle(str)
    .split(/\s+/)
    .filter(w => w.length >= 2 && !stop.has(w));
}

function scoreCandidate(item, targetTitle) {
  const vidTitleRaw = item?.snippet?.title || '';
  const channelRaw = item?.snippet?.channelTitle || '';
  const vidTitle = norm(vidTitleRaw);
  const channel = norm(channelRaw);

  if (!item?.id?.videoId) return -1;
  if (BLOCKED_TITLE_RE.test(vidTitleRaw)) return -1;
  if (!TRAILER_INTENT_RE.test(vidTitleRaw)) return -1;

  const targetTokens = extractTokens(targetTitle);
  if (targetTokens.length > 0) {
    const matched = targetTokens.filter(t => vidTitle.includes(t)).length;
    const ratio = matched / targetTokens.length;
    // Require strong title overlap so wrong movies/remakes don't slip through
    if (targetTokens.length <= 2 && matched < targetTokens.length) return -1;
    if (targetTokens.length > 2 && ratio < 0.65) return -1;
  }

  let score = 0;
  if (OFFICIAL_CHANNEL_RE.test(channelRaw)) score += 50;
  if (/\b(?:official|oficial)\b/i.test(vidTitleRaw)) score += 25;
  if (/\btrailer\b/i.test(vidTitleRaw)) score += 20;
  if (/\bteaser\b/i.test(vidTitleRaw)) score += 12;
  if (/brasil|br\b|dublado|legendado/i.test(vidTitleRaw + ' ' + channelRaw)) score += 8;
  if (/2027/.test(vidTitleRaw)) score += 10;
  if (/200\d|201\d/.test(vidTitleRaw) && !/202[5-7]/.test(vidTitleRaw)) score -= 40;
  if (channel.includes('trailer')) score += 5;

  // Reject unverified channels when video doesn't even clearly say official trailer
  if (!OFFICIAL_CHANNEL_RE.test(channelRaw) && !/\b(?:official|oficial)\s+(?:teaser|trailer)\b/i.test(vidTitleRaw)) {
    return -1;
  }

  return score;
}

export default async function handler(req, res) {
  const q = String(req.query.q || '').trim();
  const title = String(req.query.title || q.replace(/trailer.*$/i, '')).trim();
  const apiKey = process.env.YOUTUBE_API_KEY;

  if (!q) return res.status(400).json({ error: 'Missing query parameter q' });
  if (!apiKey) return res.status(503).json({ error: 'YOUTUBE_API_KEY not configured on server' });

  try {
    const url =
      'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&videoEmbeddable=true' +
      `&q=${encodeURIComponent(q)}&key=${encodeURIComponent(apiKey)}`;
    const r = await fetch(url);
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: data.error?.message || 'YouTube API error' });

    const candidates = (data.items || [])
      .map(item => ({ item, score: scoreCandidate(item, title) }))
      .filter(x => x.score >= 20)
      .sort((a, b) => b.score - a.score);

    const best = candidates[0]?.item || null;
    if (!best) {
      // Short 6-hour cache so new official trailers are picked up automatically when released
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
