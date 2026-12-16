# Vaha Wiki — app nativo (Expo / React Native)

Aplicativo **nativo** da Vaha Wiki para celular, feito com **Expo SDK 58 + React Native 0.88 + Expo Router**.
A interface é própria de celular (abas inferiores, telas empilhadas, componentes nativos) — **não é um WebView**
nem uma "casca" do site. O app lê o mesmo Firestore e usa os mesmos módulos puros de `../shared/` que o site e as
funções `/api`.

> Status: código completo e testado estaticamente (`node scripts/test-mobile.mjs` na raiz). O build Android
> (APK/AAB) e a publicação na Play Store precisam ser feitos com a sua conta Expo/EAS ou Android Studio —
> veja [Build e publicação](#build-e-publicação). O `npm install` em `mobile/` precisa ser rodado uma vez.

## Funcionalidades

- **Início** — boas-vindas, contagem de artigos/categorias/universos, atalho de busca, card do assistente,
  universos, atualizados recentemente, exploração rápida e categorias com contagem.
- **Buscar** — a mesma busca do site (`shared/search.js`): ignora acentos/maiúsculas, prefixo, `#tag`,
  `"frase exata"`, tolerância a erros de digitação, "Você quis dizer", filtros de categoria e universo,
  trechos com destaque, buscas recentes e tags populares.
- **Perguntar à Vaha** — assistente de IA do leitor em streaming (`POST {WIKI_URL}/api/ask`), com contexto do
  artigo aberto, histórico salvo no aparelho, sugestões de perguntas, respostas renderizadas nativamente
  (Markdown → `shared/aimarkdown.js` → `shared/contentblocks.js`), fontes clicáveis (`X-Sources`) e botão copiar.
- **Artigo** — título, categoria, universo, tags, resumo, infobox (imagens, áudio, seções), índice clicável,
  conteúdo completo renderizado com componentes nativos, tabelas detalhadas, relações, família, linha do tempo
  do artigo, "Mencionado em" (backlinks), "Veja também" (relacionados), copiar link, compartilhar,
  "Perguntar à Vaha" e "Relatar erro".
- **Relatar erro / sugerir edição** — mesmo formulário/validação do site (`shared/reports.js`), com isca
  anti-spam (honeypot), intervalo de 60s entre envios e envio via REST com `createdAt` do servidor.
- **Mais** — linha do tempo global (busca, filtro por universo e era), mapas com marcadores tocáveis,
  glossário (termos da wiki + índice alfabético), todas as páginas (busca + filtro por universo), mudanças
  recentes, artigo aleatório, sobre, abrir o site e compartilhar.
- **Offline** — artigos, categorias, universos e mapas ficam em cache no aparelho (AsyncStorage) com validade
  e fallback "stale" quando a rede falha; puxar para baixo atualiza.

## Requisitos

- Node.js 20+ e npm.
- Para testar no celular: **Expo Go** (Android/iOS) na mesma rede Wi-Fi do computador, ou um emulador
  Android/iOS.
- Para gerar o APK/AAB: conta gratuita no [Expo/EAS](https://expo.dev) (recomendado) **ou** Android Studio
  com JDK 17 para build local (`npx expo prebuild` + Gradle).

## Rodando localmente

```bash
cd mobile
npm install
cp .env.example .env.local   # opcional: os padrões já apontam para o site e o Firebase públicos
npm start                    # ou: npm run android / npm run ios
```

Leia o QR Code com o Expo Go (Android) ou a Câmera (iOS). O app já funciona com os valores padrão:

- `EXPO_PUBLIC_WIKI_URL` padrão: `https://www.vahawiki.xyz` (vem de `shared/site.js`)
- Firebase público padrão: projeto `universe-wiki` (a API key do Firebase é pública; a proteção são as regras
  do Firestore)

### O que precisa estar no ar (site)

1. **`/api/ask` funcionando em produção** — a função lê `GROQ_API_KEY` das variáveis de ambiente da Vercel
   (nunca no app). Sem a chave, o assistente mostra um aviso e o resto do app funciona normalmente.
2. **`firestore.rules` publicadas** no Firebase Console (Firestore → Rules) — leitura pública de
   artigos/categorias/universos/mapas e o bloco `match /reports/{reportId}` para o envio de relatos.

## Variáveis de ambiente

Todas são **públicas** (`EXPO_PUBLIC_*` entram no bundle do app). Copie `.env.example` para `.env.local` se
precisar sobrescrever algo.

| Variável | Para que serve | Padrão |
| --- | --- | --- |
| `EXPO_PUBLIC_WIKI_URL` | URL do site/API (assistente e links) | `https://www.vahawiki.xyz` |
| `EXPO_PUBLIC_FIREBASE_API_KEY` | chave pública do projeto Firebase | a do projeto `universe-wiki` |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | domínio público do Firebase | `universe-wiki.firebaseapp.com` |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | id do projeto | `universe-wiki` |
| `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` | bucket público | `universe-wiki.firebasestorage.app` |
| `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` / `APP_ID` | opcionais (não usados pela leitura REST) | vazio |

> **Nunca** coloque `GROQ_API_KEY`, `CEREBRAS_API_KEY` ou qualquer segredo com `EXPO_PUBLIC_` aqui: tudo com esse
> prefixo vai para o bundle do celular. O app chama somente `/api/ask` no servidor.

## Estrutura

```
mobile/
  app/                         rotas do Expo Router (arquivos = telas)
    _layout.jsx                provider dos dados + Stack com cabeçalho azul-marinho
    (tabs)/_layout.jsx         abas: Início · Buscar · Perguntar · Mais
    (tabs)/index.jsx           Início
    (tabs)/search.jsx          Buscar
    (tabs)/ask.jsx             Perguntar à Vaha
    (tabs)/more.jsx            Explorar / Mais
    article/[id].jsx           Artigo (renderização nativa)
    category/[cat].jsx         Categoria
    timeline.jsx               Linha do tempo global
    maps/index.jsx             Lista de mapas
    maps/[id].jsx              Mapa com marcadores
    glossary.jsx               Glossário
    all.jsx                    Todas as páginas
    recent.jsx                 Mudanças recentes
    random.jsx                 Artigo aleatório
    about.jsx                  Sobre a wiki
    report.jsx                 Relatar erro (modal)
    +not-found.jsx             404
  src/
    context/WikiDataContext.jsx  artigos publicados, categorias, universos, mapas + refresh
    components/                HtmlContent, ArticleParts, ArticleCard, ReportForm, ui
    lib/
      config.js                URL do site, Firebase público, TTLs e chaves de storage
      firestoreRest.js         Firestore REST: leitura pública + criação de relato (REQUEST_TIME)
      cache.js                 cache AsyncStorage com TTL e fallback stale
      wiki.js                  consultas (sempre filtrando rascunhos com isPublished)
      askClient.js             POST /api/ask com streaming (expo/fetch) e fontes
      theme.js                 paleta da wiki (a mesma do site)
  assets/                      ícones/splash PNG 1024×1024 (gerados por scripts/make-icons.mjs)
  scripts/make-icons.mjs       gerador de ícones sem dependências (npm run icons)
  app.json · eas.json · metro.config.js · babel.config.js
```

O `metro.config.js` adiciona `../shared` ao `watchFolders`, então o app importa os mesmos módulos puros do site
e da API (`search`, `articles`, `categories`, `universes`, `wikilink`, `aimarkdown`, `ask`, `reports`,
`articleutils`, `contentblocks`, `time`, `glossary`, `site`). Nenhum arquivo do app importa `src/` do site, o
SDK `firebase` ou `server/`.

## Segurança e privacidade

- **Rascunhos nunca aparecem**: `firestoreRest` decodifica os documentos, `wiki.js` filtra com `isPublished`
  em todas as listas (`fetchPublishedArticles`, `fetchArticle`, artigos de mapas/linha do tempo/busca vêm
  dessas listas). O app não tem login admin.
- **Relatos**: o app valida com `validateReportInput` (`shared/reports.js`), força `status: 'open'` e grava com
  `documents:commit` + `currentDocument: { exists: false }` + `updateTransforms: [{ fieldPath: 'createdAt',
  setToServerValue: 'REQUEST_TIME' }]` — o mesmo `createdAt == request.time` exigido pelas regras do Firestore.
  Ler, moderar e excluir relatos é só do admin no site.
- **Sem HTML executável**: o conteúdo dos artigos e das respostas da IA passa por `shared/contentblocks.js`,
  que constrói uma árvore de blocos/trechos; nada de `dangerouslySetInnerHTML`, DOM ou WebView. Links
  `javascript:`/`data:` viram texto; `script`/`style` são ignorados; imagens só http(s) ou caminho interno.
- **IA**: o app nunca vê a chave do provedor. Envia pergunta + histórico curto (últimas 4 mensagens) +
  `articleCode` opcional para `/api/ask`; recebe texto em streaming e as fontes no header `X-Sources`.
- **Armazenamento local**: cache da wiki (`vaha_cache_v1:`), histórico do assistente (`vaha_mobile_ask_v1`),
  buscas recentes e cooldown do relato (`vaha_mobile_report_cooldown`). "Limpar conversa" e "Limpar" buscas
  apagam os dados correspondentes.

## Build e publicação

Os builds são feitos na nuvem do EAS (não precisa de Android Studio). Na primeira vez:

```bash
npm install -g eas-cli
eas login
cd mobile
eas init          # cria o projeto no Expo e adiciona extra.eas.projectId em app.json
```

Depois:

```bash
# APK de teste (instala direto no celular; distribuição interna)
eas build -p android --profile preview

# AAB para a Google Play Store
eas build -p android --profile production
eas submit -p android --profile production
```

Para iOS (precisa de conta Apple Developer):

```bash
eas build -p ios --profile production
eas submit -p ios --profile production
```

Checklist antes de publicar:

- [ ] `app.json` → `android.package` / `ios.bundleIdentifier` (`xyz.vahawiki.app`): o identificador precisa ser
      único e seu (ajuste antes do primeiro envio, pois não pode ser alterado depois na Play Store).
- [ ] `npx expo-doctor` e `npx expo install --check` sem erros (rode depois do `npm install`).
- [ ] Testar em um aparelho real: abas, busca, artigo com infobox/menções, assistente respondendo com fontes,
      relato enviando (com as regras do Firestore publicadas), modo avião (cache offline).
- [ ] `EXPO_PUBLIC_*` definidas no perfil de build do EAS (ou use os padrões já embutidos).
- [ ] Play Store: conta de desenvolvedor, ficha do app (ícone 512×512, banner 1024×500, descrição, capturas),
      política de privacidade (o app não coleta dados pessoais; relatos têm contato opcional), "Data safety",
      classificação de conteúdo e teste interno antes da produção.
- [ ] `GROQ_API_KEY` configurada na Vercel e `/api/ask` respondendo em produção.

### Firebase / login Google no app

O app **não precisa** de `google-services.json` nem de OAuth para funcionar: ele lê o Firestore pela API REST
pública e cria relatos pela mesma API (regras do Firestore). O login Google e o painel admin continuam no site.
Só seria necessário configurar SHA-1, `google-services.json` e client IDs se um dia for adicionado login
Google/admin dentro do app.

## Testes

Na raiz do repositório:

```bash
node scripts/test-mobile.mjs
```

O teste cobre os módulos puros usados pelo app (`contentblocks`, `time`, `glossary`, `reports`, `articleutils`,
`aimarkdown`, `search`) e faz verificações estáticas de `mobile/` (rotas, imports, dependências declaradas,
pureza dos módulos `shared/`, proibições de WebView/`dangerouslySetInnerHTML`, variáveis públicas permitidas,
JSONs, ícones PNG e regras de segurança do relato). O app em si (telas/gestos/rede) precisa ser testado no
Expo Go, emulador ou aparelho.

## Limitações conhecidas

- Não inclui edição, moderação nem login admin (essas funções ficam no site).
- Áudio da infobox mostra um aviso para ouvir no site (o player nativo não foi incluído).
- Mapas usam a imagem original e marcadores em percentuais; zoom/pan nativo não foi incluído.
- O primeiro carregamento e o assistente precisam de internet; depois o app lê o cache offline.
- `node_modules` não é versionado: rode `npm install` em `mobile/` (o `package-lock.json` é versionado) antes
  de `npm start`. No PowerShell, se aparecer \"npm não é reconhecido\", instale o Node.js LTS (nodejs.org) e
  reabra o terminal; se aparecer erro de \"execução de scripts desabilitada\", rode uma vez
  `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
