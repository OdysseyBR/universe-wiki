// ─── Controlador do clima simulado do Atlas (thread principal) ──────────────
// Envolve o Web Worker de `atlasClimateWorker.js`: inicia o carregamento dos
// assets, mantém a textura mais recente do estado (nuvens/chuva/elevação) e
// as texturas fixas (overlay climático e vento), controla pausa/velocidade e
// responde consultas de clima para o card do lugar. Qualquer falha (rede,
// gzip, worker) vira `onError` e permite ao mapa seguir sem a atmosfera.

export const ATLAS_CLIMATE_SPEEDS = Object.freeze([1, 2, 4])

export function createAtlasClimateRuntime({
  onReady = () => {},
  onFrame = () => {},
  onError = () => {},
} = {}) {
  let worker = null
  let disposed = false
  let ready = false
  let failed = false
  let manifest = null
  let climateTexture = null
  let windTexture = null
  let frameData = null
  let frameVersion = 0
  let simDays = 0
  let paused = false
  let speed = 1
  let nextRequestId = 1
  const pendingSamples = new Map()

  function fail(error) {
    if (disposed || failed) return
    failed = true
    ready = false
    const normalized = error instanceof Error ? error : new Error(String(error?.message || error || 'erro desconhecido'))
    for (const { reject } of pendingSamples.values()) reject(normalized)
    pendingSamples.clear()
    try { worker?.terminate() } catch { /* ignora */ }
    worker = null
    onError(normalized)
  }

  function handleMessage(event) {
    const data = event.data || {}
    if (disposed) return
    if (data.type === 'ready') {
      ready = true
      manifest = data.manifest || null
      climateTexture = new Uint8Array(data.climateTexture)
      windTexture = new Uint8Array(data.windTexture)
      frameData = new Uint8Array(data.fieldTexture)
      frameVersion += 1
      simDays = Number(data.simDays) || 0
      onReady({
        manifest,
        simDays,
        fieldTexture: frameData,
        climateTexture,
        windTexture,
      })
      onFrame({ fieldTexture: frameData, simDays, version: frameVersion })
      return
    }
    if (data.type === 'frame') {
      const previous = frameData
      frameData = new Uint8Array(data.fieldTexture)
      frameVersion += 1
      simDays = Number(data.simDays) || 0
      if (previous?.buffer && worker) {
        try { worker.postMessage({ type: 'recycle', buffer: previous.buffer }, [previous.buffer]) } catch { /* buffer já reciclado */ }
      }
      onFrame({ fieldTexture: frameData, simDays, version: frameVersion })
      return
    }
    if (data.type === 'sample') {
      const pending = pendingSamples.get(data.requestId)
      if (!pending) return
      pendingSamples.delete(data.requestId)
      pending.resolve(data.sample || null)
      return
    }
    if (data.type === 'error') {
      console.warn('Atlas: clima simulado indisponível.', data.message || '')
      if (!ready) fail(new Error(data.message || 'falha no worker de clima'))
      else {
        // Falha depois de pronto (ex.: passo da física): congela a simulação
        // mantendo a última textura visível, sem derrubar o mapa.
        failed = true
        ready = false
        try { worker?.terminate() } catch { /* ignora */ }
        worker = null
        const error = new Error(data.message || 'falha no worker de clima')
        for (const { reject } of pendingSamples.values()) reject(error)
        pendingSamples.clear()
        onError(error)
      }
    }
  }

  function start() {
    if (worker || disposed || failed) return
    if (typeof Worker !== 'function') {
      fail(new Error('navegador sem suporte a Web Worker'))
      return
    }
    try {
      worker = new Worker(new URL('./atlasClimateWorker.js', import.meta.url), { type: 'module' })
      worker.onmessage = handleMessage
      worker.onerror = (event) => {
        const message = event?.message || 'erro no worker de clima'
        console.warn('Atlas: erro no worker de clima.', message)
        fail(new Error(message))
      }
      worker.postMessage({ type: 'init' })
    } catch (error) {
      fail(error)
    }
  }

  function setPaused(next) {
    paused = !!next
    worker?.postMessage({ type: 'setPaused', paused })
  }

  function setSpeed(next) {
    const value = Number(next)
    if (!Number.isFinite(value) || value <= 0) return
    speed = Math.max(0.25, Math.min(8, value))
    worker?.postMessage({ type: 'setSpeed', speed })
  }

  function sample(lat, lon) {
    if (!worker || !ready || failed) return Promise.resolve(null)
    const requestId = nextRequestId
    nextRequestId += 1
    return new Promise((resolve, reject) => {
      pendingSamples.set(requestId, { resolve, reject })
      worker.postMessage({ type: 'sample', requestId, lat, lon })
    })
  }

  function dispose() {
    if (disposed) return
    disposed = true
    for (const { reject } of pendingSamples.values()) reject(new Error('clima descartado'))
    pendingSamples.clear()
    if (worker) {
      try { worker.terminate() } catch { /* ignora */ }
      worker = null
    }
  }

  return {
    start,
    setPaused,
    setSpeed,
    sample,
    dispose,
    get ready() { return ready },
    get failed() { return failed },
    get paused() { return paused },
    get speed() { return speed },
    get simDays() { return simDays },
    get manifest() { return manifest },
    getFrame() { return { data: frameData, version: frameVersion } },
    getClimateTexture() { return climateTexture },
    getWindTexture() { return windTexture },
  }
}
