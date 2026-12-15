# Importar e Exportar artigos por arquivo

> Guia de como criar um artigo em formato de arquivo (`.json`), importá-lo para a
> Vaha Wiki e exportar artigos existentes. Vale para o admin da wiki.

---

## Resumo em 30 segundos

1. **Exportar**: abra um artigo no editor → clique em **Exportar** → baixa um
   arquivo `.json` com tudo (textos, infobox, tabelas, estado, linha do tempo,
   relações e família) — **menos imagens e áudio**.
2. **Criar**: edite esse arquivo (ou escreva um do zero) num editor de texto.
3. **Importar**: no editor da wiki, clique em **Importar** → escolha o arquivo →
   confira o resultado → envie as imagens/áudio que faltarem → **Salvar**.

O arquivo é só **texto estruturado**. Imagem e áudio **nunca** entram nele — eles
são enviados normalmente pelos campos do editor depois da importação.

---

## 1. O que tem (e o que não tem) no arquivo

| Entra no arquivo ✅ | Não entra no arquivo ❌ |
|---|---|
| Título, resumo, categoria, universo, tags | Imagens da infobox (`infoboxImages`) |
| **Código único da menção** (`code`) | Áudio da infobox (`infoboxAudio`) |
| Conteúdo completo (negrito, títulos, listas, `[[códigos]]`) | `<img>` coladas no conteúdo |
| Linhas da infobox (rótulo + valor + tipo) | Células de coluna de imagem (ficam vazias) |
| Tabelas: título, **colunas** (nome + tipo) e **linhas** (células) | |
| Estado da página (`status`: publicado ou rascunho) | |
| Linha do tempo (`timeline`: ano, era, título, descrição, código) | |
| Relações (`relations`: tipo + código do outro artigo) | |
| Família (`family`: códigos de pais, cônjuges e filhos) | |

> **Por que?** As imagens ficam no Cloudinary, que é de cada wiki — uma URL de
> uma wiki não funciona em outra. A *estrutura* viaja (as colunas são
> preservadas), a foto é reenviada por você.

---

## 2. Como obter um arquivo

### Opção A — Exportar um artigo existente (recomendado como modelo)

1. Abra o artigo para editar (`/edit/:id`).
2. Clique em **Exportar** (barra superior, ao lado de **Salvar**).
3. Baixa `<slug-do-título>.json`, por ex. `reino-de-teste.json`.

> **Dica:** exporte um artigo parecido com o que você quer criar e use-o como
> molde — a estrutura já vem certa.

### Opção B — Escrever do zero

Crie um arquivo de texto com extensão `.json` (ex.: `novo-reino.json`) seguindo a
estrutura da seção 3. Pode ser feito à mão, no Bloco de Notas, ou pedido a uma
IA (chat) — basta seguir o formato.

---

## 3. Estrutura do arquivo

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

    "content": "<p>Texto com <strong>negrito</strong>, <em>itálico</em> e uma menção wiki: [[montanha-gath]].</p><h2> História</h2><p>Parágrafo...</p>",

    "infobox": [
      { "type": "section", "label": "Geral",    "value": "" },
      { "type": "normal",  "label": "Capital",  "value": "Testópolis" },
      { "type": "sub",     "label": "População", "value": "12.000" }
    ],

    "richLists": [
      {
        "title": "Reis",
        "columns": [
          { "name": "Nome",  "type": "text" },
          { "name": "Reinado", "type": "text" },
          { "name": "Foto",  "type": "image" }
        ],
        "rows": [
          { "cells": ["Fulano I",  "100–140", ""] },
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

> Todos os campos novos são **opcionais**: um arquivo exportado antes deles
> existirem (ou escrito à mão sem esses campos) continua importando normalmente
> — o artigo entra como `published`, com linha do tempo, relações e família vazias.

### Campo a campo

| Campo | Obrigatório | Descrição |
|---|---|---|
| `format` | ✅ | Tem que ser exatamente `"vaha-wiki-article"` |
| `version` | ✅ | `1` (versão atual do formato) |
| `exportedAt` | — | Data da exportação, só informativa |
| `article.title` | ✅ | Título do artigo |
| `article.summary` | — | Resumo (uma frase) |
| `article.category` | — | **Slug** de uma categoria existente, ex.: `reinos-e-nacoes`. Se não existir, a wiki avisa e usa a primeira categoria |
| `article.universe` | — | **Id** de um universo existente, ex.: `vaha`. Se não existir, a wiki avisa e você escolhe antes de salvar |
| `article.code` | — | Código único da menção (slug: minúsculas e hífens), ex.: `reino-de-teste`. Se vier vazio, o editor gera um a partir do título. Se já pertencer a outro artigo, a wiki avisa — troque antes de salvar |
| `article.tags` | — | Lista de textos: `["a", "b"]` |
| `article.content` | — | HTML do conteúdo. Aceita: `<p>`, `<strong>`, `<em>`, `<h2>`, `<h3>`, `<ul>/<ol>/<li>`, `<blockquote>`, `<hr>`, e menções no texto no formato `[[código-do-artigo]]` (ou `[[código|texto customizado]]`) — veja o guia de [menções por código](mencoes-por-codigo.md) |
| `article.infobox` | — | Lista de linhas (até **15**) |
| `infobox[].type` | — | `"normal"` (padrão), `"sub"` (• subitem) ou `"section"` (título de seção) |
| `infobox[].label` / `value` | — | Rótulo e valor da linha |
| `article.richLists` | — | Lista de tabelas (até **10**) |
| `richLists[].columns` | ✅ por tabela | Até **10** colunas; `type` é `"text"` ou `"image"` |
| `richLists[].rows` | — | Até **50** linhas; `cells` é uma lista de textos **na ordem das colunas** |
| `article.status` | — | `"published"` (padrão) ou `"draft"`. Rascunho só é visível para o admin — não aparece em listas, busca, linha do tempo, sitemap nem `llms.txt`. Ausente ou inválido = `"published"` |
| `article.timeline` | — | Lista de eventos históricos (até **200**). Eventos sem `title` nem `description` são descartados |
| `timeline[].year` | — | Número do ano (negativo = antes da era comum; `null` ou `""` = sem ano, aparece no final da linha do tempo). Texto não numérico vira `null` |
| `timeline[].era` / `title` / `description` | — | Textos livres; `title` e `description` não podem ser ambos vazios |
| `timeline[].code` | — | Código de um artigo relacionado (slug). Se não existir, o evento aparece sem link |
| `article.relations` | — | Lista de relações com outros artigos (até **60**): `{ "type", "code" }`. Itens sem `code` são descartados |
| `relations[].type` | — | `"ally"` (aliado), `"enemy"` (inimigo), `"affiliation"` (afiliação — padrão) ou `"family"` (família). Tipo inválido vira `"affiliation"` |
| `relations[].code` | ✅ por item | Código do outro artigo (slug). Pode apontar para artigo que ainda não existe — o vínculo é exibido sem link |
| `article.family` | — | `{ "parents": [...], "spouses": [...], "children": [...] }` com códigos (slugs) de outros artigos |
| `family.parents` / `spouses` / `children` | — | Até **60** códigos por lista; duplicados e maiúsculas são normalizados para slug |

### Limites (aplicados na importação)

| Item | Limite |
|---|---|
| Linhas de infobox | 15 |
| Tabelas | 10 |
| Colunas por tabela | 10 |
| Linhas por tabela | 50 |
| Tags | 30 |
| Tamanho do conteúdo | 400.000 caracteres |
| Eventos na linha do tempo | 200 |
| Relações | 60 |
| Membros por lista de família | 60 |

Passou do limite? A wiki **corta no máximo permitido** e avisa — nada é
silenciosamente perdido sem você saber.

---

## 4. Como importar

1. Faça login com Google (só o admin).
2. Abra o editor: **Novo artigo** (`/new`) ou **Editar** um existente.
3. Clique em **Importar** (barra superior) e escolha o arquivo `.json`.
4. **Erros?** A wiki recusa e lista o motivo em português (veja a tabela 5).
5. **Avisos?** Aparece uma lista do que foi ajustado (limites, mídia removida,
   categoria trocada) e um pedido de confirmação — clique **OK** para continuar
   ou **Cancelar** para abortar.
6. O formulário é **preenchido**: título, resumo, categoria, universo, tags,
   infobox, tabelas, conteúdo, estado (publicado/rascunho), linha do tempo,
   relações e família.
7. **Revise**, envie as imagens/áudio que faltarem pelos campos normais e clique
   **Salvar**.

### No modo "Editar"

- A importação **substitui** o conteúdo de texto do artigo (com confirmação
  prévia — nada some sem aviso).
- **Imagens e áudio atuais são preservados**: a importação não toca nesses campos.

### Nunca há salvamento às cegas

A importação **só preenche o editor**. O artigo só vai ao ar quando você clicar
**Salvar** — e é aí que você garantiu que as fotos entraram.

---

## 5. Erros (a importação é recusada)

| Mensagem | Causa | O que fazer |
|---|---|---|
| `O arquivo não é um JSON válido.` | Texto corrompido, extensão errada, vírgula faltando | Abra o arquivo e confira a sintaxe (vírgulas, aspas) |
| `Formato desconhecido...` | Não é um arquivo da wiki | Exporte um artigo da wiki como molde |
| `O arquivo usa a versão X...` | Feito para uma versão mais nova do site | Exporte de novo ou atualize o site |
| `O arquivo não tem o campo "article"...` | Estrutura errada | Confira a seção 3 |
| `O artigo não tem título.` | `title` vazio/ausente | Preencha o título |
| `Conteúdo grande demais...` | `content` com mais de 400.000 caracteres | Divida o artigo em dois |

## 6. Avisos (importa, mas você é avisado)

| Aviso | Significado |
|---|---|
| `O arquivo continha imagens/áudio da infobox — ficaram de fora` | O arquivo tentou levar mídia; ela é descartada por contrato |
| `O conteúdo continha imagens/áudio — removidos` | `<img>`/`<audio>` colados no `content` foram removidos |
| `Infobox com X linhas — apenas as 15 primeiras...` | Limite aplicado |
| `Arquivo com X tabelas... / colunas... / linhas...` | Limite aplicado |
| `A categoria "X" não existe nesta wiki — usada "Y"` | Slug de categoria inválido → primeira categoria válida |
| `O universo "X" não existe nesta wiki — escolha um universo` | Universo inválido → fique em branco até você escolher |
| `O código "X" foi normalizado para "y"` | Código com maiúsculas/espaços → ajustado pro formato de slug |
| `O código "X" já é usado por outro artigo — troque antes de salvar` | Conflito de menção: troque o código no editor (ou deixe o salvar sugerir um livre) |
| `Tabela "X" sem colunas foi ignorada` | Tabela malformada |
| `O campo "timeline" não era uma lista — foi ignorado` | `timeline` veio com tipo errado (texto, objeto…) → linha do tempo vazia |
| `Linha do tempo com X eventos — apenas os 200 primeiros...` | Limite de eventos aplicado |
| `O campo "relations" não era uma lista — foi ignorado` | `relations` veio com tipo errado → relações vazias |
| `Relações com X itens — apenas as 60 primeiras...` | Limite de relações aplicado |
| `O campo "family" não era um objeto — foi ignorado` | `family` veio como lista/texto → família vazia |

---

## 7. Segurança

O conteúdo do arquivo passa por **duas barreiras** antes de aparecer no site:

1. **Sanitização na importação**: remove `<script>`, `<iframe>`, atributos
   `on*=` (como `onclick`) e URLs `javascript:`.
2. **Filtro do editor**: o TipTap só aceita os tipos de nó que ele conhece —
   qualquer tag desconhecida é descartada ao carregar.

Ou seja: um arquivo malicioso não consegue executar código na wiki.

---

## 8. Perguntas frequentes

**Posso montar o arquivo com uma IA (ChatGPT etc.)?**
Sim. Peça: *"crie um arquivo no formato vaha-wiki-article v1 para a Vaha Wiki,
com estes dados: ..."*, cole a estrutura da seção 3 como exemplo e importe o
resultado.

**As imagens são perdidas na exportação?**
No arquivo, sim (por contrato). No artigo publicado, não — exportar não altera
o artigo. Se você exportar → importar de volta, a mídia atual do artigo é
preservada no modo editar; em artigo novo, basta reenviar as fotos.

**Posso importar em cima de um artigo que já está no ar?**
Sim, mas a importação substitui o conteúdo (sempre com confirmação). Exporte
antes, se quiser um backup.

**Onde ficam os erros/avisos?**
Em caixas de diálogo do navegador, em português, listados um por linha.

**O arquivo funciona entre wikis diferentes?**
O formato sim; as URLs de imagem não (são do Cloudinary de cada wiki). Por isso
a mídia fica de fora.

**E o código da menção (`code`) — importa junto?**
Sim. Ao importar, o código vai para o campo do editor. Se ele já pertencer a
outro artigo da wiki, a importação avisa e o botão **Salvar** oferece
automaticamente um código livre (`reino-de-teste-2`, `reino-de-teste-3`…). No
modo editar, o código do próprio artigo nunca conta como conflito.

**Consigo criar rascunho, linha do tempo, relações e família pelo arquivo?**
Sim. Use `"status": "draft"` para rascunho, `timeline` para os eventos
históricos, `relations` para aliados/inimigos/afiliações/família e `family`
para pais, cônjuges e filhos. Tudo isso aparece no editor ao importar e só vai
ao ar (ou fica como rascunho) quando você clicar **Salvar**. A linha do tempo
global (`/timeline`) reúne os eventos de todos os artigos **publicados**.

**Arquivos antigos, sem esses campos novos, ainda funcionam?**
Sim — a versão do formato continua `1`. Campos ausentes entram com os padrões:
`status: "published"`, `timeline: []`, `relations: []` e
`family: { parents: [], spouses: [], children: [] }`.

**E os mapas?**
Mapas não fazem parte do arquivo de artigo — são criados em **Gerir mapas**
(`/manage-maps`), com imagem e marcadores.

---

*Formato: `vaha-wiki-article` v1 · Implementação: `shared/articlefile.js` ·
Testes: `scripts/test-articlefile.mjs`*
