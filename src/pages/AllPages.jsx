import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Search } from 'lucide-react'
import { getPublishedArticles, getAllCategories, CATEGORY_LABELS, CATEGORY_ICONS } from '../lib/db'
import { CategoryIcon } from '../lib/categoryIcons'
import { useUniverses, getUniverseLabel } from '../lib/universes'
import Seo from '../components/Seo'

function firstLetter(title) {
  const s = String(title || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  const c = s[0]
  return c >= 'A' && c <= 'Z' ? c : '#'
}

export default function AllPages() {
  const [articles, setArticles] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [universe, setUniverse] = useState('')
  const universes = useUniverses()

  useEffect(() => {
    Promise.all([getPublishedArticles(), getAllCategories()]).then(([arts, cats]) => {
      setArticles(arts)
      setCategories(cats)
      setLoading(false)
    })
  }, [])

  const catMap = useMemo(() => {
    const map = {}
    for (const c of categories) map[c.id] = c
    return map
  }, [categories])

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return articles.filter(a => {
      if (category && a.category !== category) return false
      if (universe && a.universe !== universe) return false
      if (!term) return true
      return (a.title || '').toLowerCase().includes(term) ||
        (a.code || '').toLowerCase().includes(term) ||
        (a.summary || '').toLowerCase().includes(term) ||
        (a.tags || []).some(t => t.toLowerCase().includes(term))
    }).sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'))
  }, [articles, q, category, universe])

  const groups = useMemo(() => {
    const map = new Map()
    for (const a of filtered) {
      const letter = firstLetter(a.title)
      if (!map.has(letter)) map.set(letter, [])
      map.get(letter).push(a)
    }
    return [...map.entries()].sort((a, b) => {
      if (a[0] === '#') return 1
      if (b[0] === '#') return -1
      return a[0].localeCompare(b[0])
    })
  }, [filtered])

  return (
    <div className="animate-fade-in">
      <Seo title="Todas as páginas" description="Índice alfabético de todos os artigos da Vaha Wiki." path="/special/all" />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <Link to="/special" className="wiki-link">Ferramentas especiais</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Todas as páginas</span>
      </div>

      <div className="p-5 max-w-4xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-4">
          Todas as páginas
        </h1>

        <div className="flex flex-wrap gap-2 mb-4">
          <div className="flex items-center gap-1.5 border border-wiki-border bg-wiki-surface px-2 rounded flex-1 min-w-48">
            <Search size={13} className="text-wiki-text-muted flex-shrink-0" />
            <input
              type="text"
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Filtrar por título, código, resumo ou tag..."
              className="flex-1 py-1.5 text-sm bg-transparent outline-none text-wiki-text placeholder-wiki-silver"
            />
          </div>
          <select value={category} onChange={e => setCategory(e.target.value)}
            className="text-sm border border-wiki-border px-2 py-1.5 text-wiki-text bg-wiki-surface focus:outline-none max-w-56">
            <option value="">Todas as categorias</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <select value={universe} onChange={e => setUniverse(e.target.value)}
            className="text-sm border border-wiki-border px-2 py-1.5 text-wiki-text bg-wiki-surface focus:outline-none max-w-56">
            <option value="">Todos os universos</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
        </div>

        <p className="text-xs text-wiki-text-muted mb-5 pb-2 border-b border-wiki-border">
          {loading ? '...' : `${filtered.length} ${filtered.length === 1 ? 'página' : 'páginas'} encontrada${filtered.length === 1 ? '' : 's'}`}
          {articles.length !== filtered.length && !loading ? ` de ${articles.length} publicadas` : ''}
        </p>

        {loading ? (
          <div className="space-y-2">{[...Array(6)].map((_, i) => <div key={i} className="h-6 bg-wiki-silver/40 rounded animate-pulse" />)}</div>
        ) : groups.length === 0 ? (
          <p className="text-sm text-wiki-text-muted italic">Nenhuma página encontrada.</p>
        ) : (
          <div className="space-y-6">
            {groups.map(([letter, items]) => (
              <section key={letter}>
                <h2 className="text-lg font-bold text-wiki-navy border-b border-wiki-border pb-1 mb-2 font-sans">{letter}</h2>
                <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-1">
                  {items.map(a => {
                    const cat = catMap[a.category]
                    const label = cat?.label || CATEGORY_LABELS[a.category] || a.category
                    const icon = cat?.icon || CATEGORY_ICONS[a.category] || 'scroll'
                    const uni = getUniverseLabel(a.universe, universes)
                    return (
                      <li key={a.id} className="flex items-start gap-1.5 py-1 text-sm">
                        <CategoryIcon name={icon} size={13} className="text-wiki-text-muted flex-shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <Link to={`/article/${a.id}`} className="wiki-link font-medium">{a.title}</Link>
                          <span className="text-[10px] text-wiki-text-muted ml-2">{label}{uni ? ` · ${uni}` : ''}</span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
