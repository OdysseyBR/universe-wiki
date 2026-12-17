import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ChevronRight, Plus, Pencil, Trash2, Search, X, Crosshair, Loader2,
  ImagePlus, Link2, Globe2, ArrowLeft, Check,
} from 'lucide-react'
import Seo from '../components/Seo'
import TypeIcon from '../components/atlas/TypeIcon'
import { subscribePlaces, createPlace, updatePlace, deletePlace } from '../lib/atlas'
import { getPublishedArticles } from '../lib/db'
import { uploadFile, validateImage } from '../lib/cloudinary'
import {
  createAtlasMap, createPlaceMarker, updatePlaceMarker, supportsWebGL,
  ATLAS_PREVIEW_URL,
} from '../lib/atlasMap'
import {
  PLACE_TYPES, getPlaceType, formatCoordinates, validatePlace,
  MERCATOR_MAX_LAT, filterPlaces, normalizeLon, latLonToMercator,
} from '../../shared/geo'
import { normalizeText } from '../../shared/search'

const EMPTY_FORM = {
  id: '', name: '', type: 'cidade', lat: '', lon: '',
  description: '', image: '', articleCode: '', articleId: '', articleTitle: '',
  tags: '',
}

const inputClass = 'w-full rounded border border-wiki-border bg-wiki-surface px-2 py-1.5 text-sm text-wiki-text outline-none transition-colors focus:border-wiki-teal'
const labelClass = 'mb-0.5 block text-[11px] font-semibold uppercase tracking-wide text-wiki-text-muted'
const errorClass = 'mt-0.5 text-[11px] text-wiki-red'

const round6 = n => Math.round(Number(n) * 1e6) / 1e6

function formFromPlace(place) {
  return {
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
  }
}

export default function ManageAtlas() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [places, setPlaces] = useState([])
  const [loading, setLoading] = useState(true)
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

  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef(new Map())
  const draftMarkerRef = useRef(null)
  const placesRef = useRef([])
  const placingRef = useRef(false)
  const openedParamRef = useRef('')
  const pinoParam = searchParams.get('pino') || ''

  useEffect(() => { placesRef.current = places }, [places])
  useEffect(() => { placingRef.current = placing }, [placing])

  // ── Dados ────────────────────────────────────────────────────────────────
  useEffect(() => {
    const unsub = subscribePlaces(
      list => { setPlaces(list); setLoading(false) },
      error => {
        console.error('Atlas: falha ao carregar os pinos.', error)
        setLoading(false)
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
    map.on('load', () => setMapReady(true))
    map.on('error', event => {
      if (event?.error) console.warn('Atlas:', event.error.message || event.error)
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
      markersRef.current.clear()
      draftMarkerRef.current = null
      mapRef.current = null
      setMapReady(false)
      map.off('click', onClick)
      map.remove()
    }
  }, [mapError])

  // ── Abrir/editar ─────────────────────────────────────────────────────────
  const openPlace = useCallback((place) => {
    setForm(formFromPlace(place))
    setErrors({})
    setPlacing(false)
    setArticleQuery('')
    setArticleOpen(false)
    setFlash('')
    const map = mapRef.current
    if (map) {
      map.flyTo({
        center: [place.lon, place.lat],
        zoom: Math.max(map.getZoom(), 2.8),
        duration: 700,
        essential: true,
      })
    }
  }, [])

  const handleMarkerClick = useCallback((place) => {
    // Enquanto posiciona um pino novo, cliques no globo (inclusive perto de
    // pinos existentes) servem para escolher a coordenada, não para editá-los.
    if (placingRef.current) return false
    const current = placesRef.current.find(p => p.id === place.id) || place
    openPlace(current)
    return undefined
  }, [openPlace])

  // Link vindo do card público: /manage-atlas?pino=<id>
  useEffect(() => {
    if (!pinoParam || openedParamRef.current === pinoParam || !places.length) return
    const place = places.find(p => p.id === pinoParam)
    if (place) {
      openedParamRef.current = pinoParam
      openPlace(place)
    }
  }, [pinoParam, places, openPlace])

  function openNew() {
    setForm({ ...EMPTY_FORM })
    setErrors({})
    setPlacing(true)
    setArticleQuery('')
    setArticleOpen(false)
    setFlash('')
  }

  function closeForm() {
    setForm(null)
    setErrors({})
    setPlacing(false)
    setArticleQuery('')
    setArticleOpen(false)
    if (pinoParam) setSearchParams({}, { replace: true })
  }

  // ── Marcadores ───────────────────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || mapError) return
    const markers = markersRef.current
    const editingId = form?.id || ''
    const list = places.filter(p => p.id !== editingId)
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
  }, [places, mapReady, mapError, form?.id, handleMarkerClick])

  // Pino em edição (arrastável). Substitui o marcador normal do lugar.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || mapError) return
    const lat = Number(form?.lat)
    const lon = Number(form?.lon)
    const valid = !!form && form.lat !== '' && form.lon !== '' &&
      Number.isFinite(lat) && Number.isFinite(lon) &&
      Math.abs(lat) <= 90 && Math.abs(lon) <= 180

    if (!valid) {
      if (draftMarkerRef.current) {
        draftMarkerRef.current.remove()
        draftMarkerRef.current = null
      }
      return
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
        onDragEnd: ({ lat: nextLat, lon: nextLon }) => {
          setForm(current => current ? {
            ...current,
            lat: String(round6(nextLat)),
            lon: String(round6(normalizeLon(nextLon))),
          } : current)
        },
      })
      draftMarkerRef.current.addTo(map)
    } else {
      draftMarkerRef.current.setLngLat([lon, lat])
      updatePlaceMarker(draftMarkerRef.current.getElement(), draft, true)
    }
  }, [form, mapReady, mapError])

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
    const payload = {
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
    }
    const check = validatePlace(payload)
    if (!check.ok) { setErrors(check.errors); return }

    setSaving(true)
    setErrors({})
    try {
      if (form.id) await updatePlace(form.id, payload)
      else await createPlace(payload)
      setForm(null)
      setPlacing(false)
      setFlash('Pino salvo com sucesso.')
      if (pinoParam) setSearchParams({}, { replace: true })
    } catch (error) {
      console.error(error)
      if (error?.code === 'permission-denied') {
        setErrors({ general: 'Sem permissão para salvar. Entre com a conta de administrador.' })
      } else {
        setErrors(error.errors || { general: error.message || 'Erro ao salvar o pino.' })
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!form?.id) return
    if (!window.confirm(`Excluir o pino "${form.name || 'sem nome'}"?`)) return
    setDeleting(true)
    try {
      await deletePlace(form.id)
      setForm(null)
      setPlacing(false)
      setFlash('Pino excluído.')
      if (pinoParam) setSearchParams({}, { replace: true })
    } catch (error) {
      console.error(error)
      alert(error?.code === 'permission-denied'
        ? 'Sem permissão para excluir. Entre com a conta de administrador.'
        : 'Erro ao excluir o pino.')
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
              Crie pinos no globo de Valenmor e vincule artigos quando quiser.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/atlas" className="btn-wiki text-xs py-1.5">
              Ver atlas
            </Link>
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
                  <Crosshair size={13} /> Clique no globo para posicionar o pino
                  <button type="button" onClick={() => setPlacing(false)} className="pointer-events-auto ml-1 rounded p-0.5 text-white/50 hover:bg-white/10 hover:text-white" aria-label="Cancelar posicionamento">
                    <X size={12} />
                  </button>
                </div>
              </div>
            )}

            {!placing && !form && !loading && places.length === 0 && !mapError && (
              <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-3">
                <div className="rounded-full border border-white/10 bg-[#08111b]/85 px-3 py-1.5 text-[11px] text-white/60">
                  Nenhum pino ainda — clique em “Novo pino”.
                </div>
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
                      {form.id ? 'Editar pino' : 'Novo pino'}
                    </h2>
                    <p className="text-[10px] text-wiki-text-muted">
                      {form.id ? `ID ${form.id}` : 'Clique no globo para definir a posição.'}
                    </p>
                  </div>
                  <button type="button" onClick={closeForm} className="btn-wiki text-xs py-1">
                    <ArrowLeft size={12} /> Voltar
                  </button>
                </div>

                {errors.general && (
                  <p className="rounded border border-wiki-red/30 bg-wiki-red/10 px-2 py-1.5 text-xs text-wiki-red">{errors.general}</p>
                )}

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

                <div className="flex flex-wrap items-center gap-2 border-t border-wiki-border pt-3">
                  <button type="submit" disabled={saving} className="btn-primary text-xs py-1.5 disabled:opacity-50">
                    {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                    {saving ? 'Salvando...' : 'Salvar pino'}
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
                <div className="border-b border-wiki-border p-2.5">
                  <div className="relative">
                    <Search size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-wiki-text-muted" />
                    <input
                      type="text"
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                      placeholder="Buscar pino cadastrado..."
                      className={`${inputClass} pl-7`}
                    />
                    {query && (
                      <button type="button" onClick={() => setQuery('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-wiki-text-muted hover:text-wiki-charcoal" aria-label="Limpar busca">
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 text-[10px] text-wiki-text-muted">
                    {filteredPlaces.length} de {places.length} {places.length === 1 ? 'pino' : 'pinos'}
                  </p>
                </div>

                {loading ? (
                  <div className="flex items-center gap-2 p-3 text-xs text-wiki-text-muted">
                    <Loader2 size={13} className="animate-spin" /> Carregando pinos...
                  </div>
                ) : filteredPlaces.length === 0 ? (
                  <div className="p-3 text-xs italic text-wiki-text-muted">
                    {places.length === 0 ? 'Nenhum pino cadastrado ainda.' : 'Nenhum pino encontrado.'}
                  </div>
                ) : (
                  <ul className="max-h-[calc(100vh-20rem)] divide-y divide-wiki-border/60 overflow-y-auto">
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
                              <div className="truncate text-[10px] text-wiki-text-muted">
                                {type?.label || 'Lugar'} · {formatCoordinates(place.lat, place.lon, 1)}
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
