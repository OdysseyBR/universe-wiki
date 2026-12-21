// ─── Teste do relevo 3D do Atlas (shared/atlasRelief.js + src/lib) ──────────
// Uso:  node scripts/test-relief.mjs

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import {
  ATLAS_RELIEF_PALETTE, ATLAS_RELIEF_BAND_ELEVATIONS, ATLAS_RELIEF_BAND_THRESHOLDS,
  ATLAS_RELIEF_OCEAN_CUTOFF, ATLAS_RELIEF_BAND_MARGIN, ATLAS_RELIEF_HEIGHT_SCALE,
  ATLAS_RELIEF_EXAGGERATION_STEPS, reliefExaggerationForZoom, reliefTerrainExaggerationForZoom,
  ATLAS_RELIEF_DEM_TILE_SIZE, ATLAS_RELIEF_DEM_MIN_ZOOM, ATLAS_RELIEF_DEM_MAX_ZOOM,
  ATLAS_RELIEF_DEM_URL, ATLAS_RELIEF_HILLSHADE, ATLAS_RELIEF_DEM_STOP_GAP,
  buildReliefColorReliefStops, buildReliefColorReliefExpression,
  buildReliefHillshadePaint, bandForReliefElevation,
  encodeTerrainRgb, decodeTerrainRgb, reliefDemElevation, reliefNominalElevation,
} from '../shared/atlasRelief.js'
import {
  ATLAS_RELIEF_COLOR_LAYER_ID, ATLAS_RELIEF_SHADE_LAYER_ID,
  ATLAS_RELIEF_TERRAIN_SOURCE_ID, ATLAS_RELIEF_COLOR_SOURCE_ID,
  ATLAS_RELIEF_SOURCE_PREFIX, ATLAS_RELIEF_LAYER_IDS,
  reliefDemSourceSpec, reliefColorLayerSpec, reliefShadeLayerSpec, reliefTerrainSpec,
  updateAtlasReliefTerrainExaggeration,
  supportsReliefTerrain, isAtlasReliefStackLayerId,
} from '../src/lib/atlasRelief.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps
const GLOBE_RADIUS = 6371000

console.log('\n== rampa e alturas ==')
{
  const expected = ['#B1FF82', '#FEF381', '#FFD85F', '#FFB631', '#FD8025', '#D96C2C', '#A65432', '#734124', '#42281A', '#191A1A']
  check('rampa exata na ordem pedida', JSON.stringify(ATLAS_RELIEF_PALETTE) === JSON.stringify(expected), JSON.stringify(ATLAS_RELIEF_PALETTE))
  check('10 faixas de elevação crescentes', ATLAS_RELIEF_BAND_ELEVATIONS.length === 10 && ATLAS_RELIEF_BAND_ELEVATIONS.every((v, i, a) => i === 0 || v > a[i - 1]))
  check('9 limiares crescentes', ATLAS_RELIEF_BAND_THRESHOLDS.length === 9 && ATLAS_RELIEF_BAND_THRESHOLDS.every((v, i, a) => i === 0 || v > a[i - 1]))
  check('primeira faixa começa acima do corte de oceano', ATLAS_RELIEF_BAND_ELEVATIONS[0] > ATLAS_RELIEF_OCEAN_CUTOFF && ATLAS_RELIEF_BAND_ELEVATIONS[0] === 40)
  check('margem de segurança cabe na primeira faixa', ATLAS_RELIEF_BAND_MARGIN > 0 && ATLAS_RELIEF_OCEAN_CUTOFF + ATLAS_RELIEF_BAND_MARGIN < ATLAS_RELIEF_BAND_THRESHOLDS[0])
  check('escala do DEM em 32×', ATLAS_RELIEF_HEIGHT_SCALE === 32)
  check('conversão nominal ↔ DEM ida e volta', approx(reliefNominalElevation(reliefDemElevation(370)), 370, 1e-9))

  const globeExag = reliefExaggerationForZoom(1.45)
  const localExag = reliefExaggerationForZoom(7)
  check('exagero do globo em 40×', globeExag === 40 && reliefExaggerationForZoom(0.65) === 40 && reliefExaggerationForZoom(2) === 40)
  check('exagero local entre 140× e 160×', localExag >= 140 && localExag <= 160 && reliefExaggerationForZoom(4) === 140 && reliefExaggerationForZoom(6.5) === 160)
  check('faixas de exagero crescentes e cobrindo todo o zoom', ATLAS_RELIEF_EXAGGERATION_STEPS.every((step, i, a) => (i === 0 || step.exaggeration > a[i - 1].exaggeration) && step.maxZoom > (i === 0 ? -Infinity : a[i - 1].maxZoom)))
  check('exagero do MapLibre divide pela escala do DEM', approx(reliefTerrainExaggerationForZoom(1.45) * ATLAS_RELIEF_HEIGHT_SCALE, globeExag) && approx(reliefTerrainExaggerationForZoom(7) * ATLAS_RELIEF_HEIGHT_SCALE, localExag))
  const peakRatio = ATLAS_RELIEF_BAND_ELEVATIONS.at(-1) * globeExag / GLOBE_RADIUS
  check('pico do globo perto de 1% do raio', peakRatio > 0.009 && peakRatio < 0.011, peakRatio.toFixed(5))
  const localRatio = ATLAS_RELIEF_BAND_ELEVATIONS.at(-1) * localExag / GLOBE_RADIUS
  check('pico local perto de 4% do raio', localRatio > 0.038 && localRatio < 0.043, localRatio.toFixed(5))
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
  check('corte do oceano no domínio do DEM', elevations.indexOf(reliefDemElevation(ATLAS_RELIEF_OCEAN_CUTOFF)) >= 0)
  check('todas as 10 cores exatas aparecem', ATLAS_RELIEF_PALETTE.every(color => colors.includes(color)))
  const idx = ATLAS_RELIEF_PALETTE.map(color => colors.indexOf(color))
  check('cores aparecem na ordem da rampa', idx.every((v, i) => i === 0 || v > idx[i - 1]), idx.join(','))
  check('transição entre faixas é curta (folga 0,2 m do DEM)', (() => {
    for (let k = 0; k < ATLAS_RELIEF_BAND_THRESHOLDS.length; k += 1) {
      const t = reliefDemElevation(ATLAS_RELIEF_BAND_THRESHOLDS[k])
      const at = elevations.indexOf(t)
      if (at < 1 || !approx(elevations[at - 1], t - ATLAS_RELIEF_DEM_STOP_GAP)) return false
      if (colors[at] !== ATLAS_RELIEF_PALETTE[k + 1] || colors[at - 1] !== ATLAS_RELIEF_PALETTE[k]) return false
    }
    return true
  })())
  check('resolução 100% na interpolação', expr[expr.length - 1] === ATLAS_RELIEF_PALETTE.at(-1))
  check('cada chamada devolve nova expressão', buildReliefColorReliefExpression() !== expr)
}

console.log('\n== codificação Terrain-RGB ==')
{
  for (const nominal of [0, 10, 40, 85, 370, 1640]) {
    const elevation = reliefDemElevation(nominal)
    const [r, g, b] = encodeTerrainRgb(elevation)
    check(`ida e volta ${nominal} m nominais`, approx(decodeTerrainRgb(r, g, b), elevation, 0.05), `${r},${g},${b}`)
  }
  check('0 m codifica em RGB válido', encodeTerrainRgb(0).join(',') === '1,134,160')
  check('oceano 0 m fica abaixo do corte', bandForReliefElevation(decodeTerrainRgb(...encodeTerrainRgb(0))) === -1)
  const top = decodeTerrainRgb(...encodeTerrainRgb(reliefDemElevation(1640)))
  check('topo 1640 m fica na faixa 9', bandForReliefElevation(reliefNominalElevation(top)) === 9)
}

console.log('\n== hillshade e camadas ==')
{
  const paint = buildReliefHillshadePaint(1)
  check('hillshade alinhado à luz superior-esquerda', paint['hillshade-illumination-direction'] === 315 && paint['hillshade-illumination-anchor'] === 'viewport')
  check('alfa do hillshade em opacidade 1', paint['hillshade-shadow-color'] === 'rgba(8, 14, 24, 0.55)' && paint['hillshade-highlight-color'] === 'rgba(255, 248, 224, 0.32)', JSON.stringify(paint))
  const half = buildReliefHillshadePaint(0.5)
  check('alfa do hillshade proporcional à opacidade', half['hillshade-shadow-color'] === 'rgba(8, 14, 24, 0.275)' && half['hillshade-highlight-color'] === 'rgba(255, 248, 224, 0.16)', JSON.stringify(half))
  check('accent transparente', paint['hillshade-accent-color'] === 'rgba(0, 0, 0, 0)')
  check('exagero do hillshade definido', paint['hillshade-exaggeration'] === ATLAS_RELIEF_HILLSHADE.exaggeration && paint['hillshade-exaggeration'] === 1)
  check('opacidade limitada a 0..1', buildReliefHillshadePaint(5)['hillshade-shadow-color'].endsWith('0.55)') && buildReliefHillshadePaint(-1)['hillshade-shadow-color'].endsWith('0)'))

  const source = reliefDemSourceSpec()
  check('fonte raster-dem', source.type === 'raster-dem' && source.encoding === 'mapbox' && source.tileSize === ATLAS_RELIEF_DEM_TILE_SIZE && source.tileSize === 512)
  check('fonte usa a URL e os zooms configurados', source.tiles[0] === ATLAS_RELIEF_DEM_URL && source.minzoom === ATLAS_RELIEF_DEM_MIN_ZOOM && source.maxzoom === ATLAS_RELIEF_DEM_MAX_ZOOM)
  check('URL dos tiles em /atlas/relief-dem', ATLAS_RELIEF_DEM_URL === '/atlas/relief-dem/{z}/{x}/{y}.webp')
  const color = reliefColorLayerSpec(0.6)
  check('camada color-relief', color.id === ATLAS_RELIEF_COLOR_LAYER_ID && color.type === 'color-relief' && color.source === ATLAS_RELIEF_COLOR_SOURCE_ID && color.paint['color-relief-opacity'] === 0.6)
  check('color-relief usa a expressão da rampa', JSON.stringify(color.paint['color-relief-color']) === JSON.stringify(buildReliefColorReliefExpression()))
  const shade = reliefShadeLayerSpec(0.6)
  check('camada hillshade', shade.id === ATLAS_RELIEF_SHADE_LAYER_ID && shade.type === 'hillshade' && shade.source === ATLAS_RELIEF_COLOR_SOURCE_ID && shade.paint['hillshade-shadow-color'].endsWith('0.33)'))
  check('ordem color-relief antes do hillshade', ATLAS_RELIEF_LAYER_IDS.join(',') === 'atlas-relief-color,atlas-relief-shade')
  check('só a camada 3D é reconhecida na pilha', isAtlasReliefStackLayerId(ATLAS_RELIEF_COLOR_LAYER_ID) && isAtlasReliefStackLayerId(ATLAS_RELIEF_SHADE_LAYER_ID) && !isAtlasReliefStackLayerId('atlas-layer-relevo'))

  const globeTerrain = reliefTerrainSpec(1.45)
  check('terreno usa fonte própria', globeTerrain.source === ATLAS_RELIEF_TERRAIN_SOURCE_ID && globeTerrain.source !== ATLAS_RELIEF_COLOR_SOURCE_ID)
  check('terreno no globo com exagero 40× dividido pela escala', approx(globeTerrain.exaggeration, 40 / ATLAS_RELIEF_HEIGHT_SCALE))
  check('terreno local com exagero 160× dividido pela escala', approx(reliefTerrainSpec(7).exaggeration, 160 / ATLAS_RELIEF_HEIGHT_SCALE))

  const fakeMap = () => ({
    terrain: null,
    calls: 0,
    getTerrain() { return this.terrain },
    setTerrain(value) { this.terrain = value; this.calls += 1 },
  })
  const noForce = fakeMap()
  check('sem terreno ativo e sem force não mexe no mapa', updateAtlasReliefTerrainExaggeration(noForce, 1.45) === false && noForce.calls === 0)
  const map = fakeMap()
  check('force cria o terreno no zoom atual', updateAtlasReliefTerrainExaggeration(map, 1.45, { force: true }) === true && map.calls === 1 && approx(map.terrain.exaggeration, 40 / ATLAS_RELIEF_HEIGHT_SCALE))
  check('mesmo degrau de zoom não reaplica o terreno', updateAtlasReliefTerrainExaggeration(map, 1.9) === false && map.calls === 1)
  check('cruzar a faixa de zoom atualiza o exagero', updateAtlasReliefTerrainExaggeration(map, 2.5) === true && map.calls === 2 && approx(map.terrain.exaggeration, 75 / ATLAS_RELIEF_HEIGHT_SCALE))
  check('zoom local atualiza para 160×', updateAtlasReliefTerrainExaggeration(map, 7) === true && map.calls === 3 && approx(map.terrain.exaggeration, 160 / ATLAS_RELIEF_HEIGHT_SCALE))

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
  check('tamanho total razoável (< 30 MB)', bytes > 0 && bytes < 30 * 1024 * 1024, `${(bytes / 1024 / 1024).toFixed(2)} MB`)

  const maxNominal = ATLAS_RELIEF_BAND_ELEVATIONS.at(-1)
  const minLand = ATLAS_RELIEF_OCEAN_CUTOFF + ATLAS_RELIEF_BAND_MARGIN
  const file = path.join(dir, '4', '2', '6.webp') // tile costeiro com formações médias
  if (fs.existsSync(file)) {
    const meta = await sharp(file).metadata()
    check('tile z4 2/6 tem 512×512 e 3 canais', meta.width === 512 && meta.height === 512 && meta.channels === 3, `${meta.width}×${meta.height} ${meta.channels}`)
    const { data } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
    const heights = new Float64Array(512 * 512)
    let landPixels = 0
    let oceanPixels = 0
    let badElevation = 0
    let topBand = 0
    let intermediate = 0
    for (let i = 0, o = 0; i < heights.length; i += 1, o += 3) {
      const nominal = reliefNominalElevation(decodeTerrainRgb(data[o], data[o + 1], data[o + 2]))
      heights[i] = nominal
      if (nominal < ATLAS_RELIEF_OCEAN_CUTOFF) oceanPixels += 1
      else {
        landPixels += 1
        if (nominal < ATLAS_RELIEF_OCEAN_CUTOFF - 0.05 || nominal > maxNominal + 0.05) badElevation += 1
        topBand = Math.max(topBand, bandForReliefElevation(nominal))
        if (nominal > minLand && !ATLAS_RELIEF_BAND_ELEVATIONS.some(v => Math.abs(v - nominal) < 0.2)) intermediate += 1
      }
    }
    check('tile costeiro tem terra e oceano', landPixels > 0 && oceanPixels > 0, `terra ${landPixels}, oceano ${oceanPixels}`)
    check('elevações decodificadas ficam entre 0 e 1640 m nominais', badElevation === 0, `${badElevation} fora da faixa`)
    check('há formações altas na amostra', topBand >= 2, `faixa máxima ${topBand}`)
    check('heightmap é contínuo (poucos pixels presos às elevações das faixas)', intermediate / Math.max(1, landPixels) > 0.9, `${((100 * intermediate) / Math.max(1, landPixels)).toFixed(1)}% intermediários`)

    let interior = 0
    let flat = 0
    for (let y = 0; y < 511; y += 1) {
      for (let x = 0; x < 511; x += 1) {
        const i = y * 512 + x
        if (heights[i] < minLand || heights[i + 1] < minLand || heights[i + 512] < minLand) continue
        interior += 1
        if (Math.abs(heights[i] - heights[i + 1]) < 0.001 && Math.abs(heights[i] - heights[i + 512]) < 0.001) flat += 1
      }
    }
    check('quase nenhum pixel de terra tem gradiente zero', interior > 1000 && flat / interior < 0.02, `${flat}/${interior} planos (${((100 * flat) / Math.max(1, interior)).toFixed(1)}%)`)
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
      const tileLand = reliefNominalElevation(decodeTerrainRgb(raw[o], raw[o + 1], raw[o + 2])) >= ATLAS_RELIEF_OCEAN_CUTOFF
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
