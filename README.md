[README.md](https://github.com/user-attachments/files/36849037/README.md)
# StreamRadar — Deploy Gratuito com Backend Serverless (Vercel)

Este pacote já deixa o **StreamRadar** pronto para publicar na **Vercel** com suas chaves da **YouTube Data API v3** e do **TMDB** protegidas no servidor — assim **qualquer visitante** abre o site com trailers e atualizações funcionando sem precisar digitar nenhuma chave.

## Estrutura do projeto
- `index.html` — Frontend do StreamRadar (chama `/api/trailer` e `/api/sync` automaticamente quando publicado; se aberto localmente no computador, continua aceitando chaves no `localStorage`).
- `api/providers.js` — Função serverless que consulta onde assistir no Brasil (`/watch/providers` do TMDB, região `BR`) com cache de 24h.
- `api/trailer.js` — Função serverless que busca a key oficial do YouTube direto no TMDB (`/movie/{id}/videos` e `/tv/{id}/videos`, com fallback AniList para animes), sem consumir cota da YouTube Data API.
- `api/sync.js` — Função serverless que sincroniza filmes e séries de 2027 no TMDB (`TMDB_API_KEY`) e animes na AniList GraphQL API (sem chave), com cache de 1h.
- `vercel.json` — Configuração de rotas para a Vercel.
- `.env.example` — Exemplo das variáveis de ambiente.

## Como publicar em 3 minutos (grátis)
1. Crie um repositório no **GitHub** e envie todos os arquivos desta pasta (`index.html`, `api/`, `vercel.json`, `README.md`).
2. Acesse [vercel.com](https://vercel.com), entre com sua conta do GitHub e clique em **Add New → Project**.
3. Selecione o repositório que você criou e abra a seção **Environment Variables**:
   - `TMDB_API_KEY` → sua chave v3 (ou Token Bearer) do TMDB
4. Clique em **Deploy**.

Pronto! Sempre que você editar `index.html` ou adicionar novas APIs em `api/` e enviar para o GitHub, a Vercel atualiza o site automaticamente em poucos segundos.
