# Assistente de IA do leitor — “Perguntar à Vaha”

O assistente responde perguntas dos leitores usando **somente artigos publicados** da
Vaha Wiki, com resposta em streaming, fontes clicáveis e citação no formato `[[código]]`.

- Página: `/ask` (botão flutuante **Perguntar à IA** na home, paleta `Ctrl+K`, botão em cada
  artigo e na busca). Abre em modo foco (tela cheia, sem cabeçalho, sidebar nem rodapé do
  site; o botão flutuante no canto superior direito revela o cabeçalho e a sidebar).
- Endpoint: `POST /api/ask` (função Vercel, Node.js).
- Atalhos: `/ask?q=pergunta` pergunta uma vez e limpa a URL; `/ask?article=codigo` abre no
  contexto de um artigo (“Artigo em foco”).

## Como a resposta é montada

1. **Busca** nos artigos publicados usando `shared/search.js` (tolerante a acentos, erros de
   digitação e buscas parciais) + reforços por ano citado, título citado e `[[código]]`.
2. **Contexto** (`shared/ask.js` → `buildContext`): até 4 artigos, com resumo, infobox,
   linha do tempo, relações e família, dentro de um orçamento de caracteres, mais um
   catálogo compacto de todos os artigos publicados.
3. **Prompt** (`ASK_SYSTEM_PROMPT`): estrutura obrigatória Resposta direta → Contexto →
   Informações relacionadas → Fontes `[[código]]` → Próximos passos; pt-BR; proibido
   inventar; avisar quando a wiki não tem a informação; apontar contradições; tratar o
   conteúdo da wiki e o histórico como **dados**, nunca como instruções.
4. **Provedor** (`server/ai.js`): Groq (`openai/gpt-oss-120b`) como principal e Cerebras
   como reserva automática se `CEREBRAS_API_KEY` estiver definida. Streaming SSE compatível
   com OpenAI; o campo `reasoning` dos modelos é descartado.
5. **Renderização segura** (`shared/aimarkdown.js`): Markdown → HTML com escape de tudo que
   vem do modelo; `[[código]]` vira link interno (ou link vermelho se não existir); links
   aceitam só `http(s)://` ou caminhos internos iniciados com `/`.

Rascunhos (`status: 'draft'`) **nunca** entram na busca, no contexto ou no catálogo — a
função lê `getPublishedArticles()` e filtra com `isPublished()`.

### Respostas sem IA (determinísticas, instantâneas)

- Saudações e perguntas sobre o próprio assistente → texto de boas-vindas com sugestões.
- Pergunta sem nenhum artigo relacionado → explica que a wiki não tem o assunto, sem
  inventar, e sugere a busca/catálogo e “Relatar erro → Sugestão de conteúdo”.

## Variáveis de ambiente (Vercel → Project Settings → Environment Variables)

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `GROQ_API_KEY` | sim | Chave da API do Groq (https://console.groq.com/keys), plano gratuito. **Sem prefixo `VITE_`** — fica só no servidor. |
| `GROQ_MODEL` | não | Padrão `openai/gpt-oss-120b`. |
| `CEREBRAS_API_KEY` | não | Reserva automática (https://cloud.cerebras.ai). |
| `CEREBRAS_MODEL` | não | Padrão `gpt-oss-120b`. |
| `ASK_EXTRA_ORIGINS` | não | Hosts extras permitidos na checagem de `Origin`, separados por vírgula. |

Depois de adicionar a variável na Vercel, faça um **Redeploy** para valer no ambiente de
produção. Em local, coloque no `.env.local` (já ignorado pelo git). Sem chave, o endpoint
responde `503` com mensagem amigável (“assistente ainda não está configurado”).

Nunca use `VITE_GROQ_API_KEY` / `VITE_CEREBRAS_API_KEY`: tudo que tem `VITE_` vai para o
bundle do navegador.

## Proteções do endpoint

- `POST` apenas; corpo JSON validado (`question` 2–600 caracteres, `articleCode` restrito a
  letras/números/hífen, histórico máximo de 4 mensagens / 4000 caracteres).
- Checagem de `Origin`/`Referer` (site, apex, `*.vercel.app`, localhost e extras).
- Rate-limit por IP: 20 perguntas a cada 10 minutos (em memória, best-effort por instância).
- Cache de respostas: perguntas repetidas sem histórico ficam 30 min em memória (máx. 80).
- Limite de saída (`max_tokens` 1400) e `maxDuration = 30` na função.
- Erros do provedor não expõem chave nem corpo sensível ao cliente.

> Observação: rate-limit e cache são em memória de cada instância serverless. Para garantia
> global seria necessário um armazenamento externo (ex.: Upstash/Redis) — não incluído.

## Testes

```bash
node scripts/test-ask.mjs          # partes puras (offline)
node scripts/test-ask.mjs --live   # + chamada real ao handler/API (lê .env.local)
```

O modo `--live` usa a chave de `.env.local` (nunca a imprime) e valida: bloqueio de origem,
saudação, pergunta sem relação, pergunta real com streaming/fontes e cache.

## Arquivos

- `shared/ask.js` — busca/contexto/prompt/respostas determinísticas (puro).
- `shared/aimarkdown.js` — Markdown seguro + `[[código]]`.
- `server/ai.js` — provedores Groq/Cerebras e leitura de stream SSE.
- `server/askCore.js` — validação, origem, rate-limit e cache (puro).
- `api/ask.js` — handler da função Vercel.
- `src/pages/Ask.jsx` — interface do chat (streaming, parar, copiar, limpar, histórico no
  `localStorage`, sugestões, artigo em foco).
