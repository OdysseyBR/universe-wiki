import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Map as MapIcon, MapPin, Globe } from 'lucide-react'
import { getMaps } from '../lib/maps'
import { useUniverses, getUniverseLabel } from '../lib/universes'
import Seo from '../components/Seo'

export default function MapsList() {
  const [maps, setMaps] = useState([])
  const [loading, setLoading] = useState(true)
  const universes = useUniverses()

  useEffect(() => {
    getMaps()
      .then(list => { setMaps(list); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  return (
    <div className="animate-fade-in">
      <Seo title="Mapas" description="Mapas interativos dos mundos da Vaha Wiki, com marcadores que levam aos artigos." path="/maps" />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Mapas</span>
      </div>

      <div className="p-5 max-w-5xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-3 flex items-center gap-2">
          <MapIcon size={22} /> Mapas
        </h1>
        <p className="text-sm text-wiki-text-muted mb-5">
          Mapas dos universos com marcadores interativos: clique em um marcador para ver o local e abrir o artigo relacionado.
        </p>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(3)].map((_, i) => <div key={i} className="h-48 bg-wiki-silver/40 rounded animate-pulse" />)}
          </div>
        ) : maps.length === 0 ? (
          <div className="border border-wiki-border bg-wiki-bg-sidebar p-6 text-center text-sm text-wiki-text-muted">
            <p className="italic mb-2">Nenhum mapa cadastrado ainda.</p>
            <p className="text-xs">O admin pode criar mapas em <strong>Gerir mapas</strong>.</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {maps.map(map => {
              const uni = getUniverseLabel(map.universe, universes)
              const markerCount = Array.isArray(map.markers) ? map.markers.length : 0
              return (
                <Link
                  key={map.id}
                  to={`/maps/${map.id}`}
                  className="border border-wiki-border bg-wiki-bg-infobox rounded overflow-hidden hover:border-wiki-teal transition-colors group"
                >
                  <div className="aspect-video bg-wiki-bg-sidebar flex items-center justify-center overflow-hidden border-b border-wiki-border">
                    {map.image
                      ? <img src={map.image} alt={map.title} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
                      : <MapIcon size={32} className="text-wiki-text-muted/50" />}
                  </div>
                  <div className="p-3">
                    <div className="text-sm font-semibold text-wiki-link group-hover:underline">{map.title}</div>
                    {map.description && <p className="text-xs text-wiki-text-muted mt-1 line-clamp-2">{map.description}</p>}
                    <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] text-wiki-text-muted">
                      <span className="inline-flex items-center gap-1"><MapPin size={11} /> {markerCount} {markerCount === 1 ? 'marcador' : 'marcadores'}</span>
                      {uni && <span className="inline-flex items-center gap-0.5"><Globe size={10} /> {uni}</span>}
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
