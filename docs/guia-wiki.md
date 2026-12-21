# Guia completo da Vaha Wiki

> Documento-guia da Vaha Wiki, atualizado contra o código atual do repositório
> (site, funções `/api`, módulos puros de `shared/`, app mobile e regras do
> Firestore). As rotas, limites e mensagens citadas aqui são as que estão no
> código — **não** as de documentos antigos.
>
> O guia tem duas partes:
>
> - **Parte 1 — A wiki por dentro:** todas as páginas, rotas, recursos, área
>   administrativa, dados, segurança, SEO e integrações.
> - **Parte 2 — Artigos em JSON:** como criar um artigo em arquivo `.json`,
>   importar, exportar, o que entra (e o que nunca entra) no arquivo, todos os
>   erros e avisos possíveis, limites e exemplos prontos.

---

## Sumário

**Parte 1 — A wiki por dentro**

1. [Visão geral e stack](#1-visão-geral-e-stack)
2. [Rotas (mapa completo)](#2-rotas-mapa-completo)
3. [Interface, navegação e atalhos](#3-interface-navegação-e-atalhos)
4. [Páginas públicas e leitura](#4-páginas-públicas-e-leitura)
5. [Área administrativa](#5-área-administrativa)
6. [Dados, segurança e integrações](#6-dados-segurança-e-integrações)
7. [Referência de arquivos, testes e pontos de atenção](#7-referência-de-arquivos-testes-e-pontos-de-atenção)

**Parte 2 — Artigos em JSON**

1. [Resumo em 30 segundos](#1-resumo-em-30-segundos)
2. [O que dá para criar em JSON](#2-o-que-dá-para-criar-em-json)
3. [O que entra e o que não entra no arquivo](#3-o-que-entra-e-o-que-não-entra-no-arquivo)
4. [Como obter um arquivo](#4-como-obter-um-arquivo)
5. [Estrutura completa do arquivo](#5-estrutura-completa-do-arquivo)
6. [Campo a campo](#6-campo-a-campo)
7. [Limites](#7-limites)
8. [Erros (a importação é recusada)](#8-erros-a-importação-é-recusada)
9. [Avisos (importa, mas algo foi ajustado)](#9-avisos-importa-mas-algo-foi-ajustado)
10. [Sanitização e segurança](#10-sanitização-e-segurança)
11. [Como importar no editor](#11-como-importar-no-editor)
12. [Depois de importar: revisar, mídia e salvar](#12-depois-de-importar-revisar-mídia-e-salvar)
13. [Modelo mínimo e prompt para IA](#13-modelo-mínimo-e-prompt-para-ia)
14. [Perguntas frequentes](#14-perguntas-frequentes)

---

# Parte 1 — A wiki por dentro

## 1. Visão geral e stack

A **Vaha Wiki** é a enciclopédia digital dos universos literários (Vaha, Vasória,
Blackwood, Arka e outros): personagens, reinos, cidades, conflitos, criaturas,
magias, runas, objetos, famílias e acontecimentos. O site de produção é
`https://www.vahawiki.xyz` e o projeto do Firestore é `universe-wiki`.

| Camada | Tecnologia |
| --- | --- |
| Frontend | React 18 + Vite 5 + Tailwind CSS 3 + React Router v6 |
| Editor de artigos | TipTap 2 (`StarterKit` + `Placeholder`) |
| Banco de dados | Firebase Firestore (acesso direto do cliente) |
| Autenticação | Firebase Auth — login exclusivo via **Google** |
| Mídia | Cloudinary (upload *unsigned* com preset) |
| Atlas | MapLibre GL JS v6 (globo 3D de Valenmor) |
| Funções de servidor | Vercel Functions em `api/` (`ask`, `assist`, `page`, `sitemap`, `llms`) |
| IA | Groq (principal) com Cerebras de reserva — chaves somente no servidor |
| App mobile | Expo SDK 58 / React Native 0.88 / Expo Router em `mobile/` |

Organização das pastas:

- `src/` — site React: `pages/`, `components/`, `contexts/`, `lib/`.
- `shared/` — **módulos puros** (sem React/Firebase/Node) usados pelo site,
  pelas funções `/api`, pelos scripts e pelo app mobile. É a fonte única de
  regras como busca, menções, categorias, universos, artigos, relatos, formato
  de arquivo, glossário, geografia do atlas e textos do site.
- `server/` — helpers das funções Vercel (`ai.js`, `askCore.js`, `assistCore.js`).
- `api/` — funções Vercel (`ask.js`, `assist.js`, `page.js`, `sitemap.js`, `llms.js`).
- `scripts/` — testes em Node e utilitários de build/pré-render/atlas.
- `mobile/` — app nativo Expo (não altera o site; compartilha `shared/`).
- `docs/` — documentação das funcionalidades.
- `public/` — logos e assets estáticos (inclui `public/atlas/`).
- `firestore.rules` — regras de segurança do Firestore.
- `vercel.json` — builds, rewrites e fallback SPA.

Scripts principais (`package.json`):

```bash
npm run dev      # servidor local em http://localhost:5173
npm run build    # vite build + scripts/prerender-home.mjs (pré-render da home)
npm run preview  # preview do build
```

O deploy é automático na Vercel a cada push. As regras do Firestore são
publicadas **manualmente** no Firebase Console (ou via
`firebase deploy --only firestore:rules --project universe-wiki`).

---

## 2. Rotas (mapa completo)

As rotas reais estão em `src/App.jsx`. Rotas administrativas usam
`ProtectedRoute` (usuário não-admin é redirecionado para `/`).

| Rota | Página | Acesso | Detalhes |
| --- | --- | --- | --- |
| `/login` | `Login.jsx` | Público (fora do Layout) | Login somente com Google; se já logado, vai para `/` |
| `/` | `Home.jsx` | Público | Estatísticas, atalhos, atualizados recentemente e categorias |
| `/category/:cat` | `Category.jsx` | Público | Artigos publicados da categoria; categoria inexistente redireciona para `/` |
| `/article/:id` | `Article.jsx` | Público | Página do artigo; rascunho só aparece para admin |
| `/article/:id/history` | `ArticleHistory.jsx` | Admin | Histórico de versões, comparação (diff) e restauração |
| `/search` | `Search.jsx` | Público | Parâmetros `q`, `cat`, `uni`; admin vê rascunhos na busca |
| `/ask` | `Ask.jsx` | Público | Assistente de IA do leitor; aceita `?q=` e `?article=` |
| `/new` | `ArticleEditor.jsx` | Admin | Novo artigo; aceita `?title=` e `?category=` |
| `/edit/:id` | `ArticleEditor.jsx` | Admin | Editar artigo existente |
| `/special` | `Special.jsx` | Público | Hub de ferramentas especiais |
| `/special/all` | `AllPages.jsx` | Público | Índice A–Z de todos os artigos publicados, com filtros |
| `/special/recent` | `RecentChanges.jsx` | Público | Mudanças recentes (50 por página, botão mostrar mais) |
| `/special/orphans` | `OrphanPages.jsx` | Público | Páginas órfãs (nenhum outro artigo menciona) |
| `/special/broken` | `BrokenLinks.jsx` | Público | Menções quebradas/ambíguas; admin tem botão “Criar artigo” |
| `/special/random` | `RandomArticle.jsx` | Público | Redireciona para um artigo publicado aleatório |
| `/special/drafts` | `Drafts.jsx` | Admin | Lista de rascunhos com publicar/editar/excluir |
| `/special/reports` | `Reports.jsx` | Admin | Moderação dos relatos de erros e sugestões |
| `/timeline` | `Timeline.jsx` | Público | Eventos de todos os artigos publicados, filtros e busca |
| `/atlas` | `Atlas.jsx` | Público | Globo 3D de Valenmor (carregado sob demanda); aceita `?lugar=<id>` |
| `/maps` | `MapsList.jsx` | Público | Lista de mapas |
| `/maps/:id` | `MapView.jsx` | Público | Mapa com marcadores clicáveis ligados a artigos |
| `/glossary` | `Glossary.jsx` | Público | Glossário A–Z dos artigos publicados + termos da wiki |
| `/about` | `About.jsx` | Público | Sobre a wiki, como navegar e recursos |
| `/manage-atlas` | `ManageAtlas.jsx` | Admin | Editor do atlas (pinos, textos e camadas); `?pino=<id>` / `?texto=<id>` / `?camada=<id>` |
| `/manage-maps` | `ManageMaps.jsx` | Admin | Lista/gestão de mapas |
| `/manage-maps/new` | `MapEditor.jsx` | Admin | Novo mapa |
| `/manage-maps/:id` | `MapEditor.jsx` | Admin | Editar mapa |
| `/manage-categories` | `ManageCategories.jsx` | Admin | CRUD de categorias (custom e override das padrão) |
| `/manage-universes` | `ManageUniverses.jsx` | Admin | CRUD de universos (custom e override dos padrão) |
| `*` | `NotFound.jsx` | Público | Página 404 com sugestões de navegação |

**Rotas que não existem (e aparecem citadas por engano):**

- `/editor` e `/editor/:id` — citadas em `docs/ia-edicao-admin.md` (texto
  antigo). As rotas reais do editor são **`/new`** e **`/edit/:id`**.
- `/edit-category/:id` — o ícone de engrenagem que aparece na sidebar para
  categorias customizadas aponta para essa rota, mas ela **não está registrada**
  em `App.jsx`. Para editar categorias, use `/manage-categories`.

---

## 3. Interface, navegação e atalhos

O layout (`src/components/Layout.jsx`) é formado por **header**, **sidebar**,
**conteúdo** e **rodapé**.

### Modo foco (Atlas e IA)

Nas rotas `/atlas` e `/ask` o layout entra em **modo foco**: header, sidebar e rodapé do
site ficam recolhidos e a página ocupa a tela inteira. Um botão flutuante no canto
superior direito (ícone de menu, “Mostrar cabeçalho e menu do site”) revela o header e a
sidebar do site por cima do conteúdo, com fundo escurecido; clicar fora, no `X` ou
pressionar `Esc` recolhe de novo. A paleta `Ctrl+K` continua disponível no modo foco.

### Header

- Menu hambúrguer no celular (abre a sidebar sobreposta).
- Logo centralizada levando para `/`.
- À direita:
  - **Busca expansível** (lupa): ao enviar, navega para `/search?q=...`;
    placeholder “Buscar no wiki... ou #tag”.
  - **Tema claro/escuro** (botão com ícone sol/lua; estado em `ThemeContext`).
  - **Usuário**: se logado, avatar + nome, botão **Novo artigo** (somente
    admin) e sair; se não, link **Entrar** (`/login`).

### Paleta de comandos (`Ctrl`/`Cmd` + `K`)

O componente `CommandPalette.jsx` abre de qualquer página com `Ctrl+K` /
`Cmd+K`:

- **Ações fixas** (filtradas pelo texto digitado): Página principal, Buscar no
  wiki, Perguntar à IA, Atlas de Valenmor, Artigo aleatório, Todas as páginas,
  Mudanças recentes, Linha do tempo, Mapas, Glossário, Sobre a Wiki e Ferramentas
  especiais.
- **Artigos publicados**: com texto, até 20 resultados pelo mesmo ranking da
  busca (`searchWikiArticles`); sem texto, os 8 atualizados mais recentemente.
- Navegação por `↑`/`↓`, abertura com `Enter` e fechamento com `Esc` (ou clique
  fora).

### Sidebar

- **Navegação:** Página principal, Buscar, Artigo aleatório.
- **Explorar:** Todas as páginas, Mudanças recentes, Linha do tempo, Mapas,
  Glossário, Ferramentas especiais, Sobre a Wiki.
  (O Atlas e a IA ficam nos botões flutuantes da home, na paleta `Ctrl+K` e nos
  atalhos dos artigos/busca.)
- **Categorias:** lista em tempo real (`subscribeToCategorias`) com ícone e
  rótulo; para categorias customizadas o admin vê uma engrenagem (link sem
  rota — ver seção 2).
- **Admin** (somente admin): Novo artigo, Rascunhos, Relatos (com contador
  vermelho de relatos abertos), Gerir atlas, Gerir mapas, Gerir categorias,
  Gerir universos.
- **Rodapé:** links para Sobre, Glossário, Linha do tempo, Atlas, Mapas, Todas
  as páginas, além da marca.

---

## 4. Páginas públicas e leitura

### 4.1 Home (`/`)

- Saudação com estatísticas calculadas em cima dos artigos **publicados**:
  total de artigos, categorias usadas e universos usados.
- Caixa de introdução da wiki.
- **Exploração rápida** (6 links): Todas as páginas, Linha do tempo, Mapas,
  Glossário, Artigo aleatório, Sobre a Wiki.
- **Atalhos flutuantes** no canto inferior direito (fixos, também no celular):
  **Perguntar à IA** (`/ask`) e **Atlas de Valenmor** (`/atlas`), em formato de
  pílula com ícone e rótulo.
- **Atualizados recentemente:** até 10 artigos publicados mais recentes (com
  categoria, universo, resumo e data relativa).
- Coluna lateral com todas as categorias e caixa **Admin** com “Novo artigo”
  para o admin.

### 4.2 Categoria (`/category/:cat`)

- Lista artigos publicados da categoria (consulta Firestore por categoria,
  ordenada por título), com resumo, tags e data relativa de atualização.
- Para o admin, botão **Novo artigo** que abre `/new?category=<id>` e, se a
  categoria estiver vazia, link “Criar o primeiro”.
- Categoria inexistente redireciona para a home.

### 4.3 Artigo (`/article/:id`)

- **Rascunhos:** `isDraft(article)` só é visível para o admin. Para leitores
  comuns, um rascunho mostra “Artigo não encontrado.” e não aparece em listas,
  busca, linha do tempo, sitemap nem `llms.txt`.
- **Breadcrumb e barra de ações:** Início › Categoria › Título; **Copiar link**
  (URL absoluta baseada em `SITE_URL`), **Exportar PDF** (`window.print()`, com
  cabeçalho de impressão com logo), **Perguntar à IA**
  (`/ask?article=<code ou id>`), **Relatar erro** (abre o modal de relato). Para
  o admin: **Histórico**, **Editar** e **Deletar** (com confirmação).
- **Metadados:** categoria (link), universo (badge), badge “Rascunho”,
  tags `#tag`, o código `[[code]]` clicável para o admin (copia a menção) e a
  data de atualização relativa.
- **Infobox lateral** (exibida se houver imagem, áudio ou linhas):
  - 1 imagem grande; 2 imagens lado a lado; 3 imagens (duas pequenas + uma
    grande) — as `infoboxImages` vêm do Firestore, nunca do arquivo JSON.
  - Áudio opcional (`infoboxAudio`) com player nativo.
  - Linhas com três tipos: `section` (linha de seção em largura total),
    `normal` (rótulo/valor) e `sub` (subitem com marcador •).
- **Resumo** em destaque, se preenchido.
- **Índice (TOC):** gerado a partir de `<h2>`/`<h3>` do conteúdo; só aparece
  quando há **2 ou mais** títulos.
- **Conteúdo:** HTML salvo/sanitizado, com menções resolvidas por
  `parseWikiLinks` (`shared/wikilink.js`). Menção quebrada ou ambígua vira
  `span.wiki-link-broken` em vermelho, com dica no `title`.
- **Pré-visualização de menção:** em dispositivos com mouse (`hover: hover`),
  passar o mouse numa menção mostra um card com título, categoria, resumo e
  código (admin); o card usa a lista de artigos já carregada.
- **Seções adicionais:** listas detalhadas (`richLists`), relações
  (`RelationsView`), árvore genealógica (`FamilyTree`), linha do tempo do
  artigo (ordenada por ano; eventos sem ano no fim), **Mencionado em**
  (backlinks) e **Veja também** (até 6 artigos relacionados por
  tags/categoria/links).
- **Rodapé do artigo:** data de criação e atalho “Encontrou um erro? Relate
  aqui”.
- **SEO:** `Seo` usa o título do artigo e a descrição = `summary` ou os
  primeiros 160 caracteres do texto puro. A página `/article/:id` também é
  pré-renderizada no servidor (ver 6.5).

### 4.4 Menções entre artigos (`[[código]]`)

Fonte única: `shared/wikilink.js` (reexportado em `src/lib/wikilink.js`).

```text
[[codigo-do-artigo]]            → link com o título atual do artigo
[[codigo-do-artigo|outro texto]] → link com texto customizado
```

**Ordem de resolução** (`resolveWikiTarget`):

1. Código do artigo (case-insensitive).
2. Título do artigo — **somente se existir exatamente um artigo** com aquele
   título (compatibilidade com o antigo `[[Título]]`).
3. Se não achar (ou se o título for ambíguo), vira link quebrado em vermelho.
   - Menção ambígua: dica `'X' é ambíguo — dois artigos com esse título; mencione pelo código de um deles`.
   - Menção inexistente: dica `Artigo 'X' não existe ainda`.
   - Em código duplicado (dado legado), o **primeiro** artigo da lista vence.

**Código da menção:**

- `slugifyCode`/`generateCode` usam a mesma regra do slug de categoria
  (minúsculas, sem acentos, só `a-z0-9` e hífens): `Reino de Teste` →
  `reino-de-teste`.
- Formato válido (`isValidCode`): `^[a-z0-9]+(?:-[a-z0-9]+)*$`, até 64
  caracteres.
- `uniqueCode(base, usados)`: devolve `base` se livre; senão `base-2`,
  `base-3`…
- No editor, o código acompanha o título enquanto o admin não editar o campo
  manualmente; ao sair do campo (`onBlur`) ele é slugificado; conflito com
  outro artigo aparece em tempo real.
- Botão **Copiar menção** (editor) e clique no `[[código]]` do artigo (admin)
  copiam a menção pronta.
- Botão `@` na barra do conteúdo abre um seletor com busca (mesmo ranking da
  busca, incluindo rascunhos, limite 80) que insere `[[código]]` no cursor —
  para artigos antigos sem código, insere `[[Título]]`.
- Se existirem artigos antigos sem código, o seletor oferece **Gerar códigos
  para N artigo(s) sem código** (salva automaticamente, com confirmação e
  códigos únicos sequenciais).

Página de manutenção: `/special/broken` lista menções quebradas/ambíguas, com
os artigos que as citam e (admin) o botão **Criar artigo** apontando para
`/new?title=<alvo>` (exceto em menção ambígua, onde o título não é preenchido).
A página de artigo também tem **Mencionado em** (backlinks). Mais detalhes em
[`docs/mencoes-por-codigo.md`](mencoes-por-codigo.md).

### 4.5 Infobox, modelos, tabelas, linha do tempo, relações e família

#### Modelos de infobox (`InfoboxTemplatePicker`)

`src/lib/infoboxTemplates.js` define 14 chaves (categorias) com modelos de
linhas. Aplicar um modelo **acrescenta** as linhas que ainda não existem
(comparando o rótulo sem diferenciar maiúsculas/minúsculas), **sem apagar** o
que já foi preenchido.

| Categoria | Modelo | Categoria | Modelo |
| --- | --- | --- | --- |
| `personagens` | Personagem | `organizacoes` | Organização |
| `personagens-historicos` | Personagem | `armas-e-equipamentos` | Arma / Equipamento |
| `reinos-e-nacoes` | Reino / Nação | `religiao` | Religião |
| `cidades-e-vilas` | Cidade / Vila | `eventos` | Evento |
| `guerras-e-conflitos` | Guerra / Conflito | `familias-e-dinastias` | Família / Dinastia |
| `criaturas` | Criatura | `povos-e-racas` | Povo / Raça |
| `magia` | Magia | `objetos-e-artefatos` | Objeto / Artefato |
| `runas` | Runa | | |

> **Atenção a um detalhe real do código:** o modelo **Personagem** tem 16
> entradas (3 seções + 13 linhas). O editor mostra o contador `/15` e trava o
> botão “Adicionar linha” em 15, mas aplicar o modelo num artigo vazio
> acrescenta as 16. Ao exportar, o limite de 15 linhas do arquivo corta a
> última (`Cabelo`) silenciosamente; ao importar um arquivo com mais de 15
> linhas, o corte vem com aviso. Revise a infobox antes de exportar se quiser
> mantê-la inteira.

#### Infobox (`InfoboxEditor`)

- Até **3 imagens** (slots `Foto 1`, `Foto 2`, `Foto 3`): JPG/PNG/WEBP até
  **2 MB**, enviadas ao Cloudinary na pasta `universe-wiki/infobox`.
- **Áudio** opcional: MP3/WAV/OGG até **10 MB**, pasta `universe-wiki/audios`.
- Até **15 linhas**; em cada linha: tipo (`Normal`, `• Subitem`/`sub`,
  `Seção`/`section`), rótulo, valor (oculto em linhas de seção), reordenação
  `▲`/`▼` e remoção. Linhas com rótulo e valor vazios são descartadas ao
  salvar.

#### Tabelas detalhadas (`richLists` — `RichList.jsx`)

- Até **10 tabelas** por artigo.
- Cada tabela tem título, até **10 colunas** (nome + tipo `text` ou `image`) e
  até **50 linhas**; cada linha tem `cells` na ordem das colunas.
- Colunas de imagem usam upload para `universe-wiki/lists` (JPG/PNG/WEBP até
  2 MB). Na renderização do artigo (`RichListRenderer`) a imagem aparece
  diretamente na célula.
- Células são texto simples; o editor salva a estrutura
  `{ title, columns: [{ name, type }], rows: [{ cells: [] }] }`.

#### Linha do tempo do artigo (`TimelineEditor`)

- Até **200 eventos** por artigo.
- Campos por evento: `year` (número; vazio ou inválido → `null`), `era`,
  `title`, `description` e `code` (artigo relacionado, escolhido por busca).
- Eventos sem `title` **e** sem `description` são descartados ao salvar.
- Renderização no artigo: ordenados por ano (sem ano no final), ano em
  destaque, era, título, link “ver artigo →” quando o código resolve e
  descrição; link para `/timeline`.

#### Relações (`RelationsEditor` / `RelationsView`)

- Lista `{ type, code }`; tipos (`RELATION_TYPES` em `shared/articleutils.js`):
  - `ally` — Aliado
  - `enemy` — Inimigo
  - `affiliation` — Afiliação
  - `family` — Família
- O artigo relacionado é escolhido por um seletor com busca (`ArticlePicker`)
  que devolve o código (ou o título, se o artigo legado ainda não tiver
  código). Relações sem `code` não são salvas.
- A exibição (`RelationsView`) resolve o alvo por código/título; se o artigo
  ainda não existe, o vínculo aparece sem link.

#### Família / árvore genealógica (`FamilyEditor` / `FamilyTree`)

- Estrutura `{ parents: [], spouses: [], children: [] }` com códigos de artigos.
- Seletores múltiplos com busca (`ArticleMultiPicker`), excluindo o próprio
  artigo na edição.
- Renderizada como árvore genealógica (`FamilyTree`) abaixo do conteúdo, com
  nós clicáveis que levam aos artigos existentes.

> **Limites no editor x no arquivo:** o editor restringe linhas de infobox
> (15), tabelas (10/10/50) e eventos de linha do tempo (200) na interface. Os
> componentes de relações e família **não** impõem trava visual de 60 itens; o
> corte de 60 (relações, 60 por lista de família) e o corte de 30 tags são
> aplicados pelo parser/exportador de arquivo (`shared/articlefile.js`).

### 4.6 Busca (`/search`)

A busca é `shared/search.js` (módulo puro), usada pela página `/search`, pela
paleta `Ctrl+K`, pelo seletor de artigos, pelo seletor de menções do editor e
como base de recuperação de contexto do assistente de IA.

**Sintaxe e comportamento:**

- `palavra` — busca por termo/prefixo (`rei` encontra “reino”, “reinado”).
- `"frase exata"` — exige a sequência de palavras na ordem.
- `#tag` — filtra pela tag do artigo (combina com os outros termos).
- Acentos, maiúsculas e pontuação são normalizados (`Reino de Alfa` =
  `reino de alfa`).
- Stopwords do português (`de`, `da`, `que`, `para`, `com`…) são ignoradas
  quando há outros termos.
- Pequenos erros de digitação são tolerados (distância de Levenshtein limitada
  ao tamanho do termo; o termo original vale mais que o aproximado).
- Se nenhum artigo casa com **todos** os termos, entra o modo **relaxado**
  (resultados parciais) com aviso; quando há um termo provável, aparece a
  sugestão **“Você quis dizer…”** clicável.
- Opções de `searchWikiArticles(articles, query, opts)`:
  - `includeDrafts` (padrão `false`; a página `/search` usa `isAdmin`, ou
    seja, admin vê rascunhos);
  - `category`, `universe`;
  - `allowPartial`: `'fallback'` (padrão — parciais só se nenhum completo),
    `true` (sempre inclui parciais — usado pelo assistente de IA) ou `false`;
  - `limit` (padrão 50; `/search` usa 100; paleta usa 20; seletor de menção 80).

**Ranking:** pesos por campo — título 12, código 9, tags 7, resumo 5, linha do
tempo 4, infobox 3, relações 2, família 2, tabelas 2, conteúdo 1.5.

**Página `/search`:**

- Lê `q`, `cat` e `uni` da URL; filtros de categoria e universo (selects),
  destaque dos termos com `<mark>` (`highlightSegments`), trecho com o termo
  encontrado (`snippet`), contagem de resultados e aviso de busca relaxada.
- Admin pode incluir rascunhos nos resultados.
- `noindex`.

Detalhes em [`docs/busca.md`](busca.md).

### 4.7 Assistente de IA do leitor (`/ask` — “Perguntar à Vaha”)

Responde perguntas dos leitores usando **somente artigos publicados** da wiki,
com resposta em streaming, fontes clicáveis e citações `[[código]]`.

- **Página:** `/ask` (botão flutuante na home, paleta `Ctrl+K`, botão em cada
  artigo e na busca). `?q=pergunta` faz uma pergunta uma vez e limpa a URL;
  `?article=codigo|id` abre no contexto de um artigo (“Artigo em foco”).
- **Layout em modo foco:** ocupa a tela inteira, sem breadcrumb nem header/sidebar do
  site (revelados pelo botão flutuante de menu no canto superior direito). A conversa
  rola numa coluna central e o campo de pergunta fica fixo na base; o estado inicial
  traz só uma apresentação curta e as sugestões de perguntas.
- **Histórico local:** conversa salva em `localStorage` na chave
  `vaha_ask_chat_v1` (até 30 mensagens). As últimas 4 mensagens (até 2000
  caracteres cada, 4000 no total) podem ir como histórico para o servidor.
- **Endpoint:** `POST /api/ask` (função Vercel, `maxDuration: 30`), corpo
  `{ question, articleCode?, history? }`, resposta `text/plain` em streaming.
- **Validação (`server/askCore.js`):** pergunta de 2 a 600 caracteres;
  `articleCode` até 80 caracteres e só letras/números/hífen
  (`^[\p{L}\p{N}-]+$`); histórico até 4 itens.
- **Proteções:** origem permitida (`www.vahawiki.xyz`, `vahawiki.xyz`,
  `localhost`, `127.0.0.1`, `::1`, subdomínios `*.vercel.app` e o que estiver
  em `ASK_EXTRA_ORIGINS`), limite de 20 perguntas/10 min por IP (em memória),
  cache de respostas por 30 min/80 entradas para perguntas sem histórico
  (`X-Cache: HIT`), e prompt que trata o conteúdo da wiki como **dados**, não
  como instruções.
- **Respostas determinísticas:** saudação e “nenhum resultado encontrado” não
  chamam o modelo (`greetingReply` / `noResultsReply` em `shared/ask.js`).
- **Contexto (`ASK_CONTEXT`):** até 4 artigos, orçamento de 16.000 caracteres
  (artigo em foco até 5.000; demais até 2.600 cada), mais um catálogo compacto
  de até 80 artigos publicados. Busca com `allowPartial: true`, reforços por
  ano/título/`[[código]]`.
- **Formato da resposta:** Markdown convertido para HTML seguro por
  `shared/aimarkdown.js` (títulos, listas, negrito, itálico, código, citações e
  menções `[[código]]` viram links). As fontes usadas vêm no header
  `X-Sources` (`[{ id, title, code }]`) e aparecem como cards clicáveis.
- **Provedor:** `hasAI()`/`streamChat` em `server/ai.js`; Groq é o principal
  (`GROQ_API_KEY`, modelo `openai/gpt-oss-120b` por padrão) e Cerebras é a
  reserva automática (`CEREBRAS_API_KEY`, `gpt-oss-120b`). Sem
  `GROQ_API_KEY`, a API responde `503` com mensagem de assistente não
  configurado; o restante do site funciona normalmente.

Detalhes em [`docs/assistente-ia.md`](assistente-ia.md).

### 4.8 Glossário, linha do tempo global, sobre, aleatório e 404

- **Glossário (`/glossary`):** índice alfabético de todos os artigos
  publicados (agrupados pela primeira letra sem acento, A–Z e `#` no fim),
  com resumo, categoria e código; busca por título, código ou resumo; abaixo,
  os **Termos da wiki** fixos (`WIKI_TERMS` em `shared/glossary.js`, 9 termos:
  Artigo, Backlink (Mencionado em), Código de menção, Infobox, Linha do tempo,
  Mapa, Rascunho, Relação e Universo), também filtráveis.
- **Linha do tempo global (`/timeline`):** reúne os eventos (`timeline`) de
  todos os artigos **publicados**, ordenados por ano crescente (eventos sem ano
  no final; empate por era em pt-BR). Filtros por universo, era e texto (título
  do evento, descrição, título do artigo ou ano). Cada evento mostra o artigo
  de origem e, quando tem `code` de artigo relacionado, o link correspondente.
- **Artigo aleatório (`/special/random`):** escolhe um artigo publicado ao
  acaso e redireciona para `/article/:id`; se não houver publicados, mostra
  aviso.
- **Sobre (`/about`):** texto institucional, como navegar, recursos e bloco
  “Para administradores”.
- **404 (`*`):** página “Página não encontrada” com atalhos (início, busca,
  todas as páginas, aleatório, atlas, etc.) e `noindex`.

### 4.9 Atlas de Valenmor (`/atlas`)

O atlas é o “Google Maps do universo”: um **globo 3D** do planeta **Valenmor**
(MapLibre GL JS v6, projeção `globe`) com pinos (`places`), textos livres
(`labels`) e camadas de imagem (`layers`) salvos no Firestore, busca, filtros
e editor administrativo.

- **Zoom como eixo central (`shared/atlasLod.js`):** zoom de **0,65 a 7**,
  visão inicial **1,45** (globo inteiro), foco ao escolher um item **3,2**.
  Faixas exibidas: Mundo (0,65–1,6), Continente (1,6–2,8), Região (2,8–3,8) e
  Local (3,8–7). Cada pino/texto tem um `minZoom` (automático pelo
  tipo/tamanho ou personalizado no editor) e a **anti-colisão** decide o que
  cabe na tela a cada frame.
- **Pinos (`places`):** 11 tipos (`continente`, `reino`, `cidade`, `vila`,
  `fortaleza`, `floresta`, `montanha`, `rio`, `ilha`, `ruina`, `outro`), cada
  um com `minZoom` padrão e prioridade de colisão. Campos: `name`, `type`,
  `lat`, `lon`, `description`, `image`, vínculo opcional com artigo
  (`articleId`, `articleCode`, `articleTitle`), `tags` e `minZoom`.
- **Textos (`labels`):** `text`, `lat`, `lon`, `size` (`small`/`medium`/
  `large`), `color` (`claro`/`dourado`/`azul`) e `minZoom`; na página pública
  ficam abaixo dos pinos e não interceptam cliques.
- **Camadas (`layers`):** imagens Mercator 2:1 exibidas sobre o globo (Relevo,
  Fronteiras, Rotas Marítimas e Placas Tectônicas; as três primeiras com transparência e
  a das placas opaca, controlada pela opacidade) e o **Relevo 3D** no terreno nativo do
  MapLibre. Campos: `name`, `description`, `image`, `opacity` (0,05–1, padrão 0,7),
  `defaultVisible`, `order` (menor embaixo) e `renderMode` (`image`, padrão, ou
  `relief3d`). Várias camadas de imagem podem ficar ativas ao mesmo tempo, cada uma
  com opacidade própria; **não têm regra de zoom**. O botão flutuante no canto
  inferior direito do globo abre o popover com switches e sliders; o estado é
  só da sessão (não vai para URL nem Firestore), partindo de `defaultVisible`.
  As imagens vêm do repositório (`/atlas/layers/<slug>.webp`), geradas por
  `scripts/prepare-atlas-layer.mjs` a partir da arte 2:1 com transparência.
- **Relevo 3D (`renderMode: 'relief3d'`):** usa `raster-dem` + `setTerrain` com exagero
  visual por zoom de **40×** (globo) a **160×** (local), dividido pela escala de 32× das
  alturas no DEM, com a pirâmide própria `/atlas/relief-dem/{z}/{x}/{y}.webp` gerada por
  `scripts/prepare-atlas-relief.mjs` a partir de `docs/atlas/Filtros/Relevo.png` (heightmap
  contínuo por faixa via distância aos contornos e cumes arredondados, sem desfoque; 341
  tiles, zooms 0–4, 512 px, ~24,8 MB). A cor vem de `color-relief` com as 10 faixas nítidas
  exatas (`#B1FF82` → `#FEF381` → `#FFD85F` → `#FFB631` → `#FD8025` → `#D96C2C` → `#A65432`
  → `#734124` → `#42281A` → `#191A1A`), o sombreamento de `hillshade` preso ao viewport
  (método `standard`, luz 315°/38°) e o oceano (0 m) fica transparente deixando a textura
  base e as rotas aparecerem. `image` (relevo.webp) é a reserva plana para prévia, falta
  de WebGL2 ou falha dos tiles DEM. O relevo 3D é mutuamente exclusivo com o relevo plano
  de mesma imagem e com outras camadas 3D (ligar um desliga o outro; em conflito de padrões,
  o 3D prevalece); `atlas-lighting` continua por cima do terreno. Com o relevo ativo, o
  globo fica inclinável (botão direito/Ctrl + arrastar ou dois dedos) e ganha o botão
  **3D**, que alterna a visão de cima (0°) e 57°; desligar o relevo devolve o globo à visão
  de cima e o “Voltar à visão inicial” zera rumo e inclinação.
- **Iluminação e atmosfera (`src/lib/atlasLighting.js`):** o globo WebGL recebe
  luz presa à câmera (sol um pouco acima e à esquerda): o lado visível fica
  sempre de dia e a sombra suave acompanha o giro na borda direita/baixo-direita,
  além de um halo de atmosfera sutil, via camada custom `atlas-lighting` sobre a
  textura e as camadas raster. Pinos, textos e controles HTML não são afetados;
  a atmosfera nativa do MapLibre fica desligada e o fallback sem WebGL não muda.
- **Página pública:** `/atlas` aceita `?lugar=<id>` para abrir um pino direto e roda em
  **modo foco** (tela cheia; header/sidebar do site recolhidos e revelados pelo botão
  flutuante no canto superior direito). O painel de busca, filtros e lista começa
  **recolhido** e só abre pelo botão **Buscar lugares** no canto superior esquerdo; ao
  abrir em telas largas, o globo é recentralizado no espaço restante. Busca, filtros e
  lista **não dependem do zoom** (mostram todos os pinos); clicar num resultado voa até o
  pino e mantém o selecionado visível. Sem WebGL, há fallback com imagem estática
  `valenmor-preview.webp`, camadas ativas empilhadas por cima e pinos em Mercator.
- **Editor (`/manage-atlas`, admin):** abas Pinos, Textos e Camadas,
  clique/arraste no globo para posicionar, formulário com validação
  (`shared/geo.js`/`shared/atlasLayers.js`), upload de imagem de pino para
  `universe-wiki/atlas` (JPG/PNG/WEBP até 2 MB) ou URL, vínculo com artigo,
  slider de `minZoom` opcional (automático ou personalizado), campo **Modo de
  renderização** nas camadas (`image`/`relief3d`), prévia da camada em edição no
  globo (inclusive o terreno 3D) e botão **Prévia pública** para ver exatamente as
  regras de zoom/anti-colisão da página pública. Também aceita `?pino=<id>`,
  `?texto=<id>` e `?camada=<id>`.
- **Textura:** arte master equiretangular em `docs/atlas/Mapa_para_a_Wiki
  V4.png` (versões anteriores ficam na pasta como referência);
  `scripts/prepare-atlas-texture.mjs` gera a textura web
  Mercator (`public/atlas/valenmor.webp` 4096×2048) e a miniatura usando o
  `Mapa*.png` mais recente; `scripts/make-atlas-stars.mjs` gera o fundo
  estrelado.
- **Módulos:** `shared/geo.js` (tipos, coordenadas, Mercator, validação, busca/
  filtros), `shared/atlasLod.js` (faixas, limiares, prioridades, anti-colisão),
  `shared/atlasLayers.js` (camadas: validação, ordem, opacidade, exclusão mútua,
  busca), `shared/atlasRelief.js` (rampa, alturas e Terrain-RGB do relevo 3D),
  `src/lib/atlas.js` (Firestore), `src/lib/atlasMap.js` (estilo do globo, camadas
  raster, relevo 3D e aplicação do LOD), `src/lib/atlasRelief.js` (terreno,
  `color-relief` e `hillshade`), `src/lib/atlasLighting.js` (iluminação presa à
  câmera e halo de atmosfera), `src/components/atlas/LayersControl.jsx`,
  `src/pages/Atlas.jsx`, `src/pages/ManageAtlas.jsx`.

Detalhes completos (tabelas de tipos, prioridades, editor) em
[`docs/atlas.md`](atlas.md).

### 4.10 Mapas (`/maps`)

- **Lista (`/maps`):** mapas ordenados por `createdAt` (mais recentes
  primeiro), com imagem, título, descrição, universo e quantidade de
  marcadores. Detalhes como `MapsList.jsx`/`MapView.jsx` usam `getMaps()`/
  `getMap(id)` de `src/lib/maps.js`.
- **Visualização (`/maps/:id`):** imagem do mapa com marcadores posicionados
  em percentuais (`x`, `y` de 0 a 100). Cada marcador pode apontar para um
  artigo (código ou título, resolvido por `resolveWikiTarget` entre os artigos
  publicados) e ter um rótulo. Clicar no marcador ativa o card e leva ao
  artigo.
- **Mapas não fazem parte do arquivo JSON de artigo** — são gerenciados à
  parte em **Gerir mapas**.

---

## 5. Área administrativa

### 5.1 Login e permissões

- Login exclusivamente via **Google** (`signInWithPopup`), em `/login` ou pelo
  link “Entrar” no header. O `AuthContext` expõe `user`, `isAdmin`, `loading`,
  `loginGoogle`, `logout` e `getToken(forceRefresh)` (ID token do Firebase
  usado pela IA de edição).
- **`isAdmin` no cliente:** comparação exata `user?.email ===
  import.meta.env.VITE_ADMIN_EMAIL`.
- **Regras do Firestore:** o e-mail admin está fixo em `firestore.rules`
  (`dev.lucas.rafael@gmail.com`). O `VITE_ADMIN_EMAIL` do cliente **precisa**
  ser o mesmo e-mail; caso contrário o admin vê os botões mas não consegue
  gravar (ou vice-versa). O README reforça que as regras são publicadas
  manualmente no Firebase Console.
- **Servidor (IA de edição):** e-mail admin lido de `ADMIN_EMAIL` →
  `VITE_ADMIN_EMAIL` → padrão `dev.lucas.rafael@gmail.com`, e exige conta com
  `emailVerified` verdadeiro.

### 5.2 Editor de artigos (`/new` e `/edit/:id`)

O editor é `src/pages/ArticleEditor.jsx`. Na criação, aceita `?title=` e
`?category=` para pré-preencher (usado pelos links “Criar artigo” de links
quebrados e “Novo artigo” da categoria).

**Barra superior:** voltar, título da tela (“Novo artigo”/“Editar artigo”),
**Importar** (arquivo `.json`), **Exportar** (baixa `.json`) e **Salvar**.

**Campos, na ordem da página:**

1. **IA de edição (admin):** painel `AIAssistPanel` no topo (ver 5.3).
2. **Categoria:** botões horizontais com todas as categorias (padrão + custom
   via `subscribeToCategorias`) e **Nova categoria** (`CategoryModal`: nome +
   ícone; cria na hora uma categoria custom com id = slug do nome; erro se o
   id já existir ou for padrão).
3. **Universo:** `UniverseSelector` com os universos disponíveis (`geral`,
   `vaha`, `vasoria`, `blackwood`, `arka` + custom). Se o valor salvo não
   existe mais, nenhum botão fica selecionado (não há fallback silencioso).
4. **Estado da página:** **Publicado** ou **Rascunho**, com texto explicativo
   (rascunho só é visível para o admin e fica fora de listas, busca, linha do
   tempo e sitemap).
5. **Título \*** (obrigatório).
6. **Código da menção:** único no wiki; acompanha o título até edição manual;
   `onBlur` aplica `slugifyCode`; aviso em tempo real se o código já pertence a
   outro artigo (`⚠ Este código já é usado pelo artigo “X” — troque antes de
   salvar.`); botão **Copiar menção** copia `[[código]]`; abaixo, a dica do
   formato `[[código]]` e menção ao botão `@`.
7. **Resumo** (textarea).
8. **Tags** (texto separado por vírgulas).
9. **Modelo de infobox por tipo de artigo** (`InfoboxTemplatePicker`).
10. **Infobox lateral** (`InfoboxEditor`): imagens, áudio e linhas (ver 4.5).
11. **Listas detalhadas** (`RichListEditor`): tabelas (ver 4.5).
12. **Linha do tempo (eventos)** (`TimelineEditor`): até 200 eventos.
13. **Relações entre artigos** (`RelationsEditor`).
14. **Família / árvore genealógica** (`FamilyEditor`).
15. **Conteúdo:** editor TipTap com `StarterKit` + `Placeholder`. Barra com
    negrito, itálico, H2, H3, lista, lista numerada, citação, separador e `@`
    (mencionar artigo). Placeholder: “Escreva o conteúdo do artigo aqui... Use
    `[[código]]` para mencionar outro artigo.” O HTML é obtido com
    `editor.getHTML()`.

**Salvar (`handleSave`):**

1. Título vazio → `alert('O título é obrigatório.')` e interrompe.
2. Recarrega a lista fresca de artigos e calcula o código efetivo:
   `slugifyCode(code) || generateCode(title) || 'artigo'`.
3. Se o código estiver em uso por **outro** artigo (comparação
   case-insensitive), pergunta com `confirm`:
   `O código "<atual>" já é usado pelo artigo "<título>".` + pergunta se quer
   usar o código livre sugerido (`uniqueCode`: `base-2`, `base-3`…). Se recusar,
   aborta o salvamento; se aceitar, usa o sugerido.
4. Monta os dados: título e resumo com `trim`, categoria, código, tags
   separadas por vírgula (trim + filtro de vazias), `content` do TipTap,
   `infoboxImages` (3 posições), `infoboxAudio`, infobox só com linhas que
   tenham rótulo ou valor, `richLists`, `timeline` (ano numérico ou `null`,
   descarta eventos sem título e sem descrição), `relations` só com `code`,
   `family` com listas filtradas, `status` (`'draft'` ou `'published'`) e
   `universe` (`universe || 'geral'`).
5. **Editando:** busca o artigo atual; se algo mudou
   (`!sameSnapshot(current, data)`), cria uma **revisão** com o snapshot da
   versão atual (`createRevision`) e o e-mail do usuário. Falha ao criar a
   revisão só gera `console.warn` e não impede o salvamento. Depois
   `updateArticle` e navega para `/article/:id`.
6. **Criando:** `createArticle` (grava `createdAt`/`updatedAt` com
   `serverTimestamp`) e navega para `/article/:id`.
7. Erro inesperado → `alert('Erro ao salvar.')`.

**Exportar (`handleExport`):** exige título preenchido; usa
`serializeArticle` sobre o estado atual do editor (não precisa ter salvo antes);
baixa `${slugifyCategory(title) || 'artigo'}.json` com JSON indentado. Regras
completas na **Parte 2**.

**Importar (`handleImportFile`):** lê o `.json`, chama
`parseArticleFile(text, { categories, universes, codes dos outros artigos })`,
mostra erros ou avisos + confirmação, preenche o editor **sem salvar** e
**preserva as imagens/áudio atuais** (`infoboxImages`/`infoboxAudio` não são
tocados). Regras completas na **Parte 2**.

### 5.3 IA de edição (admin)

Painel `AIAssistPanel` no topo do editor. A IA **nunca grava nada**: devolve
sugestões validadas, o painel mostra um preview e o admin clica em
**Aceitar** ou **Descartar**; salvar continua sendo só o botão **Salvar**.

**Tarefas (`ASSIST_TASKS` em `shared/assist.js`):**

| Tarefa (`id`) | O que faz | O que “Aceitar” altera no editor |
| --- | --- | --- |
| **Resumo e tags** (`meta`) | Propõe resumo curto e tags. | Resumo e tags. |
| **Relações e estrutura** (`structure`) | Sugere acréscimos de relações, família, linha do tempo, categoria e universo (só códigos/ids existentes). | Mescla acréscimos ao que já existe (não remove atuais); troca categoria/universo se válido. |
| **Revisar texto** (`review`) | Revisa ortografia, gramática, clareza e formatação sem mudar fatos. | Conteúdo do editor, com **diff palavra a palavra** antes de aplicar. |
| **Contradições** (`contradictions`) | Compara o artigo com os relacionados e aponta contradições factuais. | Nada (informativo; botão **Copiar análise**). |
| **Rascunho de artigo** (`draft`) | Gera rascunho completo a partir de tópicos escritos pelo admin (10–3000 caracteres). | Título, resumo, tags, conteúdo, categoria/universo; em artigo novo marca `status: 'draft'`. |

Além das tarefas de IA, o painel mostra **Menções sugeridas (sem IA)**,
calculadas de forma 100% determinística (`suggestMentions`): corrige links
quebrados que parecem erro de digitação, aponta títulos de outros artigos
citados em texto puro e sugere artigos relacionados por tag compartilhada que
ainda não são citados. O botão **Inserir** coloca `[[código]]` no cursor;
rascunhos nunca são sugeridos.

**Segurança e limites:**

- `POST /api/assist` exige `Authorization: Bearer <ID token do Firebase
  Auth>`. O servidor valida o token no Firebase Identity Toolkit
  (`accounts:lookup`, usando `FIREBASE_API_KEY` → `VITE_FIREBASE_API_KEY` →
  fallback público) e exige o e-mail admin verificado (`ADMIN_EMAIL` →
  `VITE_ADMIN_EMAIL` → padrão `dev.lucas.rafael@gmail.com`).
- Sem token → `401`; conta não-admin → `403`; token inválido/expirado → `401`
  (o cliente renova o token uma vez automaticamente). Cache de token por 5
  minutos.
- Endpoint somente leitura no Firestore: artigos publicados, categorias e
  universos vêm do servidor; o artigo em edição vem no corpo, é
  normalizado/sanitizado e tem tamanho limitado (corpo máximo ~900 mil
  caracteres).
- Rate-limit: 30 chamadas/10 min por admin/IP; `maxDuration: 60` e timeout de
  55s no provedor. Se o JSON do modelo vier inválido, há **uma** nova tentativa
  pedindo correção; se ainda falhar, `422`.
- Resposta validada contra a wiki real: códigos precisam existir (ou título
  único), categoria/universo precisam existir, HTML passa por
  `sanitizeHtml` + `stripMedia`, menções quebradas em rascunhos são desfeitas
  e os tamanhos/quantidades obedecem `ASSIST_LIMITS` (ex.: resumo 600
  caracteres, até 15 tags de 40 caracteres, conteúdo de rascunho até 60.000
  caracteres e mínimo de 40, até 20 eventos/30 relações/30 membros de família
  acrescentados, até 12 problemas na revisão, até 10 contradições).
- Chaves do provedor só no servidor (`GROQ_API_KEY`, `CEREBRAS_API_KEY` —
  mesmas do assistente do leitor).

Fluxo: escolher tarefa (e tópicos, no rascunho) → aguardar preview → Aceitar
ou Descartar → revisar no editor → **Salvar**.

> `docs/ia-edicao-admin.md` descreve estas tarefas e a segurança, mas ainda
> cita as rotas antigas `/editor` e `/editor/:id`. As rotas reais são `/new`
> e `/edit/:id`.

### 5.4 Histórico de versões (`/article/:id/history`, admin)

- Cada edição salva a versão **anterior** em `articles/{id}/revisions` (somente
  se algo mudou em relação ao estado atual). A subcoleção é restrita ao admin
  nas regras.
- Campos versionados (`REVISION_FIELDS` em `src/lib/revisions.js`): `title`,
  `summary`, `category`, `universe`, `code`, `tags`, `content`, `infobox`,
  `infoboxImages`, `infoboxAudio`, `richLists`, `timeline`, `relations`,
  `family`, `status`. A revisão guarda também `savedAt` e `savedBy`.
- Tela: lista “Versão atual” + versões anteriores ordenadas por `savedAt`
  decrescente; escolha “Antes” e “Depois” (selects ou botões em cada versão);
  comparação de campos alterados (`changedFields`) e diff palavra a palavra do
  conteúdo (`diffWords` em `src/lib/diff.js`).
- **Restaurar:** confirma com o usuário, salva a versão atual como revisão
  antes de sobrescrever, aplica os campos da revisão escolhida
  (`normalizeForRestore` garante campos ausentes) e navega para o artigo.
- `noindex`.

### 5.5 Rascunhos (`/special/drafts`, admin)

Lista todos os artigos com `isDraft(article)`. Em cada linha: link para o
artigo, categoria, código, data relativa, resumo e ações **Publicar**
(`updateArticle(id, { status: 'published' })`), **Editar** (`/edit/:id`) e
**Excluir** (com confirmação). Rascunhos ficam fora de listas públicas, busca
(não-admin), linha do tempo global, sitemap, `llms.txt`, pré-render e IA do
leitor.

### 5.6 Relatos de erros e sugestões (`/special/reports`, admin)

**Para o leitor:** botão **Relatar erro** na barra de ações e link no rodapé do
artigo abrem `ReportModal`.

- Tipos (`REPORT_TYPES` em `shared/reports.js`): `factual` (Erro factual),
  `broken-link` (Link quebrado), `formatting` (Formatação), `suggestion`
  (Sugestão de conteúdo) e `other` (Outro).
- Campos e limites (`REPORT_LIMITS`): mensagem obrigatória de 10 a 4000
  caracteres; sugestão opcional até 4000; contato opcional até 200.
- Proteções: isca anti-spam invisível (`report-website` — se preenchida, nada é
  gravado) e intervalo mínimo de **60 segundos** entre envios no mesmo
  navegador (`localStorage` chave `vaha_report_cooldown`,
  `REPORT_COOLDOWN_MS`).
- Criação (`createReport`): valida com `validateReportInput`, grava o documento
  sempre com `status: 'open'` e `createdAt: serverTimestamp()`.

**Documento em `reports/{id}`:**

```js
{
  articleId, articleTitle, articleCode,
  type,            // factual | broken-link | formatting | suggestion | other
  message, suggestion, contact,
  status: 'open',  // open | resolved | archived
  createdAt,       // serverTimestamp()
  // Preenchidos só pelo admin:
  adminNote, resolvedAt, resolvedBy
}
```

**Regras do Firestore:** qualquer pessoa pode **criar** desde que o documento
tenha exatamente as chaves permitidas (`articleId`, `articleTitle`,
`articleCode`, `type`, `message`, `suggestion`, `contact`, `status`,
`createdAt`), os tipos/tamanhos válidos, `status == 'open'` e
`createdAt == request.time`. Ler, atualizar e excluir: somente admin.

**Tela admin (`/special/reports`):** abas por status (Abertos, Resolvidos,
Arquivados, Todos) com contadores; filtro por tipo e busca textual; ações para
mudar status (`setReportStatus` grava `resolvedAt` e `resolvedBy`, e limpa ao
reabrir), salvar nota interna (`setReportNote`; o campo na tela aceita até 4000
caracteres — `REPORT_LIMITS.adminNoteMax`) e excluir (com confirmação). Erros de permissão mostram
aviso para publicar as regras atualizadas. O contador de relatos abertos
aparece na sidebar do admin.

Detalhes em [`docs/relatos-de-erros.md`](relatos-de-erros.md).

### 5.7 Categorias e universos (`/manage-categories`, `/manage-universes`, admin)

**Categorias (`shared/categories.js` + `ManageCategories.jsx`):**

- 40 categorias padrão definidas em `DEFAULT_CATEGORIES` (id = slug do nome,
  `label`, `icon` = chave de ícone lucide mapeada em
  `src/lib/categoryIcons.js`). As padrão **não podem ser excluídas**, mas
  `label` e ícone podem ser editados (cria-se um documento de *override* em
  `categories/{id}` com `setDoc(..., { merge: true })`).
- Categorias customizadas podem ser criadas (id = `slugifyCategory(nome)`;
  recusa id de categoria padrão ou já existente), editadas e excluídas (os
  artigos da categoria não são apagados).
- Lista padrão: `universo` (Universo), `geografia`, `reinos-e-nacoes`,
  `cidades-e-vilas`, `locais`, `personagens`, `familias-e-dinastias`,
  `povos-e-racas`, `criaturas`, `historia`, `cronologia`,
  `guerras-e-conflitos`, `politica-e-governo`, `organizacoes`, `religiao`,
  `magia`, `runas`, `idiomas`, `cultura-e-sociedade`, `economia-e-comercio`,
  `militar`, `armas-e-equipamentos`, `objetos-e-artefatos`,
  `arquitetura-e-construcoes`, `flora-e-fauna`, `recursos-naturais`,
  `educacao-e-conhecimento`, `personagens-historicos`, `eventos`,
  `transportes-e-viagens`, `leis-e-justica`,
  `diplomacia-e-relacoes-internacionais`, `profissoes-e-ocupacoes`,
  `alimentacao-e-culinaria`, `vestuario-e-moda`, `geologia-e-clima`,
  `misterios-e-lendas`, `livros-e-obras`, `conceitos-e-terminologia`,
  `tecnologia-e-invencoes`.

**Universos (`shared/universes.js` + `src/lib/universes.js` +
`ManageUniverses.jsx`):**

- 5 universos padrão: `geral` (Universo Geral), `vaha` (Universo Vaha),
  `vasoria` (Universo de Vasória), `blackwood` (Universos de Blackwood) e
  `arka` (Universo de Arka).
- `mergeUniverses`: padrões (com override de `label` vindo do Firestore) +
  customizados ordenados por `createdAt`. Padrões não podem ser excluídos, mas
  o nome pode ser editado (override em `universes/{id}`); customizados podem
  ser criados (`slugifyUniverse`), editados e excluídos (artigos não são
  apagados).

### 5.8 Mapas e Atlas (admin)

**Mapas (`/manage-maps`, `/manage-maps/new`, `/manage-maps/:id`):**

- `ManageMaps.jsx`: lista mapas com imagem, título, universo, quantidade de
  marcadores e ações editar/excluir.
- `MapEditor.jsx`: título (obrigatório — `alert('O título do mapa é obrigatório.')`),
  descrição, universo, imagem (upload JPG/PNG/WEBP até 2 MB para
  `universe-wiki/maps` no Cloudinary ou URL manual) e marcadores. Clicar na
  prévia da imagem adiciona um marcador no ponto (`x`, `y` em percentuais
  0–100, travados nesse intervalo); cada marcador tem artigo relacionado
  opcional (seletor de artigos publicados, grava `code` ou título legado) e
  rótulo opcional; também dá para ajustar X/Y manualmente e remover.
  Salvar cria/atualiza em `maps` e volta a `/manage-maps`.
- Os mapas são exibidos em `/maps` e `/maps/:id` (ver 4.10).

**Atlas (`/manage-atlas`):** ver 4.9 e [`docs/atlas.md`](atlas.md) — CRUD de
pinos (`places`), textos (`labels`) e camadas de imagem (`layers`),
clique/arraste no globo, `minZoom` automático ou personalizado, upload de
imagem de pino, vínculo com artigos, abas Pinos, Textos e Camadas com busca,
prévia da camada em edição e prévia pública.

### 5.9 Ferramentas especiais (`/special`)

O hub lista as ferramentas públicas (Todas as páginas, Mudanças recentes,
Páginas órfãs, Links quebrados, Artigo aleatório, Linha do tempo, Mapas,
Glossário, Sobre a Wiki) e, para o admin, também **Relatos de erros (admin)**
e **Rascunhos (admin)**.

- **Todas as páginas (`/special/all`):** índice alfabético dos artigos
  publicados agrupados por letra (A–Z, `#` no fim), busca por título, código,
  resumo ou tag, filtros de categoria e universo; contagem de páginas e data
  relativa de atualização.
- **Mudanças recentes (`/special/recent`):** publicados ordenados por
  `updatedAt` decrescente; mostra 50 por vez com “Mostrar mais” (conforme
  `PAGE_SIZE = 50`).
- **Páginas órfãs (`/special/orphans`):** publicados que nenhum outro artigo
  menciona (`computeOrphans` em `shared/articleutils.js`); mostra código e
  link “Editar” para admin.
- **Links quebrados (`/special/broken`):** menções cruas que não resolvem por
  código nem por título único (`computeBrokenLinks`), agrupadas pelo alvo,
  com marcação “ambíguo — use o código”, lista de artigos que mencionam e
  botão “Criar artigo” (admin) para `/new?title=...`.

---

## 6. Dados, segurança e integrações

### 6.1 Coleções do Firestore

| Coleção / documento | Conteúdo |
| --- | --- |
| `articles/{id}` | `title`, `summary`, `category`, `universe`, `code`, `tags[]`, `content` (HTML), `infoboxImages` (3 URLs), `infoboxAudio` (URL), `infobox[]` (`{type,label,value}`), `richLists[]` (`{title,columns:[{name,type}],rows:[{cells}]}`), `status` (`published`/`draft`), `timeline[]` (`{year,era,title,description,code}`), `relations[]` (`{type,code}`), `family` (`{parents,spouses,children}`), `createdAt`, `updatedAt` |
| `articles/{id}/revisions/{revId}` | Snapshot dos `REVISION_FIELDS` + `savedAt`, `savedBy` |
| `categories/{id}` | `label`, `icon`, `custom`, `createdAt`, `updatedAt` (override de categoria padrão ou categoria custom) |
| `universes/{id}` | `label`, `createdAt`, `updatedAt` (override ou custom) |
| `maps/{id}` | `title`, `description`, `universe`, `image`, `markers[]` (`{x,y,code,label}`), `createdAt`, `updatedAt` |
| `atlas/{atlasId}` | Configurações do atlas |
| `places/{id}` | Pino do atlas: `name`, `type`, `lat`, `lon`, `description`, `image`, `articleId`, `articleCode`, `articleTitle`, `tags`, `minZoom`, `createdAt`, `updatedAt` |
| `labels/{id}` | Texto do atlas: `text`, `lat`, `lon`, `size`, `color`, `minZoom`, `createdAt`, `updatedAt` |
| `layers/{id}` | Camada do atlas: `name`, `description`, `image`, `opacity`, `defaultVisible`, `order`, `createdAt`, `updatedAt` |
| `reports/{id}` | Relato de leitor (ver 5.6) |

Timestamps são gravados com `serverTimestamp()` (cliente) ou `createdAt ==
request.time` (regra de criação de relatos). Artigos antigos sem `status` são
tratados como publicados (`shared/articles.js`: `isDraft` só é `true` para
`status === 'draft'`).

### 6.2 Regras do Firestore (`firestore.rules`)

- **Leitura pública:** `articles`, `categories`, `universes`, `maps`, `atlas`,
  `places`, `labels`, `layers`.
- **Escrita:** somente o admin (`request.auth != null && request.auth.token.email
  == "dev.lucas.rafael@gmail.com"`) em articles, categories, universes, maps,
  atlas, places, labels e layers.
- **Revisões:** `articles/{id}/revisions/{revId}` — leitura e escrita somente
  admin.
- **Relatos:** criação pública com validação estrita (chaves exatas, tamanhos,
  tipo, `status == 'open'`, `createdAt == request.time`); leitura, atualização e
  exclusão somente admin.
- **Publicação manual:** as regras não são deployadas pelo push do site; devem
  ser publicadas no Firebase Console ou com
  `firebase deploy --only firestore:rules --project universe-wiki`.
- **Coerência de e-mail:** o e-mail fixo das regras precisa bater com
  `VITE_ADMIN_EMAIL` (cliente) e com a configuração do servidor de IA
  (`ADMIN_EMAIL`/`VITE_ADMIN_EMAIL`). O projeto não tem `.firebaserc`; use
  sempre `--project universe-wiki` no CLI.

### 6.3 Sanitização e XSS

- O conteúdo do artigo é renderizado com `dangerouslySetInnerHTML` **depois**
  de ter passado pelo editor e/ou pela sanitização de `shared/articlefile.js`.
- `sanitizeHtml` (fonte única usada na importação/exportação de arquivo e na
  validação da IA de edição):
  - remove blocos perigosos **com conteúdo**: `script`, `style`, `iframe`,
    `noscript`, `template`, `object`;
  - remove tags perigosas soltas: `script`, `style`, `iframe`, `form`, `math`,
    `svg`, `template`, `noscript`;
  - remove todas as tags de mídia: `img`, `audio`, `video`, `source`,
    `picture`, `embed`, `object`;
  - remove atributos `on*` (`onclick`, `onerror`…);
  - remove atributos de URL (`href`, `src`, `action`, `formaction`,
    `xlink:href`) quando o valor usa esquema `javascript:`, `data:` ou
    `vbscript:` (os demais permanecem).
- Segunda barreira: o TipTap (StarterKit + Placeholder) só aceita os nós e
  atributos do próprio schema ao carregar o conteúdo (`setContent`).
- Menções: `parseWikiLinks` escapa com `escapeHtml` o texto exibido, o título
  do artigo e as dicas (`title`), evitando injeção via `[[...]]`.
- O pré-render no servidor (`shared/prerender.mjs`) também usa `escapeHtml` e o
  mesmo `shared/wikilink.js`.
- Chaves de IA e de verificação de token ficam só em variáveis de ambiente do
  servidor — nunca no bundle do cliente.

### 6.4 Variáveis de ambiente

**Cliente (build Vite — `.env.example`):**

- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
  `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`,
  `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` — Firebase.
- `VITE_ADMIN_EMAIL` — e-mail admin reconhecido pelo cliente.
- `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET` — upload
  *unsigned* no Cloudinary (o `.env.example` também lista
  `VITE_CLOUDINARY_API_KEY`, que não é usada no upload do cliente).

**Servidor (Vercel; nunca usar prefixo `VITE_` para segredos):**

- `GROQ_API_KEY` — obrigatória para o assistente (`/api/ask`) e para a IA de
  edição (`/api/assist`).
- `GROQ_MODEL` — padrão `openai/gpt-oss-120b`.
- `CEREBRAS_API_KEY` — opcional; reserva automática quando o Groq falha ou
  estoura limite.
- `CEREBRAS_MODEL` — padrão `gpt-oss-120b`.
- Opcionais documentadas no código: `ADMIN_EMAIL`, `FIREBASE_API_KEY` (para
  `accounts:lookup` no `/api/assist`), `ASK_EXTRA_ORIGINS` (origens extras
  separadas por vírgula no `/api/ask`).

Sem `GROQ_API_KEY`, o site e as leituras continuam funcionando; `/api/ask`
responde `503` (“assistente ainda não está configurado”) e a IA de edição
depende do provedor configurado.

### 6.5 SEO, pré-render e conteúdo para IA

- **Identidade (`shared/site.js`):** `SITE_URL=https://www.vahawiki.xyz`,
  `SITE_NAME=Vaha Wiki`, `SITE_TAGLINE=Enciclopédia do universo literário`,
  `DEFAULT_OG_IMAGE=/og-image.png`,
  `DEFAULT_ROBOTS=index,follow,max-image-preview:large,max-snippet:-1`,
  `NOINDEX_ROBOTS=noindex,follow`.
- **SEO no cliente (`Seo.jsx`):** mantém `<title>` (`<título> · Vaha Wiki` ou o
  padrão do site), `description`, `canonical` (URL absoluta por `path`), Open
  Graph e `robots` a cada navegação SPA.
- **Build (`npm run build`):** `vite build` + `scripts/prerender-home.mjs`, que
  injeta na home o conteúdo real (artigos recentes e categorias) e metadados
  para crawlers que não executam JS. Se a rede/Firestore falhar, o script só
  avisa e **não derruba o build**.
- **Funções Vercel e rewrites (`vercel.json`):**
  - `/article/:id` → `/api/page?route=article&id=:id` (HTML pré-renderizado
    com metadados e conteúdo dentro de `<div id="root">`; rascunho responde
    404; cache `s-maxage=60`).
  - `/category/:slug` → `/api/page?route=category&slug=:slug` (pré-render da
    categoria; cache `s-maxage=60`).
  - `/sitemap.xml` → `/api/sitemap`: home, categorias, `/atlas`, `/timeline`,
    `/maps`, `/glossary`, `/special/all`, `/about` e todos os artigos
    publicados (rascunhos ficam de fora), com `<lastmod>` por `updatedAt`;
    cache `s-maxage=600`.
  - `/llms.txt` → `/api/llms`: índice em Markdown no formato `llmstxt.org` com
    links e resumos dos artigos publicados; `/llms-full.txt` → texto completo
    dos publicados; cache `s-maxage=600`.
  - `/(.*)` → `/index.html` (fallback da SPA).
- **Páginas com `noindex`:** login, busca, editor, histórico, rascunhos,
  relatos, links quebrados, páginas órfãs, artigo aleatório, 404 e telas de
  gerenciamento (`manage-*`). Páginas de artigo, categoria, home, linha do
  tempo, glossário, mapas, atlas e sobre são indexáveis (artigos e categorias
  também têm HTML pré-renderizado).
- **Drafts:** nunca aparecem no sitemap, `llms.txt`, `llms-full.txt` nem no
  pré-render (a API trata rascunho como 404).

### 6.6 App mobile e módulos `shared/`

O app nativo fica em `mobile/` (Expo SDK 58 + React Native 0.88 + Expo Router;
interface própria de celular, não é WebView). Ele lê o Firestore por REST
público, envia relatos e chama `/api/ask`; nenhuma chave secreta vai para o
celular. Compartilha com site, API e scripts os **módulos puros** de `shared/`:

| Módulo | Papel |
| --- | --- |
| `categories.js` / `universes.js` | Listas padrão, slugs, merge com overrides/custom e rótulo do universo |
| `articles.js` | `status` normalizado, `isDraft`, `isPublished` |
| `wikilink.js` | Código único, índice, resolução de menções, links quebrados |
| `articleutils.js` | Relacionados, backlinks, órfãos, links quebrados, relações e família |
| `search.js` | Busca com ranking, filtros, tolerância a erro, snippets e destaque |
| `glossary.js` | Termos fixos e agrupamento alfabético |
| `reports.js` | Tipos, status, limites, validação e cooldown de relatos |
| `ask.js` / `aimarkdown.js` | Contexto/prompt do assistente e Markdown→HTML seguro |
| `assist.js` | Validação das sugestões da IA de edição e menções determinísticas |
| `articlefile.js` | Formato JSON de artigo (importar/exportar) e sanitização |
| `contentblocks.js` / `time.js` | Blocos de conteúdo e formatação de tempo compatíveis com o app |
| `site.js` / `prerender.mjs` / `firestore.mjs` | Identidade do site, HTML de pré-render e acesso REST ao Firestore (servidor) |
| `geo.js` / `atlasLod.js` / `atlasLayers.js` / `atlasRelief.js` | Geografia do Atlas (Valenmor), regras de zoom/LOD/anti-colisão, camadas e relevo 3D (rampa, alturas e Terrain-RGB) |

Detalhes do app em [`docs/app-mobile.md`](app-mobile.md) e
`mobile/README.md`.

### 6.7 Testes

Na raiz, com Node:

```bash
node scripts/test-search.mjs          # busca (shared/search.js)
node scripts/test-reports.mjs         # relatos de erros (shared/reports.js + regras)
node scripts/test-ask.mjs             # assistente de IA (partes puras)
node scripts/test-ask.mjs --live      # + chamada real ao handler (usa .env.local)
node scripts/test-assist.mjs          # IA de edição do admin (partes puras + auth)
node scripts/test-assist.mjs --live   # + tarefa real no provedor (usa .env.local)
node scripts/test-articlefile.mjs     # importar/exportar artigo
node scripts/test-mobile.mjs          # app mobile + shared (contentblocks, time, glossary…)
node scripts/test-geo.mjs             # geografia do Atlas
node scripts/test-lod.mjs             # zoom/LOD e anti-colisão do Atlas
node scripts/test-layers.mjs          # camadas do Atlas
node scripts/test-lighting.mjs        # iluminação do globo do Atlas
node scripts/test-relief.mjs          # relevo 3D do Atlas (rampa, DEM e tiles)
node scripts/test-wikilink.mjs        # menções por código
node scripts/test-api.mjs             # funções /api
node scripts/test-route.mjs           # rotas
```

Outros utilitários em `scripts/`: `prerender-home.mjs`, `crawler-view.mjs`,
`preview-server.mjs`, `preview-atlas.mjs`, `generate-icons.mjs`,
`prepare-atlas-texture.mjs`, `prepare-atlas-layer.mjs`,
`prepare-atlas-relief.mjs`, `make-atlas-template.ps1`, `make-atlas-stars.mjs`.

---

## 7. Referência de arquivos, testes e pontos de atenção

**Documentos existentes em `docs/`:**

| Documento | Assunto |
| --- | --- |
| `guia-wiki.md` (este) | Visão geral atualizada de toda a wiki + artigos em JSON |
| `atlas.md` / `atlas/LEIA-ME.md` | Atlas de Valenmor: dados, zoom/LOD, camadas, editor e textura |
| `importar-exportar-artigo.md` | Guia anterior de importar/exportar; a **Parte 2** deste guia o consolida e corrige contra o código |
| `assistente-ia.md` | Assistente de IA do leitor (`/ask`) |
| `busca.md` | Busca (`shared/search.js`) |
| `ia-edicao-admin.md` | IA de edição do admin (tarefas/segurança; rotas antigas `/editor*` no texto) |
| `mencoes-por-codigo.md` | Menções `[[código]]` |
| `relatos-de-erros.md` | Relatos de erros e sugestões |
| `app-mobile.md` | App nativo Expo |

**Pontos de atenção (estado atual do código):**

1. **Link sem rota:** na sidebar, categorias customizadas mostram uma
   engrenagem para o admin apontando para `/edit-category/:id`, que não existe
   em `App.jsx`. Use `/manage-categories`.
2. **Rotas antigas em doc:** `docs/ia-edicao-admin.md` cita `/editor` e
   `/editor/:id`; as rotas reais são `/new` e `/edit/:id`.
3. **Modelo Personagem x limite de 15 linhas:** o modelo tem 16 entradas;
   aplicar num artigo vazio cria 16, enquanto a exportação corta em 15
   silenciosamente e a importação corta em 15 com aviso (ver 4.5).
4. **Overrides de categoria:** `subscribeToCategorias()` (sidebar, editor,
   busca, gerenciamento) mescla overrides de categorias padrão no lugar certo;
   já `getAllCategories()` (Home, Category, AllPages) simplesmente concatena
   `DEFAULT_CATEGORIES` + todos os documentos salvos. Se uma categoria padrão
   for editada (override), ela pode aparecer duplicada nas telas que usam
   `getAllCategories()`.
5. **Limites 60 de relações/família:** o parser/exportador de arquivo corta em
   60 itens (e 60 por lista de família) com avisos para relações; os
   componentes do editor não bloqueiam visualmente esses limites.
6. **E-mail do admin em vários lugares:** `VITE_ADMIN_EMAIL` (cliente),
   `firestore.rules` (fixo `dev.lucas.rafael@gmail.com`) e `ADMIN_EMAIL`/
   `VITE_ADMIN_EMAIL` (servidor de IA) precisam estar coerentes.
7. **Regras manuais:** alterações em `firestore.rules` só valem após publicar
   no Firebase Console ou via CLI (`--project universe-wiki`).

---

# Parte 2 — Artigos em JSON

> **Fonte única:** `shared/articlefile.js` (funções `parseArticleFile`,
> `serializeArticle`, `stripMedia`, `sanitizeHtml` e `FILE_LIMITS`). A
> interface de importar/exportar está em `src/pages/ArticleEditor.jsx`.
> Testes: `node scripts/test-articlefile.mjs`.
>
> Esta parte consolida e corrige [`docs/importar-exportar-artigo.md`](importar-exportar-artigo.md)
> contra o código atual: inclui todas as mensagens exatas de erro e aviso.

## 1. Resumo em 30 segundos

1. **Exportar (para ter um modelo):** abra um artigo no editor (`/edit/:id`)
   ou monte o artigo em `/new` → clique em **Exportar** → baixa
   `<slug-do-título>.json` com tudo (textos, infobox, tabelas, estado, linha do
   tempo, relações e família) — **menos imagens e áudio**.
2. **Criar/editar o arquivo:** edite o `.json` num editor de texto (ou peça a
   uma IA seguindo a seção 5).
3. **Importar:** no editor da wiki, clique em **Importar** → escolha o `.json`
   → confira os avisos → OK → o formulário é preenchido (sem salvar) → envie
   as imagens/áudio que faltarem → **Salvar**.

O arquivo é só **texto estruturado**. Imagem e áudio **nunca** viajam nele —
são enviados pelos campos normais do editor depois da importação. Importar
**nunca salva às cegas**: só preenche o editor; o artigo só vai para o
Firestore quando você clicar **Salvar**.

## 2. O que dá para criar em JSON

Praticamente **qualquer artigo textual** da wiki, em qualquer categoria e
universo:

- personagens, personagens históricos, reinos/nações, cidades/vilas,
  criaturas, magias, runas, organizações, armas/equipamentos, religiões,
  eventos, famílias/dinastias, povos/raças, objetos/artefatos, locais, história
  etc.;
- com **resumo, tags, infobox completa** (seções, linhas e subitens),
  **tabelas** (inclusive colunas de imagem, que ficam vazias), **conteúdo
  rico** (negrito, itálico, H2/H3, listas, citação, separador e menções), **linha
  do tempo**, **relações** e **família**;
- já como **publicado** ou **rascunho**;
- com o **código de menção** definido no arquivo (e o editor avisa se já
  estiver em uso; ao salvar, oferece um código livre).

O que **não** vai no arquivo:

- imagens e áudio da infobox (`infoboxImages`, `infoboxAudio`);
- imagens/áudio dentro do HTML do conteúdo;
- células de coluna do tipo `image` nas tabelas (a coluna é preservada, a
  célula volta vazia para você reenviar a foto);
- mapas (`maps`) e pinos/textos/camadas do Atlas (`places`/`labels`/`layers`),
  que são gerenciados nas próprias telas (`/manage-maps`, `/manage-atlas`).

## 3. O que entra e o que não entra no arquivo

| Entra no arquivo ✅ | Não entra no arquivo ❌ |
| --- | --- |
| Título, resumo, categoria, universo, `code` e tags | Imagens da infobox (`infoboxImages`) |
| Estado da página (`status`: `published` ou `draft`) | Áudio da infobox (`infoboxAudio`) |
| Conteúdo HTML (negrito, itálico, títulos, listas, citação, separador, `[[códigos]]`) | Tags `<img>`, `<audio>` e `<video>` no conteúdo (removidas, com aviso) |
| Linhas da infobox (`type`, `label`, `value`) | Células de coluna `image` nas tabelas (ficam vazias; a coluna é mantida) |
| Tabelas: título, colunas (nome + tipo) e linhas (células) | Mapas e dados do Atlas |
| Linha do tempo (ano, era, título, descrição, código) | |
| Relações (tipo + código do outro artigo) | |
| Família (`parents`, `spouses`, `children` com códigos) | |
| `exportedAt` (informativo; ignorado na importação) | |

**Por que a mídia fica de fora?** As URLs de imagem/áudio pertencem ao
Cloudinary de cada wiki; o contrato do formato é que o arquivo seja texto puro
e portável. A *estrutura* viaja (inclusive a posição das colunas de imagem), e
a mídia é reenviada pelos campos do editor.

## 4. Como obter um arquivo

### Opção A — Exportar um artigo existente (recomendado como modelo)

1. Faça login como admin e abra **Editar** (`/edit/:id`) ou crie em `/new`.
2. Clique em **Exportar** na barra superior (ao lado de **Salvar**).
   - O editor exige título preenchido; se estiver vazio, mostra:
     `Preencha o título antes de exportar — um arquivo sem título não pode ser importado de volta.`
   - O download é `${slugifyCategory(title) || 'artigo'}.json`, formatado com
     `JSON.stringify(arquivo, null, 2)`, tipo `application/json`.
3. O arquivo é gerado a partir do **estado atual do editor** (inclusive
   alterações ainda não salvas). Exportar não modifica o artigo no Firestore.

O que `serializeArticle` faz ao exportar:

- monta o topo `{ format: "vaha-wiki-article", version: 1, exportedAt: <ISO>, article: {...} }`;
- no artigo, grava nesta ordem: `title`, `summary`, `category`, `universe`,
  `code`, `tags`, `content`, `infobox`, `richLists`, `status`, `timeline`,
  `relations`, `family`;
- aplica **slug** em `code` e nos códigos de timeline/relations/family;
- normaliza listas e limites (tags únicas, até 15 linhas de infobox, até 10
  tabelas/10 colunas/50 linhas, até 200 eventos, até 60 relações, até 60 por
  lista de família) — os cortes na exportação são silenciosos (a função não
  devolve avisos ao editor);
- sanitiza o HTML e remove mídia do conteúdo; células de coluna `image` viram
  `""`, mas a coluna é preservada;
- `status` só é `"draft"` se o estado for exatamente `draft`; qualquer outro
  valor vira `"published"`.

> **Dica:** exporte um artigo parecido com o que quer criar e use-o como molde
> — a estrutura já vem no formato certo.

### Opção B — Escrever do zero

Crie um arquivo de texto com extensão `.json` seguindo a estrutura da seção 5.
Pode ser feito à mão (Bloco de Notas, VS Code…), em JSON estrito: **sem
comentários, sem vírgula sobrando e sem vírgula depois do último item**. Evite
o BOM/caracteres invisíveis e salve em UTF-8.

## 5. Estrutura completa do arquivo

```json
{
  "format": "vaha-wiki-article",
  "version": 1,
  "exportedAt": "2026-12-08T12:00:00.000Z",
  "article": {
    "title": "Reino de Teste",
    "summary": "Uma frase descrevendo este artigo.",
    "category": "reinos-e-nacoes",
    "universe": "vaha",
    "code": "reino-de-teste",
    "tags": ["reino", "medieval"],

    "content": "<p>Texto com <strong>negrito</strong>, <em>itálico</em> e uma menção wiki: [[montanha-gath]].</p><h2>História</h2><p>Parágrafo...</p>",

    "infobox": [
      { "type": "section", "label": "Geral", "value": "" },
      { "type": "normal", "label": "Capital", "value": "Testópolis" },
      { "type": "sub", "label": "População", "value": "12.000" }
    ],

    "richLists": [
      {
        "title": "Reis",
        "columns": [
          { "name": "Nome", "type": "text" },
          { "name": "Reinado", "type": "text" },
          { "name": "Foto", "type": "image" }
        ],
        "rows": [
          { "cells": ["Fulano I", "100–140", ""] },
          { "cells": ["Beltrano", "140–175", ""] }
        ]
      }
    ],

    "status": "published",

    "timeline": [
      {
        "year": -1200,
        "era": "Era Antiga",
        "title": "Fundação do reino",
        "description": "Texto opcional explicando o evento.",
        "code": "montanha-gath"
      },
      {
        "year": 512,
        "era": "Segunda Era",
        "title": "Grande batalha",
        "description": "",
        "code": ""
      }
    ],

    "relations": [
      { "type": "ally", "code": "reino-vizinho" },
      { "type": "enemy", "code": "imperio-sombrio" },
      { "type": "affiliation", "code": "ordem-dos-cavaleiros" },
      { "type": "family", "code": "casa-norte" }
    ],

    "family": {
      "parents": ["rei-velho"],
      "spouses": ["rainha-exemplo"],
      "children": ["principe-exemplo", "princesa-exemplo"]
    }
  }
}
```

**Compatibilidade:** todos os campos de `article` são opcionais na leitura
(com exceção prática de `title`, que é obrigatório). Um arquivo antigo, sem
`status`, `timeline`, `relations` ou `family`, continua importando: entra como
`published`, com listas vazias. O topo **exige** `format` e `version` válidos.

## 6. Campo a campo

### Topo do arquivo

| Campo | Obrigatório | Regra no código |
| --- | --- | --- |
| `format` | ✅ | Tem que ser exatamente `"vaha-wiki-article"`. Ausente ou diferente gera erro `Formato desconhecido: esperado "vaha-wiki-article", veio "..."` (ausente → `veio "(ausente)"`). |
| `version` | ✅ | Convertido com `Number(raw.version)`; precisa ser finito e `>= 1`. Ausente/inválido/`0` → erro `Versão do arquivo ausente ou inválida.` Maior que `1` → erro `O arquivo usa a versão N, mas este site entende até a 1. Atualize o site ou exporte de novo.` A string `"1"` é aceita porque vira número 1. |
| `exportedAt` | — | Só informativo (data ISO da exportação). Ignorado na importação. |
| `article` | ✅ | Precisa ser um objeto (não array, não `null`). Ausente/inválido → erro `O arquivo não tem o campo "article" com os dados do artigo.` |

### Campos de `article`

| Campo | Obrigatório | Normalização na importação |
| --- | --- | --- |
| `title` | ✅ | Texto com `trim`. Vazio/ausente → erro `O artigo não tem título.` |
| `summary` | — | Texto com `trim`; ausente → `""`. |
| `category` | — | **Slug** de categoria existente (ex.: `reinos-e-nacoes`, `personagens`). Se não existir (ou vier vazio), avisa e usa a **primeira categoria** da lista da wiki (normalmente `universo`/“Universo”). A checagem só roda quando o editor passa a lista de categorias. |
| `universe` | — | **Id** de universo existente (ex.: `vaha`, `geral`). Se vier preenchido e não existir, avisa e zera o campo (`universe = ""`); no editor o campo fica sem seleção e, ao salvar, o editor usa `universe || 'geral'` (ou o que você escolher antes). Se vier vazio, não há aviso. |
| `code` | — | Código único da menção. Texto com `trim`; se preenchido é slugificado (`slugifyCode`). Sem caracteres válidos → avisa e fica vazio (o editor gera do título). Diferente do slug → avisa e usa o slug. Se já pertencer a **outro artigo** (comparação case-insensitive com os `codes` passados pelo editor) → avisa “troque antes de salvar” (o Save oferece um código livre). |
| `tags` | — | Lista de textos. Cada item precisa ser string; passa por `trim`, descarta vazios e deduplica (comparação **case-sensitive**). Mantém no máximo 30 (avisa se cortar). Não-lista → avisa e ignora. |
| `content` | — | HTML do conteúdo. O tamanho é checado no texto **cru** antes de qualquer sanitização: acima de **400.000 caracteres** → erro e recusa. Depois passa por `stripMedia` + `sanitizeHtml`. Ausente → `""`. |
| `infobox` | — | Lista de linhas (até 15, com aviso se cortar). Cada linha objeto vira `{ type, label, value }`: `type` válido é `normal`/`sub`/`section` (inválido → `normal`), `label`/`value` só aceitam strings (outro tipo vira `""`), linhas com rótulo e valor vazios após trim são descartadas. Não-lista → avisa e ignora. |
| `richLists` | — | Lista de tabelas (até 10, com aviso se cortar). Cada tabela precisa ter `columns` não vazia (senão é ignorada com aviso, usando até 40 caracteres do título na mensagem). Colunas: `{ name, type }` com `type` `text` ou `image` (inválido → `text`), até 10 (com aviso). Linhas: `{ cells: [] }`, até 50 (com aviso). Em cada linha, as células são remapeadas para a quantidade de colunas (extras descartadas, faltantes viram `""`): `null` → `""`, número → string, texto → mantido, outros tipos → `""`; **coluna `image` sempre vira `""`** (a coluna é preservada). Não-lista → avisa e ignora. |
| `status` | — | Só exatamente `"draft"` vira rascunho; qualquer outro valor (incluindo ausente ou inválido) vira `"published"`. |
| `timeline` | — | Lista de eventos (até 200, com aviso se cortar). Cada evento objeto: `year` (`""`/`null`/ausente → `null`; senão `Number(year)`, e se não finito → `null`), `era`/`title`/`description` strings com `trim`, `code` slugificado (`slugifyCode`). Eventos sem `title` **e** sem `description` após trim são descartados. Não-lista → avisa e ignora. |
| `relations` | — | Lista de relações (até 60, com aviso se cortar). Cada item: `type` em `ally`/`enemy`/`affiliation`/`family` (inválido → `affiliation`), `code` slugificado. Itens com `code` vazio após slug são descartados. Não-lista → avisa e ignora. |
| `family` | — | Objeto `{ parents, spouses, children }`. Ausente/`null` → listas vazias sem aviso. Se não for objeto ou for array → avisa e ignora (listas vazias). Em cada uma das três listas: só arrays são considerados (outro tipo vira lista vazia, sem aviso); cada item vira string slugificada, vazios descartados e duplicados removidos; no máximo **60 itens por lista** (corte silencioso, sem aviso). |

### Valores padrão quando o campo falta

| Campo ausente | Resultado |
| --- | --- |
| `summary` | `""` |
| `category` | `""` na leitura; com validação do editor, cai na primeira categoria com aviso |
| `universe` | `""` |
| `code` | `""` (o editor gera a partir do título ao salvar) |
| `tags` | `[]` |
| `content` | `""` |
| `infobox` | `[]` |
| `richLists` | `[]` |
| `status` | `"published"` |
| `timeline` | `[]` |
| `relations` | `[]` |
| `family` | `{ "parents": [], "spouses": [], "children": [] }` |

## 7. Limites

Definidos em `FILE_LIMITS` (`shared/articlefile.js`) e aplicados na importação
(e normalizados também na exportação):

| Item | Limite | Se exceder na importação |
| --- | --- | --- |
| Linhas de infobox | 15 | Corta e avisa |
| Tabelas (`richLists`) | 10 | Corta e avisa |
| Colunas por tabela | 10 | Corta e avisa |
| Linhas por tabela | 50 | Corta e avisa |
| Tags | 30 | Corta e avisa |
| Tamanho do conteúdo (`content`) | 400.000 caracteres (texto cru) | **Erro** — recusa o arquivo |
| Eventos na linha do tempo | 200 | Corta e avisa |
| Relações | 60 | Corta e avisa |
| Membros por lista de família (cada uma) | 60 | Corta silenciosamente (sem aviso) |
| Tabela sem colunas | — | Ignorada (com aviso) |
| Tabela sem `title` | — | Permitida: título vira `""`; a mensagem de aviso usa `""` |

Passou do limite? Quase sempre a wiki **corta no máximo permitido e avisa** —
nada é descartado sem você saber (exceto o corte silencioso de 60 por lista de
família e a normalização de campos não reconhecidos). Já o conteúdo grande
demais **recusa** o arquivo inteiro.

## 8. Erros (a importação é recusada)

As mensagens abaixo são exatamente as devolvidas por `parseArticleFile` em
`errors`. O editor mostra todas de uma vez em um `alert` no formato:

```text
Não foi possível importar "<nome-do-arquivo>":
• <erro 1>
• <erro 2>
```

| Mensagem | Causa | O que fazer |
| --- | --- | --- |
| `O arquivo não é um JSON válido.` | Sintaxe JSON quebrada (vírgula sobrando/faltando, aspas, comentário, BOM etc.) ou arquivo lido errado | Valide o JSON num editor/validador; sem comentários; salve em UTF-8 |
| `O arquivo não contém um objeto de artigo.` | O JSON é válido, mas a raiz é `null`, um array (`[...]`), string, número ou booleano | A raiz precisa ser `{ "format": ..., "version": ..., "article": { ... } }` |
| `Formato desconhecido: esperado "vaha-wiki-article", veio "X".` | `format` ausente (aparece `veio "(ausente)"`) ou com outro valor | Use exatamente `"format": "vaha-wiki-article"` |
| `Versão do arquivo ausente ou inválida.` | `version` ausente, `0`, negativa, não numérica | Use `"version": 1` |
| `O arquivo usa a versão N, mas este site entende até a 1. Atualize o site ou exporte de novo.` | `version` maior que 1 | Exporte de novo no site atual ou ajuste a versão |
| `O arquivo não tem o campo "article" com os dados do artigo.` | `article` ausente, `null`, array ou não-objeto | Inclua `"article": { ... }` com os dados |
| `O artigo não tem título.` | `article.title` ausente, vazio ou só espaços | Preencha `title` |
| `Conteúdo grande demais (N caracteres; máximo 400000).` | `content` cru tem mais de 400.000 caracteres | Reduza/divida o conteúdo (o limite vale antes da sanitização) |

> **Vários erros juntos:** `format`, `version`, `title` e tamanho do conteúdo
> são coletados em conjunto (a lista aparece inteira). Se `article` faltar/não
> for objeto, o parser para ali e devolve só os erros de topo + o erro de
> `article`. Se a raiz não for objeto ou o JSON for inválido, só um erro é
> devolvido. Avisos de mídia podem ser coletados antes de a importação ser
> recusada, mas com erros o editor mostra **somente** os erros.

## 9. Avisos (importa, mas algo foi ajustado)

Os avisos **não impedem** a importação: são mostrados numa lista dentro do
diálogo de confirmação (`Avisos:`), e o admin pode cancelar para não aplicar
nada. Mensagens exatas de `warnings`:

### Mídia e segurança

| Aviso | Quando acontece |
| --- | --- |
| `O arquivo continha imagens/áudio da infobox — ficaram de fora (mídia não viaja em arquivo).` | O arquivo traz `infoboxImages` ou `infoboxAudio` com valor verdadeiro (inclusive `[]`, que é verdadeiro em JS). Os campos são ignorados na importação. |
| `O conteúdo continha imagens/áudio — removidos na importação.` | O `content` cru contém tag `<img ...>` ou `<audio>`/`<video>` (case-insensitive). As tags de mídia são removidas na sanitização. |

### Categoria, universo e código

| Aviso | Quando acontece |
| --- | --- |
| `A categoria "X" não existe nesta wiki — usada "Y".` | `category` não está na lista de categorias (X = valor informado ou `(vazia)` se estiver vazio/ausente; Y = rótulo da primeira categoria, normalmente “Universo”). |
| `O universo "X" não existe nesta wiki — escolha um universo antes de salvar.` | `universe` veio preenchido e não existe na lista; o campo fica vazio para você escolher antes de salvar. |
| `O código "X" não tem caracteres válidos — ficará vazio e será gerado do título.` | `code` preenchido, mas `slugifyCode` resultou vazio (ex.: `"###"`). |
| `O código "X" foi normalizado para "Y".` | `code` tinha maiúsculas, espaços, acentos ou símbolos e foi convertido para o slug. |
| `O código "X" já é usado por outro artigo — troque antes de salvar.` | `code` (já normalizado) coincide (case-insensitive) com o código de outro artigo. A importação ocorre; ao salvar, o editor oferece um código livre (`X-2`, `X-3`…). |

### Tipo de campo errado

| Aviso | Quando acontece |
| --- | --- |
| `O campo "tags" não era uma lista — foi ignorado.` | `tags` veio como texto, objeto, número etc. (não `null`/ausente nem array). |
| `O campo "infobox" não era uma lista — foi ignorado.` | `infobox` veio com tipo diferente de array. |
| `O campo "richLists" não era uma lista — foi ignorado.` | `richLists` veio com tipo diferente de array. |
| `O campo "timeline" não era uma lista — foi ignorado.` | `timeline` veio com tipo diferente de array. |
| `O campo "relations" não era uma lista — foi ignorado.` | `relations` veio com tipo diferente de array. |
| `O campo "family" não era um objeto — foi ignorado.` | `family` veio como array, texto, número etc. |

### Limites e estrutura

| Aviso | Quando acontece |
| --- | --- |
| `Arquivo com N tags — apenas as 30 primeiras foram mantidas.` | Mais de 30 tags únicas/não vazias. |
| `Infobox com N linhas — apenas as 15 primeiras foram mantidas.` | Mais de 15 linhas de infobox (após descartar vazias). |
| `Arquivo com N tabelas — apenas as 10 primeiras foram mantidas.` | Mais de 10 tabelas. |
| `Tabela "T" sem colunas foi ignorada.` | Tabela sem `columns` ou com `columns` vazia (T = até 40 caracteres do título). |
| `Tabela "T" com N colunas — apenas as 10 primeiras foram mantidas.` | Mais de 10 colunas numa tabela. |
| `Tabela "T" com N linhas — apenas as 50 primeiras foram mantidas.` | Mais de 50 linhas numa tabela. |
| `Linha do tempo com N eventos — apenas os 200 primeiros foram mantidos.` | Mais de 200 eventos. |
| `Relações com N itens — apenas as 60 primeiras foram mantidas.` | Mais de 60 relações. |

> **Sem aviso:** corte de 60 itens por lista de família; itens de lista que não
> são objetos são descartados; eventos sem título e descrição (após trim) são
> descartados; relações sem `code` são descartadas; tags duplicadas (idênticas)
> são removidas; número em célula de tabela vira string; célula de coluna
> `image` vira `""`; `status` inválido vira `published`.
>
> **Observação sobre a mensagem de relações:** o texto usa “Relações com N
> itens — apenas as 60 primeiras foram mantidas.”, mesmo que os itens sejam
> “relações”; é a grafia exata do código.

## 10. Sanitização e segurança

O conteúdo do arquivo passa por **duas barreiras** antes de aparecer no site:

1. **Sanitização na importação e na exportação** (`sanitizeHtml` +
   `stripMedia` em `shared/articlefile.js`):
   - remove blocos perigosos inteiros (tag + conteúdo): `script`, `style`,
     `iframe`, `noscript`, `template`, `object`;
   - remove tags perigosas soltas: `script`, `style`, `iframe`, `form`, `math`,
     `svg`, `template`, `noscript`;
   - remove todas as tags de mídia: `img`, `audio`, `video`, `source`,
     `picture`, `embed`, `object`;
   - remove atributos `on*` (`onclick`, `onerror`, `onload`…);
   - remove atributos de URL `href`, `src`, `action`, `formaction` e
     `xlink:href` cujo valor contenha esquema `javascript:`, `data:` ou
     `vbscript:` (outros valores são preservados).
2. **Filtro do editor:** o TipTap (`StarterKit` + `Placeholder`) só aceita os
   nós e atributos do próprio schema ao carregar o HTML — tags desconhecidas
   são descartadas.

Nas menções `[[...]]`, `parseWikiLinks` escapa com `escapeHtml` o texto
exibido, o título do artigo e as dicas — um arquivo malicioso não consegue
executar código na wiki. (O mesmo sanitizador também é usado para validar
resultados da IA de edição.)

## 11. Como importar no editor

1. Faça login com Google (somente o admin acessa o editor).
2. Abra **Novo artigo** (`/new`) ou **Editar** um artigo existente (`/edit/:id`).
3. Clique em **Importar** na barra superior e escolha o arquivo `.json` (o
   input aceita `.json,application/json`).
4. O editor lê o arquivo e chama `parseArticleFile` com:
   - a lista atual de **categorias** (padrão + custom, via assinatura em tempo
     real);
   - a lista atual de **universos**;
   - os **códigos dos outros artigos** (para avisar conflito; na edição, o
     próprio artigo é excluído da checagem).
5. **Se houver erros:** aparece
   `Não foi possível importar "<arquivo>":` com a lista de erros (seção 8) e o
   editor **não muda nada**.
6. **Se não houver erros:** aparece um `confirm` com:
   - `Importar "<título>"? O conteúdo atual do editor será substituído.`
   - se houver avisos: `Avisos:` + um por linha com `•`;
   - sempre no final:
     `Imagens e áudio não vêm no arquivo — envie-os pelos campos após a importação.`
   - **Cancelar** aborta sem alterar o editor; **OK** aplica.
7. **O formulário é preenchido (sem salvar):** título, resumo, categoria,
   universo, código (e marca o código como editado se o arquivo trouxe um; se
   não trouxe, o código volta a acompanhar o título), tags (juntas por
   vírgula), infobox, tabelas, estado (Publicado/Rascunho), linha do tempo,
   relações, família e conteúdo (o HTML é carregado no TipTap).
   - **`infoboxImages` e `infoboxAudio` atuais não são tocados.** No modo
     editar, as imagens/áudio atuais do artigo são preservados; no modo criar,
     continuam vazios até você enviar.
   - Tabelas com coluna `image` chegam com as células dessas colunas vazias
     (a coluna permanece, indicando onde reenviar a foto).
   - Se um campo não-list/objeto inválido foi ignorado, ele fica com o valor
     padrão (vazio) e o aviso correspondente já foi mostrado.
8. Revise tudo, envie as imagens/áudio que faltarem pelos campos normais e
   clique em **Salvar**.

### No modo “Editar”

- A importação **substitui** os campos de texto/estrutura do editor (sempre
  com confirmação prévia).
- **Mídia atual é preservada** (as chaves `infoboxImages` e `infoboxAudio` do
  artigo não são alteradas pela importação).
- O código do próprio artigo nunca conta como conflito de unicidade.
- Se quiser um backup antes, exporte o artigo atual (o download é só um arquivo
  local e não altera o artigo).

### Nunca há salvamento às cegas

A importação **só preenche o editor**. O artigo só vai ao Firestore quando você
clicar **Salvar** — e é aí que a validação de título, a checagem fresca de
código e o registro de revisão acontecem (ver 5.2 da Parte 1).

## 12. Depois de importar: revisar, mídia e salvar

Checklist rápido após o OK da importação:

1. **Categoria e universo:** confirme se a categoria caiu na esperada (se veio
   inválida, foi usada a primeira da lista) e escolha o universo se o aviso
   disse que ele não existe (o campo fica vazio; o editor salva como `geral`
   se você não escolher).
2. **Código da menção:** se havia aviso de código em uso ou normalizado,
   confira o campo **Código da menção** (o aviso em tempo real aparece embaixo
   do campo). Se o arquivo não trazia código, ele acompanha o título; ao salvar
   o editor gera um slug livre (com `confirm` se houver conflito).
3. **Título:** obrigatório; sem ele o editor não salva (`O título é obrigatório.`).
4. **Mídia:** envie as imagens da infobox (até 3; JPG/PNG/WEBP até 2 MB), o
   áudio da infobox (MP3/WAV/OGG até 10 MB) e as imagens das colunas de tabela
   (pasta `universe-wiki/lists`). Imagens e áudio não vieram no arquivo.
5. **Tabelas e linha do tempo:** confira se os cortes de limite (se houve
   aviso) são aceitáveis; complete o que faltou.
6. **Estado:** `draft` no arquivo deixa o botão **Rascunho** selecionado;
   `published` (ou ausente) deixa **Publicado**. Lembre que rascunho só é visto
   pelo admin e não entra em listas/busca/sitemap/`llms`.
7. **Salvar:** no modo edição, se o código estiver em uso por outro artigo,
   confirme o código sugerido (`base-2`, `base-3`…) ou troque antes. A versão
   anterior entra no histórico (se algo mudou) e o site navega para
   `/article/:id`.

## 13. Modelo mínimo e prompt para IA

### Arquivo mínimo válido

```json
{
  "format": "vaha-wiki-article",
  "version": 1,
  "article": {
    "title": "Meu Artigo",
    "content": "<p>Primeiro parágrafo.</p>"
  }
}
```

Isso importa com: `summary` vazio, `category` caindo na primeira categoria com
aviso (porque não foi informada), `universe` vazio, `code` vazio (gerado do
título), `tags` vazias, `infobox`/`richLists`/`timeline`/`relations` vazios,
`family` vazia e `status: "published"`.

### Prompt pronto para pedir a uma IA (ChatGPT, Claude etc.)

```text
Crie um arquivo JSON estrito (sem comentários, sem vírgula sobrando) no
formato "vaha-wiki-article", version 1, para a Vaha Wiki, com esta estrutura
exata:

{
  "format": "vaha-wiki-article",
  "version": 1,
  "article": {
    "title": "...",
    "summary": "...",
    "category": "...",
    "universe": "...",
    "code": "...",
    "tags": ["..."],
    "content": "<p>...</p><h2>...</h2><p>...</p>",
    "infobox": [
      { "type": "section", "label": "...", "value": "" },
      { "type": "normal", "label": "...", "value": "..." }
    ],
    "richLists": [
      {
        "title": "...",
        "columns": [{ "name": "...", "type": "text" }],
        "rows": [{ "cells": ["..."] }]
      }
    ],
    "status": "draft",
    "timeline": [
      { "year": 1200, "era": "...", "title": "...", "description": "...", "code": "" }
    ],
    "relations": [{ "type": "ally", "code": "..." }],
    "family": { "parents": [], "spouses": [], "children": [] }
  }
}

Regras:
- category deve ser um destes slugs: [liste slugs válidos, ex.: reinos-e-nacoes, personagens, cidades-e-vilas, criaturas, eventos...]
- universe deve ser um destes ids: geral, vaha, vasoria, blackwood, arka
- code em minúsculas, só letras/números/hífens; tags únicas, até 30;
  infobox até 15 linhas; richLists até 10 tabelas, 10 colunas e 50 linhas;
  timeline até 200 eventos; relations até 60 itens; family até 60 códigos por lista
- content só com HTML simples: <p>, <strong>, <em>, <h2>, <h3>, <ul>, <ol>,
  <li>, <blockquote>, <hr>; sem <img>, <audio>, <video>, <script> ou
  atributos onclick
- menções entre artigos no texto: [[codigo-do-artigo]] ou [[codigo|texto]]
- não inclua imagens nem áudio (eles não viajam no arquivo)

Dados que devem entrar no artigo:
[cole aqui título, resumo, categoria, universo, tags, tópicos, infobox,
tabelas, eventos, relações, família e os códigos de artigos existentes que
podem ser mencionados]
```

> Dica: exporte um artigo existente parecido e cole o conteúdo dele como
> exemplo de referência para a IA. Depois importe o resultado e confira os
> avisos exibidos.

## 14. Perguntas frequentes

**As imagens são perdidas na exportação?**
No arquivo, sim (por contrato). No artigo publicado, não — exportar não altera
o artigo. Se você exportar → importar de volta no modo editar, a mídia atual do
artigo é preservada (a importação não mexe em `infoboxImages` nem
`infoboxAudio`). Em artigo novo, basta reenviar as fotos/áudio depois.

**Por que minha imagem dentro do `content` sumiu?**
O formato não carrega mídia: qualquer `<img>`, `<audio>` ou `<video>` no
conteúdo é removido na importação/exportação (com aviso quando detectado no
arquivo). Não há campo de imagem no corpo do artigo — imagens ficam na infobox
ou em colunas `image` de tabelas, enviadas pelo editor.

**Posso importar em cima de um artigo que já está no ar?**
Sim, mas a importação substitui os campos de texto/estrutura do editor (sempre
com confirmação prévia), preservando a mídia atual. Exporte antes se quiser um
backup do conteúdo em arquivo.

**Onde ficam os erros e avisos?**
Em caixas de diálogo do navegador (`alert` para erros; `confirm` com lista de
avisos). Erros usam `• mensagem` por linha; avisos aparecem logo antes da
pergunta de confirmação.

**O arquivo funciona entre wikis diferentes?**
O formato sim; as URLs de imagem não (pertencem ao Cloudinary de cada wiki —
por isso a mídia fica de fora). Categorias e universos também são validados
contra a wiki que importa.

**O código da menção (`code`) importa junto? Se já existir, o que acontece?**
Sim. O código é normalizado para slug e vai para o campo do editor; se já
pertencer a outro artigo, aparece aviso na importação e, ao clicar **Salvar**, o
editor pergunta se pode usar o código livre sugerido (`base-2`, `base-3`…). No
modo editar, o código do próprio artigo nunca conta como conflito.

**Consigo criar rascunho, linha do tempo, relações e família pelo arquivo?**
Sim. Use `"status": "draft"` para rascunho, `timeline` para eventos,
`relations` para aliados/inimigos/afiliações/família e `family` para pais,
cônjuges e filhos (sempre por códigos de outros artigos). Tudo isso aparece no
editor ao importar e só vai ao Firestore quando você clicar **Salvar**. A linha
do tempo global (`/timeline`) reúne apenas eventos de artigos publicados.

**Arquivos antigos, sem esses campos, ainda funcionam?**
Sim — a versão do formato continua `1`. Campos ausentes entram com os padrões
da seção 6 (`status: "published"`, listas vazias etc.).

**Posso usar os modelos de infobox da wiki no arquivo?**
Sim: basta escrever as linhas com `type: "section"` / `"normal"` / `"sub"` e
`label`/`value`. Os modelos de `src/lib/infoboxTemplates.js` são só uma
sugestão de estrutura para você copiar (lembrando o limite de 15 linhas no
arquivo e o detalhe do modelo Personagem citado na seção 4.5 da Parte 1).

**E os mapas e o Atlas?**
Não fazem parte do arquivo de artigo. Mapas são criados em **Gerir mapas**
(`/manage-maps`, com imagem e marcadores); pinos, textos e camadas do Atlas
em **Gerir atlas** (`/manage-atlas`).

**Onde está a implementação e como testar?**
`shared/articlefile.js` (parser/exportador/sanitização/limites) e
`scripts/test-articlefile.mjs`. Rode:

```bash
node scripts/test-articlefile.mjs
```

Documento anterior relacionado:
[`docs/importar-exportar-artigo.md`](importar-exportar-artigo.md) (algumas
mensagens de aviso/erro menos comuns só estão detalhadas neste guia).

---

*Formato: `vaha-wiki-article` v1 · Implementação: `shared/articlefile.js` ·
Interface: `src/pages/ArticleEditor.jsx` · Testes:
`scripts/test-articlefile.mjs`*
