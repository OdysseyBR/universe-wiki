import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ChevronRight, Plus, Pencil, Trash2, Search, X, Crosshair, Loader2,
  ImagePlus, Link2, Globe2, ArrowLeft, Check, Type as TextIcon, MapPin, Layers,
} from 'lucide-react'
import Seo from '../components/Seo'
import TypeIcon from '../components/atlas/TypeIcon'
import {
  subscribePlaces, subscribeLabels, subscribeLayers,
  createPlace, updatePlace, deletePlace,
  createLabel, updateLabel, deleteLabel,
  createLayer, updateLayer, deleteLayer,
} from '../lib/atlas'
import { getPublishedArticles } from '../lib/db'
import { uploadFile, validateImage } from '../lib/cloudinary'
import {
  createAtlasMap, createPlaceMarker, updatePlaceMarker,
  createLabelMarker, updateLabelMarker, applyAtlasLod, onMapMove,
  supportsWebGL, ATLAS_PREVIEW_URL, syncAtlasLayers,
} from '../lib/atlasMap'
import {
  ATLAS_MIN_ZOOM, ATLAS_MAX_ZOOM, PLACE_TYPES, getPlaceType, formatCoordinates, validatePlace,
  LABEL_SIZES, LABEL_COLORS, getLabelSize, getLabelColor,
  normalizeLabelSize, normalizeLabelColor, validateLabel, filterLabels,
  MERCATOR_MAX_LAT, filterPlaces, normalizeLon, latLonToMercator,
} from '../../shared/geo'
import {
  getZoomBand, formatZoom, resolvePinMinZoom, resolveLabelMinZoom,
} from '../../shared/atlasLod'
import {
  LAYER_DEFAULT_OPACITY, LAYER_OPACITY_MIN, LAYER_OPACITY_MAX,
  LAYER_DESCRIPTION_MAX, LAYER_NAME_MAX,
  LAYER_RENDER_MODE_IMAGE, LAYER_RENDER_MODE_RELIEF3D,
  normalizeLayerOpacity, normalizeLayerRenderMode, validateLayer, filterLayers, formatLayerOpacity,
  getNextLayerOrder, isLayerImagePath,
} from '../../shared/atlasLayers'
import atlasLayerFiles from '../generated/atlasLayerFiles.json'
import { normalizeText } from '../../shared/search'

const EMPTY_FORM = {
  kind: 'place', id: '', name: '', type: 'cidade', lat: '', lon: '',
  description: '', image: '', articleCode: '', articleId: '', articleTitle: '',
  tags: '', minZoom: '',
}

const EMPTY_LABEL_FORM = {
  kind: 'label', id: '', text: '', size: 'medium', color: 'claro', lat: '', lon: '',
  minZoom: '',
}

const EMPTY_LAYER_FORM = {
  kind: 'layer', id: '', name: '', description: '', image: '',
  opacity: String(LAYER_DEFAULT_OPACITY), defaultVisible: false, order: '',
  renderMode: LAYER_RENDER_MODE_IMAGE,
}

const inputClass = 'w-full rounded border border-wiki-border bg-wiki-surface px-2 py-1.5 text-sm text-wiki-text outline-none transition-colors focus:border-wiki-teal'
const labelClass = 'mb-0.5 block text-[11px] font-semibold uppercase tracking-wide text-wiki-text-muted'
const errorClass = 'mt-0.5 text-[11px] text-wiki-red'

const round6 = n => Math.round(Number(n) * 1e6) / 1e6

function formFromPlace(place) {
  return {
    kind: 'place',
    id: place.id,
    name: place.name || '',
    type: place.type || 'outro',
    lat: place.lat === undefined || place.lat === null ? '' : String(place.lat),
    lon: place.lon === undefined || place.lon === null ? '' : String(place.lon),
    description: place.description || '',
    image: place.image || '',
    articleCode: place.articleCode || '',
    articleId: place.articleId || '',
    articleTitle: place.articleTitle || '',
    tags: Array.isArray(place.tags) ? place.tags.join(', ') : '',
    minZoom: place.minZoom === undefined || place.minZoom === null ? '' : String(place.minZoom),
  }
}

function formFromLabel(label) {
  return {
    kind: 'label',
    id: label.id,
    text: label.text || '',
    size: normalizeLabelSize(label.size),
    color: normalizeLabelColor(label.color),
    lat: label.lat === undefined || label.lat === null ? '' : String(label.lat),
    lon: label.lon === undefined || label.lon === null ? '' : String(label.lon),
    minZoom: label.minZoom === undefined || label.minZoom === null ? '' : String(label.minZoom),
  }
}

function formFromLayer(layer) {
  return {
    kind: 'layer',
    id: layer.id,
    name: layer.name || '',
    description: layer.description || '',
    image: layer.image || '',
    opacity: String(normalizeLayerOpacity(layer.opacity)),
    defaultVisible: !!layer.defaultVisible,
    order: layer.order === undefined || layer.order === null ? '' : String(layer.order),
    renderMode: normalizeLayerRenderMode(layer.renderMode),
  }
}

// O menor valor do slider em passos de 0,1 (0,7); a validação aceita 0,65.
const MIN_ZOOM_SLIDER = Math.ceil(ATLAS_MIN_ZOOM * 10) / 10

// Campo "Escala de visualização": automático (pelo tipo/tamanho) ou manual.
// O zoom é o eixo central do atlas, então cada item define quando aparece.
function ZoomThresholdField({ id, value, autoMinZoom, onChange, error }) {
  const custom = value !== ''
  const current = custom ? Number(value) : autoMinZoom
  const band = getZoomBand(current)
  const inputId = `${id}-minzoom`
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label className={`${labelClass} mb-0`} htmlFor={inputId}>Escala de visualização</label>
        <button
          type="button"
          onClick={() => onChange(custom ? '' : String(autoMinZoom))}
          className="text-[10px] font-semibold text-wiki-teal hover:underline"
        >
          {custom ? 'Usar automático' : 'Personalizar'}
        </button>
      </div>
      {custom ? (
        <div className="rounded border border-wiki-border bg-wiki-surface/60 px-2.5 py-2">
          <input
            id={inputId}
            type="range"
            min={MIN_ZOOM_SLIDER}
            max={ATLAS_MAX_ZOOM}
            step="0.1"
            value={String(current)}
            onChange={e => onChange(e.target.value)}
            className="w-full accent-wiki-teal"
          />
          <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-wiki-text-muted">
            <span>Aparece a partir de <strong className="text-wiki-charcoal">zoom {formatZoom(current)}</strong></span>
            <span className="rounded bg-wiki-teal/10 px-1.5 py-0.5 font-semibold text-wiki-teal">{band.label}</span>
          </div>
        </div>
      ) : (
        <p className="rounded border border-wiki-border bg-wiki-surface/60 px-2 py-1.5 text-[11px] text-wiki-text-muted">
          Automático — <strong className="text-wiki-charcoal">{band.label}</strong> (zoom ≥ {formatZoom(autoMinZoom)})
        </p>
      )}
      {error && <p className={errorClass}>{error}</p>}
    </div>
  )
}

export default function ManageAtlas() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [places, setPlaces] = useState([])
  const [labels, setLabels] = useState([])
  const [layers, setLayers] = useState([])
  const [placesLoading, setPlacesLoading] = useState(true)
  const [labelsLoading, setLabelsLoading] = useState(true)
  const [layersLoading, setLayersLoading] = useState(true)
  const [listTab, setListTab] = useState('places')
  const [articles, setArticles] = useState([])
  const [query, setQuery] = useState('')
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [placing, setPlacing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [articleQuery, setArticleQuery] = useState('')
  const [articleOpen, setArticleOpen] = useState(false)
  const [flash, setFlash] = useState('')
  const [mapReady, setMapReady] = useState(false)
  const [mapError, setMapError] = useState(() => !supportsWebGL())
  const [lodPreview, setLodPreview] = useState(false)
  const [zoomInfo, setZoomInfo] = useState(() => ({ zoom: 1.3, band: getZoomBand(1.3) }))

  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef(new Map())
  const labelMarkersRef = useRef(new Map())
  const draftMarkerRef = useRef(null)
  const labelDraftMarkerRef = useRef(null)
  const placesRef = useRef([])
  const labelsRef = useRef([])
  const placingRef = useRef(false)
  const openedPinoRef = useRef('')
  const openedTextoRef = useRef('')
  const openedCamadaRef = useRef('')
  const applyLodRef = useRef(() => {})
  const zoomDisplayRef = useRef({ zoom: 0, bandId: '' })
  const pinoParam = searchParams.get('pino') || ''
  const textoParam = searchParams.get('texto') || ''
  const camadaParam = searchParams.get('camada') || ''

  useEffect(() => { placesRef.current = places; labelsRef.current = labels }, [places, labels])
  useEffect(() => { placingRef.current = placing }, [placing])

  // ── Dados ────────────────────────────────────────────────────────────────
  useEffect(() => {
    const unsub = subscribePlaces(
      list => { setPlaces(list); setPlacesLoading(false) },
      error => {
        console.error('Atlas: falha ao carregar os pinos.', error)
        setPlacesLoading(false)
      }
    )
    return () => unsub()
  }, [])

  useEffect(() => {
    const unsub = subscribeLabels(
      list => { setLabels(list); setLabelsLoading(false) },
      error => {
        console.error('Atlas: falha ao carregar os textos do mapa.', error)
        setLabelsLoading(false)
      }
    )
    return () => unsub()
  }, [])

  useEffect(() => {
    const unsub = subscribeLayers(
      list => { setLayers(list); setLayersLoading(false) },
      error => {
        console.error('Atlas: falha ao carregar as camadas.', error)
        setLayersLoading(false)
      }
    )
    return () => unsub()
  }, [])

  useEffect(() => {
    getPublishedArticles()
      .then(setArticles)
      .catch(error => console.warn('Atlas: falha ao carregar artigos.', error))
  }, [])

  // ── Globo ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (mapError || !containerRef.current || mapRef.current) return undefined

    let map
    try {
      map = createAtlasMap(containerRef.current, { zoom: 1.3 })
    } catch (error) {
      console.error('Atlas: falha ao criar o globo.', error)
      setMapError(true)
      return undefined
    }

    mapRef.current = map
    map.on('load', () => {
      setMapReady(true)
      updateZoomInfo()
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

    const stopMove = onMapMove(map, () => {
      updateZoomInfo()
      applyLodRef.current()
    })

    const onClick = (event) => {
      if (!placingRef.current) return
      const lat = round6(Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, event.lngLat.lat)))
      const lon = round6(normalizeLon(event.lngLat.lng))
      setForm(current => current ? { ...current, lat: String(lat), lon: String(lon) } : current)
      setPlacing(false)
    }
    map.on('click', onClick)

    const observer = new ResizeObserver(() => map.resize())
    observer.observe(containerRef.current)

    return () => {
      observer.disconnect()
      stopMove()
      markersRef.current.clear()
      labelMarkersRef.current.clear()
      draftMarkerRef.current = null
      labelDraftMarkerRef.current = null
      mapRef.current = null
      setMapReady(false)
      map.off('click', onClick)
      map.remove()
    }
  }, [mapError])

  // ── Abrir/editar ─────────────────────────────────────────────────────────
  const focusOn = useCallback((lat, lon, minZoom = 0) => {
    const map = mapRef.current
    if (!map) return
    const neededZoom = minZoom ? Math.min(ATLAS_MAX_ZOOM, minZoom + 0.3) : 0
    map.flyTo({
      center: [lon, lat],
      zoom: Math.max(map.getZoom(), 2.8, neededZoom),
      duration: 700,
      essential: true,
    })
  }, [])

  const openPlace = useCallback((place) => {
    setForm(formFromPlace(place))
    setErrors({})
    setPlacing(false)
    setArticleQuery('')
    setArticleOpen(false)
    setFlash('')
    focusOn(place.lat, place.lon, resolvePinMinZoom(place))
  }, [focusOn])

  const openLabel = useCallback((label) => {
    setForm(formFromLabel(label))
    setErrors({})
    setPlacing(false)
    setArticleQuery('')
    setArticleOpen(false)
    setFlash('')
    focusOn(label.lat, label.lon, resolveLabelMinZoom(label))
  }, [focusOn])

  const openLayer = useCallback((layer) => {
    setForm(formFromLayer(layer))
    setErrors({})
    setPlacing(false)
    setArticleQuery('')
    setArticleOpen(false)
    setFlash('')
    setListTab('layers')
  }, [])

  const handleMarkerClick = useCallback((place) => {
    // Enquanto posiciona um pino/texto novo, cliques no globo (inclusive perto
    // de pinos existentes) servem para escolher a coordenada, não para editá-los.
    if (placingRef.current) return false
    const current = placesRef.current.find(p => p.id === place.id) || place
    openPlace(current)
    return undefined
  }, [openPlace])

  const handleLabelClick = useCallback((label) => {
    if (placingRef.current) return false
    const current = labelsRef.current.find(l => l.id === label.id) || label
    openLabel(current)
    return undefined
  }, [openLabel])

  // Link vindo do card público: /manage-atlas?pino=<id>
  useEffect(() => {
    if (!pinoParam || openedPinoRef.current === pinoParam || !places.length) return
    const place = places.find(p => p.id === pinoParam)
    if (place) {
      openedPinoRef.current = pinoParam
      openPlace(place)
    }
  }, [pinoParam, places, openPlace])

  // Deep link de texto do mapa: /manage-atlas?texto=<id>
  useEffect(() => {
    if (!textoParam || openedTextoRef.current === textoParam || !labels.length) return
    const label = labels.find(l => l.id === textoParam)
    if (label) {
      openedTextoRef.current = textoParam
      openLabel(label)
    }
  }, [textoParam, labels, openLabel])

  // Deep link de camada: /manage-atlas?camada=<id>
  useEffect(() => {
    if (!camadaParam || openedCamadaRef.current === camadaParam || !layers.length) return
    const layer = layers.find(l => l.id === camadaParam)
    if (layer) {
      openedCamadaRef.current = camadaParam
      openLayer(layer)
    }
  }, [camadaParam, layers, openLayer])

  function openNew() {
    setForm({ ...EMPTY_FORM })
    setErrors({})
    setPlacing(true)
    setArticleQuery('')
    setArticleOpen(false)
    setFlash('')
    setListTab('places')
  }

  function openNewLabel() {
    setForm({ ...EMPTY_LABEL_FORM })
    setErrors({})
    setPlacing(true)
    setArticleQuery('')
    setArticleOpen(false)
    setFlash('')
    setListTab('labels')
  }

  function openNewLayer() {
    setForm({ ...EMPTY_LAYER_FORM, order: String(getNextLayerOrder(layers)) })
    setErrors({})
    setPlacing(false)
    setArticleQuery('')
    setArticleOpen(false)
    setFlash('')
    setListTab('layers')
  }

  function closeForm() {
    setForm(null)
    setErrors({})
    setPlacing(false)
    setArticleQuery('')
    setArticleOpen(false)
    if (pinoParam || textoParam || camadaParam) setSearchParams({}, { replace: true })
  }

  // ── Marcadores (pinos) ───────────────────────────────────────────────────
  const editingPlaceId = form?.kind === 'place' ? form.id : ''
  const editingLabelId = form?.kind === 'label' ? form.id : ''

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || mapError) return
    const markers = markersRef.current
    const list = places.filter(p => p.id !== editingPlaceId)
    const ids = new Set(list.map(p => p.id))

    for (const [id, marker] of markers) {
      if (!ids.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    }
    for (const place of list) {
      let marker = markers.get(place.id)
      if (!marker) {
        marker = createPlaceMarker(place, { onClick: handleMarkerClick })
        marker.addTo(map)
        markers.set(place.id, marker)
      } else {
        marker.setLngLat([place.lon, place.lat])
      }
      updatePlaceMarker(marker.getElement(), place, false)
    }
  }, [places, mapReady, mapError, editingPlaceId, handleMarkerClick])

  // ── Marcadores (textos do mapa) ──────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || mapError) return
    const markers = labelMarkersRef.current
    const list = labels.filter(l => l.id !== editingLabelId)
    const ids = new Set(list.map(l => l.id))

    for (const [id, marker] of markers) {
      if (!ids.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    }
    for (const label of list) {
      let marker = markers.get(label.id)
      if (!marker) {
        marker = createLabelMarker(label, { interactive: true, onClick: handleLabelClick })
        marker.addTo(map)
        markers.set(label.id, marker)
      } else {
        marker.setLngLat([label.lon, label.lat])
      }
      updateLabelMarker(marker.getElement(), label, false)
    }
  }, [labels, mapReady, mapError, editingLabelId, handleLabelClick])

  // Item em edição (pino ou texto): marcador arrastável que substitui o normal.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || mapError) return

    const removeDrafts = () => {
      if (draftMarkerRef.current) {
        draftMarkerRef.current.remove()
        draftMarkerRef.current = null
      }
      if (labelDraftMarkerRef.current) {
        labelDraftMarkerRef.current.remove()
        labelDraftMarkerRef.current = null
      }
    }
    if (!form) { removeDrafts(); return }

    const lat = Number(form.lat)
    const lon = Number(form.lon)
    const valid = form.lat !== '' && form.lon !== '' &&
      Number.isFinite(lat) && Number.isFinite(lon) &&
      Math.abs(lat) <= 90 && Math.abs(lon) <= 180

    if (!valid) { removeDrafts(); return }

    const onDragEnd = ({ lat: nextLat, lon: nextLon }) => {
      setForm(current => current ? {
        ...current,
        lat: String(round6(nextLat)),
        lon: String(round6(normalizeLon(nextLon))),
      } : current)
    }

    if (form.kind === 'label') {
      if (draftMarkerRef.current) {
        draftMarkerRef.current.remove()
        draftMarkerRef.current = null
      }
      const draft = {
        id: form.id || '__draft__',
        text: form.text || 'Novo texto',
        size: form.size,
        color: form.color,
        lat,
        lon,
      }
      if (!labelDraftMarkerRef.current) {
        labelDraftMarkerRef.current = createLabelMarker(draft, {
          selected: true,
          interactive: true,
          draggable: true,
          onDragEnd,
        })
        labelDraftMarkerRef.current.addTo(map)
      } else {
        labelDraftMarkerRef.current.setLngLat([lon, lat])
        updateLabelMarker(labelDraftMarkerRef.current.getElement(), draft, true)
      }
      return
    }

    if (labelDraftMarkerRef.current) {
      labelDraftMarkerRef.current.remove()
      labelDraftMarkerRef.current = null
    }
    const draft = {
      id: form.id || '__draft__',
      name: form.name || 'Novo lugar',
      type: form.type,
      lat,
      lon,
    }

    if (!draftMarkerRef.current) {
      draftMarkerRef.current = createPlaceMarker(draft, {
        selected: true,
        draggable: true,
        onDragEnd,
      })
      draftMarkerRef.current.addTo(map)
    } else {
      draftMarkerRef.current.setLngLat([lon, lat])
      updatePlaceMarker(draftMarkerRef.current.getElement(), draft, true)
    }
  }, [form, mapReady, mapError])

  // ── Prévia da camada em edição no globo ──────────────────────────────────
  // Enquanto o formulário de uma camada está aberto, mostra só ela por cima
  // da textura, com a opacidade do rascunho, para conferir o alinhamento.
  const previewLayerImage = form?.kind === 'layer' ? form.image.trim() : ''
  const previewLayerOpacity = form?.kind === 'layer' ? normalizeLayerOpacity(form.opacity) : 0
  const previewLayerId = form?.kind === 'layer' ? (form.id || '__draft__') : ''
  const previewLayerRenderMode = form?.kind === 'layer'
    ? normalizeLayerRenderMode(form.renderMode)
    : LAYER_RENDER_MODE_IMAGE

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || mapError) return
    if (!previewLayerId || !isLayerImagePath(previewLayerImage)) {
      syncAtlasLayers(map, [], {})
      return
    }
    syncAtlasLayers(
      map,
      [{
        id: previewLayerId,
        image: previewLayerImage,
        opacity: previewLayerOpacity,
        renderMode: previewLayerRenderMode,
      }],
      {
        activeIds: new Set([previewLayerId]),
        opacities: new Map([[previewLayerId, previewLayerOpacity]]),
      }
    )
  }, [previewLayerId, previewLayerImage, previewLayerOpacity, previewLayerRenderMode, mapReady, mapError])

  // ── Prévia do zoom público (limiares + anti-colisão) ─────────────────────
  // Sem a prévia, o editor mostra todos os itens para facilitar a edição.
  // O item em edição vira rascunho arrastável e não participa da prévia.
  const applyLod = useCallback(() => {
    const map = mapRef.current
    if (!map || !mapReady || mapError) return
    applyAtlasLod({
      map,
      places,
      labels,
      placeMarkers: markersRef.current,
      labelMarkers: labelMarkersRef.current,
      showAll: !lodPreview,
    })
  }, [places, labels, lodPreview, editingPlaceId, editingLabelId, mapReady, mapError])

  useEffect(() => {
    applyLodRef.current = applyLod
    applyLod()
  }, [applyLod])

  // ── Busca de artigos ─────────────────────────────────────────────────────
  const articleMatches = useMemo(() => {
    const q = normalizeText(articleQuery)
    if (!q) return []
    return articles
      .filter(a => normalizeText(`${a.title} ${a.code || ''}`).includes(q))
      .slice(0, 8)
  }, [articles, articleQuery])

  const filteredPlaces = useMemo(
    () => filterPlaces(places, { query }),
    [places, query]
  )
  const filteredLabels = useMemo(
    () => filterLabels(labels, query),
    [labels, query]
  )
  const filteredLayers = useMemo(
    () => filterLayers(layers, query),
    [layers, query]
  )

  // ── Ações do formulário ──────────────────────────────────────────────────
  function update(field, value) {
    setForm(current => current ? { ...current, [field]: value } : current)
    if (errors[field]) setErrors(current => ({ ...current, [field]: undefined }))
  }

  function pickArticle(article) {
    setForm(current => current ? {
      ...current,
      articleCode: article.code || '',
      articleId: article.id,
      articleTitle: article.title || '',
    } : current)
    setArticleQuery('')
    setArticleOpen(false)
  }

  async function handleImageUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const invalid = validateImage(file)
    if (invalid) { alert(invalid); return }
    setUploading(true)
    try {
      const url = await uploadFile(file, 'universe-wiki/atlas')
      setForm(current => current ? { ...current, image: url } : current)
    } catch {
      alert('Erro ao enviar a imagem.')
    } finally {
      setUploading(false)
    }
  }

  async function handleSave(event) {
    event.preventDefault()
    if (!form) return
    const isLabel = form.kind === 'label'
    const isLayer = form.kind === 'layer'
    const minZoom = form.minZoom === '' ? null : form.minZoom
    const payload = isLayer
      ? {
          name: form.name,
          description: form.description,
          image: form.image,
          opacity: form.opacity,
          defaultVisible: form.defaultVisible,
          order: form.order,
          renderMode: form.renderMode,
        }
      : isLabel
        ? { text: form.text, size: form.size, color: form.color, lat: form.lat, lon: form.lon, minZoom }
        : {
            name: form.name,
            type: form.type,
            lat: form.lat,
            lon: form.lon,
            description: form.description,
            image: form.image,
            articleCode: form.articleCode,
            articleId: form.articleId,
            articleTitle: form.articleTitle,
            tags: form.tags,
            minZoom,
          }
    const check = isLayer ? validateLayer(payload) : isLabel ? validateLabel(payload) : validatePlace(payload)
    if (!check.ok) { setErrors(check.errors); return }

    setSaving(true)
    setErrors({})
    try {
      if (isLayer) {
        if (form.id) await updateLayer(form.id, payload)
        else await createLayer(payload)
      } else if (isLabel) {
        if (form.id) await updateLabel(form.id, payload)
        else await createLabel(payload)
      } else if (form.id) await updatePlace(form.id, payload)
      else await createPlace(payload)
      setForm(null)
      setPlacing(false)
      setFlash(isLayer ? 'Camada salva com sucesso.' : isLabel ? 'Texto salvo com sucesso.' : 'Pino salvo com sucesso.')
      if (pinoParam || textoParam || camadaParam) setSearchParams({}, { replace: true })
    } catch (error) {
      console.error(error)
      if (error?.code === 'permission-denied') {
        setErrors({ general: 'Sem permissão para salvar. Entre com a conta de administrador.' })
      } else {
        setErrors(error.errors || {
          general: error.message || (isLayer ? 'Erro ao salvar a camada.' : isLabel ? 'Erro ao salvar o texto.' : 'Erro ao salvar o pino.'),
        })
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!form?.id) return
    const isLabel = form.kind === 'label'
    const isLayer = form.kind === 'layer'
    const noun = isLayer ? 'a camada' : isLabel ? 'o texto' : 'o pino'
    const name = isLayer ? form.name : isLabel ? form.text : form.name
    if (!window.confirm(`Excluir ${noun} "${name || 'sem nome'}"?`)) return
    setDeleting(true)
    try {
      if (isLayer) await deleteLayer(form.id)
      else if (isLabel) await deleteLabel(form.id)
      else await deletePlace(form.id)
      setForm(null)
      setPlacing(false)
      setFlash(isLayer ? 'Camada excluída.' : isLabel ? 'Texto excluído.' : 'Pino excluído.')
      if (pinoParam || textoParam || camadaParam) setSearchParams({}, { replace: true })
    } catch (error) {
      console.error(error)
      alert(error?.code === 'permission-denied'
        ? 'Sem permissão para excluir. Entre com a conta de administrador.'
        : `Erro ao excluir ${noun}.`)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="animate-fade-in">
      <Seo title="Gerir atlas" path="/manage-atlas" noindex />
      <div className="flex items-center gap-1 border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <Link to="/atlas" className="wiki-link">Atlas</Link>
        <ChevronRight size={11} />
        <span className="font-medium text-wiki-charcoal">Gerir atlas</span>
      </div>

      <div className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-wiki-border pb-2">
          <div>
            <h1 className="flex items-center gap-2 font-sans text-2xl font-bold text-wiki-charcoal">
              <Globe2 size={22} /> Gerir atlas
            </h1>
            <p className="mt-0.5 text-xs text-wiki-text-muted">
              Crie pinos, textos e camadas de imagem no globo de Valenmor. O zoom define quando pinos e textos aparecem; as camadas ficam por cima do globo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/atlas" className="btn-wiki text-xs py-1.5">
              Ver atlas
            </Link>
            <button type="button" onClick={openNewLayer} className="btn-wiki text-xs py-1.5">
              <Layers size={13} /> Nova camada
            </button>
            <button type="button" onClick={openNewLabel} className="btn-wiki text-xs py-1.5">
              <TextIcon size={13} /> Novo texto
            </button>
            <button type="button" onClick={openNew} className="btn-primary text-xs py-1.5">
              <Plus size={13} /> Novo pino
            </button>
          </div>
        </div>

        {flash && (
          <div className="mb-3 flex items-center gap-1.5 rounded border border-wiki-teal/40 bg-wiki-teal/10 px-2.5 py-1.5 text-xs font-medium text-wiki-teal">
            <Check size={13} /> {flash}
          </div>
        )}

        <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
          {/* Mapa */}
          <div className={`atlas-space relative h-[420px] w-full overflow-hidden rounded border border-wiki-border lg:h-[calc(100vh-13rem)] lg:min-h-[440px] lg:flex-1 ${placing ? 'atlas-placing' : ''}`}>
            {mapError ? (
              <div className="absolute inset-0 overflow-auto bg-[#04070d] p-3">
                <div className="relative overflow-hidden rounded border border-white/10">
                  <img src={ATLAS_PREVIEW_URL} alt="Mapa de Valenmor" className="block w-full select-none" draggable={false} />
                  {form?.kind === 'layer' && isLayerImagePath(form.image.trim()) && (
                    <img
                      src={form.image.trim()}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="pointer-events-none absolute inset-0 h-full w-full select-none object-fill"
                      style={{ opacity: normalizeLayerOpacity(form.opacity) }}
                    />
                  )}
                  {labels.map(label => {
                    const pos = latLonToMercator(label.lat, label.lon)
                    const size = getLabelSize(label.size)
                    const color = getLabelColor(label.color)
                    return (
                      <span
                        key={label.id}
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
                      <span
                        key={place.id}
                        title={place.name}
                        className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white"
                        style={{
                          left: `${pos.x * 100}%`,
                          top: `${pos.y * 100}%`,
                          background: type?.color || '#d8d8d8',
                        }}
                      />
                    )
                  })}
                </div>
                <p className="mt-2 text-center text-[10px] text-white/45">
                  WebGL indisponível: edite as coordenadas nos campos ao lado.
                </p>
              </div>
            ) : (
              <div ref={containerRef} className="atlas-map" />
            )}

            {placing && !mapError && (
              <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3">
                <div className="flex items-center gap-2 rounded-full border border-wiki-gold/50 bg-[#08111b]/95 px-3 py-1.5 text-[11px] font-medium text-wiki-gold shadow-lg">
                  <Crosshair size={13} /> Clique no globo para posicionar {form?.kind === 'label' ? 'o texto' : 'o pino'}
                  <button type="button" onClick={() => setPlacing(false)} className="pointer-events-auto ml-1 rounded p-0.5 text-white/50 hover:bg-white/10 hover:text-white" aria-label="Cancelar posicionamento">
                    <X size={12} />
                  </button>
                </div>
              </div>
            )}

            {!placing && !form && !placesLoading && !labelsLoading && !layersLoading && places.length === 0 && labels.length === 0 && layers.length === 0 && !mapError && (
              <div className="pointer-events-none absolute inset-x-0 bottom-12 z-10 flex justify-center px-3">
                <div className="rounded-full border border-white/10 bg-[#08111b]/85 px-3 py-1.5 text-[11px] text-white/60">
                  Nenhum pino, texto ou camada ainda — use “Novo pino”, “Novo texto” ou “Nova camada”.
                </div>
              </div>
            )}

            {!mapError && (
              <div className="absolute bottom-2 left-2 z-10 flex flex-wrap items-center gap-1.5">
                <span className="pointer-events-none rounded-full border border-white/10 bg-[#08111b]/90 px-2 py-1 text-[10px] font-medium text-white/70 shadow" title="Zoom atual do globo">
                  {formatZoom(zoomInfo.zoom)}× · {zoomInfo.band.label}
                </span>
                <button
                  type="button"
                  onClick={() => setLodPreview(v => !v)}
                  aria-pressed={lodPreview}
                  title="Simula no editor as regras de zoom e anti-colisão da página pública"
                  className={`rounded-full border px-2 py-1 text-[10px] font-semibold shadow transition-colors ${lodPreview ? 'border-wiki-gold/60 bg-wiki-gold/15 text-wiki-gold' : 'border-white/10 bg-[#08111b]/90 text-white/65 hover:bg-white/10 hover:text-white'}`}
                >
                  Prévia pública{lodPreview ? ' · ligada' : ''}
                </button>
              </div>
            )}
          </div>

          {/* Painel lateral */}
          <aside className="w-full flex-shrink-0 lg:w-[380px]">
            {form ? (
              <form onSubmit={handleSave} className="space-y-3 rounded border border-wiki-border bg-wiki-bg-sidebar p-3">
                <div className="flex items-center justify-between gap-2 border-b border-wiki-border pb-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-sans text-sm font-bold text-wiki-charcoal">
                      {form.kind === 'layer'
                        ? (form.id ? 'Editar camada' : 'Nova camada')
                        : form.kind === 'label'
                          ? (form.id ? 'Editar texto' : 'Novo texto')
                          : (form.id ? 'Editar pino' : 'Novo pino')}
                    </h2>
                    <p className="text-[10px] text-wiki-text-muted">
                      {form.id
                        ? `ID ${form.id}`
                        : form.kind === 'layer'
                          ? 'Imagem sobre o globo, sem posição fixa.'
                          : 'Clique no globo para definir a posição.'}
                    </p>
                  </div>
                  <button type="button" onClick={closeForm} className="btn-wiki text-xs py-1">
                    <ArrowLeft size={12} /> Voltar
                  </button>
                </div>

                {errors.general && (
                  <p className="rounded border border-wiki-red/30 bg-wiki-red/10 px-2 py-1.5 text-xs text-wiki-red">{errors.general}</p>
                )}

                {form.kind === 'layer' ? (
                  <>
                    <div>
                      <label className={labelClass} htmlFor="atlas-layer-name">Nome *</label>
                      <input id="atlas-layer-name" type="text" value={form.name} onChange={e => update('name', e.target.value)} maxLength={LAYER_NAME_MAX} placeholder="Ex.: Relevo" className={inputClass} autoFocus />
                      {errors.name && <p className={errorClass}>{errors.name}</p>}
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="atlas-layer-desc">Descrição</label>
                      <textarea id="atlas-layer-desc" rows={3} value={form.description} onChange={e => update('description', e.target.value)} maxLength={LAYER_DESCRIPTION_MAX} placeholder="Ex.: Relevo e cadeias de montanhas do planeta" className={`${inputClass} resize-y`} />
                      {errors.description && <p className={errorClass}>{errors.description}</p>}
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="atlas-layer-render-mode">Modo de renderização</label>
                      <select id="atlas-layer-render-mode" value={form.renderMode} onChange={e => update('renderMode', e.target.value)} className={inputClass}>
                        <option value={LAYER_RENDER_MODE_IMAGE}>Imagem sobreposta</option>
                        <option value={LAYER_RENDER_MODE_RELIEF3D}>Relevo 3D (terreno)</option>
                      </select>
                      <p className="mt-0.5 text-[10px] text-wiki-text-muted">
                        {form.renderMode === LAYER_RENDER_MODE_RELIEF3D
                          ? 'Usa o terreno nativo do MapLibre com os tiles de /atlas/relief-dem. A imagem abaixo fica como reserva sem WebGL2 ou se o relevo falhar.'
                          : 'Imagem Mercator 2:1 com transparência, empilhada sobre o globo.'}
                      </p>
                      {errors.renderMode && <p className={errorClass}>{errors.renderMode}</p>}
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="atlas-layer-image">{form.renderMode === LAYER_RENDER_MODE_RELIEF3D ? 'Imagem de reserva *' : 'Imagem *'}</label>
                      <input id="atlas-layer-image" type="text" list="atlas-layer-files" value={form.image} onChange={e => update('image', e.target.value)} maxLength={500} placeholder="/atlas/layers/relevo.webp" className={inputClass} />
                      <datalist id="atlas-layer-files">
                        {atlasLayerFiles.map(url => <option key={url} value={url} />)}
                      </datalist>
                      <p className="mt-0.5 text-[10px] text-wiki-text-muted">
                        {form.renderMode === LAYER_RENDER_MODE_RELIEF3D
                          ? 'Gere o relevo 3D com node scripts/prepare-atlas-relief.mjs. A imagem de reserva costuma ser /atlas/layers/relevo.webp.'
                          : <>Gere o arquivo com <code>node scripts/prepare-atlas-layer.mjs</code> e use o caminho impresso.</>}
                      </p>
                      {errors.image && <p className={errorClass}>{errors.image}</p>}
                      {form.image && (
                        <div className="relative mt-1.5 overflow-hidden rounded border border-wiki-border bg-[#0b1d2a]">
                          <img src={form.image} alt="Prévia da camada" className="h-28 w-full object-contain" />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="atlas-layer-opacity">Opacidade padrão</label>
                      <div className="rounded border border-wiki-border bg-wiki-surface/60 px-2.5 py-2">
                        <input
                          id="atlas-layer-opacity"
                          type="range"
                          min={Math.round(LAYER_OPACITY_MIN * 100)}
                          max={Math.round(LAYER_OPACITY_MAX * 100)}
                          step="5"
                          value={String(Math.round(normalizeLayerOpacity(form.opacity) * 100))}
                          onChange={e => update('opacity', String(Number(e.target.value) / 100))}
                          className="w-full accent-wiki-teal"
                        />
                        <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-wiki-text-muted">
                          <span>Opacidade inicial no globo</span>
                          <strong className="text-wiki-charcoal">{formatLayerOpacity(form.opacity)}</strong>
                        </div>
                      </div>
                      {errors.opacity && <p className={errorClass}>{errors.opacity}</p>}
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="atlas-layer-order">Ordem de empilhamento</label>
                      <input id="atlas-layer-order" type="number" min={0} max={9999} step={1} value={form.order} onChange={e => update('order', e.target.value)} className={inputClass} />
                      <p className="mt-0.5 text-[10px] text-wiki-text-muted">Menor = embaixo no globo; maior = em cima.</p>
                      {errors.order && <p className={errorClass}>{errors.order}</p>}
                    </div>

                    <label className="flex cursor-pointer items-start gap-2 rounded border border-wiki-border bg-wiki-surface/60 px-2.5 py-2">
                      <input type="checkbox" checked={!!form.defaultVisible} onChange={e => update('defaultVisible', e.target.checked)} className="mt-0.5 accent-wiki-teal" />
                      <span>
                        <span className="block text-xs font-semibold text-wiki-charcoal">Ativar por padrão</span>
                        <span className="block text-[10px] text-wiki-text-muted">A camada já abre ligada ao visitar o /atlas.</span>
                      </span>
                    </label>
                  </>
                ) : form.kind === 'label' ? (
                  <>
                    <div>
                      <label className={labelClass} htmlFor="atlas-label-text">Texto *</label>
                      <input id="atlas-label-text" type="text" value={form.text} onChange={e => update('text', e.target.value)} maxLength={120} placeholder="Ex.: Mar de Vaha" className={inputClass} autoFocus />
                      {errors.text && <p className={errorClass}>{errors.text}</p>}
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="atlas-label-size">Tamanho</label>
                      <select id="atlas-label-size" value={form.size} onChange={e => update('size', e.target.value)} className={inputClass}>
                        {LABEL_SIZES.map(size => (
                          <option key={size.id} value={size.id}>{size.label}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>Cor</label>
                      <div className="flex gap-1.5">
                        {LABEL_COLORS.map(color => {
                          const active = form.color === color.id
                          return (
                            <button
                              key={color.id}
                              type="button"
                              onClick={() => update('color', color.id)}
                              aria-pressed={active}
                              title={color.label}
                              className={`flex flex-1 items-center justify-center gap-1.5 rounded border px-2 py-1.5 text-xs transition-colors ${active ? 'border-wiki-teal bg-wiki-teal/10 font-semibold text-wiki-charcoal' : 'border-wiki-border text-wiki-text-muted hover:bg-wiki-silver/30'}`}
                            >
                              <span className="h-3 w-3 flex-shrink-0 rounded-full border border-black/25" style={{ background: color.value }} />
                              {color.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <ZoomThresholdField
                      id="atlas-label"
                      value={form.minZoom}
                      autoMinZoom={resolveLabelMinZoom({ size: form.size })}
                      onChange={value => update('minZoom', value)}
                      error={errors.minZoom}
                    />
                  </>
                ) : (
                  <>
                    <div>
                      <label className={labelClass} htmlFor="atlas-name">Nome *</label>
                      <input id="atlas-name" type="text" value={form.name} onChange={e => update('name', e.target.value)} maxLength={120} placeholder="Ex.: Porto de Aurélia" className={inputClass} autoFocus />
                      {errors.name && <p className={errorClass}>{errors.name}</p>}
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="atlas-type">Tipo</label>
                      <select id="atlas-type" value={form.type} onChange={e => update('type', e.target.value)} className={inputClass}>
                        {PLACE_TYPES.map(type => (
                          <option key={type.id} value={type.id}>{type.label}</option>
                        ))}
                      </select>
                    </div>

                    <ZoomThresholdField
                      id="atlas-place"
                      value={form.minZoom}
                      autoMinZoom={resolvePinMinZoom({ type: form.type })}
                      onChange={value => update('minZoom', value)}
                      error={errors.minZoom}
                    />
                  </>
                )}

                {form.kind !== 'layer' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={labelClass} htmlFor="atlas-lat">Latitude *</label>
                        <input id="atlas-lat" type="number" step="any" min={-MERCATOR_MAX_LAT} max={MERCATOR_MAX_LAT} value={form.lat} onChange={e => update('lat', e.target.value)} placeholder="-23.5" className={inputClass} />
                        {errors.lat && <p className={errorClass}>{errors.lat}</p>}
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="atlas-lon">Longitude *</label>
                        <input id="atlas-lon" type="number" step="any" min={-180} max={180} value={form.lon} onChange={e => update('lon', e.target.value)} placeholder="-45.2" className={inputClass} />
                        {errors.lon && <p className={errorClass}>{errors.lon}</p>}
                      </div>
                    </div>

                    <button type="button" onClick={() => setPlacing(true)} className="btn-wiki w-full justify-center text-xs py-1.5">
                      <Crosshair size={13} /> {placing ? 'Clique no globo...' : 'Escolher posição no globo'}
                    </button>
                  </>
                )}

                {form.kind === 'layer' ? null : form.kind === 'label' ? (
                  <p className="rounded border border-wiki-border bg-wiki-surface/60 px-2 py-1.5 text-[11px] leading-relaxed text-wiki-text-muted">
                    O texto aparece no globo exatamente como você digitar. Arraste o texto no mapa para ajustar a posição.
                  </p>
                ) : (
                  <>
                  <div>
                    <label className={labelClass} htmlFor="atlas-desc">Descrição</label>
                    <textarea id="atlas-desc" rows={4} value={form.description} onChange={e => update('description', e.target.value)} maxLength={2000} placeholder="História, curiosidades, o que existe neste lugar..." className={`${inputClass} resize-y`} />
                    {errors.description && <p className={errorClass}>{errors.description}</p>}
                  </div>

                  <div>
                    <label className={labelClass} htmlFor="atlas-image">Imagem</label>
                    <div className="flex gap-1.5">
                      <input id="atlas-image" type="url" value={form.image} onChange={e => update('image', e.target.value)} placeholder="https://..." className={inputClass} />
                      <label className={`btn-wiki flex-shrink-0 cursor-pointer text-xs py-1.5 ${uploading ? 'pointer-events-none opacity-50' : ''}`} title="Enviar imagem">
                        {uploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleImageUpload} disabled={uploading} />
                      </label>
                    </div>
                    {errors.image && <p className={errorClass}>{errors.image}</p>}
                    {form.image && (
                      <div className="relative mt-1.5 overflow-hidden rounded border border-wiki-border">
                        <img src={form.image} alt="Prévia" className="h-24 w-full object-cover" />
                        <button type="button" onClick={() => update('image', '')} className="absolute right-1 top-1 rounded bg-black/60 p-1 text-white hover:bg-black/80" title="Remover imagem">
                          <X size={11} />
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className={labelClass}>Artigo vinculado (opcional)</label>
                    {form.articleId ? (
                      <div className="flex items-center gap-2 rounded border border-wiki-teal/40 bg-wiki-teal/5 px-2 py-1.5">
                        <Link2 size={13} className="flex-shrink-0 text-wiki-teal" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-wiki-charcoal">{form.articleTitle || form.articleCode || 'Artigo'}</div>
                          <div className="truncate text-[10px] text-wiki-text-muted">{form.articleCode ? `[[${form.articleCode}]]` : `ID ${form.articleId}`}</div>
                        </div>
                        <button type="button" onClick={() => setForm(current => ({ ...current, articleCode: '', articleId: '', articleTitle: '' }))} className="rounded p-0.5 text-wiki-text-muted hover:bg-wiki-red/10 hover:text-wiki-red" title="Remover vínculo">
                          <X size={12} />
                        </button>
                      </div>
                    ) : (
                      <div className="relative">
                        <Search size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-wiki-text-muted" />
                        <input
                          type="text"
                          value={articleQuery}
                          onChange={e => { setArticleQuery(e.target.value); setArticleOpen(true) }}
                          onFocus={() => setArticleOpen(true)}
                          onBlur={() => setTimeout(() => setArticleOpen(false), 150)}
                          placeholder="Buscar artigo publicado..."
                          className={`${inputClass} pl-7`}
                        />
                        {articleOpen && articleQuery.trim() && (
                          <ul className="absolute z-30 mt-1 max-h-52 w-full overflow-y-auto rounded border border-wiki-border bg-wiki-surface shadow-lg">
                            {articleMatches.length === 0 ? (
                              <li className="px-2 py-1.5 text-xs italic text-wiki-text-muted">Nenhum artigo encontrado.</li>
                            ) : articleMatches.map(article => (
                              <li key={article.id}>
                                <button
                                  type="button"
                                  onMouseDown={e => e.preventDefault()}
                                  onClick={() => pickArticle(article)}
                                  className="flex w-full items-center gap-1.5 px-2 py-1.5 text-left text-xs text-wiki-text hover:bg-wiki-teal/10"
                                >
                                  <Link2 size={11} className="flex-shrink-0 text-wiki-teal" />
                                  <span className="truncate">{article.title}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                    <p className="mt-1 text-[10px] text-wiki-text-muted">O pino funciona sem artigo; o vínculo pode ser feito depois.</p>
                  </div>

                  <div>
                    <label className={labelClass} htmlFor="atlas-tags">Tags</label>
                    <input id="atlas-tags" type="text" value={form.tags} onChange={e => update('tags', e.target.value)} placeholder="porto, comércio, capital" className={inputClass} />
                    <p className="mt-0.5 text-[10px] text-wiki-text-muted">Separe por vírgulas. Até 8 tags.</p>
                    {errors.tags && <p className={errorClass}>{errors.tags}</p>}
                  </div>
                  </>
                )}

                <div className="flex flex-wrap items-center gap-2 border-t border-wiki-border pt-3">
                  <button type="submit" disabled={saving} className="btn-primary text-xs py-1.5 disabled:opacity-50">
                    {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                    {saving ? 'Salvando...' : (form.kind === 'layer' ? 'Salvar camada' : form.kind === 'label' ? 'Salvar texto' : 'Salvar pino')}
                  </button>
                  <button type="button" onClick={closeForm} className="btn-wiki text-xs py-1.5">Cancelar</button>
                  {form.id && (
                    <button type="button" onClick={handleDelete} disabled={deleting} className="btn-danger ml-auto text-xs py-1.5 disabled:opacity-50">
                      <Trash2 size={12} /> {deleting ? '...' : 'Excluir'}
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <div className="rounded border border-wiki-border bg-wiki-bg-sidebar">
                <div className="grid grid-cols-3 border-b border-wiki-border text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => { setListTab('places'); setQuery('') }}
                    className={`flex items-center justify-center gap-1.5 px-2 py-2 transition-colors ${listTab === 'places' ? 'bg-wiki-teal/10 text-wiki-teal' : 'text-wiki-text-muted hover:bg-wiki-silver/30 hover:text-wiki-charcoal'}`}
                  >
                    <MapPin size={13} /> Pinos ({places.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => { setListTab('labels'); setQuery('') }}
                    className={`flex items-center justify-center gap-1.5 border-l border-wiki-border px-2 py-2 transition-colors ${listTab === 'labels' ? 'bg-wiki-teal/10 text-wiki-teal' : 'text-wiki-text-muted hover:bg-wiki-silver/30 hover:text-wiki-charcoal'}`}
                  >
                    <TextIcon size={13} /> Textos ({labels.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => { setListTab('layers'); setQuery('') }}
                    className={`flex items-center justify-center gap-1.5 border-l border-wiki-border px-2 py-2 transition-colors ${listTab === 'layers' ? 'bg-wiki-teal/10 text-wiki-teal' : 'text-wiki-text-muted hover:bg-wiki-silver/30 hover:text-wiki-charcoal'}`}
                  >
                    <Layers size={13} /> Camadas ({layers.length})
                  </button>
                </div>
                <div className="border-b border-wiki-border p-2.5">
                  <div className="relative">
                    <Search size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-wiki-text-muted" />
                    <input
                      type="text"
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                      placeholder={listTab === 'layers' ? 'Buscar camada...' : listTab === 'labels' ? 'Buscar texto do mapa...' : 'Buscar pino cadastrado...'}
                      className={`${inputClass} pl-7`}
                    />
                    {query && (
                      <button type="button" onClick={() => setQuery('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-wiki-text-muted hover:text-wiki-charcoal" aria-label="Limpar busca">
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 text-[10px] text-wiki-text-muted">
                    {listTab === 'layers'
                      ? `${filteredLayers.length} de ${layers.length} ${layers.length === 1 ? 'camada' : 'camadas'}`
                      : listTab === 'labels'
                        ? `${filteredLabels.length} de ${labels.length} ${labels.length === 1 ? 'texto' : 'textos'}`
                        : `${filteredPlaces.length} de ${places.length} ${places.length === 1 ? 'pino' : 'pinos'}`}
                  </p>
                </div>

                {listTab === 'layers' ? (
                  layersLoading ? (
                    <div className="flex items-center gap-2 p-3 text-xs text-wiki-text-muted">
                      <Loader2 size={13} className="animate-spin" /> Carregando camadas...
                    </div>
                  ) : filteredLayers.length === 0 ? (
                    <div className="p-3 text-xs italic text-wiki-text-muted">
                      {layers.length === 0 ? 'Nenhuma camada cadastrada ainda.' : 'Nenhuma camada encontrada.'}
                    </div>
                  ) : (
                    <ul className="max-h-[calc(100vh-22rem)] divide-y divide-wiki-border/60 overflow-y-auto">
                      {filteredLayers.map(layer => (
                        <li key={layer.id}>
                          <div className="flex items-start gap-2 px-2.5 py-2 hover:bg-wiki-silver/20">
                            <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded bg-wiki-teal/10 text-wiki-teal">
                              <Layers size={14} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <button type="button" onClick={() => openLayer(layer)} className="block max-w-full truncate text-left text-xs font-semibold text-wiki-charcoal hover:text-wiki-teal">
                                {layer.name}
                              </button>
                              <div className="truncate text-[10px] text-wiki-text-muted" title={`${formatLayerOpacity(layer.opacity)} · ordem ${layer.order ?? 0}${layer.defaultVisible ? ' · ativa por padrão' : ''}`}>
                                {formatLayerOpacity(layer.opacity)} · ordem {layer.order ?? 0}{layer.defaultVisible ? ' · padrão' : ''}
                              </div>
                            </div>
                            <button type="button" onClick={() => openLayer(layer)} className="rounded p-1 text-wiki-text-muted hover:bg-wiki-teal/10 hover:text-wiki-teal" title="Editar camada">
                              <Pencil size={12} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )
                ) : listTab === 'labels' ? (
                  labelsLoading ? (
                    <div className="flex items-center gap-2 p-3 text-xs text-wiki-text-muted">
                      <Loader2 size={13} className="animate-spin" /> Carregando textos...
                    </div>
                  ) : filteredLabels.length === 0 ? (
                    <div className="p-3 text-xs italic text-wiki-text-muted">
                      {labels.length === 0 ? 'Nenhum texto cadastrado ainda.' : 'Nenhum texto encontrado.'}
                    </div>
                  ) : (
                    <ul className="max-h-[calc(100vh-22rem)] divide-y divide-wiki-border/60 overflow-y-auto">
                      {filteredLabels.map(label => {
                        const size = getLabelSize(label.size)
                        const color = getLabelColor(label.color)
                        return (
                          <li key={label.id}>
                            <div className="flex items-start gap-2 px-2.5 py-2 hover:bg-wiki-silver/20">
                              <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded bg-wiki-gold/10" style={{ color: color?.value || '#8a8a8a' }}>
                                <TextIcon size={14} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <button type="button" onClick={() => openLabel(label)} className="block max-w-full truncate text-left font-serif text-xs font-bold text-wiki-charcoal hover:text-wiki-teal" title={label.text}>
                                  {label.text}
                                </button>
                                <div className="truncate text-[10px] text-wiki-text-muted" title={`${size?.label || 'Médio'} · aparece a partir do zoom ${formatZoom(resolveLabelMinZoom(label))} · ${formatCoordinates(label.lat, label.lon, 1)}`}>
                                  {size?.label || 'Médio'} · ≥ {formatZoom(resolveLabelMinZoom(label))} · {formatCoordinates(label.lat, label.lon, 1)}
                                </div>
                              </div>
                              <button type="button" onClick={() => openLabel(label)} className="rounded p-1 text-wiki-text-muted hover:bg-wiki-teal/10 hover:text-wiki-teal" title="Editar texto">
                                <Pencil size={12} />
                              </button>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )
                ) : placesLoading ? (
                  <div className="flex items-center gap-2 p-3 text-xs text-wiki-text-muted">
                    <Loader2 size={13} className="animate-spin" /> Carregando pinos...
                  </div>
                ) : filteredPlaces.length === 0 ? (
                  <div className="p-3 text-xs italic text-wiki-text-muted">
                    {places.length === 0 ? 'Nenhum pino cadastrado ainda.' : 'Nenhum pino encontrado.'}
                  </div>
                ) : (
                  <ul className="max-h-[calc(100vh-22rem)] divide-y divide-wiki-border/60 overflow-y-auto">
                    {filteredPlaces.map(place => {
                      const type = getPlaceType(place.type)
                      return (
                        <li key={place.id}>
                          <div className="flex items-start gap-2 px-2.5 py-2 hover:bg-wiki-silver/20">
                            <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded" style={{ background: `${type?.color || '#d8d8d8'}22`, color: type?.color || '#8a8a8a' }}>
                              <TypeIcon type={place.type} size={14} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <button type="button" onClick={() => openPlace(place)} className="block max-w-full truncate text-left text-xs font-semibold text-wiki-charcoal hover:text-wiki-teal">
                                {place.name}
                              </button>
                              <div className="truncate text-[10px] text-wiki-text-muted" title={`${type?.label || 'Lugar'} · aparece a partir do zoom ${formatZoom(resolvePinMinZoom(place))} · ${formatCoordinates(place.lat, place.lon, 1)}`}>
                                {type?.label || 'Lugar'} · ≥ {formatZoom(resolvePinMinZoom(place))} · {formatCoordinates(place.lat, place.lon, 1)}
                              </div>
                            </div>
                            <button type="button" onClick={() => openPlace(place)} className="rounded p-1 text-wiki-text-muted hover:bg-wiki-teal/10 hover:text-wiki-teal" title="Editar pino">
                              <Pencil size={12} />
                            </button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
