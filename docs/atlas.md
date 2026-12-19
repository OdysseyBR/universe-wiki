# Atlas de Valenmor

O atlas é o “Google Maps do universo”: um globo 3D navegável de **Valenmor** com pinos e
textos do mapa cadastrados no Firestore, busca, filtros por tipo e um editor
administrativo. O **zoom é o eixo central**: com o globo afastado nada aparece; ao
aproximar, pinos e textos vão surgindo conforme a escala de cada item, e a anti-colisão
decide o que cabe na tela. A lógica geográfica fica em `shared/geo.js` e a lógica de
zoom/níveis de detalhe em `shared/atlasLod.js` (módulos **puros**, sem
React/Firebase), para serem reaproveitados pelo site, pelas funções da Vercel e pelo
futuro app mobile.

## Rotas

- `/atlas` — página pública. Aceita `?lugar=<id>` para abrir um pino direto (link
  compartilhável).
- `/manage-atlas` — editor administrativo (somente admin). Aceita `?pino=<id>` para abrir
  um pino já existente (usado pelo botão “Editar pino” do card público) e `?texto=<id>`
  para abrir um texto do mapa.
- `/maps` e `/manage-maps` continuam no ar por enquanto; quando o atlas estiver validado,
  `/maps` pode redirecionar para `/atlas`.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `shared/geo.js` | Tipos de pino, textos do mapa (tamanhos/cores), coordenadas, Mercator, validação, busca/filtros e contagem. |
| `shared/atlasLod.js` | Faixas de zoom, zoom mínimo padrão (pinos/textos), prioridades e anti-colisão na tela. |
| `scripts/test-geo.mjs` | Testes puros do atlas (`node scripts/test-geo.mjs`). |
| `scripts/test-lod.mjs` | Testes puros do zoom/LOD e da anti-colisão (`node scripts/test-lod.mjs`). |
| `src/lib/atlas.js` | Coleções `places` e `labels` no Firestore (tempo real, criar, editar, excluir). |
| `src/lib/atlasMap.js` | Estilo do globo (MapLibre GL JS), textura, atmosfera, pinos e textos em HTML; aplica o LOD (`applyAtlasLod`). |
| `src/pages/Atlas.jsx` | Página pública: globo, textos, pinos, busca, filtros, lista, card e fallback sem WebGL. |
| `src/pages/ManageAtlas.jsx` | Editor: pinos e textos, clique/arraste no globo, formulário, upload e vínculo de artigo. |
| `src/components/atlas/TypeIcon.jsx` | Ícone lucide de cada tipo de pino. |
| `public/atlas/valenmor.webp` | Textura web do planeta (4096×2048, Mercator, 2:1). |
| `public/atlas/valenmor-preview.webp` | Miniatura 1024×512 para o fallback sem WebGL. |
| `public/atlas/stars.webp` | Campo de estrelas exibido atrás do globo (canvas transparente). |
| `firestore.rules` | Leitura pública e escrita apenas do admin em `places`, `labels` (e `atlas`). |
| `api/sitemap.js` | Inclui `/atlas` no sitemap. |

## Dados dos pinos (`places`)

Cada documento da coleção `places` guarda:

| Campo | Obrigatório | Observação |
| --- | --- | --- |
| `name` | sim | Até 120 caracteres. |
| `type` | sim | Um dos 11 tipos abaixo (desconhecido vira `outro`). |
| `lat`, `lon` | sim | Latitude entre −85,05 e 85,05 (limite do globo); longitude entre −180 e 180. |
| `description` | não | Até 2000 caracteres. |
| `image` | não | URL http/https (upload pelo editor vai para `universe-wiki/atlas` no Cloudinary). |
| `articleId`, `articleCode`, `articleTitle` | não | Vínculo opcional com um artigo; o pino funciona isolado. |
| `tags` | não | Até 8 tags de 30 caracteres; no formulário, separadas por vírgula. |
| `minZoom` | não | Zoom mínimo para o pino aparecer (0,65 a 7, em décimos). Ausente/`null` = automático pelo tipo. |
| `createdAt`, `updatedAt` | — | Gravados pelo servidor. |

A validação/normalização é feita por `validatePlace` em `shared/geo.js`, usada tanto no
formulário quanto em `src/lib/atlas.js`.

### Tipos de pino

Lista confirmada (definida em `PLACE_TYPES`):

`continente` (Continente/Região), `reino` (Reino/Nação), `cidade` (Cidade),
`vila` (Vila/Assentamento), `fortaleza` (Fortaleza/Castelo), `floresta` (Floresta),
`montanha` (Montanha/Serra), `rio` (Rio/Lago/Mar), `ilha` (Ilha),
`ruina` (Ruína/Templo) e `outro` (Outro). Cada tipo define rótulo, abreviação, ícone, cor,
o **zoom mínimo padrão** (`minZoom`) e a **prioridade** (`rank`) usada para desempatar
colisões na tela.

| Tipo | `minZoom` padrão | Prioridade |
| --- | --- | --- |
| Continente/Região | 1,8 | 100 |
| Reino/Nação | 1,8 | 90 |
| Cidade | 2,8 | 70 |
| Fortaleza/Castelo | 2,8 | 65 |
| Floresta, Montanha/Serra | 2,8 | 55 |
| Rio/Lago/Mar, Ilha | 2,8 | 50 |
| Vila/Assentamento | 3,8 | 40 |
| Ruína/Templo | 3,8 | 35 |
| Outro | 3,8 | 10 |

## Textos do mapa (`labels`)

Além dos pinos, o atlas aceita **textos livres** posicionados no globo (nomes de regiões,
mares, desertos, avisos…). Cada documento da coleção `labels` guarda:

| Campo | Obrigatório | Observação |
| --- | --- | --- |
| `text` | sim | Até 120 caracteres; aparece exatamente como digitado. |
| `lat`, `lon` | sim | Mesmos limites dos pinos (−85,05 a 85,05 de latitude; −180 a 180 de longitude). |
| `size` | não | `small` (11 px), `medium` (15 px, padrão) ou `large` (21 px). |
| `color` | não | `claro` (`#f4ecd8`, padrão), `dourado` (`#e8c45c`) ou `azul` (`#a6d8f0`). |
| `minZoom` | não | Zoom mínimo para o texto aparecer (0,65 a 7, em décimos). Ausente/`null` = automático pelo tamanho. |
| `createdAt`, `updatedAt` | — | Gravados pelo servidor. |

Zoom mínimo padrão por tamanho: **Grande 1,6**, **Médio 2,4**, **Pequeno 3,2**. Na
anti-colisão, textos competem apenas entre si (um texto nunca esconde um pino) e o
tamanho maior tem prioridade no desempate.

- Visual: tipografia serifada em negrito com sombra escura para ler bem sobre o continente
  e sobre o oceano; tamanhos e cores ficam em `LABEL_SIZES`/`LABEL_COLORS` (`shared/geo.js`).
- Na página pública os textos ficam **abaixo dos pinos**, não interceptam cliques
  (`pointer-events: none`) e ficam ocultos atrás do globo (`opacityWhenCovered: 0`). Não
  entram na busca nem nos filtros da lista — são tipografia do mapa.
- Sem WebGL, os textos aparecem sobre o mapa estático na posição Mercator correta.
- No editor, os textos são clicáveis no globo e aparecem na aba **Textos** da lista lateral.

## Zoom e níveis de detalhe (LOD)

O zoom vai de **0,65** a **7**; a visão inicial é **1,45** (globo inteiro) e o foco ao
escolher um pino é **3,2**. As faixas exibidas no indicador são:

| Faixa | Zoom | O que costuma aparecer |
| --- | --- | --- |
| Mundo | 0,65 – 1,6 | Visão inicial: nada aparece (globo limpo com a dica “Aproxime para revelar lugares e textos”). Só itens com `minZoom` manual abaixo de 1,6. |
| Continente | 1,6 – 2,8 | Textos grandes e grandes divisões (continentes/reinos, `minZoom` 1,8). |
| Região | 2,8 – 3,8 | Cidades, fortalezas, florestas, montanhas, águas, ilhas e textos médios/pequenos. |
| Local | 3,8 – 7 | Vilas, ruínas, outros e detalhes. |

- **Zoom mínimo**: cada item aparece quando `zoom >= minZoom`. O `minZoom` pode ser
  automático (padrão do tipo/tamanho, ver tabelas acima) ou personalizado no editor; o
  valor é validado entre 0,65 e 7 e arredondado em décimos (`normalizeMinZoom`).
- **Anti-colisão** (`resolveCollisions` em `shared/atlasLod.js`): a cada frame de
  movimento/zoom, só participam itens elegíveis (e na frente do globo — os que estão
  atrás não colidem). A ordem é: itens forçados (pino selecionado/rascunho) → menor
  `minZoom` (apareceu antes) → maior prioridade → nome (pt-BR). Um item só fica visível
  se não colidir com um já aceito (pinos com margem de 4 px entre si; textos com 6 px,
  competindo só entre textos). Itens escondidos ganham a classe `.is-lod-hidden`
  (fade suave com `visibility: hidden`, sem clique).
- **Página pública**: busca, filtros e lista **não dependem do zoom** — continuam
  mostrando todos os pinos. Clicar num resultado (ou abrir `?lugar=<id>`) voa para o
  pino com zoom `max(3,2, minZoom + 0,5)` e o pino selecionado fica sempre visível. O
  bloco de controles mostra o zoom atual (ex.: `2,8×`) e a faixa (`Região`).
- **Sem WebGL**: o fallback estático ignora o LOD e mostra todos os pinos e textos.

## Textura do planeta

- Arte master atual: `docs/atlas/Mapa Segunda Versão.png` — equiretangular 2:1, 8192×4096,
  sem rótulos/textos queimados, bordas esquerda/direita casando. A
  `Mapa Primeira Versão.png` continua na pasta como referência.
- A ficha técnica para editar no Photoshop está em `docs/atlas/LEIA-ME.md`; o template
  vazio é gerado por `scripts/make-atlas-template.ps1`.
- O MapLibre projeta fontes de imagem em Mercator; por isso a textura web é
  **pré-distorcida para Mercator** por `scripts/prepare-atlas-texture.mjs`, garantindo que
  os pinos (lat/lon) caiam no lugar certo:

```powershell
node scripts/prepare-atlas-texture.mjs                    # usa o "Mapa*.png" mais recente de docs/atlas
node scripts/prepare-atlas-texture.mjs caminho\mapa.png   # ou uma arte específica
```

  O script gera `public/atlas/valenmor.webp` (4096×2048, qualidade 86) e
  `public/atlas/valenmor-preview.webp` (1024×512). Para ver o resultado antes de publicar:
  `node scripts/preview-atlas.mjs` (gera `docs/atlas/preview-globo.png`).
- `scripts/make-atlas-stars.mjs` gera `public/atlas/stars.webp` (fundo estrelado).

## Como o mapa funciona

- **MapLibre GL JS v6** com projeção `globe`, uma fonte `image` usando a textura Mercator
  entre −85,0511° e +85,0511° de latitude, atmosfera e céu escuro. O canvas é transparente
  e o campo de estrelas aparece pelo CSS `.atlas-space`.
- O worker do MapLibre é apontado explicitamente (`setWorkerUrl`) com o arquivo empacotado
  pelo Vite (`maplibre-gl-worker.mjs?url`), funcionando em dev e no build.
- **Pinos são marcadores HTML** (`.atlas-pin`), com ícone SVG inline, cor do tipo, rótulo
  ao passar o mouse/Selecionar e `opacityWhenCovered: 0` (ficam invisíveis e sem clique
  atrás do globo). O card do lugar é da própria aplicação, não um popup do MapLibre.
- **Textos do mapa** são marcadores HTML (`.atlas-label`) ancorados no centro da
  coordenada, com o mesmo `opacityWhenCovered: 0`; ficam em `z-index` abaixo dos pinos.
- Em telas largas o globo é centralizado no espaço à direita do painel
  (`map.setPadding({ left: 352 })`); no celular o painel começa recolhido e recolhe ao
  escolher um pino.
- Clique no vazio ou `Esc` fecha o card. Os controles de zoom e “voltar à visão inicial”
  ficam no canto inferior direito, com o indicador `zoom × faixa` acima dos botões.
- A visibilidade dos pinos e textos é recalculada em `requestAnimationFrame` a cada
  `move`/`resize` do mapa (`onMapMove` + `applyAtlasLod` em `src/lib/atlasMap.js`).
- **Sem WebGL**: a página mostra o mapa estático (`valenmor-preview.webp`) com os pinos
  posicionados em Mercator (`latLonToMercator`), mantendo busca, filtros, lista e card.

## Editor (`/manage-atlas`)

- “Novo pino” ativa o modo de posicionamento: o próximo clique no globo define
  latitude/longitude (o pino em edição pode ser arrastado para ajustar).
- Alterar tipo/nome atualiza o pino de rascunho no globo em tempo real.
- O artigo vinculado é opcional: busca entre artigos publicados por título ou código;
  também é possível remover o vínculo.
- Imagem: URL manual ou upload (JPG/PNG/WEBP até 2 MB) para o Cloudinary.
- “Novo texto” faz o mesmo para um texto do mapa: escolha tamanho e cor, clique no globo
  (ou digite as coordenadas) e arraste o texto para ajustar; o rascunho atualiza em tempo
  real conforme você digita.
- A lista lateral tem abas **Pinos** e **Textos**, cada uma com busca própria; clicar abre
  o item para edição. Cada linha mostra o limiar de zoom (ex.: `Cidade · ≥ 2,8`).
- **Escala de visualização** (pinos e textos): o formulário mostra o padrão automático
  (“Automático — Região (zoom ≥ 2,8)”) e o botão **Personalizar** libera um slider de
  0,7 a 7 (passo 0,1) para fixar um `minZoom` manual; **Usar automático** volta a salvar
  `minZoom: null`.
- O editor mostra o zoom/faixa atuais no canto inferior esquerdo do globo e um botão
  **Prévia pública** (desligado por padrão): desligado, todos os itens ficam visíveis
  para facilitar a edição; ligado, o mapa aplica exatamente as regras de zoom mínimo e
  anti-colisão da página pública. O item em edição (rascunho arrastável) fica sempre
  visível, e ao abrir um item o mapa voa para um zoom em que ele apareça.
- Sem WebGL, o mapa vira a imagem estática (com pinos e textos) e as coordenadas são
  editadas nos campos.

## Firestore

As regras de `places`, `labels` e `atlas` (leitura pública, escrita apenas do admin) estão
em `firestore.rules`. Para publicar:

```powershell
firebase deploy --only firestore:rules --project universe-wiki
```

## Testes

```powershell
node scripts/test-geo.mjs   # validação, coordenadas, Mercator, busca, filtros, contagem, textos e minZoom
node scripts/test-lod.mjs   # faixas de zoom, limiares padrão, prioridades e anti-colisão
npm run build               # gera o bundle (Atlas e ManageAtlas em chunks separados)
```
