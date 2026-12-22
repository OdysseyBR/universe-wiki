import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Search, X, Globe2, ZoomIn, ZoomOut, RotateCcw, Box,
  ChevronDown, ChevronUp, ChevronRight, Layers, Loader2, ArrowRight, Pencil, CloudSun,
} from 'lucide-react'
import Seo from '../components/Seo'
import TypeIcon from '../components/atlas/TypeIcon'
import LayersControl from '../components/atlas/LayersControl'
import AtmosphereControl from '../components/atlas/AtmosphereControl'
import { useAuth } from '../contexts/AuthContext'
import { subscribePlaces, subscribeLabels, subscribeLayers } from '../lib/atlas'
import {
  createAtlasMap, createPlaceMarker, createLabelMarker,
  updatePlaceMarker, updateLabelMarker, applyAtlasLod, onMapMove,
  supportsWebGL, ATLAS_PREVIEW_URL, syncAtlasLayers,
} from '../lib/atlasMap'
import { createAtlasClimateRuntime } from '../lib/atlasClimateRuntime'
import { syncAtlasAtmosphereLayers } from '../lib/atlasAtmosphereLayers'
import {
  ATLAS_INITIAL_ZOOM, PLACE_TYPES, PLACE_TYPE_IDS, getPlaceType, getLabelSize, getLabelColor,
  formatCoordinates, filterPlaces, countPlacesByType, latLonToMercator,
} from '../../shared/geo'
import {
  formatPrecipAnnual, formatPercent, formatWindSpeed,
} from '../../shared/atlasAtmosphere'
import { ATLAS_FOCUS_ZOOM, getZoomBand, formatZoom, resolvePinMinZoom } from '../../shared/atlasLod'
import {
  getDefaultActiveLayerIds, normalizeActiveLayerIds, isRelief3DLayer,
  normalizeLayerOpacity, resolveLayerOpacity, resolveLayerToggle, sortLayers,
} from '../../shared/atlasLayers'

const PANEL = 'border border-white/10 bg-[#08111b]/95 shadow-2xl backdrop-blur'
// Inclinação do botão 3D (graus): logo abaixo do limite padrão do MapLibre (60°).
const ATLAS_TILT_PITCH = 57
// Em telas largas, com o painel aberto, o globo é centralizado no espaço
// restante à direita dele.
const PANEL_PADDING_LEFT = 352
const WIDE_BREAKPOINT = 900
const isSmallScreen = () => typeof window !== 'undefined' && window.innerWidth < 768

export default function Atlas() {
  const { isAdmin } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [places, setPlaces] = useState([])
  const [labels, setLabels] = useState([])
  const [layers, setLayers] = useState([])
  const [activeLayerIds, setActiveLayerIds] = useState(() => new Set())
  const [layerOpacities, setLayerOpacities] = useState(() => new Map())
  const [layersOpen, setLayersOpen] = useState(false)
  const [tilted, setTilted] = useState(false)
  // Atmosfera simulada: estado do worker + camadas visíveis. `clouds` liga
  // nuvens e chuva juntas (comportamento do controle único "Nuvens e chuva").
  const [atmo, setAtmo] = useState({
    status: 'loading', // loading | ready | error
    clouds: true,
    overlay: false,
    wind: false,
    paused: false,
    speed: 1,
  })
  const [atmoOpen, setAtmoOpen] = useState(false)
  const [simDays, setSimDays] = useState(0)
  const [placeClimate, setPlaceClimate] = useState(null)
  const [placesLoaded, setPlacesLoaded] = useState(false)
  const [mapReady, setMapReady] = useState(false)
  const [mapError, setMapError] = useState(() => !supportsWebGL())
  const [selectedId, setSelectedId] = useState('')
  const [zoomInfo, setZoomInfo] = useState(() => ({
    zoom: Math.round(ATLAS_INITIAL_ZOOM * 10) / 10,
    band: getZoomBand(ATLAS_INITIAL_ZOOM),
  }))
  const [query, setQuery] = useState('')
  const [activeTypes, setActiveTypes] = useState(() => new Set(PLACE_TYPE_IDS))
  // O painel começa recolhido em qualquer tela para dar foco total ao globo;
  // o visitante abre pelo botão de busca quando precisar.
  const [panelOpen, setPanelOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(true)

  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef(new Map())
  const labelMarkersRef = useRef(new Map())
  const placesRef = useRef([])
  const handledUrlRef = useRef('')
  const widePaddingRef = useRef(null)
  const panelOpenRef = useRef(false)
  const applyLodRef = useRef(() => {})
  const zoomDisplayRef = useRef({ zoom: 0, bandId: '' })
  const tiltedRef = useRef(false)
  const knownLayerIdsRef = useRef(null)
  const atmoRef = useRef(atmo)
  const runtimeRef = useRef(null)
  const syncAtmosphereRef = useRef(() => {})
  const workerPausedRef = useRef(true)

  const urlPlaceId = searchParams.get('lugar') || ''

  useEffect(() => { placesRef.current = places }, [places])

  const applyPadding = useCallback(() => {
    const map = mapRef.current
    const el = containerRef.current
    if (!map || !el) return
    const left = el.clientWidth >= WIDE_BREAKPOINT && panelOpenRef.current
      ? PANEL_PADDING_LEFT
      : 0
    if (widePaddingRef.current === left) return
    widePaddingRef.current = left
    map.setPadding({ top: 0, right: 0, bottom: 0, left })
  }, [])

  // Abrir/fechar o painel desloca o centro do globo no espaço livre.
  useEffect(() => {
    panelOpenRef.current = panelOpen
    applyPadding()
  }, [panelOpen, applyPadding])

  // ── Pinos do Firestore (tempo real) ──────────────────────────────────────
  useEffect(() => {
    const unsub = subscribePlaces(
      list => { setPlaces(list); setPlacesLoaded(true) },
      error => {
        console.error('Atlas: falha ao carregar os pinos.', error)
        setPlacesLoaded(true)
      }
    )
    return () => unsub()
  }, [])

  // ── Textos do mapa (tempo real) ──────────────────────────────────────────
  useEffect(() => {
    const unsub = subscribeLabels(
      setLabels,
      error => console.error('Atlas: falha ao carregar os textos do mapa.', error)
    )
    return () => unsub()
  }, [])

  // ── Camadas de imagem (tempo real) ───────────────────────────────────────
  // A primeira carga define as camadas ativas por `defaultVisible` e guarda a
  // opacidade padrão de cada uma. Depois disso, a seleção é só da sessão: o
  // usuário liga/desliga e ajusta opacidades sem gravar nada.
  useEffect(() => {
    const unsub = subscribeLayers(
      list => {
        setLayers(list)
        const ids = new Set(list.map(layer => layer.id))
        if (knownLayerIdsRef.current === null) {
          knownLayerIdsRef.current = ids
          setActiveLayerIds(new Set(getDefaultActiveLayerIds(list)))
          setLayerOpacities(new Map(list.map(layer => [layer.id, normalizeLayerOpacity(layer.opacity)])))
          return
        }
        const known = knownLayerIdsRef.current
        knownLayerIdsRef.current = ids
        setActiveLayerIds(prev => {
          const next = new Set()
          for (const id of prev) if (ids.has(id)) next.add(id)
          for (const layer of list) {
            if (!known.has(layer.id) && layer.defaultVisible) next.add(layer.id)
          }
          // Conflitos entre padrões (plano × 3D de mesma imagem) são resolvidos
          // com a mesma regra da carga inicial: o relevo 3D prevalece.
          return normalizeActiveLayerIds(list, next)
        })
        setLayerOpacities(prev => {
          const next = new Map()
          for (const [id, value] of prev) if (ids.has(id)) next.set(id, value)
          for (const layer of list) {
            if (!next.has(layer.id)) next.set(layer.id, normalizeLayerOpacity(layer.opacity))
          }
          return next
        })
      },
      error => console.error('Atlas: falha ao carregar as camadas.', error)
    )
    return () => unsub()
  }, [])

  // ── Globo ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (mapError || !containerRef.current || mapRef.current) return undefined

    let map
    try {
      map = createAtlasMap(containerRef.current)
    } catch (error) {
      console.error('Atlas: falha ao criar o globo.', error)
      setMapError(true)
      return undefined
    }

    mapRef.current = map
    widePaddingRef.current = null
    zoomDisplayRef.current = { zoom: 0, bandId: '' }
    setTilted(false)
    applyPadding()
    map.on('load', () => {
      setMapReady(true)
      updateZoomInfo()
      updateTilt()
    })
    map.on('error', event => {
      if (event?.error) console.warn('Atlas:', event.error.message || event.error)
    })

    function updateZoomInfo() {
      const raw = map.getZoom()
      const zoom = Math.round(raw * 10) / 10
      const band = getZoomBand(raw)
      const last = zoomDisplayRef.current
      if (last.zoom === zoom && last.bandId === band.id) return
      zoomDisplayRef.current = { zoom, bandId: band.id }
      setZoomInfo({ zoom, band })
    }

    function updateTilt() {
      const next = map.getPitch() > 5
      if (next !== tiltedRef.current) {
        tiltedRef.current = next
        setTilted(next)
      }
    }

    const stopMove = onMapMove(map, () => {
      updateZoomInfo()
      updateTilt()
      applyLodRef.current()
      // O exagero do relevo muda com o zoom e as camadas da atmosfera usam o
      // mesmo exagero para as nuvens não atravessarem o solo.
      syncAtmosphereRef.current()
    })

    const observer = new ResizeObserver(() => {
      map.resize()
      applyPadding()
    })
    observer.observe(containerRef.current)

    return () => {
      observer.disconnect()
      stopMove()
      markersRef.current.clear()
      labelMarkersRef.current.clear()
      mapRef.current = null
      widePaddingRef.current = null
      tiltedRef.current = false
      setTilted(false)
      setMapReady(false)
      map.remove()
    }
  }, [mapError, applyPadding])

  // ── Atmosfera simulada (nuvens, chuva, clima e vento) ─────────────────────
  // O worker de clima roda em paralelo ao mapa: os frames alimentam as camadas
  // WebGL (syncAtlasAtmosphereLayers) e o card do lugar recebe amostras do
  // clima. Qualquer falha desliga só a atmosfera, sem derrubar o globo.
  const updateAtmo = useCallback((patch) => {
    atmoRef.current = { ...atmoRef.current, ...patch }
    setAtmo(atmoRef.current)
  }, [])

  const syncAtmosphere = useCallback(() => {
    const map = mapRef.current
    if (!map || mapError) return
    const state = atmoRef.current
    const active = !!(state.clouds || state.overlay || state.wind)
    // Sem nenhuma camada visível (ou com tudo pausado) o worker fica parado:
    // nada para desenhar e sem custo de CPU. A pausa manual prevalece.
    const workerPaused = state.paused || !active || state.status !== 'ready'
    syncAtlasAtmosphereLayers(map, runtimeRef.current, {
      enabled: state.status === 'ready',
      zoom: map.getZoom(),
      paused: state.paused || !active,
      speed: state.speed,
      cloudsVisible: state.clouds,
      rainVisible: state.clouds,
      overlayVisible: state.overlay,
      windVisible: state.wind,
    })
    if (workerPaused !== workerPausedRef.current) {
      workerPausedRef.current = workerPaused
      runtimeRef.current?.setPaused(workerPaused)
    }
  }, [mapError])

  useEffect(() => { syncAtmosphereRef.current = syncAtmosphere }, [syncAtmosphere])

  // Cria e inicia o runtime assim que o mapa está pronto (o worker busca os
  // assets em /atlas/climate/ e continua a simulação do equilíbrio).
  useEffect(() => {
    if (mapError || !mapReady) return undefined
    let lastFrameUpdate = 0
    const runtime = createAtlasClimateRuntime({
      onReady: () => {
        updateAtmo({ status: 'ready' })
        syncAtmosphere()
      },
      onFrame: ({ simDays: days }) => {
        // As camadas avançam o detalhe das nuvens a cada quadro renderizado.
        mapRef.current?.triggerRepaint?.()
        const now = typeof performance !== 'undefined' ? performance.now() : 0
        if (now - lastFrameUpdate >= 400) {
          lastFrameUpdate = now
          setSimDays(days)
        }
      },
      onError: () => {
        updateAtmo({ status: 'error' })
        syncAtmosphere()
      },
    })
    runtimeRef.current = runtime
    updateAtmo({ status: 'loading' })
    runtime.start()
    return () => {
      runtime.dispose()
      if (runtimeRef.current === runtime) runtimeRef.current = null
    }
  }, [mapReady, mapError, syncAtmosphere, updateAtmo])

  // Aplica o estado do controle às camadas do mapa.
  useEffect(() => { syncAtmosphere() }, [atmo, syncAtmosphere])

  const focusPlace = useCallback((place, animate = true) => {
    const map = mapRef.current
    if (!map || !place) return
    // Com o relevo inclinado, preserva a câmera 3D ao focar o lugar; na visão
    // de cima mantém o comportamento antigo de voltar ao norte.
    const pitch = map.getPitch()
    const keepTilt = pitch > 5
    const options = {
      center: [place.lon, place.lat],
      zoom: Math.max(map.getZoom(), ATLAS_FOCUS_ZOOM, resolvePinMinZoom(place) + 0.5),
      bearing: keepTilt ? map.getBearing() : 0,
      pitch: keepTilt ? pitch : 0,
      essential: true,
    }
    if (animate) map.flyTo({ ...options, duration: 1100, curve: 1.4 })
    else map.jumpTo(options)
  }, [])

  const selectPlace = useCallback((id) => {
    const place = placesRef.current.find(p => p.id === id) || null
    setSelectedId(place ? place.id : '')
    if (place) {
      focusPlace(place)
      if (isSmallScreen()) setPanelOpen(false)
    }
    handledUrlRef.current = place ? place.id : ''
    setSearchParams(place ? { lugar: place.id } : {}, { replace: true })
  }, [focusPlace, setSearchParams])

  // URL compartilhável: ?lugar=<id> abre o pino (inclusive ao voltar/avançar).
  useEffect(() => {
    if (!mapReady || !placesLoaded) return
    if (!urlPlaceId) {
      handledUrlRef.current = ''
      setSelectedId('')
      return
    }
    if (handledUrlRef.current === urlPlaceId) return
    const place = places.find(p => p.id === urlPlaceId)
    handledUrlRef.current = urlPlaceId
    if (!place) { setSelectedId(''); return }
    setSelectedId(place.id)
    if (isSmallScreen()) setPanelOpen(false)
    focusPlace(place, false)
  }, [mapReady, placesLoaded, urlPlaceId, places, focusPlace])

  // ── Filtros e busca ──────────────────────────────────────────────────────
  const visiblePlaces = useMemo(
    () => filterPlaces(places, { query, types: activeTypes }),
    [places, query, activeTypes]
  )
  const counts = useMemo(() => countPlacesByType(places), [places])
  const sortedLayers = useMemo(() => sortLayers(layers), [layers])
  const reliefActive = useMemo(
    () => sortedLayers.some(layer => activeLayerIds.has(layer.id) && isRelief3DLayer(layer)),
    [sortedLayers, activeLayerIds]
  )
  const selectedPlace = selectedId ? places.find(p => p.id === selectedId) || null : null

  // ── Clima simulado do lugar selecionado (card) ───────────────────────────
  // A climatologia e o vento do equilíbrio são estáticos, então uma amostra
  // por lugar basta; volta a ser buscada quando a simulação fica pronta.
  useEffect(() => {
    if (!selectedPlace || atmo.status !== 'ready' || !runtimeRef.current) {
      setPlaceClimate(null)
      return undefined
    }
    let cancelled = false
    runtimeRef.current.sample(selectedPlace.lat, selectedPlace.lon)
      .then(sample => { if (!cancelled) setPlaceClimate(sample || null) })
      .catch(() => { if (!cancelled) setPlaceClimate(null) })
    return () => { cancelled = true }
  }, [selectedPlace, atmo.status])

  function toggleType(id) {
    setActiveTypes(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function clearFilters() {
    setQuery('')
    setActiveTypes(new Set(PLACE_TYPE_IDS))
  }

  // ── Camadas: ativação e opacidade (estado local) ─────────────────────────
  function toggleLayer(id) {
    const layer = layers.find(item => item.id === id)
    if (!layer) return
    setLayerOpacities(prev => {
      if (prev.has(id)) return prev
      const next = new Map(prev)
      next.set(id, normalizeLayerOpacity(layer.opacity))
      return next
    })
    setActiveLayerIds(prev => resolveLayerToggle(layers, prev, id))
  }

  function changeLayerOpacity(id, percent) {
    const value = normalizeLayerOpacity(Number(percent) / 100)
    setLayerOpacities(prev => {
      const next = new Map(prev)
      next.set(id, value)
      return next
    })
  }

  function disableAllLayers() {
    setActiveLayerIds(new Set())
  }

  // ── Atmosfera: opções do controle ────────────────────────────────────────
  function toggleAtmoOption(key) {
    updateAtmo({ [key]: !atmoRef.current[key] })
  }

  function toggleAtmoPaused() {
    const next = !atmoRef.current.paused
    updateAtmo({ paused: next })
    runtimeRef.current?.setPaused(next)
  }

  function changeAtmoSpeed(value) {
    updateAtmo({ speed: value })
    runtimeRef.current?.setSpeed(value)
  }

  // ── Marcadores ───────────────────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || mapError) return
    const markers = markersRef.current
    const visibleIds = new Set(visiblePlaces.map(p => p.id))

    for (const [id, marker] of markers) {
      if (!visibleIds.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    }

    for (const place of visiblePlaces) {
      let marker = markers.get(place.id)
      if (!marker) {
        marker = createPlaceMarker(place, { onClick: p => selectPlace(p.id) })
        marker.addTo(map)
        markers.set(place.id, marker)
      } else {
        marker.setLngLat([place.lon, place.lat])
      }
      updatePlaceMarker(marker.getElement(), place, place.id === selectedId)
    }
  }, [visiblePlaces, mapReady, mapError, selectedId, selectPlace])

  // ── Textos do mapa (marcadores) ──────────────────────────────────────────
  // Ficam abaixo dos pinos e não interceptam cliques (pointer-events: none).
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || mapError) return
    const markers = labelMarkersRef.current
    const ids = new Set(labels.map(l => l.id))

    for (const [id, marker] of markers) {
      if (!ids.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    }
    for (const label of labels) {
      let marker = markers.get(label.id)
      if (!marker) {
        marker = createLabelMarker(label)
        marker.addTo(map)
        markers.set(label.id, marker)
      } else {
        marker.setLngLat([label.lon, label.lat])
      }
      updateLabelMarker(marker.getElement(), label, false)
    }
  }, [labels, mapReady, mapError])

  // ── Camadas de imagem sobre o globo ──────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || mapError) return
    syncAtlasLayers(map, layers, {
      activeIds: activeLayerIds,
      opacities: layerOpacities,
    })
  }, [layers, activeLayerIds, layerOpacities, mapReady, mapError])

  // Ao desligar o relevo 3D, o botão some e o globo volta suavemente para a
  // visão de cima.
  useEffect(() => {
    if (reliefActive) return
    const map = mapRef.current
    if (!map || !mapReady || mapError) return
    if (map.getPitch() > 0.01) {
      map.easeTo({ pitch: 0, duration: 600, essential: true })
    }
  }, [reliefActive, mapReady, mapError])

  // ── Zoom como eixo central: visibilidade por zoom + anti-colisão ─────────
  // O pino selecionado fica sempre visível; os demais aparecem conforme o
  // zoom mínimo e só se não colidirem com um item de maior prioridade.
  const applyLod = useCallback(() => {
    const map = mapRef.current
    if (!map || !mapReady || mapError) return
    applyAtlasLod({
      map,
      places: visiblePlaces,
      labels,
      placeMarkers: markersRef.current,
      labelMarkers: labelMarkersRef.current,
      forcedPlaceIds: selectedId ? [selectedId] : [],
    })
  }, [visiblePlaces, labels, selectedId, mapReady, mapError])

  useEffect(() => {
    applyLodRef.current = applyLod
    applyLod()
  }, [applyLod])

  // Clique no vazio fecha o card; Esc também.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return undefined
    const onClick = (event) => {
      const target = event?.originalEvent?.target
      if (target instanceof Element && target.closest('.atlas-pin')) return
      selectPlace('')
    }
    map.on('click', onClick)
    return () => map.off('click', onClick)
  }, [mapReady, selectPlace])

  useEffect(() => {
    function onKey(event) {
      if (event.key !== 'Escape') return
      // Fecha primeiro os popovers (atmosfera/camadas); depois o card do lugar.
      if (atmoOpen) { setAtmoOpen(false); return }
      if (layersOpen) { setLayersOpen(false); return }
      selectPlace('')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectPlace, layersOpen, atmoOpen])

  function toggleTilt() {
    const map = mapRef.current
    if (!map || !reliefActive) return
    const next = map.getPitch() > 5 ? 0 : ATLAS_TILT_PITCH
    map.easeTo({ pitch: next, duration: 800, essential: true })
  }

  function resetView() {
    const map = mapRef.current
    if (!map) return
    map.flyTo({ center: [0, 18], zoom: ATLAS_INITIAL_ZOOM, bearing: 0, pitch: 0, duration: 1200, essential: true })
  }

  return (
    <div className="relative h-full min-h-0 overflow-hidden bg-[#04070d] text-white">
      <Seo
        title="Atlas de Valenmor"
        description="Explore o planeta Valenmor: continentes, reinos, cidades, florestas, montanhas e ruínas em um globo interativo."
        path="/atlas"
      />

      {mapError
        ? (
          <AtlasFallback
            places={visiblePlaces}
            labels={labels}
            layers={sortedLayers}
            activeIds={activeLayerIds}
            opacities={layerOpacities}
            selectedId={selectedId}
            panelOpen={panelOpen}
            onSelect={selectPlace}
          />
        )
        : <div ref={containerRef} className="atlas-space atlas-map" />}

      {/* Botão do painel de busca, filtros e resultados */}
      {!panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className={`absolute left-3 top-3 z-20 flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white ${PANEL}`}
          aria-label="Abrir busca e filtros de lugares"
          title="Buscar lugar, filtrar tipos e ver a lista"
          aria-expanded={false}
          aria-controls="atlas-panel"
        >
          <Search size={14} className="text-wiki-gold" />
          Buscar lugares
        </button>
      )}

      {/* Painel de busca, filtros e resultados */}
      {panelOpen && (
        <aside
          id="atlas-panel"
          className={`absolute left-3 top-16 z-30 flex max-h-[calc(100dvh-5.5rem)] w-[min(340px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-lg sm:top-3 sm:max-h-[calc(100dvh-1.5rem)] ${PANEL}`}
        >
          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2.5">
            <Globe2 size={17} className="flex-shrink-0 text-wiki-gold" />
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-sans text-sm font-bold tracking-wide text-white">Atlas de Valenmor</h1>
              <p className="text-[10px] text-white/45">
                {places.length} {places.length === 1 ? 'lugar mapeado' : 'lugares mapeados'}
              </p>
            </div>
            {isAdmin && (
              <Link to="/manage-atlas" className="rounded border border-wiki-gold/40 px-1.5 py-1 text-[10px] font-semibold text-wiki-gold hover:bg-wiki-gold/10" title="Gerenciar pinos">
                <Pencil size={11} />
              </Link>
            )}
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-white"
              aria-label="Recolher painel"
              aria-expanded={true}
              aria-controls="atlas-panel"
              title="Recolher painel"
            >
              <X size={16} />
            </button>
          </div>

          <div className="border-b border-white/10 p-2.5">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/35" />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Buscar lugar, tag ou tipo..."
                className="w-full rounded border border-white/10 bg-white/5 py-1.5 pl-8 pr-8 text-xs text-white placeholder-white/35 outline-none transition-colors focus:border-wiki-teal/60 focus:bg-white/10"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-white/40 hover:bg-white/10 hover:text-white" aria-label="Limpar busca">
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          <div className="border-b border-white/10">
            <button type="button" onClick={() => setFiltersOpen(v => !v)} className="flex w-full items-center gap-2 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-white/50 hover:bg-white/5">
              <Layers size={12} /> Filtros
              <span className="ml-auto text-white/35">{activeTypes.size}/{PLACE_TYPE_IDS.length}</span>
              {filtersOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
            {filtersOpen && (
              <div className="grid grid-cols-2 gap-1 px-2.5 pb-2.5">
                {PLACE_TYPES.map(type => {
                  const active = activeTypes.has(type.id)
                  return (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => toggleType(type.id)}
                      className={`flex min-w-0 items-center gap-1 rounded border px-1.5 py-1 text-[10px] transition-colors ${active ? 'border-white/20 bg-white/10 text-white' : 'border-white/5 text-white/35 hover:bg-white/5 hover:text-white/60'}`}
                      title={type.label}
                    >
                      <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: type.color, opacity: active ? 1 : 0.4 }} />
                      <TypeIcon type={type.id} size={10} className="flex-shrink-0" />
                      <span className="truncate">{type.short}</span>
                      <span className="ml-auto flex-shrink-0 text-[9px] text-white/35">{counts[type.id]}</span>
                    </button>
                  )
                })}
                <button type="button" onClick={clearFilters} className="col-span-2 mt-0.5 rounded border border-dashed border-white/15 px-1.5 py-1 text-[10px] text-white/45 hover:bg-white/5 hover:text-white/70">
                  Mostrar todos os tipos
                </button>
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex items-center justify-between px-3 py-1.5 text-[10px] uppercase tracking-wider text-white/35">
              <span>{visiblePlaces.length} {visiblePlaces.length === 1 ? 'lugar' : 'lugares'}</span>
              {(query || activeTypes.size !== PLACE_TYPE_IDS.length) && (
                <button type="button" onClick={clearFilters} className="text-wiki-teal hover:underline">Limpar</button>
              )}
            </div>

            {!placesLoaded ? (
              <div className="flex items-center gap-2 px-3 py-4 text-xs text-white/45">
                <Loader2 size={13} className="animate-spin" /> Carregando...
              </div>
            ) : visiblePlaces.length === 0 ? (
              <div className="px-3 pb-4">
                <p className="text-xs italic text-white/45">
                  {places.length === 0 ? 'Nenhum pino cadastrado ainda.' : 'Nenhum lugar encontrado com esses filtros.'}
                </p>
                {places.length === 0 && isAdmin && (
                  <Link to="/manage-atlas" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-wiki-gold hover:underline">
                    Criar o primeiro pino <ArrowRight size={11} />
                  </Link>
                )}
              </div>
            ) : (
              <ul className="pb-2">
                {visiblePlaces.map(place => {
                  const type = getPlaceType(place.type)
                  const active = place.id === selectedId
                  return (
                    <li key={place.id}>
                      <button
                        type="button"
                        onClick={() => selectPlace(place.id)}
                        className={`flex w-full items-start gap-2 px-3 py-2 text-left transition-colors ${active ? 'bg-white/10' : 'hover:bg-white/5'}`}
                      >
                        <span className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded" style={{ background: `${type?.color || '#d8d8d8'}22`, color: type?.color || '#d8d8d8' }}>
                          <TypeIcon type={place.type} size={12} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-white">{place.name}</span>
                          <span className="block truncate text-[10px] text-white/40">
                            {type?.label || 'Lugar'}{place.articleTitle ? ` · ${place.articleTitle}` : ''}
                          </span>
                        </span>
                        <ChevronRight size={12} className="mt-1 flex-shrink-0 text-white/25" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </aside>
      )}

      {/* Card do lugar selecionado */}
      {selectedPlace && (
        <PlaceCard
          place={selectedPlace}
          isAdmin={isAdmin}
          climate={placeClimate}
          climateStatus={atmo.status}
          onClose={() => selectPlace('')}
        />
      )}

      {/* Controles do globo (atmosfera + camadas + zoom) — no celular ficam ocultos com o painel aberto. Com um popover aberto, sobem acima do card. */}
      <div className={`absolute bottom-4 right-3 flex-col items-end gap-2 ${atmoOpen || layersOpen ? 'z-30' : 'z-10'} ${panelOpen ? 'hidden sm:flex' : 'flex'}`}>
        {!mapError && (
          <AtmosphereControl
            open={atmoOpen}
            onOpenChange={value => {
              setAtmoOpen(value)
              if (value) setLayersOpen(false)
            }}
            status={atmo.status}
            options={atmo}
            paused={atmo.paused}
            speed={atmo.speed}
            simDays={simDays}
            onToggleOption={toggleAtmoOption}
            onTogglePaused={toggleAtmoPaused}
            onSpeedChange={changeAtmoSpeed}
          />
        )}
        {sortedLayers.length > 0 && (
          <LayersControl
            layers={sortedLayers}
            activeIds={activeLayerIds}
            opacities={layerOpacities}
            open={layersOpen}
            onOpenChange={value => {
              setLayersOpen(value)
              if (value) setAtmoOpen(false)
            }}
            onToggle={toggleLayer}
            onOpacityChange={changeLayerOpacity}
            onDisableAll={disableAllLayers}
          />
        )}
        {!mapError && (
          <div className="flex flex-col overflow-hidden rounded-lg border border-white/10 bg-[#08111b]/90 shadow-lg">
            <div className="pointer-events-none border-b border-white/10 bg-white/5 px-2 py-1.5 text-center" title={`Zoom ${formatZoom(zoomInfo.zoom)} — ${zoomInfo.band.label}`}>
              <div className="text-[11px] font-semibold leading-none text-white/85">{formatZoom(zoomInfo.zoom)}×</div>
              <div className="mt-1 text-[8px] font-semibold uppercase tracking-wider text-white/45">{zoomInfo.band.label}</div>
            </div>
            <button type="button" onClick={() => mapRef.current?.zoomIn()} className="p-2.5 text-white/70 hover:bg-white/10 hover:text-white" title="Aproximar" aria-label="Aproximar">
              <ZoomIn size={16} />
            </button>
            <button type="button" onClick={() => mapRef.current?.zoomOut()} className="border-t border-white/10 p-2.5 text-white/70 hover:bg-white/10 hover:text-white" title="Afastar" aria-label="Afastar">
              <ZoomOut size={16} />
            </button>
            {reliefActive && (
              <button
                type="button"
                onClick={toggleTilt}
                className={`flex items-center justify-center gap-1 border-t border-white/10 px-2 py-2 text-[10px] font-bold tracking-wide transition-colors ${tilted ? 'bg-wiki-teal/25 text-white hover:bg-wiki-teal/35' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
                title={tilted ? 'Voltar à visão de cima' : 'Inclinar o globo em 3D'}
                aria-label={tilted ? 'Voltar à visão de cima' : 'Inclinar o globo em 3D'}
                aria-pressed={tilted}
              >
                <Box size={13} /> 3D
              </button>
            )}
            <button type="button" onClick={resetView} className="border-t border-white/10 p-2.5 text-white/50 hover:bg-white/10 hover:text-white" title="Voltar à visão inicial" aria-label="Voltar à visão inicial">
              <RotateCcw size={14} />
            </button>
          </div>
        )}
      </div>

      {!mapError && !panelOpen && (
        <div className={`pointer-events-none absolute bottom-3 left-3 right-20 z-10 rounded-full border border-white/10 bg-[#04070d]/60 px-3 py-1 text-center text-[10px] text-white/40 backdrop-blur md:left-1/2 md:right-auto md:-translate-x-1/2 md:whitespace-nowrap ${!selectedPlace && zoomInfo.band.id === 'world' ? '' : 'hidden md:block'}`}>
          {!selectedPlace && zoomInfo.band.id === 'world'
            ? 'Aproxime o globo para revelar lugares e textos'
            : reliefActive
              ? 'Arraste para girar · Role para aproximar · Botão direito/Ctrl + arrastar ou dois dedos inclina · Clique em um pino'
              : 'Arraste para girar · Role para aproximar · Clique em um pino'}
        </div>
      )}
    </div>
  )
}

function PlaceCard({ place, isAdmin, climate, climateStatus, onClose }) {
  const type = getPlaceType(place.type)
  return (
    <div className={`pointer-events-auto absolute bottom-3 right-3 z-20 flex max-h-[calc(100dvh-6rem)] w-[min(360px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-lg ${PANEL}`}>
      {place.image && (
        <img src={place.image} alt="" loading="lazy" className="h-32 w-full flex-shrink-0 object-cover" />
      )}
      <div className="flex items-start justify-between gap-2 px-3 pt-2.5">
        <span className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold" style={{ borderColor: `${type?.color || '#d8d8d8'}55`, background: `${type?.color || '#d8d8d8'}1a`, color: type?.color || '#d8d8d8' }}>
          <TypeIcon type={place.type} size={11} /> {type?.label || 'Lugar'}
        </span>
        <button type="button" onClick={onClose} className="-mr-1 -mt-1 rounded p-1 text-white/40 hover:bg-white/10 hover:text-white" aria-label="Fechar">
          <X size={14} />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto px-3 pb-3">
        <h2 className="mt-1.5 font-sans text-lg font-bold leading-tight text-white">{place.name}</h2>
        <p className="mt-0.5 font-mono text-[10px] text-white/40">{formatCoordinates(place.lat, place.lon)}</p>
        {place.description && (
          <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-white/75">{place.description}</p>
        )}
        {place.tags?.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {place.tags.map(tag => (
              <span key={tag} className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-white/50">#{tag}</span>
            ))}
          </div>
        )}

        {/* Clima simulado da simulação física (climatologia + vento do equilíbrio) */}
        {climateStatus !== 'error' && (
          <div className="mt-3 rounded border border-white/10 bg-white/5 p-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/50">
              <CloudSun size={12} className="text-wiki-gold" />
              Clima simulado
            </div>
            {climate ? (
              <>
                <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
                  <div>
                    <dt className="text-[9px] uppercase tracking-wider text-white/40">Chuva</dt>
                    <dd className="text-xs font-semibold text-white/85">{formatPrecipAnnual(climate.precipAnnualMm)}</dd>
                  </div>
                  <div>
                    <dt className="text-[9px] uppercase tracking-wider text-white/40">Clima</dt>
                    <dd className="flex items-center gap-1 text-xs font-semibold" style={{ color: climate.climateClass?.color || '#d8d8d8' }}>
                      <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: climate.climateClass?.color || '#d8d8d8' }} />
                      <span className="truncate">{climate.climateClass?.label || '—'}</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[9px] uppercase tracking-wider text-white/40">Nuvens</dt>
                    <dd className="text-xs font-semibold text-white/85">{formatPercent(climate.cloudCover)}</dd>
                  </div>
                  <div>
                    <dt className="text-[9px] uppercase tracking-wider text-white/40">Vento</dt>
                    <dd className="text-xs font-semibold text-white/85">
                      {formatWindSpeed(climate.windSpeed)}{climate.windDirection ? ` ${climate.windDirection}` : ''}
                    </dd>
                  </div>
                </dl>
                <p className="mt-1.5 text-[9px] leading-snug text-white/35">
                  Simulação física reduzida (2,5D) em equilíbrio: climatologia do planeta, não uma previsão.
                </p>
              </>
            ) : climateStatus === 'loading' ? (
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-white/50">
                <Loader2 size={11} className="animate-spin" /> Carregando...
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-white/45">Sem dados de clima para este ponto.</p>
            )}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {place.articleId && (
            <Link to={`/article/${place.articleId}`} className="inline-flex items-center gap-1 rounded bg-wiki-teal px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-wiki-teal-light">
              Ler artigo <ArrowRight size={11} />
            </Link>
          )}
          {isAdmin && (
            <Link to={`/manage-atlas?pino=${place.id}`} className="inline-flex items-center gap-1 rounded border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white/65 hover:bg-white/10 hover:text-white">
              <Pencil size={11} /> Editar pino
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}

function AtlasFallback({ places, labels, layers, activeIds, opacities, selectedId, panelOpen, onSelect }) {
  const activeLayers = layers.filter(layer => activeIds.has(layer.id))
  return (
    <div className={`absolute inset-0 overflow-auto bg-[#04070d] p-3 ${panelOpen ? 'lg:pl-[364px]' : ''}`}>
      <div className="mx-auto max-w-4xl">
        <div className="relative overflow-hidden rounded-lg border border-white/10 bg-[#08111b]">
          <img src={ATLAS_PREVIEW_URL} alt="Mapa de Valenmor" className="block w-full select-none" draggable={false} />
          {activeLayers.map(layer => (
            <img
              key={layer.id}
              src={layer.image}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full select-none object-fill"
              style={{ opacity: resolveLayerOpacity(layer, opacities.get(layer.id)) }}
            />
          ))}
          {labels.map(label => {
            const pos = latLonToMercator(label.lat, label.lon)
            const size = getLabelSize(label.size)
            const color = getLabelColor(label.color)
            return (
              <span
                key={label.id}
                aria-hidden="true"
                className="atlas-label-static pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 select-none"
                style={{
                  left: `${pos.x * 100}%`,
                  top: `${pos.y * 100}%`,
                  fontSize: `${size?.px || 15}px`,
                  '--label-color': color?.value || '#f4ecd8',
                }}
              >
                {label.text}
              </span>
            )
          })}
          {places.map(place => {
            const type = getPlaceType(place.type)
            const pos = latLonToMercator(place.lat, place.lon)
            return (
              <button
                key={place.id}
                type="button"
                onClick={() => onSelect(place.id)}
                title={place.name}
                aria-label={place.name}
                className={`absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md transition-transform hover:scale-150 ${selectedId === place.id ? 'ring-4 ring-white/40' : ''}`}
                style={{
                  left: `${pos.x * 100}%`,
                  top: `${pos.y * 100}%`,
                  background: type?.color || '#d8d8d8',
                }}
              />
            )
          })}
        </div>
        <p className="mt-2 text-center text-[10px] text-white/40">
          Seu navegador não suporta WebGL — mostrando o mapa estático. Busca, filtros e camadas continuam funcionando.
        </p>
      </div>
    </div>
  )
}
