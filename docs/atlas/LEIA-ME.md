# Textura do globo de Valenmor — guia de produção

Arquivos desta pasta:

| Arquivo | Para que serve |
| --- | --- |
| `template-textura-8192x4096.png` | **Overlay transparente** com a grade de referência. Abra no Photoshop como camada por cima da sua arte. |
| `template-textura-preview.png` | Prévia 2048×1024 do overlay sobre um fundo pergaminho. |
| `template-guia.png` | Folha de referência 2560×1600 com título, prévia e instruções. |
| `../../scripts/make-atlas-template.ps1` | Script que gera os três arquivos (PowerShell + System.Drawing). |
| `Mapa_para_a_Wiki V4.png` | Arte master atual do globo (8192×4096, equiretangular 2:1). |
| `Filtros/Relevo.png`, `Filtros/Fronteiras.png`, `Filtros/Rotas Mar.png`, `Filtros/Placas Tectônicas.png` | Artes das camadas sobrepostas ao globo (8192×4096, RGBA, 2:1). |
| `../../scripts/prepare-atlas-layer.mjs` | Converte uma arte de camada para WebP Mercator com transparência em `public/atlas/layers/`. |
| `../../scripts/prepare-atlas-relief.mjs` | Classifica `Filtros/Relevo.png` em elevações e gera a pirâmide DEM do relevo 3D em `public/atlas/relief-dem/`. |

## Ficha técnica

| Item | Valor |
| --- | --- |
| Projeção | Equiretangular (plate carrée), proporção **2:1** |
| Master | **8192 × 4096 px**, sRGB, 8 bits/canal, sem transparência na arte final |
| Versão web | **4096 × 2048 px** (MVP), JPG 85–90 ou WebP |
| Longitude | x = 0 → −180° · x = W/2 → 0° · x = W → +180° |
| Latitude | y = 0 → +90° · y = H/2 → 0° (Equador) · y = H → −90° |
| Escala | 8192: **22,76 px/grau** · 4096: **11,38 px/grau** |
| Equador | y = **2048** (8192) · y = **1024** (4096) |
| Meridiano central | x = **4096** (8192) · x = **2048** (4096) |
| Trópicos (±23,44°) | y ≈ **1514** e **2582** (8192) |
| Círculos polares (±66,56°) | y ≈ **533** e **3563** (8192) |
| Costura | borda esquerda e direita precisam casar perfeitamente |
| Polos | evitar detalhes acima de ±75°; topo/base viram um ponto no globo |
| Texto na arte | **nenhum** rótulo, nome, ícone, rosa dos ventos, escala ou legenda |

### Fórmulas

- `x = (longitude + 180) / 360 × largura`
- `y = (90 − latitude) / 180 × altura`

Exemplos em 8192×4096:

| Longitude | x | Latitude | y |
| --- | ---: | --- | ---: |
| −180° | 0 | +90° | 0 |
| −90° | 2048 | +66,56° | 533 |
| 0° | 4096 | +23,44° | 1514 |
| +90° | 6144 | 0° | 2048 |
| +180° | 8192 | −23,44° | 2582 |
| | | −66,56° | 3563 |
| | | −90° | 4096 |

## Como usar no Photoshop

1. Abra sua arte em **8192 × 4096 px** (ou 4096 × 2048 px).
2. `Arquivo → Incorporar` (ou arraste) o `template-textura-8192x4096.png` como camada superior.
3. Deixe a camada com **opacidade 30–50%** enquanto pinta; ela é só referência.
4. Use as linhas para posicionar continentes, climas e pontos de interesse.
5. **Oculte a camada do template antes de exportar.** Ela não faz parte da textura final.
6. Exporte a arte final como JPG (qualidade 85–90) ou PNG. Para o site, o ideal é subir também uma versão 4096×2048.

### Teste da costura

A borda esquerda (x=0, −180°) e a direita (x=8192, +180°) serão o mesmo ponto no globo.

1. No Photoshop: `Filtro → Outros → Deslocar`.
2. Deslocamento horizontal de **4096 px** (metade da largura) e vertical **0**, com **Repetir bordas**.
3. Corrija qualquer emenda visível no meio da imagem.
4. Desfaça o deslocamento (ou aplique o inverso) antes de continuar.

### Cuidados de arte

- Estilo pergaminho envelhecido, coerente com a wiki; costa nítida e continentes contrastados com o oceano.
- **Sem iluminação direcional, sombra ou brilho de borda pintados** — o site aplica sombra
  e halo de atmosfera em tempo real, presos à câmera, por cima da textura e das camadas
  raster (`atlas-lighting`). A arte deve ficar com luz o mais uniforme possível para a
  iluminação de runtime funcionar em qualquer giro do globo.
- **Sem nomes em inglês ou português "queimados"** na arte: todos os rótulos virão dos pinos/dados, em português e nítidos em qualquer zoom.
- A faixa avermelhada do template (acima de +75° e abaixo de −75°) é uma zona de distorção extrema; evite formas reconhecíveis ali. Use gelo/oceano suave.
- Deixe a **costura em mar aberto** e o **meridiano central (x=4096)** passando pelo continente principal, para o globo abrir numa vista bonita.

### Layout sugerido

Baseado no mapa atual, mas você pode ajustar:

- **Smaller Earth** a oeste: ~−140° a −70°.
- **Larger Land** no centro: ~−40° a +45° (o globo abre mostrando esse continente).
- **Middle Land** a leste: ~+55° a +135°.
- **Frozen Lands** suavemente nos extremos norte/sul.
- **Costura (±180°)** em mar aberto, no Grande Oceano.

## Camadas de imagem (Filtros)

As camadas de imagem (relevo plano, fronteiras, rotas marítimas…) são imagens
**sobrepostas** à textura do globo, exibidas pelo visitante no botão de camadas do
`/atlas` (o relevo 3D, que usa o mesmo `Relevo.png` como origem, tem a seção própria
abaixo). Requisitos da arte:

- **Equiretangular 2:1** (ex.: 8192×4096), no **mesmo enquadramento** da textura master
  (`Mapa_para_a_Wiki V4.png`), para as feições caírem sobre os mesmos continentes;
- **PNG ou WebP com canal alfa** (transparência): só as feições da camada aparecem; o
  resto precisa ficar transparente;
- bordas esquerda/direita casando no meridiano ±180°, como na textura base;
- evitar detalhes acima de ±75° de latitude (zona de distorção extrema do globo).

O MapLibre projeta as imagens em Mercator, então o script pré-distorce a arte e preserva
o alfa (amostragem com alfa pré-multiplicado, sem halos nas bordas). A saída fica em
`public/atlas/layers/<slug>.webp` (4096×2048) e o manifesto do editor
(`src/generated/atlasLayerFiles.json`) é atualizado:

```powershell
node scripts/prepare-atlas-layer.mjs "docs/atlas/Filtros/Relevo.png" relevo
node scripts/prepare-atlas-layer.mjs "docs/atlas/Filtros/Fronteiras.png" fronteiras
node scripts/prepare-atlas-layer.mjs "docs/atlas/Filtros/Rotas Mar.png" rotas-maritimas
node scripts/prepare-atlas-layer.mjs "docs/atlas/Filtros/Placas Tectônicas.png" placas-tectonicas
```

A arte das **Placas Tectônicas** é opaca (cobre o globo inteiro); por isso entra com
opacidade padrão de 70%, misturando as cores das placas ao mapa base e podendo ser
ajustada ou desligada no popover de camadas. As demais camadas usam fundo transparente
para deixar a textura aparecer entre as feições.

Depois de gerar o arquivo, cadastre/edite a camada em `/manage-atlas`, aba **Camadas**
(nome exibido, descrição, imagem `/atlas/layers/<slug>.webp`, opacidade padrão, ordem e
“Ativar por padrão”). Não há upload de camadas pelo editor: a imagem vem do repositório.

### Relevo 3D (pirâmide DEM)

A camada **Relevo 3D** é uma camada separada com `renderMode: 'relief3d'` que usa o
terreno nativo do MapLibre em vez de uma imagem sobreposta. Ela reaproveita
`Filtros/Relevo.png` (a mesma arte do relevo plano, que continua sendo a imagem de
reserva) e precisa de uma pirâmide de tiles **raster-dem Mercator**:

```powershell
node scripts/prepare-atlas-relief.mjs
```

- Lê `docs/atlas/Filtros/Relevo.png` (equiretangular 2:1, RGBA) e usa o canal alfa para
  separar oceano e terra;
- classifica as 10 faixas de cor da arte (`SOURCE_PALETTE` no script) nas elevações
  nominais de 40 m a 1.640 m (`shared/atlasRelief.js`), suaviza as alturas somente entre
  pixels de terra e mantém o oceano em 0 m (transparente na rampa do site);
- gera `public/atlas/relief-dem/{z}/{x}/{y}.webp` nos zooms 0–4, tiles de 512 px em WebP
  sem perda, codificação Terrain-RGB do Mapbox (341 tiles, cerca de 3,75 MB);
- as cores exatas da rampa (`#B1FF82` → … → `#191A1A`), o exagero do terreno (31×) e o
  sombreamento ficam em `shared/atlasRelief.js`; o site não pinta cores nos tiles.

No editor, escolha **Modo de renderização → Relevo 3D (terreno)** e informe
`/atlas/layers/relevo.webp` como imagem de reserva (usada na prévia do editor, em
navegadores sem WebGL2 e se os tiles DEM falharem). Se a arte de origem mudar de paleta,
atualize `SOURCE_PALETTE` no script antes de regerar os tiles; depois rode
`node scripts/test-relief.mjs` para conferir a pirâmide e o alinhamento com a arte.

## Regerar o template

```powershell
powershell -ExecutionPolicy Bypass -File scripts/make-atlas-template.ps1
```

O script não tem dependências externas além do .NET/System.Drawing do Windows.
