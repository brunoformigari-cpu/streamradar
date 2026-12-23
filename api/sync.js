export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  const items = [];
  const tmdbKey = (process.env.TMDB_API_KEY || '').trim();

  // 1. TMDB (movies & TV for 2027 in pt-BR)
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
          items.push({
            id: `tmdb-movie-${m.id}`,
            title: m.title || m.original_title || 'Sem título',
            originalTitle: m.original_title || '',
            type: 'filme',
            platform: 'HBO Max',
            date: m.release_date || '',
            dateLabel: m.release_date || '2027 (Sem data)',
            tag: 'TMDB · Filme',
            genre: 'Filme · Lançamento 2027',
            credits: 'Atualizado via TMDB',
            synopsis: m.overview || 'Sinopse ainda não disponível em português no TMDB.',
            note: 'Sincronizado automaticamente via servidor (TMDB).',
            posterUrl: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : '',
            sourceUrl: `https://www.themoviedb.org/movie/${m.id}`
          });
        });
      }
      if (tRes.ok) {
        const tData = await tRes.json();
        (tData.results || []).slice(0, 20).forEach(tv => {
          items.push({
            id: `tmdb-tv-${tv.id}`,
            title: tv.name || tv.original_name || 'Sem título',
            originalTitle: tv.original_name || '',
            type: 'serie',
            platform: 'Netflix',
            date: tv.first_air_date || '',
            dateLabel: tv.first_air_date || '2027 (Sem data)',
            tag: 'TMDB · Série',
            genre: 'Série · Lançamento 2027',
            credits: 'Atualizado via TMDB',
            synopsis: tv.overview || 'Sinopse ainda não disponível em português no TMDB.',
            note: 'Sincronizado automaticamente via servidor (TMDB).',
            posterUrl: tv.poster_path ? `https://image.tmdb.org/t/p/w500${tv.poster_path}` : '',
            sourceUrl: `https://www.themoviedb.org/tv/${tv.id}`
          });
        });
      }
    } catch (e) {}
  }

  // 2. MyAnimeList via public Jikan API v4 (no key required)
  try {
    const jRes = await fetch('https://api.jikan.moe/v4/seasons/upcoming?limit=25');
    if (jRes.ok) {
      const jData = await jRes.json();
      (jData.data || []).forEach(a => {
        const airedFrom = a.aired?.from ? a.aired.from.slice(0, 10) : '';
        const yearNum = a.year || (airedFrom ? parseInt(airedFrom.slice(0, 4), 10) : 0);
        if (yearNum && yearNum > 2027) return;
        items.push({
          id: `mal-${a.mal_id}`,
          title: a.title_english || a.title || 'Anime sem título',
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
        });
      });
    }
  } catch (e) {}

  return res.status(200).json({ updatedAt: new Date().toISOString(), count: items.length, items });
}
