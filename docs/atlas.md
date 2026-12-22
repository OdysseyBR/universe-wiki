# Atlas de Valenmor

O atlas é o “Google Maps do universo”: um globo 3D navegável de **Valenmor** com pinos e
textos do mapa cadastrados no Firestore, busca, filtros por tipo e um editor
administrativo. O **zoom é o eixo central**: com o globo afastado nada aparece; ao
aproximar, pinos e textos vão surgindo conforme a escala de cada item, e a anti-colisão
decide o que cabe na tela. Sobre o globo também é possível ligar **camadas** (relevo 3D
no terreno nativo do MapLibre, relevo plano, fronteiras, rotas marítimas, placas tectônicas
etc.), cada uma com opacidade própria, e uma **atmosfera com clima simulado**: nuvens baixas
que interagem com o relevo, nuvens altas, chuva visível, mapa de clima (chuva acumulada e
aridez), setas de vento e tempo simulado, tudo derivado de uma simulação física rodando em
um Web Worker. A lógica geográfica fica em `shared/geo.js`, a de
zoom/níveis de detalhe em `shared/atlasLod.js`, a das camadas em
`shared/atlasLayers.js`, a do relevo 3D (rampa, alturas e tiles DEM) em
`shared/atlasRelief.js`, a da simulação de clima em `shared/atlasClimate.js` e a da
atmosfera visual em `shared/atlasAtmosphere.js` (módulos **puros**, sem React/Firebase), para
serem reaproveitados pelo site, pelas funções da Vercel e pelo futuro app mobile.

## Rotas

- `/atlas` — página pública. Aceita `?lugar=<id>` para abrir um pino direto (link
  compartilhável).
- `/manage-atlas` — editor administrativo (somente admin). Aceita `?pino=<id>` para abrir
  um pino já existente (usado pelo botão “Editar pino” do card público), `?texto=<id>`
  para abrir um texto do mapa e `?camada=<id>` para abrir uma camada.
- `/maps` e `/manage-maps` continuam no ar por enquanto; quando o atlas estiver validado,
  `/maps` pode redirecionar para `/atlas`.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `shared/geo.js` | Tipos de pino, textos do mapa (tamanhos/cores), coordenadas, Mercator, validação, busca/filtros e contagem. |
| `shared/atlasLod.js` | Faixas de zoom, zoom mínimo padrão (pinos/textos), prioridades e anti-colisão na tela. |
| `shared/atlasLayers.js` | Camadas: slug, `renderMode` (`image`/`relief3d`), validação, opacidade, ordem, padrões de ativação, exclusão mútua e busca. |
| `shared/atlasRelief.js` | Relevo 3D: rampa hipsométrica exata, alturas/heightmap contínuo, escala do DEM, exagero por zoom, expressão do `color-relief`, sombreamento e codificação Terrain-RGB. |
| `shared/atlasClimate.js` | Núcleo físico da simulação de clima (grade 720×360, vento diagnóstico mass-consistente, advecção conservativa, Kessler, orografia, solo, virga, climatologia, quantização e amostragem). |
| `shared/atlasAtmosphere.js` | Atmosfera visual: IDs/ordem das camadas, raios das camadas contra o relevo exagerado, densidades, texturas RGBA8, overlay climático, scattering, setas de vento e formatação pt-BR. |
| `scripts/test-geo.mjs` | Testes puros do atlas (`node scripts/test-geo.mjs`). |
| `scripts/test-lod.mjs` | Testes puros do zoom/LOD e da anti-colisão (`node scripts/test-lod.mjs`). |
| `scripts/test-layers.mjs` | Testes puros das camadas (`node scripts/test-layers.mjs`). |
| `scripts/test-lighting.mjs` | Testes puros da iluminação do globo (`node scripts/test-lighting.mjs`). |
| `scripts/test-relief.mjs` | Testes da rampa, codificação Terrain-RGB, camadas do relevo e dos tiles gerados (`node scripts/test-relief.mjs`). |
| `scripts/test-climate.mjs` | Testes da simulação de clima: coordenadas, termodinâmica, vento, advecção, microfísica, clima e assets (`node scripts/test-climate.mjs`). |
| `scripts/test-atmosphere.mjs` | Testes da atmosfera visual: convenção do globo, raios, densidades, texturas, scattering, setas e formatação (`node scripts/test-atmosphere.mjs`). |
| `scripts/prepare-atlas-layer.mjs` | Converte a arte 2:1 com transparência para camada WebP Mercator e atualiza o manifesto do editor. |
| `scripts/prepare-atlas-relief.mjs` | Classifica `docs/atlas/Filtros/Relevo.png`, gera o heightmap contínuo e a pirâmide DEM Mercator do relevo 3D em `public/atlas/relief-dem/`. |
| `scripts/prepare-atlas-climate.mjs` | Spin-up offline da simulação de clima (36 dias + 12 dias de médias) e grava `public/atlas/climate/`. |
| `src/generated/atlasLayerFiles.json` | Lista das camadas disponíveis em `/atlas/layers/`, sugerida no editor. |
| `src/lib/atlas.js` | Coleções `places`, `labels` e `layers` no Firestore (tempo real, criar, editar, excluir). |
| `src/lib/atlasLighting.js` | Camada custom WebGL `atlas-lighting`: sombra, espalhamento atmosférico interno (Rayleigh/Mie) e brilho de atmosfera presos à câmera, aplicados em runtime sobre o globo e as camadas raster. |
| `src/lib/atlasRelief.js` | Relevo 3D no MapLibre: fontes `raster-dem`, camadas `color-relief`/`hillshade`, `setTerrain`, opacidade e remoção. |
| `src/lib/atlasClimateWorker.js` | Web Worker: busca/descompacta os assets de clima, recompõe a grade e continua a simulação (`stepClimate`) a 10 Hz, devolvendo texturas RGBA8 e amostras. |
| `src/lib/atlasClimateRuntime.js` | Controlador do worker na thread principal: frames, pausa/velocidade (`ATLAS_CLIMATE_SPEEDS`), amostras para o card e tratamento de falhas. |
| `src/lib/atlasAtmosphereLayers.js` | Camadas custom WebGL da atmosfera (`atlas-climate-overlay`, `atlas-clouds`, `atlas-wind-arrows`) e `syncAtlasAtmosphereLayers`. |
| `src/lib/atlasMap.js` | Estilo do globo (MapLibre GL JS), textura, iluminação, camadas raster e relevo 3D (`syncAtlasLayers`), pinos e textos em HTML; aplica o LOD (`applyAtlasLod`). |
| `src/pages/Atlas.jsx` | Página pública: globo, textos, pinos, camadas, atmosfera simulada, busca, filtros, lista, card (com “Clima simulado”) e fallback sem WebGL. |
| `src/pages/ManageAtlas.jsx` | Editor: pinos, textos e camadas, clique/arraste no globo, formulário, upload e vínculo de artigo. |
| `src/components/atlas/TypeIcon.jsx` | Ícone lucide de cada tipo de pino. |
| `src/components/atlas/LayersControl.jsx` | Botão flutuante e popover das camadas (switches + sliders de opacidade). |
| `src/components/atlas/AtmosphereControl.jsx` | Botão flutuante e popover da atmosfera (nuvens/chuva, mapa de clima, setas, pausa, velocidade e tempo simulado). |
| `public/atlas/valenmor.webp` | Textura web do planeta (4096×2048, Mercator, 2:1). |
| `public/atlas/valenmor-preview.webp` | Miniatura 1024×512 para o fallback sem WebGL. |
| `public/atlas/layers/*.webp` | Camadas Mercator 2:1 com transparência (4096×2048, WebP com alfa). |
| `public/atlas/relief-dem/{z}/{x}/{y}.webp` | Pirâmide DEM Mercator do relevo 3D (zooms 0–4, 341 tiles de 512 px, WebP sem perda, Terrain-RGB, ~24,8 MB). |
| `public/atlas/climate/*` | Assets da simulação: `manifest.json`, `elevation.bin.gz`, `winds.bin.gz` (centro + faces), `state.bin.gz` e `climate.bin.gz` (~0,75 MB gzip no total). |
| `public/atlas/stars.webp` | Campo de estrelas exibido atrás do globo (canvas transparente). |
| `firestore.rules` | Leitura pública e escrita apenas do admin em `places`, `labels`, `layers` (e `atlas`). |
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

## Camadas de imagem (`layers`)

Além dos pinos e textos, o atlas exibe **imagens sobrepostas ao globo** — relevo,
fronteiras, rotas marítimas, placas tectônicas etc. Cada documento da coleção `layers` guarda:

| Campo | Obrigatório | Observação |
| --- | --- | --- |
| `name` | sim | Até 120 caracteres; aparece no popover de camadas e na lista do editor. |
| `description` | não | Até 300 caracteres; texto de apoio no popover. |
| `image` | sim | Caminho em `/atlas/layers/<slug>.webp` (ou `.png`) gerado pelo script, ou URL `http(s)`. No relevo 3D, é a imagem plana de reserva/prévia. |
| `opacity` | não | Opacidade padrão entre 0,05 e 1 (padrão **0,7**), guardada em centésimos. |
| `defaultVisible` | não | Se `true`, a camada já abre ligada na primeira visita ao `/atlas`. |
| `order` | não | Inteiro de 0 a 9999; **menor fica embaixo**, maior fica em cima (padrão 0). |
| `renderMode` | não | `image` (padrão, documentos antigos) ou `relief3d` (terreno nativo do MapLibre com a pirâmide DEM). |
| `createdAt`, `updatedAt` | — | Gravados pelo servidor. |

A validação/normalização fica em `validateLayer` (`shared/atlasLayers.js`), usada pelo
formulário e por `src/lib/atlas.js`.

- **Várias camadas ao mesmo tempo:** o botão flutuante (ícone de camadas, canto inferior
  direito do globo, acima dos controles de zoom) abre um popover com um switch por camada
  e um slider de opacidade individual (5% a 100%). O botão mostra quantas estão ativas e
  o popover tem “Desligar todas”; fecha ao clicar fora, no × ou com `Esc` (o primeiro
  `Esc` fecha o popover; o seguinte fecha o card do lugar). O botão some se ainda não
  houver camadas cadastradas.
- **Sem regra de zoom:** as camadas ativas ficam visíveis em qualquer zoom, inclusive na
  visão inicial. A imagem só é carregada sob demanda quando a camada é ativada.
- **Estado local:** ligar/desligar e ajustar a opacidade valem só para a sessão do
  navegador — não vão para a URL nem para o Firestore. O estado inicial vem de
  `defaultVisible` e de `opacity`; se uma camada nova aparecer em tempo real, ela entra
  se `defaultVisible` for verdadeiro.
- **Empilhamento:** cada camada ativa é uma fonte `image`/raster do MapLibre logo acima
  da textura base, abaixo da camada de iluminação (`atlas-lighting`) e dos marcadores HTML
  de pinos e textos; a ordem visual segue o campo `order`. Trocar a imagem de uma camada
  recarrega a fonte correspondente. O relevo 3D ocupa duas camadas (`color-relief` e
  `hillshade`) na posição do seu `order`, também abaixo de `atlas-lighting`; as demais
  camadas raster são desenhadas drapeadas sobre o terreno. Quando a atmosfera simulada está
  ligada, as camadas raster ficam **abaixo das camadas de atmosfera** (`atlas-climate-overlay`
  → `atlas-clouds` → `atlas-wind-arrows`) e todas abaixo de `atlas-lighting`.
- **Sem WebGL:** o fallback estático empilha as mesmas imagens Mercator entre a prévia
  do mapa e os pinos/textos, com a mesma ordem e opacidade. Uma camada 3D aparece como
  sua imagem plana de reserva.
- **Arte e script:** a arte de entrada é equiretangular 2:1 (ex.: 8192×4096), **PNG/WebP
  com transparência** e o mesmo enquadramento da textura master. O script pré-distorce
  para Mercator preservando o alfa (amostragem com alfa pré-multiplicado para não criar
  halos), grava `public/atlas/layers/<slug>.webp` (4096×2048) e atualiza
  `src/generated/atlasLayerFiles.json` (sugestões do campo Imagem no editor):

```powershell
node scripts/prepare-atlas-layer.mjs "docs/atlas/Filtros/Relevo.png" relevo
node scripts/prepare-atlas-layer.mjs "docs/atlas/Filtros/Fronteiras.png" fronteiras
node scripts/prepare-atlas-layer.mjs "docs/atlas/Filtros/Rotas Mar.png" rotas-maritimas
node scripts/prepare-atlas-layer.mjs "docs/atlas/Filtros/Placas Tectônicas.png" placas-tectonicas
```

  O slug vem do nome do arquivo quando omitido (`"Rotas Marítimas.png"` →
  `rotas-maritimas`). O nome exibido é o campo `name` cadastrado no editor (ex.:
  “Rotas Marítimas”). Não há upload dinâmico de camadas pelo site: a imagem entra pelo
  repositório e o documento no Firestore aponta para o arquivo gerado.

Conjunto inicial publicado no repositório:

| Camada | Modo | Arquivo | Ordem | Opacidade inicial | Ativa por padrão |
| --- | --- | --- | ---: | ---: | --- |
| Relevo 3D | `relief3d` | `/atlas/relief-dem/` (reserva `/atlas/layers/relevo.webp`) | 1 | 100% | sim |
| Relevo | `image` | `/atlas/layers/relevo.webp` | 1 | 60% | não |
| Fronteiras | `image` | `/atlas/layers/fronteiras.webp` | 2 | 70% | não |
| Rotas Marítimas | `image` | `/atlas/layers/rotas-maritimas.webp` | 3 | 80% | não |
| Placas Tectônicas | `image` | `/atlas/layers/placas-tectonicas.webp` | 4 | 70% | não |

### Relevo 3D (`renderMode: 'relief3d'`)

O relevo 3D é uma camada independente que usa o **terreno nativo do MapLibre**
(`raster-dem` + `map.setTerrain`) em vez de uma imagem sobreposta. A imagem do campo
`image` (`/atlas/layers/relevo.webp`) continua servindo de prévia e de reserva plana.

- **Rampa exata (10 faixas nítidas):** `#B1FF82` → `#FEF381` → `#FFD85F` → `#FFB631` →
  `#FD8025` → `#D96C2C` → `#A65432` → `#734124` → `#42281A` → `#191A1A`, do relevo comum
  às formações mais altas. As cores são aplicadas por `color-relief`; como o MapLibre só
  interpola linearmente, cada limiar tem dois stops separados por 0,2 m no domínio do DEM
  (resolução de 0,1 m do Terrain-RGB), garantindo faixas nítidas com as cores exatas. O
  sombreamento (`hillshade`) entra por cima com luz presa ao viewport (`anchor: 'viewport'`,
  direção 315°, altitude 38°, método `standard` com `exaggeration: 1`, alinhada à luz de
  `atlas-lighting`), sombra `rgba(8, 14, 24, 0.55)` e brilho `rgba(255, 248, 224, 0.32)`
  em opacidade 100%, com alfa proporcional à opacidade da camada.
- **Alturas e exagero:** o heightmap contínuo ocupa elevações nominais de **0,65 m** (rampa
  suave a partir da costa, na faixa 0) até **1.640 m**; o oceano é **0 m** e fica
  transparente na rampa, deixando a textura base e as Rotas Marítimas aparecerem. As
  alturas são gravadas no DEM multiplicadas por **32×** (`ATLAS_RELIEF_HEIGHT_SCALE`) para o
  `hillshade` nativo ter volume marcado; o `setTerrain` recebe o exagero visual dividido
  pela mesma escala, em faixas de zoom (`ATLAS_RELIEF_EXAGGERATION_STEPS`): ≤2 → **40×**;
  ≤3 → **75×**; ≤3,75 → **115×**; ≤5,25 → **140×**; ≤6,25 → **150×**; acima disso → **160×**
  (pico de ~65,6 km, cerca de 1,0% do raio no globo, e ~262 km, ~4,1% no zoom local). O
  terreno só é reconfigurado quando o zoom cruza uma faixa.
- **Tiles DEM:** `scripts/prepare-atlas-relief.mjs` lê `docs/atlas/Filtros/Relevo.png`
  (8192×4096 RGBA), separa terra/oceano pelo alfa, classifica as 10 cores em resolução total
  e gera um heightmap contínuo: dentro de cada faixa interpola pela distância euclidiana
  aos contornos inferior (faixas menores e oceano) e superior (EDT exata); componentes sem
  faixa acima fecham em cumes arredondados (`sin(π/2·d/R)`), a faixa 0 desce suave até a
  costa e não há desfoque. Uma margem de 0,25 m nominais mantém cada pixel dentro da sua
  faixa na codificação. Grava `public/atlas/relief-dem/{z}/{x}/{y}.webp` (zooms 0–4,
  tiles Mercator 512 px, WebP sem perda, Terrain-RGB do Mapbox, 341 tiles, ~24,8 MB). O
  MapLibre usa duas fontes `raster-dem` apontando para os mesmos tiles (uma para o terreno
  e outra para cor/sombra), como recomendado para evitar conflito de preparo.
- **Câmera 3D e inclinação:** o mapa aceita arrasto com o botão direito/Ctrl
  (`dragRotate` + `pitchWithRotate`) e dois dedos no toque (`touchPitch`). Com o relevo 3D
  ativo aparece o botão **3D** no bloco de controles: ele alterna a visão de cima (0°) e
  uma inclinação de **57°** (`ATLAS_TILT_PITCH`) com `easeTo` de 800 ms e estado
  `aria-pressed`. Desligar o relevo 3D esconde o botão e devolve o globo suavemente à visão
  de cima; “Voltar à visão inicial” zera centro, zoom, rumo e inclinação; escolher um pino
  com o mapa já inclinado preserva a inclinação e o rumo atuais. A dica inferior menciona
  o gesto de inclinar quando o relevo está ativo.
- **Exclusão mútua:** ligar o relevo 3D desliga as outras camadas 3D e as camadas planas
  que usam a mesma imagem de reserva (o “Relevo” plano); ligar a camada plana desliga a
  3D correspondente. Se dois padrões conflitarem, o relevo 3D prevalece (`getDefaultActiveLayerIds`
  / `normalizeActiveLayerIds`). Trocar de plano para 3D (ou vice-versa) é imediato, sem
  recarregar a página.
- **Reserva e falhas:** sem WebGL2, a camada 3D usa a imagem plana de reserva; se os
  tiles DEM falharem ao carregar, o terreno é removido e a imagem plana assume pelo resto
  da sessão, sem quebrar o mapa. A iluminação `atlas-lighting` continua por cima do
  terreno.
- **No editor:** o formulário da camada tem o campo **Modo de renderização** (`Imagem
  sobreposta` ou `Relevo 3D (terreno)`); no modo 3D o campo de imagem vira **Imagem de
  reserva** e a prévia no globo já mostra o terreno com a opacidade do rascunho.

## Atmosfera e clima simulado

O globo tem uma **simulação física de atmosfera** em tempo real: cobertura de nuvens, chuva,
vento e clima derivam de campos evoluídos com o relevo de Valenmor — não de uma animação
decorativa. Nuvens baixas sobem e acumulam nas encostas e formações altas, há sombra de chuva
a sotavento, chuva visível e diferenças climáticas (árido/semiárido/úmido) entre regiões.

### Modelo (`shared/atlasClimate.js`, módulo puro)

- **Grade:** global **720×360** (0,5° ≈ 55 km), duas camadas de nuvem (baixa e alta),
  coluna por célula com vapor, nuvens, chuva e balde de solo.
- **Vento:** climatológico por faixa de latitude (alísios de leste, ventos de oeste nas
  médias latitudes, easterlies polares, ZCIT convergente), atenuado pela **exposição ao
  relevo** (topos mais frios e expostos) e projetado num campo **livre de divergência**
  (relaxação de Gauss-Seidel/SOR num potencial φ, `buildClimateWinds`) — um modelo
  **diagnóstico mass-consistente**, não um solver dinâmico.
- **Transporte:** advecção conservativa upwind com fluxos nas faces (`advectField`/
  `advectClimateFields`), subpassos pelo CFL; as faces `uE`/`vN` são as mesmas usadas no
  spin-up e no runtime (o `winds.bin.gz` guarda centro + faces).
- **Relevo:** levantamento orográfico `w·∇h` (barlavento ganha nuvem/chuva, sotavento
  subsidência e ar seco) e gradiente de elevação para temperatura/exposição.
- **Microfísica:** Kessler (autocoleta + conversão nuvem→chuva), queda da chuva com
  evaporação (**virga**) no ar seco, solo com capacidade finita que evapora de volta,
  evaporação de oceano/terra dependente de vento e temperatura e convecção rasa na ZCIT
  (onda estacionária suave em longitude).
- **Climatologia:** médias acumuladas durante o spin-up viram chuva anual (mm/ano), índice
  de aridez (evaporação potencial / chuva) e cobertura média de nuvens; a classe vem de
  `climateClassForAridity` (limiares **0,25** árido e **0,60** semiárido).

### Spin-up e assets (`scripts/prepare-atlas-climate.mjs`)

O script lê os tiles DEM zoom 3, roda **36 dias de spin-up** e **12 dias de médias** e grava
`public/atlas/climate/`:

| Arquivo | Conteúdo |
| --- | --- |
| `manifest.json` | Versão, grade, quantização, estatísticas e caminhos (version 3). |
| `elevation.bin.gz` | Elevação nominal u16 (0,25 m). |
| `winds.bin.gz` | 4 bytes/célula i8: centro `u`,`v` + faces `uE`,`vN` (0,25 m/s). |
| `state.bin.gz` | Estado inicial (vapor, nuvens, chuva, solo) — 6 B/célula. |
| `climate.bin.gz` | Climatologia do equilíbrio (chuva anual, aridez, cobertura) — 5 B/célula. |

Total ≈ **0,75 MB gzip**. Para regerar após mudar o modelo:

```powershell
node scripts/prepare-atlas-climate.mjs   # ~1 minuto
```

### Runtime (worker + controlador)

- `src/lib/atlasClimateWorker.js` busca `manifest.json` e os quatro `.bin.gz`,
  descompacta com `DecompressionStream('gzip')`, recompõe a grade **com as mesmas faces
  mass-consistentes** e continua `stepClimate` a cada 100 ms. **1× = 1 hora simulada por
  segundo real** (2× e 4× disponíveis; `MAX_ELAPSED_S` evita saltos após aba oculta).
  Cada quadro devolve uma textura RGBA8 (`R` elevação, `G` nuvem baixa, `B` chuva,
  `A` nuvem alta) por **transferência de buffer** (sem cópia), e o thread principal recicla
  o quadro anterior.
- `src/lib/atlasClimateRuntime.js` expõe `start/setPaused/setSpeed/sample/dispose`,
  `ATLAS_CLIMATE_SPEEDS = [1, 2, 4]`, o estado (`ready/failed/speed/simDays`) e as três
  texturas (campo, clima e vento). Falha de rede/gzip/worker vira `onError`: a atmosfera
  some e o mapa segue funcionando.
- O worker fica **pausado enquanto não há nada visível** (todas as camadas desligadas) ou
  quando o usuário pausa, para não gastar CPU à toa.

### Camadas WebGL (`src/lib/atlasAtmosphereLayers.js`)

Empilhadas **acima do relevo e abaixo de `atlas-lighting`** (`syncAtlasLayers` insere
rasters antes da primeira camada de atmosfera; `syncAtlasAtmosphereLayers` mantém a ordem):

1. `atlas-climate-overlay` — overlay climático (chuva anual × aridez): ocre/terroso no árido,
   amarelo-esverdeado no semiárido, verde-azulado a azul no úmido, com folga mínima acima do
   terreno para o DEM fino não cobrir.
2. `atlas-clouds` — em uma passada: **chuva** (cortinas descendo), **nuvens baixas** (base no
   NCL, subindo/acumulando onde o campo físico acumula — o raio acompanha o exagero do
   relevo para não atravessar o solo) e **nuvens altas** (shell fixo acima). A densidade vem
   do campo; um ruído fbm **advectado pelo próprio vento** só modula o detalhe e anima a
   textura na mesma escala de tempo da simulação.
3. `atlas-wind-arrows` — setas orientadas por `u`,`v` (espaçamento por zoom: 22,5° → 1,5°),
   comprimento proporcional à velocidade.

Os raios/sombras seguem `reliefExaggerationForZoom` (40× no globo até 160× no local), para
nuvens, chuva e setas acompanharem o relevo 3D em qualquer zoom.

### Scattering na iluminação

`atlas-lighting` passou a somar, na mesma passada da sombra, o **espalhamento interno**:
Rayleigh azul mais forte na borda e no lado do dia + Mie quente direcional perto do sol,
espelhando `atmosphereScattering`/`ATLAS_SCATTERING_DEFAULTS` (`shared/atlasAtmosphere.js`),
além do halo aditivo em espaço de tela que já existia.

### Controle e card

- **`AtmosphereControl.jsx`** (canto inferior direito, acima das camadas): switches
  **Nuvens e chuva** (ligado por padrão), **Mapa de clima** e **Setas de vento**; pausa/
  retomada; velocidade **1×/2×/4×**; e o **tempo simulado** (`formatSimulatedTime`, ex.:
  `36,0 dias`). Estados: carregando, pronto e erro (com aviso). Só um popover fica aberto
  por vez, `Esc` fecha os popovers antes do card, o controle some no celular com o painel
  de busca aberto e não aparece sem WebGL.
- **Card do lugar:** bloco **“Clima simulado”** com chuva anual (`formatPrecipAnnual`),
  classe climática (com a cor da classe), cobertura de nuvens (`formatPercent`) e vento
  (`formatWindSpeed` + direção de onde vem), amostrados da climatologia do equilíbrio via
  `runtime.sample(lat, lon)`. O rodapé deixa claro que é climatologia da simulação, não uma
  previsão.

### Simulado × parametrizado e limitações

| Item | Como é |
| --- | --- |
| Vapor, nuvens baixas/altas, chuva, solo | **Simulado** — evoluem no tempo no worker. |
| Transporte, levantamento orográfico, sombra de chuva | **Simulado** — advecção + `w·∇h`. |
| Convecção da ZCIT, virga, evaporação | **Parametrizado** (fórmulas fechadas na coluna). |
| Vento | **Diagnóstico**: climatológico por latitude + ajuste mass-consistente pelo relevo (fixo no tempo). |
| Temperatura, evaporação potencial | **Parametrizadas** por latitude/altitude. |
| Chuva anual, aridez, cobertura | **Climatologia do spin-up** (12 dias de média) — não muda com o tempo simulado. |
| Nuvens/chuva visuais | Shells esféricos + ruído procedural modulando o campo (sem volume/raymarching). |

Limitações honestas: é um **modelo 2,5D reduzido**, **não um GCM 3D** — sem coriolis
completo, sem frentes/ciclones em escala sinótica, sem acoplamento oceano e sem previsão
temporal das médias anuais; a resolução de 0,5° não resolve relevo fino nem eventos locais;
o tempo simulado avança nuvens/chuva, mas a climatologia exibida no overlay e no card é a do
spin-up. O relevo é exagerado (40–160×) como todo o mapa 3D, então as alturas das nuvens são
visuais, não físicas.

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
- **Página pública**: roda em **modo foco**, em tela cheia, com header e sidebar do site
  recolhidos e revelados pelo botão flutuante no canto superior direito. O painel de
  busca, filtros e lista **começa recolhido** e só abre pelo botão **Buscar lugares** no
  canto superior esquerdo (o `X` do cabeçalho o recolhe). Busca, filtros e lista **não
  dependem do zoom** — continuam mostrando todos os pinos. Clicar num resultado (ou abrir
  `?lugar=<id>`) voa para o pino com zoom `max(3,2, minZoom + 0,5)` e o pino selecionado
  fica sempre visível. O bloco de controles mostra o zoom atual (ex.: `2,8×`) e a faixa
  (`Região`).
- **Sem WebGL**: o fallback estático ignora o LOD e mostra todos os pinos e textos.

## Textura do planeta

- Arte master atual: `docs/atlas/Mapa_para_a_Wiki V4.png` — equiretangular 2:1,
  8192×4096, sem rótulos/textos queimados, bordas esquerda/direita casando. As versões
  anteriores (`Mapa Segunda Versão.png` e `Mapa Primeira Versão.png`) continuam na pasta
  como referência. Os scripts de textura e prévia usam automaticamente o `Mapa*.png` mais
  recente de `docs/atlas` (pela data de modificação).
- As artes das camadas ficam em `docs/atlas/Filtros/` (`Relevo.png`, `Fronteiras.png`,
  `Rotas Mar.png`, `Placas Tectônicas.png`), no mesmo enquadramento 2:1 da textura master;
  as três primeiras têm transparência e a das placas tectônicas é uma arte opaca de corpo
  inteiro (o slider de opacidade controla o quanto ela cobre o mapa base).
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
  entre −85,0511° e +85,0511° de latitude e céu escuro. O canvas é transparente e o campo
  de estrelas aparece pelo CSS `.atlas-space`. A atmosfera nativa do MapLibre fica
  desligada (`atmosphere-blend: 0`) para não lavar o mapa; o `light` do estilo usa o mesmo
  vetor de luz da iluminação, preso à câmera (`anchor: 'viewport'`).
- **Iluminação presa à câmera (`src/lib/atlasLighting.js`):** o sol fica junto à câmera,
  um pouco acima e à esquerda, então o lado visível está sempre de “dia” e uma sombra suave
  acompanha o giro na borda direita/baixo-direita, no estilo Google Earth. É uma camada
  `custom` do MapLibre (`atlas-lighting`, `renderingMode: '3d'`) desenhada com a mesma
  matriz do globo: a primeira passada escurece o framebuffer (preto com alfa
  pré-multiplicado) cobrindo textura base, camadas raster e a atmosfera, somando na mesma
  passada o **espalhamento atmosférico interno** (Rayleigh azul + Mie quente perto do sol,
  `ATLAS_SCATTERING_DEFAULTS`); a segunda desenha um halo de atmosfera aditivo em espaço de
  tela, mais forte do lado do sol. Pinos, textos, card e
  controles são HTML por cima do canvas e não recebem sombreamento. A iluminação é aplicada
  só em runtime — não é gravada na textura nem nas artes das camadas — e o fallback sem
  WebGL não muda. A camada entra automaticamente em `createAtlasMap` (`style.load`/`load`)
  e `syncAtlasLayers` insere/move as camadas raster antes dela (e antes da atmosfera).
- O worker do MapLibre é apontado explicitamente (`setWorkerUrl`) com o arquivo empacotado
  pelo Vite (`maplibre-gl-worker.mjs?url`), funcionando em dev e no build.
- **Pinos são marcadores HTML** (`.atlas-pin`), com ícone SVG inline, cor do tipo, rótulo
  ao passar o mouse/Selecionar e `opacityWhenCovered: 0` (ficam invisíveis e sem clique
  atrás do globo). O card do lugar é da própria aplicação, não um popup do MapLibre.
- **Textos do mapa** são marcadores HTML (`.atlas-label`) ancorados no centro da
  coordenada, com o mesmo `opacityWhenCovered: 0`; ficam em `z-index` abaixo dos pinos.
- **Camadas de imagem** são fontes `image`/raster do MapLibre (ids `atlas-layer-*`)
  adicionadas acima da textura base por `syncAtlasLayers`, abaixo de `atlas-lighting`, na
  ordem de `order`, com `raster-opacity` igual à opacidade da sessão (ou à padrão) e
  `raster-fade-duration: 0`. São removidas do mapa quando desligadas e recarregadas quando
  a imagem muda.
- **Relevo 3D** é reconciliado pelo mesmo `syncAtlasLayers`: quando ativo (e com WebGL2),
  cria as fontes `raster-dem` `atlas-relief-dem-terrain` e `atlas-relief-dem-color`, as
  camadas `atlas-relief-color` (`color-relief`) e `atlas-relief-shade` (`hillshade`) e aplica
  `setTerrain({ source, exaggeration })` com o exagero visual da faixa de zoom (40×–160×)
  dividido por `ATLAS_RELIEF_HEIGHT_SCALE` (32) — 1,25 no globo e 5 no zoom local; um
  listener de `zoom` só chama `setTerrain` de novo ao cruzar uma faixa. A opacidade da
  camada controla tanto o `color-relief-opacity` quanto o alfa do `hillshade`. Ao desligar
  (ou em falha), o terreno é removido antes das fontes e as camadas `atlas-relief-*` saem
  do mapa.
- O painel de busca/filtros/lista começa recolhido em qualquer tela. Em telas largas, ao
  abri-lo o globo é centralizado no espaço à direita (`map.setPadding({ left: 352 })`) e
  volta ao centro ao recolher; no celular o painel também recolhe ao escolher um pino e,
  enquanto está aberto, os controles do globo e a dica inferior ficam ocultos.
- Clique no vazio ou `Esc` fecha o card (os popovers da atmosfera e das camadas são
  fechados primeiro, um por vez). Os controles de zoom, o botão **3D** (só com o
  relevo 3D ativo) e “voltar à visão inicial” ficam no canto inferior direito, com o
  indicador `zoom × faixa` acima dos botões, o botão flutuante de camadas e o da
  atmosfera logo acima deles. Cada frame do worker de clima dispara um repaint para as
  nuvens avançarem, e o zoom re-sincroniza as camadas da atmosfera (o exagero do relevo
  muda por faixa).
- A visibilidade dos pinos e textos é recalculada em `requestAnimationFrame` a cada
  `move`/`resize` do mapa (`onMapMove` + `applyAtlasLod` em `src/lib/atlasMap.js`).
- **Sem WebGL**: a página mostra o mapa estático (`valenmor-preview.webp`) com as camadas
  ativas empilhadas por cima dele, os pinos posicionados em Mercator
  (`latLonToMercator`) e os textos, mantendo busca, filtros, lista, card e o controle de
  camadas. A atmosfera simulada não existe no fallback (precisa de WebGL e de Web Worker).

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
- “Nova camada” abre o formulário de uma imagem sobre o globo ou de relevo 3D: nome,
  descrição, **Modo de renderização** (`Imagem sobreposta` ou `Relevo 3D (terreno)`),
  caminho da imagem (com sugestões do manifesto `atlasLayerFiles.json`; no modo 3D é a
  imagem de reserva), opacidade padrão (slider de 5% a 100%, padrão 70%), ordem de
  empilhamento e “Ativar por padrão”. A prévia aparece no próprio globo enquanto você
  digita, com a opacidade do rascunho — inclusive o terreno 3D com `setTerrain` — e
  também no formulário; sem WebGL, a prévia aparece empilhada sobre o mapa estático.
  Não há upload dinâmico para camadas — o arquivo vem do repositório via
  `scripts/prepare-atlas-layer.mjs` (e o relevo 3D via `scripts/prepare-atlas-relief.mjs`).
- A lista lateral tem abas **Pinos**, **Textos** e **Camadas**, cada uma com busca
  própria; clicar abre o item para edição. Cada pino/texto mostra o limiar de zoom (ex.:
  `Cidade · ≥ 2,8`) e cada camada mostra opacidade e ordem (ex.: `60% · ordem 1`).
  `?camada=<id>` abre uma camada existente.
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

As regras de `places`, `labels`, `layers` e `atlas` (leitura pública, escrita apenas do
admin) estão em `firestore.rules`. Para publicar:

```powershell
firebase deploy --only firestore:rules --project universe-wiki
```

## Testes

```powershell
node scripts/test-geo.mjs     # validação, coordenadas, Mercator, busca, filtros, contagem, textos e minZoom
node scripts/test-lod.mjs     # faixas de zoom, limiares padrão, prioridades e anti-colisão
node scripts/test-layers.mjs  # slug, validação, opacidade, ordem, padrões e busca das camadas
node scripts/test-lighting.mjs # vetor de luz, matrizes, malha, sombra e projeção do halo
node scripts/test-relief.mjs  # rampa, alturas, Terrain-RGB, camadas do relevo e tiles DEM gerados
node scripts/test-climate.mjs # simulação de clima: física, advecção, quantização e assets
node scripts/test-atmosphere.mjs # atmosfera visual: raios, densidades, texturas, scattering e setas
npm run build                 # gera o bundle (Atlas e ManageAtlas em chunks separados)
```
