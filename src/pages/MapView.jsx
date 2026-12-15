import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronRight, Map as MapIcon, MapPin, Globe, ArrowRight, X } from 'lucide-react'
import { getMap } from '../lib/maps'
import { getPublishedArticles } from '../lib/db'
import { buildArticleIndex, resolveWikiTarget } from '../lib/wikilink'
import { useUniverses, getUniverseLabel } from '../lib/universes'
import { CategoryIcon } from '../lib/categoryIcons'
import { CATEGORY_ICONS } from '../lib/db'
import Seo from '../components/Seo'

export default function MapView() {
  const { id } = useParams()
  const [map, setMap] = useState(null)
  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(true)
  const [active, setActive] = useState(-1)
  const universes = useUniverses()

  useEffect(() => {
    window.scrollTo(0, 0)
    setLoading(true)
    setActive(-1)
    Promise.all([getMap(id), getPublishedArticles()])
      .then(([m, list]) => { setMap(m); setArticles(list); setLoading(false) })
      .catch(() => setLoading(false))
  }, [id])

  const index = useMemo(() => buildArticleIndex(articles), [articles])
  const markers = useMemo(() => {
    if (!Array.isArray(map?.markers)) return []
    return map.markers.map(m => ({
      ...m,
      resolved: m.code ? resolveWikiTarget(m.code, index).article : null,
    }))
  }, [map, index])

  if (loading) {
    return (
      <div className="p-6 space-y-3 animate-pulse">
        <div className="h-6 w-48 bg-wiki-silver/40 rounded" />
        <div className="h-80 bg-wiki-silver/40 rounded" />
      </div>
    )
  }

  if (!map) {
    return (
      <div className="p-8 text-center">
        <p className="text-wiki-text-muted italic mb-3">Mapa não encontrado.</p>
        <Link to="/maps" className="wiki-link text-sm">← Voltar aos mapas</Link>
      </div>
    )
  }

  const uni = getUniverseLabel(map.universe, universes)
  const activeMarker = active >= 0 ? markers[active] : null

  return (
    <div className="animate-fade-in">
      <Seo title={map.title} description={map.description || `Mapa: ${map.title}`} path={`/maps/${id}`} />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <Link to="/maps" className="wiki-link">Mapas</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">{map.title}</span>
      </div>

      <div className="p-5 max-w-5xl">
        <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-wiki-border mb-4">
          <div>
            <h1 className="text-2xl font-bold text-wiki-charcoal font-sans flex items-center gap-2">
              <MapIcon size={22} /> {map.title}
            </h1>
            {map.description && <p className="text-sm text-wiki-text-muted mt-1">{map.description}</p>}
          </div>
          {uni && (
            <span className="inline-flex items-center gap-0.5 text-xs bg-wiki-teal/10 border border-wiki-teal/25 text-wiki-teal px-2 py-0.5 rounded font-medium">
              <Globe size={10} /> {uni}
            </span>
          )}
        </div>

        {!map.image ? (
          <div className="border border-wiki-border bg-wiki-bg-sidebar p-8 text-center text-sm text-wiki-text-muted italic">
            Este mapa ainda não tem imagem.
          </div>
        ) : (
          <div className="border border-wiki-border rounded overflow-hidden bg-wiki-bg-sidebar">
            <div className="relative inline-block w-full leading-none">
              <img src={map.image} alt={map.title} className="block w-full h-auto select-none" draggable={false} />
              {markers.map((m, i) => {
                const isActive = i === active
                const left = Math.min(100, Math.max(0, Number(m.x) || 0))
                const top = Math.min(100, Math.max(0, Number(m.y) || 0))
                return (
                  <button
                    key={i}
                    type="button"
                    title={m.label || m.code || `Marcador ${i + 1}`}
                    onClick={() => setActive(isActive ? -1 : i)}
                    style={{ left: `${left}%`, top: `${top}%` }}
                    className={`map-marker ${isActive ? 'bg-wiki-gold text-wiki-charcoal ring-4 ring-wiki-gold/30' : m.resolved ? 'bg-wiki-navy text-white' : 'bg-wiki-text-muted text-white'}`}
                  >
                    <MapPin size={13} />
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {markers.length > 0 && activeMarker && (
          <div className="mt-4 border border-wiki-teal/50 bg-wiki-bg-infobox p-3 rounded flex items-start gap-3">
            <MapPin size={16} className="text-wiki-teal mt-0.5 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-wiki-charcoal">
                {activeMarker.label || activeMarker.resolved?.title || activeMarker.code || 'Marcador'}
              </div>
              {activeMarker.label && activeMarker.resolved && activeMarker.label !== activeMarker.resolved.title && (
                <div className="text-xs text-wiki-text-muted">{activeMarker.resolved.title}</div>
              )}
              {activeMarker.resolved ? (
                <Link to={`/article/${activeMarker.resolved.id}`} className="wiki-link text-xs inline-flex items-center gap-1 mt-1 font-medium">
                  <CategoryIcon name={CATEGORY_ICONS[activeMarker.resolved.category] || 'scroll'} size={12} />
                  Abrir artigo: {activeMarker.resolved.title} <ArrowRight size={11} />
                </Link>
              ) : (
                <p className="text-xs text-wiki-text-muted mt-1">
                  {activeMarker.code
                    ? <>Menção <code className="font-mono">[[{activeMarker.code}]]</code> não corresponde a nenhum artigo publicado.</>
                    : 'Marcador sem artigo vinculado.'}
                </p>
              )}
            </div>
            <button onClick={() => setActive(-1)} className="text-wiki-text-muted hover:text-wiki-charcoal" title="Fechar">
              <X size={14} />
            </button>
          </div>
        )}

        {markers.length > 0 && (
          <section className="mt-6">
            <h2 className="text-lg font-bold text-wiki-charcoal border-b border-wiki-border pb-1 mb-2 font-sans flex items-center gap-1.5">
              <MapPin size={16} /> Marcadores ({markers.length})
            </h2>
            <ul className="grid sm:grid-cols-2 gap-1.5">
              {markers.map((m, i) => {
                const label = m.label || m.resolved?.title || m.code || `Marcador ${i + 1}`
                return (
                  <li key={i} className={`flex items-center gap-2 text-sm border rounded px-2.5 py-1.5 ${active === i ? 'border-wiki-teal bg-wiki-teal/5' : 'border-wiki-border'}`}>
                    <button type="button" onClick={() => setActive(active === i ? -1 : i)}
                      className="text-xs font-mono text-wiki-text-muted hover:text-wiki-teal flex-shrink-0" title="Mostrar no mapa">
                      #{i + 1}
                    </button>
                    {m.resolved ? (
                      <Link to={`/article/${m.resolved.id}`} className="wiki-link truncate">{label}</Link>
                    ) : (
                      <span className="text-wiki-text-muted truncate">{label}</span>
                    )}
                    {m.label && m.resolved && m.label !== m.resolved.title && (
                      <span className="text-[11px] text-wiki-text-muted ml-auto truncate">{m.resolved.title}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
