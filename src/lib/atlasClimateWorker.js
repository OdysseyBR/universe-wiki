// ─── Worker da simulação de clima do Atlas ──────────────────────────────────
// Carrega os assets de public/atlas/climate/, reconstrói a grade e o estado
// inicial (o mesmo usado no spin-up offline) e continua a evolução com
// `stepClimate` em tempo real acelerado (1× = 1 hora simulada por segundo).
// Envia ao thread principal texturas RGBA8 prontas para a WebGL e responde a
// consultas pontuais de clima/vento para o card do lugar.
//
// A comunicação é por mensagens simples:
//   recebe:  { type: 'setSpeed', speed } | { type: 'setPaused', paused }
//            { type: 'sample', requestId, lat, lon } | { type: 'recycle', buffer }
//   envia:   { type: 'ready', manifest, fieldTexture, climateTexture, windTexture }
//            { type: 'frame', fieldTexture, simDays } | { type: 'sample', ... }
//            { type: 'error', message }

import {
  ATLAS_CLIMATE_CELL_COUNT, ATLAS_CLIMATE_NLON, ATLAS_CLIMATE_NLAT,
  ATLAS_CLIMATE_GRID_VERSION,
  createClimateGrid, createClimateState, decodeStateBin, decodeClimateBin,
  dequantizeElevation, dequantizeWinds, stepClimate, sampleClimateAt,
  describeWindDirection,
} from '../../shared/atlasClimate.js'
import {
  encodeAtlasFieldTexture, encodeAtlasClimateTexture, encodeAtlasWindTexture,
} from '../../shared/atlasAtmosphere.js'

const CLIMATE_DIR = '/atlas/climate/'
const TICK_MS = 100
const MAX_ELAPSED_S = 0.25

let grid = null
let state = null
let climate = null
let winds = null
let scratch = null
let manifest = null
let simDays = 0
let speed = 1
let paused = false
let timer = 0
let lastTick = 0
let running = false
const freeBuffers = []

function postError(error) {
  const message = error?.message || String(error)
  self.postMessage({ type: 'error', message })
}

async function fetchGzipBuffer(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`falha ao buscar ${url} (${response.status})`)
  const compressed = await response.arrayBuffer()
  // O servidor pode entregar o `.gz` já com `Content-Encoding: gzip` (o Vite
  // dev faz isso), caso em que o navegador descompacta sozinho e o buffer chega
  // cru. Só passa pelo gunzip se o conteúdo ainda tiver a assinatura gzip.
  const bytes = new Uint8Array(compressed, 0, Math.min(2, compressed.byteLength))
  const isGzip = bytes[0] === 0x1f && bytes[1] === 0x8b
  if (!isGzip) return compressed
  if (typeof DecompressionStream !== 'function') {
    throw new Error('navegador sem suporte a DecompressionStream(gzip)')
  }
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

// Reaproveita os buffers que o thread principal devolve (transferência
// bidirecional). Sem nenhum disponível — o primeiro quadro, por exemplo —,
// aloca um novo; o thread principal recicla o quadro anterior a cada envio.
function takeBuffer() {
  for (let i = 0; i < freeBuffers.length; i += 1) {
    const buffer = freeBuffers[i]
    if (buffer.byteLength === ATLAS_CLIMATE_CELL_COUNT * 4) {
      freeBuffers.splice(i, 1)
      return buffer
    }
  }
  return new ArrayBuffer(ATLAS_CLIMATE_CELL_COUNT * 4)
}

function emitFrame() {
  const buffer = takeBuffer()
  if (!buffer) return
  const texture = new Uint8Array(buffer)
  const fresh = encodeAtlasFieldTexture(state, grid.elevation)
  texture.set(fresh)
  self.postMessage({ type: 'frame', fieldTexture: buffer, simDays }, [buffer])
}

function tick() {
  if (!running || paused) return
  const now = performance.now()
  const elapsed = Math.min(MAX_ELAPSED_S, Math.max(0, (now - lastTick) / 1000))
  lastTick = now
  const dtSeconds = elapsed * 3600 * speed
  if (!(dtSeconds > 0)) return
  try {
    stepClimate(grid, state, dtSeconds, { _scratch: scratch })
    simDays += dtSeconds / 86400
    emitFrame()
  } catch (error) {
    running = false
    if (timer) clearInterval(timer)
    timer = 0
    postError(error)
  }
}

function startLoop() {
  if (running) return
  running = true
  lastTick = performance.now()
  timer = setInterval(tick, TICK_MS)
}

async function init() {
  const manifestResponse = await fetch(`${CLIMATE_DIR}manifest.json`, { cache: 'no-store' })
  if (!manifestResponse.ok) throw new Error(`falha ao buscar o manifesto do clima (${manifestResponse.status})`)
  manifest = await manifestResponse.json()
  if (manifest?.version !== ATLAS_CLIMATE_GRID_VERSION) {
    throw new Error(`versão dos assets de clima incompatível (${manifest?.version})`)
  }
  if (manifest?.grid?.nlon !== ATLAS_CLIMATE_NLON || manifest?.grid?.nlat !== ATLAS_CLIMATE_NLAT) {
    throw new Error('grade dos assets de clima diferente da esperada')
  }
  const files = manifest.files || {}
  const [elevationBuf, windsBuf, stateBuf, climateBuf] = await Promise.all([
    fetchGzipBuffer(files.elevation || `${CLIMATE_DIR}elevation.bin.gz`),
    fetchGzipBuffer(files.winds || `${CLIMATE_DIR}winds.bin.gz`),
    fetchGzipBuffer(files.state || `${CLIMATE_DIR}state.bin.gz`),
    fetchGzipBuffer(files.climate || `${CLIMATE_DIR}climate.bin.gz`),
  ])
  const n = ATLAS_CLIMATE_CELL_COUNT
  if (elevationBuf.byteLength !== n * 2 || windsBuf.byteLength !== n * 4
    || stateBuf.byteLength !== n * 6 || climateBuf.byteLength !== n * 5) {
    throw new Error('tamanho dos binários de clima inesperado')
  }
  const elevation = dequantizeElevation(new Uint16Array(elevationBuf))
  winds = dequantizeWinds(new Int8Array(windsBuf))
  const initial = decodeStateBin(stateBuf, n)
  climate = decodeClimateBin(climateBuf, n)
  grid = createClimateGrid({
    elevation,
    u: winds.u,
    v: winds.v,
    uE: winds.uE,
    vN: winds.vN,
  })
  state = createClimateState(grid, initial)
  scratch = {
    deltaVapor: new Float32Array(n),
    deltaLow: new Float32Array(n),
    deltaHigh: new Float32Array(n),
  }
  simDays = Number(manifest?.spinup?.runtimeStartDays) || 0

  const fieldTexture = encodeAtlasFieldTexture(state, grid.elevation)
  const climateTexture = encodeAtlasClimateTexture(climate)
  const windTexture = encodeAtlasWindTexture(winds.u, winds.v)
  self.postMessage({
    type: 'ready',
    manifest,
    simDays,
    fieldTexture: fieldTexture.buffer,
    climateTexture: climateTexture.buffer,
    windTexture: windTexture.buffer,
  }, [fieldTexture.buffer, climateTexture.buffer, windTexture.buffer])
  startLoop()
}

self.onmessage = (event) => {
  const data = event.data || {}
  if (!data.type) return
  if (data.type === 'recycle') {
    if (data.buffer instanceof ArrayBuffer && data.buffer.byteLength === ATLAS_CLIMATE_CELL_COUNT * 4) {
      freeBuffers.push(data.buffer)
    }
    return
  }
  if (data.type === 'setSpeed') {
    const next = Number(data.speed)
    if (Number.isFinite(next) && next > 0) speed = Math.max(0.25, Math.min(8, next))
    return
  }
  if (data.type === 'setPaused') {
    paused = !!data.paused
    lastTick = performance.now()
    return
  }
  if (data.type === 'sample') {
    if (!climate || !winds) {
      self.postMessage({ type: 'sample', requestId: data.requestId, sample: null })
      return
    }
    try {
      const sample = sampleClimateAt(climate, winds.u, winds.v, data.lat, data.lon)
      self.postMessage({
        type: 'sample',
        requestId: data.requestId,
        sample: {
          precipAnnualMm: sample.precipAnnualMm,
          aridity: sample.aridity,
          coverLow: sample.coverLow,
          coverHigh: sample.coverHigh,
          cloudCover: sample.cloudCover,
          climateClass: {
            id: sample.climateClass.id,
            label: sample.climateClass.label,
            color: sample.climateClass.color,
          },
          windU: sample.windU,
          windV: sample.windV,
          windSpeed: sample.windSpeed,
          windDirectionDeg: sample.windDirectionDeg,
          windDirection: describeWindDirection(sample.windU, sample.windV),
        },
      })
    } catch (error) {
      // Uma consulta pontual inválida não pode derrubar a simulação inteira.
      console.warn('Atlas: falha ao amostrar o clima.', error)
      self.postMessage({ type: 'sample', requestId: data.requestId, sample: null })
    }
    return
  }
  if (data.type === 'init') {
    init().catch(error => {
      console.error('Atlas: falha ao iniciar o clima simulado.', error)
      postError(error)
    })
  }
}
