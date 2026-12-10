# Menções por código único

> Como mencionar um artigo dentro de outro — e por que o código substituiu o
> antigo `[[Título]]`. Guia para o admin da wiki.

---

## O problema que resolve

Antigamente a menção era `[[Título]]`: o site procurava um artigo com aquele
título. Com **dois artigos de mesmo nome** (ex.: "Thar" em Locais e "Thar" em
Criaturas), a menção fica **ambígua** — não dá pra saber qual dos dois é.

Com **código único**, cada artigo tem seu próprio identificador, e é por ele
que se menciona:

```
[[thar]]       → link para o artigo com código "thar"
[[thar-2]]     → link para o artigo com código "thar-2" (outro "Thar")
```

Dois (ou mais) artigos podem se chamar igual e ser mencionados sem conflito.

---

## Como funciona na prática

### 1. O código é gerado sozinho

Ao criar um artigo, o campo **Código da menção** acompanha o título enquanto
você não editar na mão:

| Título | Código |
|---|---|
| `Reino de Teste` | `reino-de-teste` |
| `Montanha Gath` | `montanha-gath` |
| `Anões & Corações` | `anoes-coracoes` |

Regras: minúsculas, sem acentos, sem espaços (hífens no lugar), até 64
caracteres. Se o código já pertencer a outro artigo, o **Salvar** oferece
automaticamente um livre: `thar-2`, `thar-3`…

Você pode digitar o seu código manualmente — a partir daí ele é seu (o campo
para de acompanhar o título).

### 2. Mencionar: três jeitos

**a) Botão ⌾ (AtSign) na barra do conteúdo do editor** — o jeito fácil:

1. Com o cursor no ponto exato do texto, clique em **⌾**
2. Busque pelo título ou pelo código
3. Clique no artigo — `[[código]]` é inserido no cursor

**b) Copiar a menção:**

- No editor: campo **Código da menção** → botão **Copiar menção**
- Na página do artigo (admin): clique no código `[[...]]` ao lado das tags

A menção `[[código]]` vai para a área de transferência, pronta pra colar.

**c) Digitar direto:** escreva `[[código-do-artigo]]` no conteúdo.

### 3. Texto customizado (desambiguação)

Quando dois artigos têm o mesmo nome, dá pra exibir texto diferente em cada
menção:

```
[[thar|Thar (Local)]]      →  Thar (Local)
[[thar-2|Thar (Criatura)]] →  Thar (Criatura)
```

Ou seja: `[[código|o que você quer exibir]]`.

### 4. Como aparece no artigo

- Menção válida → link **âmbar** com o **título atual** do artigo (se o
  artigo mudar de nome, todas as menções passam a exibir o novo nome — o
  código continua o mesmo)
- Menção quebrada → texto **vermelho**, sem link:
  - `[[nao-existe]]` → "Artigo 'nao-existe' não existe ainda"
  - `[[Nome Repetido]]` sem código → aviso de **ambiguidade**, pedindo o código

### 5. Pré-visualização ao passar o mouse

Ao passar o mouse sobre uma menção na página do artigo, um **cartão pequeno**
mostra o artigo mencionado — título, categoria e resumo — antes de clicar:

- Aparece depois de ~0,3 s de hover (não pisca ao mover o mouse pelo texto)
- Se não houver espaço abaixo do link, o cartão **abre para cima**
- Admin vê o `[[código]]` no canto do cartão
- Artigos **sem resumo** mostram só título e categoria
- Só funciona com mouse real — em celular, o toque navega direto pro artigo
- O HTML pré-renderizado (crawlers) não muda: robôs não passam mouse 😉

---

## Artigos antigos (sem código ainda)

O sistema antigo continua funcionando como **rede de segurança**:

- `[[Título]]` resolve **se o título casar com exatamente UM artigo**
- Se dois artigos tiverem o mesmo título, a menção vira link quebrado e pede
  o código

Para dar código aos artigos antigos de uma vez:

1. Abra qualquer artigo no editor
2. Clique em **⌾** na barra do conteúdo
3. No fim da lista: **"Gerar códigos para N artigo(s) sem código"**
4. Confirme — os códigos são gerados e salvos automaticamente

> Enquanto um artigo não tiver código, ele pode ser mencionado pelo título
> (se único) e aparece no picker como "sem código".

---

## Onde o código aparece / é usado

| Onde | O que |
|---|---|
| Editor | Campo "Código da menção" (editar, copiar, ver conflito) |
| Página do artigo | Badge `[[código]]` ao lado das tags — **só o admin vê**, clique copia |
| Barra do conteúdo | Botão ⌾ abre o picker de menções |
| Busca | Pesquisar por código também encontra o artigo |
| Exportar/Importar | O campo `code` viaja no arquivo `.json` — ver [guia de importar/exportar](importar-exportar-artigo.md) |
| HTML pré-renderizado (crawlers) | Menções viram `<a href="/article/id">` reais — Google e IAs navegam entre os artigos |

---

## Regras de resolução (ordem aplicada)

1. **Código** — `[[thar]]` casa com o código `thar` (ignora maiúsculas)
2. **Título único** — senão, casa com o título, **se houver só um** artigo
   com esse título (compatibilidade com o sistema antigo)
3. **Quebrado** — nada disso → link vermelho (nunca escolhe "um dos dois" no
   chute; ambiguidade é forçada a usar o código)

---

## Perguntas frequentes

**Posso mudar o código de um artigo depois?**
Sim — edite o campo e salvo. Mas as menções `[[código-antigo]]` nos outros
artigos passam a ficar quebradas (vermelhas) e precisam ser atualizadas.
Por isso é melhor escolher um bom código de cara.

**Dois artigos podem ter o mesmo código?**
Não. O salvamento bloqueia e sugere um livre (`-2`, `-3`…).

**Dois artigos podem ter o mesmo título?**
Sim — é exatamente para isso que existe o código. Mencione cada um pelo seu
código.

**Por que `[[Título]]` ainda funciona?**
Para os artigos antigos que ainda não têm código. Assim nada quebra na
migração. Mas em artigos novos, use sempre o código.

**O código é sensível a maiúsculas?**
Não na menção — `[[THAR]]` e `[[thar]]` funcionam igual. O campo guarda sempre
em minúsculas.

---

*Implementação: `shared/wikilink.js` (fonte única — cliente e pré-render) ·
Testes: `scripts/test-wikilink.mjs`*
