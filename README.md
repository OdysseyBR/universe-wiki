# Vaha Wiki

Enciclopédia colaborativa do universo Vaha. SPA em React construída com Vite,
estilo Wikipédia, com artigos por categoria e múltiplos universos.

- **Domínio:** https://vahawiki.xyz
- **Deploy:** Vercel (SPA + funções em `/api` para SEO e assistente de IA)

## Stack

- **Frontend:** React 18 + Vite + Tailwind CSS + React Router v6
- **Editor de artigos:** TipTap (rich text com imagens, infoboxes e listas)
- **Banco de dados:** Firebase Firestore (acesso direto do client)
- **Autenticação:** Firebase Auth — login exclusivo via **Google**
- **Imagens:** Cloudinary (upload unsigned)
- **IA:** Groq (`openai/gpt-oss-120b`) com reserva automática no Cerebras — só no servidor
- **App mobile:** Expo SDK 58 / React Native 0.88 / Expo Router em `mobile/` — app nativo com interface
  própria de celular (não é WebView), lendo o mesmo Firestore via REST e compartilhando os módulos puros de
  `shared/`; detalhes em `docs/app-mobile.md` e `mobile/README.md`

## Rodando localmente

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Configure o ambiente. Copie `.env.example` para `.env.local` e preencha com
   as chaves do seu projeto Firebase, do Cloudinary e o e-mail de admin:

   ```bash
   cp .env.example .env.local
   ```

3. Suba o dev server:

   ```bash
   npm run dev
   ```

   O site abre em http://localhost:5173.

4. (Opcional) Para um preview do build de produção:

   ```bash
   npm run build
   npm run preview
   ```

## Build e deploy

O build é gerado com `npm run build` (saída em `dist/`). A **Vercel** detecta o
projeto Vite e faz o deploy automaticamente a cada push. O `vercel.json` reescreve
`/api/*` para as funções (`api/ask.js`, `api/page.js`, `api/sitemap.js`,
`api/llms.js`) e as demais rotas para o `index.html` (SPA).

### Variáveis de ambiente da IA (Vercel)

Além das chaves `VITE_*` do Firebase/Cloudinary, configure no painel da Vercel
(Environment Variables) e faça **Redeploy**:

- `GROQ_API_KEY` — obrigatória para o assistente “Perguntar à Vaha” (plano gratuito
  em https://console.groq.com/keys). **Nunca** use prefixo `VITE_`.
- `CEREBRAS_API_KEY` — opcional, reserva automática se o Groq estourar o limite.
- `GROQ_MODEL` / `CEREBRAS_MODEL` — opcionais (padrão `openai/gpt-oss-120b` / `gpt-oss-120b`).

Sem `GROQ_API_KEY`, o site funciona normalmente e apenas o assistente avisa que
ainda não está configurado. Passo a passo completo em `docs/assistente-ia.md`.

## Permissões

- **Leitura** de artigos, categorias, universos e mapas: liberada para todos.
- **Escrita** (criar/editar/deletar artigos e categorias): restrita ao e-mail
  definido em `VITE_ADMIN_EMAIL`, controlada pelas regras do Firestore
  (`firestore.rules`).
- **Relatos de erros/sugestões** (`reports`): qualquer leitor pode **criar** um relato
  validado (campos/tamanhos/tipo/`status: 'open'`/`createdAt` do servidor); ler,
  moderar e excluir é só do admin. Veja `docs/relatos-de-erros.md`.

> **Atenção:** o `firestore.rules` atual ainda referencia um e-mail fixo.
> Ao publicar, garanta que a regra de escrita usa o mesmo e-mail do
> `VITE_ADMIN_EMAIL`, ou o admin não conseguirá salvar alterações. As regras são
> publicadas **manualmente** no Firebase Console (Firestore → Rules).

## Testes

```bash
node scripts/test-search.mjs          # busca (shared/search.js)
node scripts/test-reports.mjs         # relatos de erros (shared/reports.js + regras)
node scripts/test-ask.mjs             # assistente de IA (partes puras)
node scripts/test-ask.mjs --live      # + chamada real ao handler (usa .env.local)
node scripts/test-assist.mjs          # IA de edição do admin (partes puras + auth)
node scripts/test-assist.mjs --live   # + tarefa real no provedor (usa .env.local)
node scripts/test-articlefile.mjs     # importar/exportar artigo
node scripts/test-mobile.mjs          # app mobile: shared/contentblocks, time, glossary + integridade de mobile/
```

## App mobile (Expo)

O app nativo fica em `mobile/` (projeto separado, com o próprio `package.json`) e compartilha apenas os
módulos puros de `shared/`:

```bash
cd mobile
npm install
npm start            # Expo Go / emulador; padrões já apontam para https://www.vahawiki.xyz
eas build -p android --profile preview      # APK de teste (EAS)
eas build -p android --profile production   # AAB para a Play Store
```

Documentação completa: `docs/app-mobile.md` (arquitetura, telas, segurança, testes) e `mobile/README.md`
(configuração, build, publicação e checklist da loja). O app lê o Firestore via REST público, envia relatos
com `createdAt` do servidor e chama `/api/ask` para o assistente — nenhuma chave secreta vai para o celular.

## Funcionalidades recentes

- **Busca melhorada** (`/search`) — acentos, prefixo, `#tag`, `"frase exata"`, tolerância a
  erros de digitação, sugestão “você quis dizer”, filtros de categoria/universo, trechos
  destacados. Detalhes em `docs/busca.md`.
- **Relatar erro / sugerir edição** — botão em cada artigo + fila de moderação do admin em
  `/special/reports`. Detalhes em `docs/relatos-de-erros.md`.
- **Perguntar à Vaha** (`/ask`) — assistente de IA em streaming, respostas baseadas só em
  artigos publicados, fontes citadas e clicáveis. Detalhes em `docs/assistente-ia.md`.
- **IA de edição (admin)** — painel no editor com resumo/tags, relações/estrutura, revisão
  de texto com diff, contradições, rascunho a partir de tópicos e menções determinísticas;
  tudo com preview + Aceitar/Descartar, validado por token do Firebase + e-mail admin, e a
  IA nunca salva sozinha. Detalhes em `docs/ia-edicao-admin.md`.
- **Importar/exportar artigo** — `docs/importar-exportar-artigo.md`.
- **App nativo para celular (Expo / React Native)** — `mobile/`: abas Início/Buscar/Perguntar/Mais, artigo com
  infobox/índice/relações/família/linha do tempo/backlinks, mapas com marcadores, linha do tempo global,
  glossário, todas as páginas, mudanças recentes, artigo aleatório, relato de erro/sugestão (honeypot +
  cooldown + `createdAt` do servidor via REST), assistente em streaming e cache offline. Interface 100%
  nativa (sem WebView), renderizando o HTML da wiki por `shared/contentblocks.js`. Detalhes em
  `docs/app-mobile.md` e passos de build/publicação em `mobile/README.md`.

## Estrutura

```
src/
  components/   Layout, modais e editores reutilizáveis
  contexts/     AuthContext (estado de login Google)
  lib/          firebase, db (Firestore), reports, diff, categoryIcons, cloudinary, wikilink
  pages/        Home, Category, Article, ArticleEditor, Search, Ask, Reports, Login, ...
shared/         módulos PUROS compartilhados (site, API e mobile):
                search, reports, ask, aimarkdown, assist, articlefile, wikilink,
                contentblocks, articleutils, time, glossary, articles, categories, ...
server/         helpers de servidor usados pelas funções /api (ai, askCore, assistCore)
api/            funções Vercel: ask.js (IA do leitor), assist.js (IA de edição admin),
                page.js, sitemap.js, llms.js
mobile/         app nativo Expo/React Native (interface própria de celular; Metro observa ../shared)
scripts/        testes em Node (test-search, test-reports, test-ask, test-assist, test-mobile, ...)
docs/           documentação das funcionalidades
public/         logo.svg (branca) e logo-black.svg (preta)
marca/          arquivos de marca originais (SVG)
```
