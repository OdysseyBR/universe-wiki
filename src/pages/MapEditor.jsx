import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronRight, ArrowLeft, Save, Loader, Plus, Trash2, Upload, MapPin, Image as ImageIcon, X } from 'lucide-react'
import { getMap, createMap, updateMap } from '../lib/maps'
import { getPublishedArticles } from '../lib/db'
import { uploadFile, validateImage } from '../lib/cloudinary'
import UniverseSelector from '../components/UniverseSelector'
import ArticlePicker from '../components/ArticlePicker'
import Seo from '../components/Seo'

export default function MapEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEditing = Boolean(id)
  const imgRef = useRef(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [universe, setUniverse] = useState('geral')
  const [image, setImage] = useState('')
  const [markers, setMarkers] = useState([])
  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(isEditing)
  const [notFound, setNotFound] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    getPublishedArticles().then(setArticles).catch(() => {})
  }, [])

  useEffect(() => {
    if (!isEditing) return
    getMap(id)
      .then(m => {
        if (!m) { setNotFound(true); setLoading(false); return }
        setTitle(m.title || '')
        setDescription(m.description || '')
        setUniverse(m.universe || 'geral')
        setImage(m.image || '')
        setMarkers(Array.isArray(m.markers) ? m.markers.map(x => ({
          x: Number(x.x) || 0,
          y: Number(x.y) || 0,
          code: x.code || '',
          label: x.label || '',
        })) : [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [id, isEditing])

  async function handleImageUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const err = validateImage(file)
    if (err) { alert(err); return }
    setUploading(true)
    try {
      const url = await uploadFile(file, 'universe-wiki/maps')
      setImage(url)
    } catch {
      alert('Erro ao enviar a imagem.')
    } finally {
      setUploading(false)
    }
  }

  function addMarkerAt(x = 50, y = 50) {
    setMarkers(prev => [...prev, { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, code: '', label: '' }])
  }

  function handleImageClick(e) {
    if (!image) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const x = ((e.clientX - rect.left) / rect.width) * 100
    const y = ((e.clientY - rect.top) / rect.height) * 100
    addMarkerAt(Math.min(100, Math.max(0, x)), Math.min(100, Math.max(0, y)))
  }

  function updateMarker(i, field, value) {
    setMarkers(prev => prev.map((m, idx) => idx === i ? { ...m, [field]: value } : m))
  }

  function removeMarker(i) {
    setMarkers(prev => prev.filter((_, idx) => idx !== i))
  }

  function clampCoord(value) {
    const n = Number(value)
    if (!Number.isFinite(n)) return 0
    return Math.min(100, Math.max(0, n))
  }

  async function handleSave() {
    if (!title.trim()) { alert('O título do mapa é obrigatório.'); return }
    setSaving(true)
    const data = {
      title: title.trim(),
      description: description.trim(),
      universe: universe || 'geral',
      image: image || '',
      markers: markers.map(m => ({
        x: clampCoord(m.x),
        y: clampCoord(m.y),
        code: m.code || '',
        label: (m.label || '').trim(),
      })),
    }
    try {
      if (isEditing) {
        await updateMap(id, data)
        navigate('/manage-maps')
      } else {
        await createMap(data)
        navigate('/manage-maps')
      }
    } catch {
      alert('Erro ao salvar o mapa.')
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="p-6 space-y-3 animate-pulse"><div className="h-6 w-40 bg-wiki-silver/40 rounded" /><div className="h-64 bg-wiki-silver/40 rounded" /></div>
  }

  if (isEditing && notFound) {
    return (
      <div className="p-8 text-center">
        <p className="text-wiki-text-muted italic mb-3">Mapa não encontrado.</p>
        <Link to="/manage-maps" className="wiki-link text-sm">← Voltar aos mapas</Link>
      </div>
    )
  }

  return (
    <div className="animate-fade-in">
      <Seo title={isEditing ? 'Editar mapa' : 'Novo mapa'} path={isEditing ? `/manage-maps/${id}` : '/manage-maps/new'} noindex />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <Link to="/manage-maps" className="wiki-link">Gerir mapas</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">{isEditing ? 'Editar mapa' : 'Novo mapa'}</span>
      </div>

      <div className="p-5 max-w-3xl space-y-5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-wiki-border">
          <h1 className="text-2xl font-bold text-wiki-charcoal font-sans">
            {isEditing ? 'Editar mapa' : 'Novo mapa'}
          </h1>
          <div className="flex items-center gap-2">
            <Link to="/manage-maps" className="btn-wiki text-xs"><ArrowLeft size={12} /> Voltar</Link>
            <button onClick={handleSave} disabled={saving || uploading} className="btn-primary text-xs py-1.5 disabled:opacity-50">
              {saving ? <Loader size={13} className="animate-spin" /> : <Save size={13} />}
              {saving ? 'Salvando...' : 'Salvar mapa'}
            </button>
          </div>
        </div>

        {/* Título */}
        <div>
          <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2">Título *</label>
          <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex: Mapa de Vaha"
            className="w-full border border-wiki-border bg-wiki-surface px-3 py-2 text-base font-semibold text-wiki-charcoal placeholder-wiki-silver focus:outline-none focus:border-wiki-navy" />
        </div>

        {/* Descrição */}
        <div>
          <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2">Descrição</label>
          <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2}
            placeholder="Uma breve descrição do mapa..."
            className="w-full border border-wiki-border bg-wiki-surface px-3 py-2 text-sm text-wiki-text placeholder-wiki-silver focus:outline-none focus:border-wiki-navy resize-none" />
        </div>

        {/* Universo */}
        <UniverseSelector value={universe} onChange={setUniverse} />

        {/* Imagem */}
        <div>
          <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <ImageIcon size={13} /> Imagem do mapa
          </label>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <label className="btn-wiki text-xs cursor-pointer">
              <Upload size={12} /> {uploading ? 'Enviando...' : 'Enviar imagem'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleImageUpload} disabled={uploading} />
            </label>
            <input type="text" value={image} onChange={e => setImage(e.target.value)}
              placeholder="ou cole a URL de uma imagem..."
              className="flex-1 min-w-56 border border-wiki-border bg-wiki-surface px-2 py-1.5 text-xs text-wiki-text placeholder-wiki-silver focus:outline-none focus:border-wiki-navy" />
            {image && (
              <button onClick={() => setImage('')} className="btn-danger text-xs py-1"><X size={12} /> Remover</button>
            )}
          </div>
          <p className="text-[11px] text-wiki-text-muted">JPG, PNG ou WEBP até 2MB (recomendado: imagem na horizontal).</p>
        </div>

        {/* Prévia interativa + marcadores */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider flex items-center gap-1.5">
              <MapPin size={13} /> Marcadores ({markers.length})
            </label>
            <button type="button" onClick={() => addMarkerAt()} className="flex items-center gap-1 text-xs text-wiki-teal hover:underline font-medium">
              <Plus size={12} /> Adicionar marcador
            </button>
          </div>

          {image ? (
            <div className="border border-wiki-border rounded overflow-hidden bg-wiki-bg-sidebar">
              <div className="relative inline-block w-full leading-none cursor-crosshair" onClick={handleImageClick}
                title="Clique na imagem para adicionar um marcador naquele ponto">
                <img ref={imgRef} src={image} alt="Prévia do mapa" className="block w-full h-auto select-none" draggable={false} />
                {markers.map((m, i) => (
                  <span
                    key={i}
                    style={{ left: `${clampCoord(m.x)}%`, top: `${clampCoord(m.y)}%` }}
                    className="absolute -translate-x-1/2 -translate-y-full pointer-events-none"
                  >
                    <span className="flex items-center justify-center w-6 h-6 rounded-full border-2 border-white bg-wiki-navy text-white text-[10px] font-bold shadow-md">
                      {i + 1}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="border border-dashed border-wiki-border p-6 text-center text-xs text-wiki-text-muted">
              Envie uma imagem ou cole uma URL para posicionar os marcadores.
            </div>
          )}
          {image && (
            <p className="text-[11px] text-wiki-text-muted mt-1.5">
              Clique na imagem para criar um marcador naquele ponto. Os números na prévia correspondem à lista abaixo.
            </p>
          )}
        </div>

        {markers.length > 0 && (
          <div className="space-y-2">
            {markers.map((m, i) => (
              <div key={i} className="border border-wiki-border bg-wiki-surface p-2.5 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-wiki-navy text-white text-[11px] font-bold flex items-center justify-center flex-shrink-0">
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <ArticlePicker
                      articles={articles}
                      value={m.code || ''}
                      onChange={code => updateMarker(i, 'code', code)}
                      placeholder="Artigo relacionado (opcional)..."
                    />
                  </div>
                  <button type="button" onClick={() => removeMarker(i)}
                    className="text-wiki-text-muted hover:text-wiki-red flex-shrink-0" title="Remover marcador">
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-8">
                  <input type="text" value={m.label || ''} onChange={e => updateMarker(i, 'label', e.target.value)}
                    placeholder="Rótulo exibido no marcador (opcional)"
                    className="flex-1 min-w-48 border border-wiki-border bg-wiki-surface px-2 py-1 text-xs text-wiki-text placeholder-wiki-silver focus:outline-none focus:border-wiki-navy" />
                  <label className="text-[11px] text-wiki-text-muted flex items-center gap-1">
                    X
                    <input type="number" min="0" max="100" step="0.1" value={m.x}
                      onChange={e => updateMarker(i, 'x', e.target.value)}
                      className="w-16 border border-wiki-border bg-wiki-surface px-1.5 py-1 text-xs text-wiki-text focus:outline-none focus:border-wiki-navy" />
                    %
                  </label>
                  <label className="text-[11px] text-wiki-text-muted flex items-center gap-1">
                    Y
                    <input type="number" min="0" max="100" step="0.1" value={m.y}
                      onChange={e => updateMarker(i, 'y', e.target.value)}
                      className="w-16 border border-wiki-border bg-wiki-surface px-1.5 py-1 text-xs text-wiki-text focus:outline-none focus:border-wiki-navy" />
                    %
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-wiki-border">
          <Link to="/manage-maps" className="btn-wiki text-sm"><ArrowLeft size={13} /> Cancelar</Link>
          <button onClick={handleSave} disabled={saving || uploading} className="btn-primary text-sm disabled:opacity-50">
            {saving ? <Loader size={14} className="animate-spin" /> : <Save size={14} />}
            {saving ? 'Salvando...' : 'Salvar mapa'}
          </button>
        </div>
      </div>
    </div>
  )
}
