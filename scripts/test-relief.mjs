// ─── Teste do relevo 3D do Atlas (shared/atlasRelief.js + src/lib) ──────────
// Uso:  node scripts/test-relief.mjs

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import {
  ATLAS_RELIEF_PALETTE, ATLAS_RELIEF_BAND_ELEVATIONS, ATLAS_RELIEF_BAND_THRESHOLDS,
  ATLAS_RELIEF_OCEAN_CUTOFF, ATLAS_RELIEF_EXAGGERATION,
  ATLAS_RELIEF_DEM_TILE_SIZE, ATLAS_RELIEF_DEM_MIN_ZOOM, ATLAS_RELIEF_DEM_MAX_ZOOM,
  ATLAS_RELIEF_DEM_URL, ATLAS_RELIEF_HILLSHADE,
  buildReliefColorReliefStops, buildReliefColorReliefExpression,
  buildReliefHillshadePaint, bandForReliefElevation,
  encodeTerrainRgb, decodeTerrainRgb,
} from '../shared/atlasRelief.js'
import {
  ATLAS_RELIEF_COLOR_LAYER_ID, ATLAS_RELIEF_SHADE_LAYER_ID,
  ATLAS_RELIEF_TERRAIN_SOURCE_ID, ATLAS_RELIEF_COLOR_SOURCE_ID,
  ATLAS_RELIEF_SOURCE_PREFIX, ATLAS_RELIEF_LAYER_IDS,
  reliefDemSourceSpec, reliefColorLayerSpec, reliefShadeLayerSpec, reliefTerrainSpec,
  supportsReliefTerrain, isAtlasReliefStackLayerId,
} from '../src/lib/atlasRelief.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps

console.log('\n== rampa e alturas ==')
{
  const expected = ['#B1FF82', '#FEF381', '#FFD85F', '#FFB631', '#FD8025', '#D96C2C', '#A65432', '#734124', '#42281A', '#191A1A']
  check('rampa exata na ordem pedida', JSON.stringify(ATLAS_RELIEF_PALETTE) === JSON.stringify(expected), JSON.stringify(ATLAS_RELIEF_PALETTE))
  check('10 faixas de elevação crescentes', ATLAS_RELIEF_BAND_ELEVATIONS.length === 10 && ATLAS_RELIEF_BAND_ELEVATIONS.every((v, i, a) => i === 0 || v > a[i - 1]))
  check('9 limiares crescentes', ATLAS_RELIEF_BAND_THRESHOLDS.length === 9 && ATLAS_RELIEF_BAND_THRESHOLDS.every((v, i, a) => i === 0 || v > a[i - 1]))
  check('primeira faixa começa acima do corte de oceano', ATLAS_RELIEF_BAND_ELEVATIONS[0] > ATLAS_RELIEF_OCEAN_CUTOFF && ATLAS_RELIEF_BAND_ELEVATIONS[0] === 40)
  const peakRatio = ATLAS_RELIEF_BAND_ELEVATIONS.at(-1) * ATLAS_RELIEF_EXAGGERATION / 6371000
  check('pico perto de 0,8% do raio do globo', peakRatio > 0.007 && peakRatio < 0.009, peakRatio.toFixed(5))
  check('classificação por elevação', bandForReliefElevation(-10) === -1 && bandForReliefElevation(0) === -1
    && bandForReliefElevation(ATLAS_RELIEF_OCEAN_CUTOFF) === 0 && bandForReliefElevation(40) === 0
    && bandForReliefElevation(85) === 1 && bandForReliefElevation(1495) === 9 && bandForReliefElevation(1640) === 9)
}

console.log('\n== expressão color-relief ==')
{
  const expr = buildReliefColorReliefExpression()
  check('expressão é interpolação linear por elevação', expr[0] === 'interpolate' && expr[1][0] === 'linear' && expr[2][0] === 'elevation')
  const stops = buildReliefColorReliefStops()
  const elevations = stops.filter((_, i) => i % 2 === 0)
  const colors = stops.filter((_, i) => i % 2 === 1)
  check('stops estritamente crescentes', elevations.every((v, i) => i === 0 || v > elevations[i - 1]), elevations.join(','))
  check('primeiro stop transparente (oceano)', colors[0] === 'rgba(0, 0, 0, 0)' && colors[1] === 'rgba(0, 0, 0, 0)')
  check('todas as 10 cores exatas aparecem', ATLAS_RELIEF_PALETTE.every(color => colors.includes(color)))
  const idx = ATLAS_RELIEF_PALETTE.map(color => colors.indexOf(color))
  check('cores aparecem na ordem da rampa', idx.every((v, i) => i === 0 || v > idx[i - 1]), idx.join(','))
  check('transição entre faixas é curta (0,05 m)', (() => {
    for (let k = 0; k < ATLAS_RELIEF_BAND_THRESHOLDS.length; k += 1) {
      const t = ATLAS_RELIEF_BAND_THRESHOLDS[k]
      const at = elevations.indexOf(t)
      if (at < 1 || !approx(elevations[at - 1], t - 0.05)) return false
      if (colors[at] !== ATLAS_RELIEF_PALETTE[k + 1] || colors[at - 1] !== ATLAS_RELIEF_PALETTE[k]) return false
    }
    return true
  })())
  check('resolução 100% na interpolação', expr[expr.length - 1] === ATLAS_RELIEF_PALETTE.at(-1))
  check('cada chamada devolve nova expressão', buildReliefColorReliefExpression() !== expr)
}

console.log('\n== codificação Terrain-RGB ==')
{
  for (const elevation of [0, 10, 40, 85, 370, 1640]) {
    const [r, g, b] = encodeTerrainRgb(elevation)
    check(`ida e volta ${elevation} m`, approx(decodeTerrainRgb(r, g, b), elevation, 0.05), `${r},${g},${b}`)
  }
  check('0 m codifica em RGB válido', encodeTerrainRgb(0).join(',') === '1,134,160')
  check('oceano 0 m fica abaixo do corte', bandForReliefElevation(decodeTerrainRgb(...encodeTerrainRgb(0))) === -1)
  check('topo 1640 m fica na faixa 9', bandForReliefElevation(decodeTerrainRgb(...encodeTerrainRgb(1640))) === 9)
}

console.log('\n== hillshade e camadas ==')
{
  const paint = buildReliefHillshadePaint(1)
  check('hillshade alinhado à luz superior-esquerda', paint['hillshade-illumination-direction'] === 315 && paint['hillshade-illumination-anchor'] === 'viewport')
  check('alfa do hillshade em opacidade 1', paint['hillshade-shadow-color'] === 'rgba(8, 14, 24, 0.36)' && paint['hillshade-highlight-color'] === 'rgba(255, 248, 224, 0.22)', JSON.stringify(paint))
  const half = buildReliefHillshadePaint(0.5)
  check('alfa do hillshade proporcional à opacidade', half['hillshade-shadow-color'] === 'rgba(8, 14, 24, 0.18)' && half['hillshade-highlight-color'] === 'rgba(255, 248, 224, 0.11)', JSON.stringify(half))
  check('accent transparente', paint['hillshade-accent-color'] === 'rgba(0, 0, 0, 0)')
  check('exagero do hillshade definido', paint['hillshade-exaggeration'] === ATLAS_RELIEF_HILLSHADE.exaggeration)
  check('opacidade limitada a 0..1', buildReliefHillshadePaint(5)['hillshade-shadow-color'].endsWith('0.36)') && buildReliefHillshadePaint(-1)['hillshade-shadow-color'].endsWith('0)'))

  const source = reliefDemSourceSpec()
  check('fonte raster-dem', source.type === 'raster-dem' && source.encoding === 'mapbox' && source.tileSize === ATLAS_RELIEF_DEM_TILE_SIZE && source.tileSize === 512)
  check('fonte usa a URL e os zooms configurados', source.tiles[0] === ATLAS_RELIEF_DEM_URL && source.minzoom === ATLAS_RELIEF_DEM_MIN_ZOOM && source.maxzoom === ATLAS_RELIEF_DEM_MAX_ZOOM)
  check('URL dos tiles em /atlas/relief-dem', ATLAS_RELIEF_DEM_URL === '/atlas/relief-dem/{z}/{x}/{y}.webp')
  const color = reliefColorLayerSpec(0.6)
  check('camada color-relief', color.id === ATLAS_RELIEF_COLOR_LAYER_ID && color.type === 'color-relief' && color.source === ATLAS_RELIEF_COLOR_SOURCE_ID && color.paint['color-relief-opacity'] === 0.6)
  check('color-relief usa a expressão da rampa', JSON.stringify(color.paint['color-relief-color']) === JSON.stringify(buildReliefColorReliefExpression()))
  const shade = reliefShadeLayerSpec(0.6)
  check('camada hillshade', shade.id === ATLAS_RELIEF_SHADE_LAYER_ID && shade.type === 'hillshade' && shade.source === ATLAS_RELIEF_COLOR_SOURCE_ID && shade.paint['hillshade-shadow-color'].endsWith('0.216)'))
  check('ordem color-relief antes do hillshade', ATLAS_RELIEF_LAYER_IDS.join(',') === 'atlas-relief-color,atlas-relief-shade')
  check('só a camada 3D é reconhecida na pilha', isAtlasReliefStackLayerId(ATLAS_RELIEF_COLOR_LAYER_ID) && isAtlasReliefStackLayerId(ATLAS_RELIEF_SHADE_LAYER_ID) && !isAtlasReliefStackLayerId('atlas-layer-relevo'))
  const terrain = reliefTerrainSpec()
  check('terreno usa fonte própria e exagero configurado', terrain.source === ATLAS_RELIEF_TERRAIN_SOURCE_ID && terrain.source !== ATLAS_RELIEF_COLOR_SOURCE_ID && terrain.exaggeration === ATLAS_RELIEF_EXAGGERATION)
  check('prefixo das fontes do relevo', ATLAS_RELIEF_TERRAIN_SOURCE_ID.startsWith(ATLAS_RELIEF_SOURCE_PREFIX) && ATLAS_RELIEF_COLOR_SOURCE_ID.startsWith(ATLAS_RELIEF_SOURCE_PREFIX))
  check('detecta WebGL2', supportsReliefTerrain({ getCanvas: () => ({ getContext: id => (id === 'webgl2' ? {} : null) }) }))
  check('sem WebGL2 cai para o plano', !supportsReliefTerrain({ getCanvas: () => ({ getContext: () => null }) }) && !supportsReliefTerrain({}) && !supportsReliefTerrain(null))
  check('erro ao consultar contexto não quebra', !supportsReliefTerrain({ getCanvas: () => { throw new Error('x') } }))
}

console.log('\n== tiles gerados ==')
{
  const dir = 'public/atlas/relief-dem'
  check('pasta de tiles existe', fs.existsSync(dir))
  let count = 0
  let bytes = 0
  let missing = 0
  for (let z = ATLAS_RELIEF_DEM_MIN_ZOOM; z <= ATLAS_RELIEF_DEM_MAX_ZOOM; z += 1) {
    const n = 2 ** z
    for (let x = 0; x < n; x += 1) {
      for (let y = 0; y < n; y += 1) {
        const file = path.join(dir, String(z), String(x), `${y}.webp`)
        if (fs.existsSync(file)) {
          count += 1
          bytes += fs.statSync(file).size
        } else missing += 1
      }
    }
  }
  check('pirâmide completa z0–z4 (341 tiles)', count === 341 && missing === 0, `${count} presentes, ${missing} ausentes`)
  check('tamanho total razoável (< 10 MB)', bytes > 0 && bytes < 10 * 1024 * 1024, `${(bytes / 1024 / 1024).toFixed(2)} MB`)

  const file = path.join(dir, '4', '2', '6.webp') // tile costeiro com formações médias
  if (fs.existsSync(file)) {
    const meta = await sharp(file).metadata()
    check('tile z4 2/6 tem 512×512 e 3 canais', meta.width === 512 && meta.height === 512 && meta.channels === 3, `${meta.width}×${meta.height} ${meta.channels}`)
    const { data } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
    let landPixels = 0
    let oceanPixels = 0
    let badElevation = 0
    let topBand = 0
    let firstLandRgb = null
    for (let i = 0; i < data.length; i += 3) {
      const elevation = decodeTerrainRgb(data[i], data[i + 1], data[i + 2])
      if (elevation < 1) oceanPixels += 1
      else {
        landPixels += 1
        if (elevation < 39.9 || elevation > 1640.1) badElevation += 1
        topBand = Math.max(topBand, bandForReliefElevation(elevation))
        if (!firstLandRgb) firstLandRgb = [data[i], data[i + 1], data[i + 2]]
      }
    }
    check('tile costeiro tem terra e oceano', landPixels > 0 && oceanPixels > 0, `terra ${landPixels}, oceano ${oceanPixels}`)
    check('elevações decodificadas ficam entre 40 e 1640 m', badElevation === 0, `${badElevation} fora da faixa`)
    check('há formações altas na amostra', topBand >= 2, `faixa máxima ${topBand}`)
    check('terra tem RGB Terrain-RGB preservado sem perda', !!firstLandRgb, JSON.stringify(firstLandRgb))
  } else {
    check('tile z4 2/6 existe', false)
  }

  const oceanFile = path.join(dir, '4', '0', '0.webp') // tile só de oceano
  if (fs.existsSync(oceanFile)) {
    const { data } = await sharp(oceanFile).raw().toBuffer({ resolveWithObject: true })
    let nonOcean = 0
    for (let i = 0; i < data.length; i += 3) {
      if (decodeTerrainRgb(data[i], data[i + 1], data[i + 2]) > 0.05) nonOcean += 1
    }
    check('tile de oceano fica todo em 0 m', nonOcean === 0, `${nonOcean} pixels de terra`)
  } else {
    check('tile oceânico z4 0/0 existe', false)
  }

  // Alinhamento entre a arte equiretangular e os tiles Mercator: amostra uma
  // grade de pontos do mundo, converte para o pixel do tile z2 e confere se a
  // máscara terra/oceano bate com o canal alfa da arte (sem espelhar nem torcer).
  const z2 = 2
  const n2 = 2 ** z2
  const tiles2 = new Map()
  for (let x = 0; x < n2; x += 1) {
    for (let y = 0; y < n2; y += 1) {
      const f = path.join(dir, String(z2), String(x), `${y}.webp`)
      const raw = await sharp(f).raw().toBuffer()
      tiles2.set(`${x},${y}`, raw)
    }
  }
  const src = await sharp('docs/atlas/Filtros/Relevo.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  let compared = 0
  let mismatches = 0
  const maxLat = 80
  for (let lat = -maxLat; lat <= maxLat; lat += 1.25) {
    for (let lon = -180; lon < 180; lon += 1.25) {
      const sx = Math.min(src.info.width - 1, Math.floor((lon + 180) / 360 * src.info.width))
      const sy = Math.min(src.info.height - 1, Math.floor((90 - lat) / 180 * src.info.height))
      const sourceLand = src.data[(sy * src.info.width + sx) * 4 + 3] >= 128
      const latRad = lat * Math.PI / 180
      const mercX = (lon + 180) / 360
      const mercY = (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2
      const tx = Math.max(0, Math.min(n2 - 1, Math.floor(mercX * n2)))
      const ty = Math.max(0, Math.min(n2 - 1, Math.floor(mercY * n2)))
      const px = Math.max(0, Math.min(511, Math.floor((mercX * n2 - tx) * 512)))
      const py = Math.max(0, Math.min(511, Math.floor((mercY * n2 - ty) * 512)))
      const raw = tiles2.get(`${tx},${ty}`)
      const o = (py * 512 + px) * 3
      const tileLand = decodeTerrainRgb(raw[o], raw[o + 1], raw[o + 2]) >= 1
      compared += 1
      if (tileLand !== sourceLand) mismatches += 1
    }
  }
  check('tiles Mercator alinham com a arte (terra/oceano)', compared > 10000 && mismatches / compared < 0.03, `${mismatches}/${compared} divergentes (${(100 * mismatches / compared).toFixed(2)}%)`)
}

console.log('')
if (failures > 0) {
  console.log(`${failures} teste(s) falharam.`)
  process.exit(1)
}
console.log('Todos os testes do relevo 3D passaram.')
