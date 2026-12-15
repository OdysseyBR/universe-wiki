# IA de edição para admin

O editor de artigos (`/editor` e `/editor/:id`) ganhou um painel **Assistente de edição
(IA)** visível apenas para o administrador. A IA **nunca salva nada**: ela devolve sugestões
validadas, o painel mostra um preview e o admin clica em **Aceitar** ou **Descartar**.
A gravação continua acontecendo só no botão **Salvar** do editor (com revisão no histórico).

## Tarefas

| Tarefa | O que faz | O que o Aceitar altera no editor |
| --- | --- | --- |
| **Resumo e tags** (`meta`) | Propõe um resumo de uma frase e um conjunto de 5–12 tags. | Campo Resumo e campo Tags. |
| **Relações e estrutura** (`structure`) | Sugere **acréscimos** de relações (aliado/inimigo/afiliação/família), família, linha do tempo, categoria e universo — só códigos e ids existentes na wiki. | Mescla os acréscimos ao que já existe (nunca remove relações/família/eventos atuais); troca categoria/universo se sugerido e válido. |
| **Revisar texto** (`review`) | Corrige ortografia, gramática, clareza e formatação sem mudar fatos; lista os problemas e devolve o HTML revisado. | Conteúdo do editor, com **diff palavra a palavra** (vermelho sai, verde entra) antes de aplicar. |
| **Contradições** (`contradictions`) | Compara o artigo atual com os relacionados (relações, família, timeline, menções, busca e mesma categoria) e aponta contradições factuais. | Nada — é informativo; tem botão **Copiar análise**. |
| **Rascunho de artigo** (`draft`) | Gera um rascunho completo (título, resumo, tags, HTML, categoria, universo) a partir de tópicos escritos pelo admin. | Título, resumo, tags, conteúdo e categoria/universo; em artigo novo marca como **Rascunho**. |

Além das tarefas de IA, o painel mostra **Menções sugeridas (sem IA)**, calculadas de forma
100% determinística (`shared/assist.js` → `suggestMentions`): corrige links quebrados que
parecem erro de digitação, aponta títulos de outros artigos citados em texto puro e sugere
artigos relacionados por tag compartilhada que ainda não são citados. O botão **Inserir**
coloca `[[código]]` no cursor do editor. Rascunhos nunca são sugeridos como menção.

## Segurança

- `POST /api/assist` exige `Authorization: Bearer <ID token do Firebase Auth>`.
- O servidor valida o token no **Identity Toolkit** (`accounts:lookup` com a chave pública do
  app) e só aceita o e-mail de admin verificado: `ADMIN_EMAIL` → `VITE_ADMIN_EMAIL` →
  padrão `dev.lucas.rafael@gmail.com`.
- Sem token → `401`; conta que não é o admin → `403`; token inválido/expirado → `401`
  (o cliente renova o token uma vez automaticamente).
- O endpoint é somente leitura no Firestore: busca artigos publicados, categorias e
  universos no servidor; **não existe nenhuma escrita** em `/api/assist`.
- O estado do artigo em edição vem do corpo da requisição, é normalizado/sanitizado no
  servidor (`shared/assist.js`) e limitado em tamanho.
- A resposta do modelo é sempre validada contra a wiki real: códigos de artigos precisam
  existir (resolve por código ou título único), categoria/universo precisam existir,
  HTML passa por `sanitizeHtml` + `stripMedia`, menções inexistentes em rascunhos são
  desfeitas, tamanhos e quantidades têm limites.
- Se o JSON vier inválido, o servidor faz **uma** nova tentativa pedindo correção; se ainda
  falhar, devolve `422` com mensagem amigável.
- Checagem de origem, limite de 30 chamadas por admin a cada 10 minutos e timeout de 55s.
- Chave do provedor só em variável de ambiente do servidor (`GROQ_API_KEY`, opcional
  `CEREBRAS_API_KEY`) — mesmas variáveis do assistente do leitor.

## Fluxo no editor

1. Abra o painel no topo do editor (recolhível), escolha a tarefa e clique no botão de ação
   (para rascunho, escreva os tópicos antes).
2. Aguarde o preview — nada foi alterado ainda.
3. Confira o preview e clique em **Aceitar** (aplica ao estado do editor) ou **Descartar**.
4. Revise no editor e clique em **Salvar** para gravar de verdade (revisão entra no histórico).

## Variáveis de ambiente (opcionais)

- `ADMIN_EMAIL` — e-mail admin no servidor (se ausente, usa `VITE_ADMIN_EMAIL`; se ausente,
  `dev.lucas.rafael@gmail.com`).
- `FIREBASE_API_KEY` — chave pública do Firebase para `accounts:lookup` (se ausente, usa
  `VITE_FIREBASE_API_KEY`; há fallback para a chave pública do projeto).
- `GROQ_API_KEY` / `CEREBRAS_API_KEY` — as mesmas do assistente do leitor.

## Testes

```bash
node scripts/test-assist.mjs          # partes puras, validação, auth (fetch falso) e integridade
node scripts/test-assist.mjs --live   # + uma tarefa "meta" real no provedor (lê .env.local)
```

Os testes cobrem extração de JSON (cercas, texto ao redor, vírgulas), validação das 5
tarefas (códigos inexistentes, self, duplicados, XSS, menções quebradas, limites),
sugestões determinísticas de menção, prompts, validação de entrada, verificação do token
com `fetch` simulado e checagens estáticas de que `/api/assist` não grava no Firestore e
que o painel só aplica ao editor após Aceitar.

## Arquivos

- `shared/assist.js` — helpers puros: `extractJson`, `validateAssistantResult`,
  `suggestMentions`, `buildAssistMessages`, `normalizeCurrentArticle`, `resultToPlainText`.
- `server/assistCore.js` — `validateAssistInput`, `getBearerToken`, `verifyIdToken`,
  `isAdminVerified`.
- `api/assist.js` — handler da função Vercel (auth + Groq/Cerebras em JSON mode + validação).
- `src/lib/assist.js` — cliente HTTP com `Authorization` e renovação do token no `401`.
- `src/components/AIAssistPanel.jsx` — painel do editor com preview, Aceitar/Descartar,
  diff e menções determinísticas.
- `src/contexts/AuthContext.jsx` — passa a expor `getToken(forceRefresh)`.
- `src/pages/ArticleEditor.jsx` — integra o painel e os handlers de aplicar ao estado.
