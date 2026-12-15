# Busca da wiki

A busca é implementada em `shared/search.js` (módulo **puro**, sem React/Firebase) e usada
pela página `/search`, pela paleta `Ctrl+K`, pelo seletor de artigos e pelo seletor de
menções do editor. Também serve de base para a recuperação de contexto do assistente de IA.

## Sintaxe da consulta

- `palavra` — busca por palavra/prefixo (`rei` encontra “reino”, “reinado”…).
- `"frase exata"` — exige a sequência de palavras na ordem.
- `#tag` — filtra por tag do artigo (combina com os demais termos).
- Palavras comuns em português (`de`, `da`, `que`, `para`, `com`…) são ignoradas como
  stopwords quando há outros termos.
- Acentos, maiúsculas e pontuação são normalizados (`Reino de Alfa` = `reino de alfa`).
- Pequenos erros de digitação são tolerados (distância de Levenshtein limitada ao tamanho
  da palavra; os termos originais valem mais que os aproximados).
- Se nenhum artigo casa com todos os termos, a busca mostra resultados **relaxados**
  (parciais) com aviso e, quando há um termo provável, a sugestão **“Você quis dizer…”**.

## Filtros e ranking

- Filtros: categoria, universo e `includeDrafts` (somente admin). Rascunhos nunca aparecem
  para leitores.
- Peso dos campos: título 12, código 9, tags 7, resumo 5, linha do tempo 4, infobox 3,
  relações/família/listas 2, conteúdo 1,5.
- Frequência com saturação (não adianta repetir a palavra) e bônus para quem casa todos os
  termos (resultado “completo”).
- Cada resultado traz `snippet` (melhor trecho) e `highlightSegments` (trechos destacados
  para `<mark>`), além de `matchedFields`.

## API

```js
import { searchWikiArticles, parseQuery, buildSearchDoc } from '../shared/search.js'

const { results, total, relaxed, suggestion } = searchWikiArticles(articles, 'reino #vaha', {
  category: 'reinos-e-nacoes',
  universe: 'vaha',
  includeDrafts: false, // padrão
  allowPartial: true,   // usado pelo assistente de IA
  limit: 50,
})
// results[i] = { article, score, complete, matchedFields, snippet: { field, text } }
```

Em `src/lib/db.js`, `searchWiki(termo, opções)` faz a busca sobre `getAllArticles()`, e
`searchArticles(termo)` mantém a assinatura antiga devolvendo a lista de artigos ranqueada.

## Página `/search`

- Parâmetros de URL: `q`, `cat`, `uni` (permite compartilhar o link da busca).
- Filtros de categoria e universo em `<select>`; chips de tags; título, trecho e tags
  destacados; aviso de resultados parciais; botão de sugestão; estado vazio com atalho para
  perguntar à IA (`/ask?q=...`).
- Carrega todos os artigos uma vez e filtra rascunhos pelo módulo compartilhado
  (`includeDrafts: isAdmin`).

## Testes

```bash
node scripts/test-search.mjs
```
