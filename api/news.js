const FEEDS = [
  {
    name: 'IGN Brasil',
    category: 'mixed',
    url: 'https://br.ign.com/feed.xml',
    limit: 20
  },
  {
    name: 'Jovem Nerd',
    category: 'mixed',
    url: 'https://jovemnerd.com.br/feed-completo',
    limit: 20
  },
  {
    name: 'Legião dos Heróis',
    category: 'mixed',
    url: 'https://www.legiaodosherois.com.br/feed',
    limit: 20
  },
  {
    name: 'IntoxiAnime',
    category: 'anime',
    url: 'https://www.intoxianime.com/feed/',
    limit: 18
  }
];

function decodeEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
}

function stripHtml(str) {
  return decodeEntities(str)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? m[1].trim() : '';
}

function extractImage(block, descRaw, contentRaw) {
  const mediaMatch = block.match(/<media:(?:content|thumbnail)[^>]+url=["'](https?:\/\/[^"']+)["']/i);
  if (mediaMatch && mediaMatch[1]) return mediaMatch[1];
  const encMatch = block.match(/<enclosure[^>]+url=["'](https?:\/\/[^"']+)["'][^>]*type=["']image/i)
    || block.match(/<enclosure[^>]+type=["']image[^>]+url=["'](https?:\/\/[^"']+)["']/i);
  if (encMatch && encMatch[1]) return encMatch[1];
  const combined = decodeEntities(`${contentRaw || ''} ${descRaw || ''}`);
  const imgMatch = combined.match(/<img[^>]+(?:data-src|src)=["'](https?:\/\/[^"']+)["']/i);
  if (imgMatch && imgMatch[1] && !/gravatar|emoji|pixel|tracking|1x1/i.test(imgMatch[1])) {
    return imgMatch[1];
  }
  return '';
}

const HARD_BLOCK_RE = /\b(bbb|big\s*brother|a\s*fazenda|reality\s*show|novela|futebol|brasileir[aã]o|libertadores|ps5|ps6|playstation|xbox|nintendo|switch\s*2|steam|pc\s*gamer|placa\s*de\s*v[ií]deo|rtx|oferta|promo[cç][aã]o|desconto|cupom|celular|iphone|android|notebook|monitor\s*gamer|review\s*de\s*jogo|guia:|como\s*derrotar|como\s*dominar|demo\s*de|patch\s*notes|gameplay|esports|cs2|valorant|lol|league\s*of\s*legends|fortnite|minecraft\s*update|podcast|nerdcast|quadrinho|hq\s*do)\b/i;

const POSITIVE_MEDIA_RE = /\b(filme|filmes|cinema|cinemas|bilheteria|estreia|estreias|trailer|teaser|pr[eé]via|longa|longa-metragem|oscar|imax|sequ[eê]ncia|prequel|spin-?off|live-?action|anima[cç][aã]o|s[eé]rie|s[eé]ries|temporada|epis[oó]dio|season|miniss[eé]rie|showrunner|elenco|diretor|streaming|netflix|prime\s*video|disney\+|hbo\s*max|\bhbo\b|\bmax\b|apple\s*tv|paramount\+|globoplay|mubi|anime|animes|mang[aá]|crunchyroll|shonen|isekai|est[uú]dio\s*ghibli|map[p]?a|ufotable|toei|myanimelist|marvel|dc\s*studios|star\s*wars|vingadores|batman|superman|harry\s*potter|one\s*piece|jujutsu|demon\s*slayer|chainsaw\s*man|sakamoto|kagurabachi|solo\s*leveling|dragon\s*ball|naruto|bleach|frieren|dandadan)\b/i;

function isStrictlyMedia(title, summary, feedCategory) {
  const hay = `${title} ${summary}`;
  if (HARD_BLOCK_RE.test(title) && !/\b(filme|s[eé]rie|anime|netflix|prime\s*video|disney\+|hbo|cinema|trailer|temporada)\b/i.test(title)) {
    return false;
  }
  if (feedCategory === 'anime') return true;
  return POSITIVE_MEDIA_RE.test(hay);
}

function classifyCategory(title, summary, fallback) {
  const hay = `${title} ${summary}`.toLowerCase();
  if (fallback === 'anime' || /\b(anime|animes|mang[aá]|crunchyroll|shonen|isekai|dragon ball|one piece|naruto|jujutsu|demon slayer|chainsaw man|sakamoto|kagurabachi|solo leveling|frieren|dandadan|myanimelist|toei|mappa|ufotable)\b/i.test(hay)) {
    return 'anime';
  }
  if (/\b(s[eé]rie|s[eé]ries|temporada|epis[oó]dio|season|showrunner|miniss[eé]rie|hbo|netflix|prime video|disney\+|apple tv|paramount\+)\b/i.test(hay) && !/\b(filme|cinema|bilheteria|longa|nos cinemas)\b/i.test(hay)) {
    return 'serie';
  }
  return 'filme';
}

async function fetchOgImage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; StreamRadar/1.0)',
        'Accept': 'text/html'
      }
    });
    if (!resp.ok) return '';
    const html = (await resp.text()).slice(0, 45000);
    const m = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["'](https?:\/\/[^"']+)["']/i)
      || html.match(/<meta[^>]+content=["'](https?:\/\/[^"']+)["'][^>]+property=["']og:image["']/i)
      || html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["'](https?:\/\/[^"']+)["']/i);
    return m && m[1] ? decodeEntities(m[1]) : '';
  } catch (e) {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFeed(feed) {
  try {
    const resp = await fetch(feed.url, {
      headers: {
        'Accept': 'application/rss+xml, application/xml, text/xml, */*',
        'User-Agent': 'StreamRadar/1.0'
      }
    });
    if (!resp.ok) return [];
    const xml = await resp.text();
    const items = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].slice(0, feed.limit);
    const out = [];
    for (const match of items) {
      const block = match[0];
      const title = stripHtml(extractTag(block, 'title'));
      const link = decodeEntities(extractTag(block, 'link')).trim();
      const pubDateRaw = stripHtml(extractTag(block, 'pubDate'));
      const descRaw = extractTag(block, 'description');
      const contentRaw = extractTag(block, 'content:encoded');
      let summary = stripHtml(descRaw);
      if (summary.length > 190) summary = summary.slice(0, 187).trim() + '…';
      if (!title || !link) continue;
      if (!isStrictlyMedia(title, summary, feed.category)) continue;

      const ts = pubDateRaw ? Date.parse(pubDateRaw) : 0;
      const category = classifyCategory(title, summary, feed.category);
      const image = extractImage(block, descRaw, contentRaw);
      out.push({
        id: `${feed.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}-${Buffer.from(link).toString('base64').slice(0, 16)}`,
        title,
        summary: summary && summary !== title ? summary : 'Clique em Ler matéria para conferir todos os detalhes na fonte original.',
        link,
        source: feed.name,
        category,
        image,
        publishedAt: ts && !Number.isNaN(ts) ? new Date(ts).toISOString() : ''
      });
    }
    return out;
  } catch (e) {
    return [];
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=7200');
  try {
    const results = await Promise.all(FEEDS.map(fetchFeed));
    const seen = new Set();
    const articles = [];
    for (const group of results) {
      for (const a of group) {
        const key = a.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        articles.push(a);
      }
    }
    articles.sort((a, b) => {
      const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
      const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
      return tb - ta;
    });

    const top = articles.slice(0, 36);
    // Enrich any article still missing a thumbnail via og:image (in parallel, bounded)
    const missing = top.filter(a => !a.image).slice(0, 18);
    await Promise.all(missing.map(async (a) => {
      const og = await fetchOgImage(a.link);
      if (og) a.image = og;
    }));

    return res.status(200).json({
      updatedAt: new Date().toISOString(),
      count: top.length,
      articles: top
    });
  } catch (e) {
    return res.status(500).json({ error: e?.message || 'Erro ao carregar notícias' });
  }
}
