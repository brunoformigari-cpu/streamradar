const FEEDS = [
  {
    name: 'IGN Brasil',
    category: 'mixed',
    url: 'https://br.ign.com/feed.xml',
    limit: 12
  },
  {
    name: 'Jovem Nerd',
    category: 'mixed',
    url: 'https://jovemnerd.com.br/feed-completo',
    limit: 10
  },
  {
    name: 'Omelete',
    category: 'mixed',
    url: 'https://news.google.com/rss/search?q=site:omelete.com.br+(filme+OR+serie+OR+anime+OR+trailer+OR+streaming)&hl=pt-BR&gl=BR&ceid=BR:pt-419',
    limit: 10
  },
  {
    name: 'AdoroCinema',
    category: 'filme',
    url: 'https://news.google.com/rss/search?q=site:adorocinema.com+(estreia+OR+filme+OR+serie+OR+trailer)&hl=pt-BR&gl=BR&ceid=BR:pt-419',
    limit: 10
  },
  {
    name: 'Crunchyroll',
    category: 'anime',
    url: 'https://news.google.com/rss/search?q=site:crunchyroll.com/pt-br/news&hl=pt-BR&gl=BR&ceid=BR:pt-419',
    limit: 10
  },
  {
    name: 'Anime Brasil',
    category: 'anime',
    url: 'https://news.google.com/rss/search?q=(site:jbox.com.br+OR+site:intoxianime.com+OR+site:animenew.com.br)+anime&hl=pt-BR&gl=BR&ceid=BR:pt-419',
    limit: 10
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

function extractImage(block, descRaw) {
  const mediaMatch = block.match(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["']/i);
  if (mediaMatch && mediaMatch[1]) return mediaMatch[1];
  const encMatch = block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image/i)
    || block.match(/<enclosure[^>]+type=["']image[^>]+url=["']([^"']+)["']/i);
  if (encMatch && encMatch[1]) return encMatch[1];
  const imgMatch = decodeEntities(descRaw).match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  if (imgMatch && imgMatch[1]) return imgMatch[1];
  return '';
}

function classifyCategory(title, summary, fallback) {
  const hay = `${title} ${summary}`.toLowerCase();
  if (/\b(anime|mang[aá]|crunchyroll|shonen|isekai|dragon ball|one piece|naruto|jujutsu|demon slayer|chainsaw man|sakamoto|kagurabachi|solo leveling|myanimelist)\b/i.test(hay)) {
    return 'anime';
  }
  if (/\b(s[eé]rie|temporada|epis[oó]dio|season|showrunner|miniss[eé]rie|hbo|netflix|prime video|disney\+|apple tv|paramount\+)\b/i.test(hay) && !/\b(filme|cinema|bilheteria|longa)\b/i.test(hay)) {
    return 'serie';
  }
  if (/\b(filme|cinema|bilheteria|longa|oscar|imax|estreia nos cinemas)\b/i.test(hay)) {
    return 'filme';
  }
  return fallback === 'mixed' ? 'filme' : fallback;
}

function isEntertainmentRelevant(title, category) {
  if (category === 'anime') return true;
  const hay = title.toLowerCase();
  // Filter out pure tech/hardware/politics noise from general feeds like IGN/Jovem Nerd
  if (/\b(ps5|ps6|playstation|xbox|nintendo switch|pc gamer|placa de v[ií]deo|rtx|review de jogo|guia:|como derrotar|como dominar|demo de|patch|atualiza[cç][aã]o de jogo|celular|iphone|android|oferta|promo[cç][aã]o)\b/i.test(hay)) {
    return /\b(filme|s[eé]rie|anime|netflix|prime video|disney\+|hbo|cinema|trailer|temporada)\b/i.test(hay);
  }
  return true;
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
      let title = stripHtml(extractTag(block, 'title'));
      // Strip Google News trailing " - SourceName"
      let source = feed.name;
      const srcTag = stripHtml(extractTag(block, 'source'));
      if (srcTag) source = srcTag;
      if (title.includes(' - ') && feed.url.includes('news.google.com')) {
        const parts = title.split(' - ');
        if (parts.length > 1) {
          parts.pop();
          title = parts.join(' - ').trim();
        }
      }
      const link = decodeEntities(extractTag(block, 'link')).trim();
      const pubDateRaw = stripHtml(extractTag(block, 'pubDate'));
      const descRaw = extractTag(block, 'description');
      let summary = stripHtml(descRaw);
      if (summary.length > 190) summary = summary.slice(0, 187).trim() + '…';
      if (!title || !link) continue;

      const ts = pubDateRaw ? Date.parse(pubDateRaw) : 0;
      const category = classifyCategory(title, summary, feed.category);
      if (!isEntertainmentRelevant(title, category)) continue;

      const image = extractImage(block, descRaw);
      out.push({
        id: `${source.toLowerCase().replace(/[^a-z0-9]+/g, '')}-${Buffer.from(link).toString('base64').slice(0, 16)}`,
        title,
        summary: summary && summary !== title ? summary : 'Clique em Ler matéria para conferir todos os detalhes na fonte original.',
        link,
        source,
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
    return res.status(200).json({
      updatedAt: new Date().toISOString(),
      count: articles.length,
      articles: articles.slice(0, 48)
    });
  } catch (e) {
    return res.status(500).json({ error: e?.message || 'Erro ao carregar notícias' });
  }
}
