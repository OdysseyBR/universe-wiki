# Atlas de Valenmor

O atlas é o “Google Maps do universo”: um globo 3D navegável de **Valenmor** com pinos e
textos do mapa cadastrados no Firestore, busca, filtros por tipo e um editor
administrativo. A lógica geográfica fica em `shared/geo.js` (módulo **puro**, sem
React/Firebase), para ser reaproveitada pelo site, pelas funções da Vercel e pelo futuro
app mobile.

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
| `scripts/test-geo.mjs` | Testes puros do atlas (`node scripts/test-geo.mjs`). |
| `src/lib/atlas.js` | Coleções `places` e `labels` no Firestore (tempo real, criar, editar, excluir). |
| `src/lib/atlasMap.js` | Estilo do globo (MapLibre GL JS), textura, atmosfera, pinos e textos em HTML. |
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
| `createdAt`, `updatedAt` | — | Gravados pelo servidor. |

A validação/normalização é feita por `validatePlace` em `shared/geo.js`, usada tanto no
formulário quanto em `src/lib/atlas.js`.

### Tipos de pino

Lista confirmada (definida em `PLACE_TYPES`):

`continente` (Continente/Região), `reino` (Reino/Nação), `cidade` (Cidade),
`vila` (Vila/Assentamento), `fortaleza` (Fortaleza/Castelo), `floresta` (Floresta),
`montanha` (Montanha/Serra), `rio` (Rio/Lago/Mar), `ilha` (Ilha),
`ruina` (Ruína/Templo) e `outro` (Outro). Cada tipo define rótulo, abreviação, ícone e cor.

## Textos do mapa (`labels`)

Além dos pinos, o atlas aceita **textos livres** posicionados no globo (nomes de regiões,
mares, desertos, avisos…). Cada documento da coleção `labels` guarda:

| Campo | Obrigatório | Observação |
| --- | --- | --- |
| `text` | sim | Até 120 caracteres; aparece exatamente como digitado. |
| `lat`, `lon` | sim | Mesmos limites dos pinos (−85,05 a 85,05 de latitude; −180 a 180 de longitude). |
| `size` | não | `small` (11 px), `medium` (15 px, padrão) ou `large` (21 px). |
| `color` | não | `claro` (`#f4ecd8`, padrão), `dourado` (`#e8c45c`) ou `azul` (`#a6d8f0`). |
| `createdAt`, `updatedAt` | — | Gravados pelo servidor. |

- Visual: tipografia serifada em negrito com sombra escura para ler bem sobre o continente
  e sobre o oceano; tamanhos e cores ficam em `LABEL_SIZES`/`LABEL_COLORS` (`shared/geo.js`).
- Na página pública os textos ficam **abaixo dos pinos**, não interceptam cliques
  (`pointer-events: none`) e ficam ocultos atrás do globo (`opacityWhenCovered: 0`). Não
  entram na busca nem nos filtros da lista — são tipografia do mapa.
- Sem WebGL, os textos aparecem sobre o mapa estático na posição Mercator correta.
- No editor, os textos são clicáveis no globo e aparecem na aba **Textos** da lista lateral.

## Textura do planeta

- Arte master: `docs/atlas/Mapa Primeira Versão.png` — equiretangular 2:1, 8192×4096,
  sem rótulos/textos queimados, bordas esquerda/direita casando.
- A ficha técnica para editar no Photoshop está em `docs/atlas/LEIA-ME.md`; o template
  vazio é gerado por `scripts/make-atlas-template.ps1`.
- O MapLibre projeta fontes de imagem em Mercator; por isso a textura web é
  **pré-distorcida para Mercator** por `scripts/prepare-atlas-texture.mjs`, garantindo que
  os pinos (lat/lon) caiam no lugar certo:

```powershell
node scripts/prepare-atlas-texture.mjs                    # lê docs/atlas/Mapa Primeira Versão.png
node scripts/prepare-atlas-texture.mjs caminho\mapa.png   # ou uma arte nova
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
  ficam no canto inferior direito.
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
  o item para edição.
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
node scripts/test-geo.mjs   # validação, coordenadas, Mercator, busca, filtros, contagem e textos
npm run build               # gera o bundle (Atlas e ManageAtlas em chunks separados)
```
