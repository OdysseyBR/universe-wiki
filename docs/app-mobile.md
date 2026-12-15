# App nativo da Vaha Wiki (Fase 5)

Aplicativo próprio para celular, feito com **Expo SDK 58 + React Native 0.88 + Expo Router 58** em `mobile/`.
Tem navegação e interface nativas de celular (abas inferiores, pilha de telas, componentes React Native) — não é
um WebView nem um port do site. Compartilha com o site e com as funções `/api` apenas os **módulos puros** de
`shared/`, garantindo que busca, menções, markdown do assistente, relatos, relacionamentos e glossário se
comportem exatamente do mesmo jeito em todo lugar.

- Código do app: `mobile/` (veja também `mobile/README.md`, com passos de instalação/build).
- Testes: `node scripts/test-mobile.mjs` (na raiz).

## O que o app faz

| Tela | Rota | Destaques |
| --- | --- | --- |
| Início | `(tabs)/index` | resumo com contagens, atalho de busca, card do assistente, universos, atualizados recentemente, exploração rápida, categorias |
| Buscar | `(tabs)/search` | `shared/search.js` completo: filtros (`q`, `cat`, `uni`), `#tag`, `"frase exata"`, tolerância a erros, "Você quis dizer", trechos destacados, recentes e tags populares |
| Perguntar à Vaha | `(tabs)/ask` | streaming de `/api/ask`, contexto do artigo (`?article=`), histórico local, sugestões, fontes `X-Sources`, copiar resposta |
| Mais | `(tabs)/more` | atalhos para explorar, abrir o site, compartilhar, estatísticas e "atualizar dados agora" |
| Artigo | `article/[id]` | infobox, índice, conteúdo nativo, tabelas detalhadas, relações, família, linha do tempo, backlinks, relacionados, copiar link, compartilhar, perguntar e relatar erro |
| Categoria | `category/[cat]` | artigos publicados da categoria, filtro por universo |
| Linha do tempo | `timeline` | eventos de todos os artigos publicados com busca, filtro por universo e por era |
| Mapas | `maps` e `maps/[id]` | lista de mapas; imagem com marcadores tocáveis (percentuais), card do marcador ativo e lista de marcadores |
| Glossário | `glossary` | termos da wiki (`WIKI_TERMS`) + índice alfabético dos artigos |
| Todas as páginas | `all` | índice A–Z com busca por título/código/tag/categoria e filtro `?uni=` |
| Mudanças recentes | `recent` | artigos ordenados por atualização |
| Artigo aleatório | `random` | sorteia um artigo publicado e abre |
| Sobre | `about` | o que é a wiki, recursos, avisos sobre IA/rascunhos, link para o site |
| Relatar erro | `report` (modal) | formulário de relato com validação compartilhada |
| 404 | `+not-found` | página não encontrada |

Detalhes de comportamento:

- **Rascunhos nunca aparecem.** A leitura passa por `wiki.js`, que filtra `isPublished` (artigos antigos sem
  `status` contam como publicados). `fetchArticle` devolve `null` para rascunho/inexistente. Linha do tempo,
  mapas, busca, glossário, relacionados e backlinks usam apenas a lista filtrada.
- **Offline.** `cachedLoad` guarda as respostas no `AsyncStorage` com TTL (artigos/artigo 5 min, taxonomia
  30 min, mapas 10 min). Se a rede falhar e houver cache, devolve o cache marcado como `stale`, exibido no
  aviso "Sem conexão — mostrando os dados salvos no aparelho". Puxar para baixo força atualização.
- **Deep links.** Abrir `/article/:id` ou `/report?article=:id` direto busca o artigo individualmente
  (`fetchArticle`) quando ele ainda não está na lista em memória.
- **Menu de ações do artigo.** "Perguntar à Vaha" leva `/ask?article=<código|id>`; "Relatar erro" abre o modal
  `/report?article=<id>`; copiar link usa `SITE_URL/article/:id`; compartilhar usa o `Share` nativo.

## Arquitetura

```
mobile/app/                rotas (Expo Router, arquivos = telas)
  _layout.jsx              GestureHandlerRootView > SafeAreaProvider > WikiDataProvider > Stack
  (tabs)/_layout.jsx       Tabs: Início, Buscar, Perguntar, Mais
  ...                      telas de detalhe empilhadas
mobile/src/
  context/WikiDataContext  carrega artigos/categorias/universos/mapas em paralelo; expõe byId, index
                           (buildArticleIndex), rótulos, artigos por categoria, refresh e stale/error
  lib/config.js            WIKI_URL, FIREBASE público, CACHE_TTL, STORAGE_KEYS, APP_VERSION
  lib/firestoreRest.js     Firestore REST v1 (decode/encode, listagem paginada, get, commit de relato)
  lib/cache.js             AsyncStorage com TTL + fallback stale
  lib/wiki.js              fetchPublishedArticles/Categories/Universes/Maps/Article, createReport
  lib/askClient.js         POST {WIKI_URL}/api/ask com streaming e parser de X-Sources
  lib/theme.js             paleta da wiki (a mesma de src/index.css) e medidas
  components/              HtmlContent, ArticleParts, ArticleCard, ReportForm, ui (Chip, SearchBar,
                           EmptyState, Loading, SkeletonList, StaleBanner, SectionTitle, Card)
```

### Dados via Firestore REST

O app **não usa o SDK `firebase`** (nem `google-services.json`): isso deixa o bundle menor, evita configuração
nativa e dispensa login para ler a wiki. Tudo vai pela API REST do Firestore com a chave pública do projeto
(`projects/universe-wiki`), protegida pelas regras de `firestore.rules`:

- `GET /documents/{collection}?pageSize=300` com paginação automática por `nextPageToken`.
- `GET /documents/articles/{id}` (404 → `null`).
- Decodificação: `stringValue`, `integerValue`, `doubleValue`, `booleanValue`, `timestampValue` → `Date`,
  `nullValue`, `referenceValue`, `geoPointValue`, `arrayValue`, `mapValue` (recursivo). O `id` vem do nome do
  documento.
- **Relato** (única escrita): `POST /documents:commit` com

  ```json
  {
    "writes": [{
      "update": { "name": "projects/universe-wiki/databases/(default)/documents/reports/<id>", "fields": { ... } },
      "currentDocument": { "exists": false },
      "updateTransforms": [{ "fieldPath": "createdAt", "setToServerValue": "REQUEST_TIME" }]
    }]
  }
  ```

  `currentDocument.exists == false` garante que é só criação; `createdAt` vem do servidor (`REQUEST_TIME`), então
  a regra `createdAt == request.time` continua valendo; `wiki.js` envia os campos validados + `status: 'open'`.
  O id do relato é gerado no app (20 caracteres alfanuméricos), como o `addDoc` do SDK faria.

### IA do leitor no app

`askClient.askVaha` chama `POST {WIKI_URL}/api/ask` com `{ question, articleCode?, history }` usando `fetch`
de `expo/fetch` (necessário para `res.body.getReader()` no React Native). Se o streaming não estiver
disponível, cai para `res.text()`. As fontes chegam no header `X-Sources` (JSON codificado com
`encodeURIComponent`), lidas por `parseSourcesHeader`. A tela `(tabs)/ask`:

- carrega/salva o histórico em `AsyncStorage` (`vaha_mobile_ask_v1`, últimas 30 mensagens);
- envia no máximo as últimas 4 mensagens (até 2000 caracteres cada) como histórico;
- renderiza a resposta com `renderAssistantMarkdown(texto, articles)` → HTML seguro → `parseContentHtml` →
  componentes nativos; menções `[[código]]` e chips de fontes abrem `/article/:id`;
- suporta parar (`AbortController`), tentar de novo, limpar conversa e copiar a resposta (`expo-clipboard`);
- aceita `?article=` (contexto do artigo, enviado como `articleCode`) e `?q=` (pergunta automática).

O servidor continua sendo o único lugar com `GROQ_API_KEY` (e `CEREBRAS_API_KEY` opcional). O `/api/ask` já
aceita requisições sem header `Origin` (`isAllowedOrigin`), então o `fetch` nativo do celular funciona sem
configuração adicional de CORS.

### HTML da wiki → componentes nativos (`shared/contentblocks.js`)

O editor salva o conteúdo em HTML (TipTap StarterKit) e o site o injeta com `dangerouslySetInnerHTML`. No app
não existe DOM nem WebView: `parseContentHtml(html)` monta uma árvore simples e segura, e `HtmlContent.jsx`
desenha cada nó com `<Text>`, `<View>`, `<ScrollView>` e `<Image>`.

- Blocos: `heading` (nível 1–4, `id`), `paragraph`, `list` (`ordered`, `start?`, itens com `depth` para
  sublistas), `quote` (blocos internos), `code` (texto puro de `<pre>`), `divider`, `image` (só
  `http(s)`/caminho interno), `table` (linhas com `header` e células em inlines).
- Inlines: `text` (com flags `bold`, `italic`, `strike`, `underline`, `code`), `break`, `wiki` (link
  `/article/:id`), `anchor` (`#...`), `link` (`http(s)` ou `mailto`), `path` (caminho interno do site) e
  `broken` (`span.wiki-link-broken`).
- Segurança: nada é executado; `script`/`style` são descartados; tags desconhecidas viram texto; `<` solto
  vira texto; esquemas `javascript:`/`data:` não viram link; `img` com `src` inválido é descartado.
- Títulos sem `id` recebem `heading-N` (sem colidir com ids existentes); o índice (`toc`) usa h2/h3 e só
  aparece com 2 ou mais entradas, como no site.
- Antes de renderizar, a tela do artigo roda `parseWikiLinks(article.content, articles)`, então menções
  `[[código]]` viram links `wiki`, e as quebradas viram `broken` (vermelho, sublinhado, sem navegar).
- A resposta do assistente passa pelo mesmo caminho (`aimarkdown.js` → `contentblocks.js`).

### Módulos compartilhados (fonte única)

Além dos que já existiam (`search`, `articles`, `categories`, `universes`, `wikilink`, `ask`, `aimarkdown`,
`reports`, `site`), a Fase 5 criou/ajustou módulos puros usados pelo site **e** pelo app:

| Módulo | Conteúdo | Quem usa |
| --- | --- | --- |
| `shared/contentblocks.js` | `decodeEntities`, `parseHtmlTree`, `parseContentHtml`, `inlinesToText`, `blocksToText` | `HtmlContent` (artigo e assistente) e testes |
| `shared/time.js` | `toDate`, `formatRelativeTime`, `formatDate`, `formatDateTime` | cartões, artigo, linha do tempo, "Mais" |
| `shared/glossary.js` | `WIKI_TERMS`, `glossaryLetter`, `groupGlossaryEntries`, `filterWikiTerms` | `mobile/app/glossary.jsx` (e `all.jsx`), `src/pages/Glossary.jsx` |
| `shared/reports.js` | + `REPORT_COOLDOWN_MS` (60s), `reportCooldownRemaining` | `ReportForm` (app) e `ReportModal` (site) |
| `shared/articleutils.js` | `stripHtml`, `sortByTitle`, `getRelatedArticles`, `computeBacklinksMap`, `getBacklinks`, `computeBrokenLinks`, `computeOrphans`, `resolveCodes`, `resolveFamily`, `resolveRelations`, `RELATION_TYPES` | `src/lib/articleUtils.js` (reexporta) e telas do app |

`mobile/metro.config.js` adiciona `../shared` ao `watchFolders` para o Metro empacotar esses módulos. Os
módulos importados pelo app são puros (sem `process.env`, `node:*`, `window` ou `document` — verificado pelo
teste).

### Interface e identidade visual

`src/lib/theme.js` reproduz a paleta do site (`src/index.css`): azul-marinho `#284b63` nos cabeçalhos e
cabeçalho do app, verde-água `#3c6e71` nos destaques, dourado `#d4b60e` em realces, vermelho `#d02b1c` para
erros, superfícies claras e bordas `#c8ccd1`. A navegação usa `expo-router` com:

- **Stack raiz** com cabeçalho azul-marinho e títulos em português; `report` com `presentation: 'modal'`.
- **Abas** Início · Buscar · Perguntar · Mais com ícones `Ionicons` (preenchidos quando ativos).
- Componentes próprios de celular: cartões de artigo, chips de filtro, barra de busca, estados vazios,
  esqueletos de carregamento, banner de offline, índice do artigo com rolagem até o título, tabelas com
  rolagem horizontal, linha do tempo com trilho vertical e marcadores de mapa tocáveis.
- Acessibilidade: `accessibilityRole`, `accessibilityLabel` e estados selecionados nos controles principais.

## Testes (`scripts/test-mobile.mjs`)

O teste roda sem dependências e cobre:

1. **`contentblocks`** — entidades HTML (nomeadas, decimais, hexadecimais, inválidas), árvore com void tags,
   `<` solto, comentários, títulos/ids/toc (incluindo colisões), inlines (negrito, itálico, riscado, sublinhado,
   código, quebra), links (`wiki`, `anchor`, `link`, `path`, `broken`), rejeição de `javascript:`/`data:`,
   listas com profundidade e `start`, citação, código, divisor, imagens, tabelas com cabeçalho, descarte de
   `script`/`style`, integração com `renderAssistantMarkdown` (menções resolvidas, texto customizado, menção
   quebrada, negrito, código, toc).
2. **`time`** — `toDate` (Date, Timestamp, segundos, número, ISO, inválidos), `formatRelativeTime` (passado,
   futuro, singular/plural), `formatDate`, `formatDateTime`.
3. **`glossary`** — termos, letra inicial (acentos, `#`), agrupamento A–Z com `#` no fim, filtro.
4. **`reports`** — `REPORT_COOLDOWN_MS`, `reportCooldownRemaining` (string, zero, futuro), validação e conjunto
   exato de campos do relato.
5. **`articleutils`/`search`** — backlinks/relacionados ignorando rascunhos, órfãos, `stripHtml`, ordenação
   pt-BR, tipos de relação, `normalizeText`.
6. **Integridade do app** — arquivos esperados, rotas do Stack/abas existindo como arquivos, imports relativos
   resolvidos (só `mobile/` e `shared/`), todas as dependências importadas declaradas no `package.json`,
   ausência de WebView/`dangerouslySetInnerHTML`/`eval`/SDK `firebase`, pureza dos módulos `shared/`, variáveis
   `EXPO_PUBLIC_*` permitidas, `package.json`/`app.json`/`eas.json` válidos, PNGs 1024×1024, e as regras de
   dados (REST com `exists:false` + `REQUEST_TIME`, `isPublished`, streaming de `/api/ask`, honeypot e
   cooldown do relato).

Rodar também os testes existentes garante que os reexports do site continuam funcionando:

```bash
node scripts/test-search.mjs
node scripts/test-reports.mjs
node scripts/test-ask.mjs
node scripts/test-assist.mjs
node scripts/test-articlefile.mjs
node scripts/test-mobile.mjs
npm run build
```

## Build, publicação e o que depende de você

O código está completo no repositório, mas **não dá para gerar APK/AAB neste ambiente** (sem Android
Studio/SDK, sem conta Expo e sem `npm install` em `mobile/`). Passo a passo detalhado em `mobile/README.md`;
resumo:

1. `cd mobile && npm install && npm start` — testar no Expo Go (ou `npm run android` com emulador).
2. `npx expo-doctor` / `npx expo install --check` — conferir versões (SDK 58).
3. `eas login && eas init` (cria `extra.eas.projectId` em `app.json`).
4. `eas build -p android --profile preview` → APK de teste; `eas build -p android --profile production` → AAB;
   `eas submit -p android --profile production` → Play Store.
5. Publicar as `firestore.rules` atualizadas no Firebase Console (leitura pública + bloco de `reports`).
6. Garantir `GROQ_API_KEY` nas variáveis de ambiente da Vercel e `/api/ask` respondendo em produção.

### Pendências / decisões para o usuário

- **Identificadores do app**: `xyz.vahawiki.app` em `app.json` (`android.package`, `ios.bundleIdentifier`) —
  troque se quiser outro; não pode mudar depois de publicado na Play Store.
- **Conta de desenvolvedor Google Play** (US$ 25 uma vez) e, para iOS, Apple Developer (US$ 99/ano).
- **Projeto EAS**: `eas init` gera o `projectId` e o `eas.json` já está pronto (`preview` = APK,
  `production` = AAB).
- **Firebase/OAuth nativo**: não é necessário para o app atual (leitura REST pública + relato REST). Só seria
  preciso configurar SHA-1, `google-services.json` e client IDs se um dia o app ganhar login Google/admin —
  por segurança, a edição e a moderação continuam no site.
- **Privacidade**: antes de publicar, preencha a política de privacidade e o formulário "Data safety" da Play
  Store (o app não pede login, não coleta localização/contatos; envia relatos com contato opcional; usa
  Firebase público e o assistente do site).

## Solução de problemas

- **"Não foi possível carregar a wiki"** — sem rede e sem cache no aparelho: conecte-se e tente de novo. Com
  dados em cache o app continua funcionando offline e mostra o banner de dados salvos.
- **Relato não envia (403)** — as `firestore.rules` com o bloco `match /reports/{reportId}` ainda não foram
  publicadas, ou o relógio do aparelho está muito fora do horário real (a regra exige `createdAt ==
  request.time`, que é gerado pelo servidor; o app não envia data).
- **Assistente responde "não configurado"** — falta `GROQ_API_KEY` na Vercel (e redeploy) ou `WIKI_URL` não
  está apontando para o site publicado.
- **Expo Go reclama de versão** — o Expo Go da loja precisa suportar o SDK 58; se não suportar, use um
  development build (`eas build --profile development`) ou emulador com o SDK correspondente.
