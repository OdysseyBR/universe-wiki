import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Plus, Pencil, Trash2, Map as MapIcon, MapPin } from 'lucide-react'
import { getMaps, deleteMap } from '../lib/maps'
import { useUniverses, getUniverseLabel } from '../lib/universes'
import { formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import Seo from '../components/Seo'

export default function ManageMaps() {
  const [maps, setMaps] = useState([])
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState('')
  const universes = useUniverses()

  useEffect(() => {
    getMaps()
      .then(list => { setMaps(list); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  async function handleDelete(map) {
    if (!window.confirm(`Deletar o mapa "${map.title}"?`)) return
    setDeletingId(map.id)
    try {
      await deleteMap(map.id)
      setMaps(prev => prev.filter(m => m.id !== map.id))
    } catch {
      alert('Erro ao deletar o mapa.')
    } finally {
      setDeletingId('')
    }
  }

  return (
    <div className="animate-fade-in">
      <Seo title="Gerir mapas" path="/manage-maps" noindex />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Gerir mapas</span>
      </div>

      <div className="p-5 max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-wiki-border mb-4">
          <h1 className="text-2xl font-bold text-wiki-charcoal font-sans flex items-center gap-2">
            <MapIcon size={22} /> Gerir mapas
          </h1>
          <Link to="/manage-maps/new" className="btn-primary text-xs py-1.5">
            <Plus size={13} /> Novo mapa
          </Link>
        </div>

        {loading ? (
          <div className="space-y-2">{[...Array(4)].map((_, i) => <div key={i} className="h-12 bg-wiki-silver/40 rounded animate-pulse" />)}</div>
        ) : maps.length === 0 ? (
          <div className="border border-wiki-border bg-wiki-bg-sidebar p-6 text-center text-sm text-wiki-text-muted">
            <p className="italic mb-2">Nenhum mapa cadastrado.</p>
            <Link to="/manage-maps/new" className="wiki-link text-xs">Criar o primeiro mapa →</Link>
          </div>
        ) : (
          <ul className="divide-y divide-wiki-border/60 border-y border-wiki-border">
            {maps.map(map => {
              const uni = getUniverseLabel(map.universe, universes)
              const markers = Array.isArray(map.markers) ? map.markers.length : 0
              const date = map.updatedAt?.toDate
                ? formatDistanceToNow(map.updatedAt.toDate(), { locale: ptBR, addSuffix: true })
                : ''
              return (
                <li key={map.id} className="flex items-start gap-3 py-3">
                  <div className="w-24 h-14 flex-shrink-0 border border-wiki-border bg-wiki-bg-sidebar overflow-hidden rounded flex items-center justify-center">
                    {map.image
                      ? <img src={map.image} alt="" className="w-full h-full object-cover" />
                      : <MapIcon size={18} className="text-wiki-text-muted/50" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <Link to={`/maps/${map.id}`} className="wiki-link font-semibold text-sm">{map.title}</Link>
                    {map.description && <p className="text-xs text-wiki-text-muted line-clamp-1">{map.description}</p>}
                    <div className="text-[11px] text-wiki-text-muted mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span className="inline-flex items-center gap-1"><MapPin size={10} /> {markers} {markers === 1 ? 'marcador' : 'marcadores'}</span>
                      {uni && <span>· {uni}</span>}
                      {date && <span>· atualizado {date}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Link to={`/manage-maps/${map.id}`} className="btn-wiki text-xs py-1">
                      <Pencil size={12} /> Editar
                    </Link>
                    <button onClick={() => handleDelete(map)} disabled={deletingId === map.id}
                      className="btn-danger text-xs py-1 disabled:opacity-40">
                      <Trash2 size={12} /> {deletingId === map.id ? '...' : 'Deletar'}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
