import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import {
  getAllArticles, subscribeToCategorias, CATEGORY_LABELS, CATEGORY_ICONS,
} from '../lib/db'
import { useUniverses, getUniverseLabel } from '../lib/universes'
import { CategoryIcon } from '../lib/categoryIcons'
import { Search, Loader, ChevronRight, X, Sparkles } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { searchWikiArticles, highlightSegments, highlightTerms } from '../../shared/search'
import { SITE_NAME } from '../../shared/site'
import Seo from '../components/Seo'

function Highlighted({ text, terms }) {
  if (!text) return null
  const segments = highlightSegments(text, terms)
  return segments.map((seg, i) => seg.match
    ? <mark key={i} className="bg-wiki-gold/35 text-wiki-charcoal rounded px-0.5">{seg.text}</mark>
    : <span key={i}>{seg.text}</span>)
}

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { isAdmin } = useAuth()
  const universes = useUniverses()
  const [categories, setCategories] = useState([])
  const [allArticles, setAllArticles] = useState([])
  const [articlesLoading, setArticlesLoading] = useState(true)

  const q = searchParams.get('q') || ''
  const cat = searchParams.get('cat') || ''
  const uni = searchParams.get('uni') || ''
  const [query, setQuery] = useState(q)

  useEffect(() => { setQuery(q) }, [q])

  useEffect(() => {
    const unsub = subscribeToCategorias(setCategories)
    return () => unsub()
  }, [])

  useEffect(() => {
    let alive = true
    setArticlesLoading(true)
    getAllArticles()
      .then(list => { if (alive) { setAllArticles(list); setArticlesLoading(false) } })
      .catch(() => { if (alive) { setAllArticles([]); setArticlesLoading(false) } })
    return () => { alive = false }
  }, [])

  // Ressincroniza se o admin entrar/sair (rascunhos só aparecem para o admin).
  const search = useMemo(
    () => searchWikiArticles(allArticles, q, {
      includeDrafts: isAdmin,
      category: cat,
      universe: uni,
      limit: 100,
    }),
    [allArticles, q, isAdmin, cat, uni]
  )

  const terms = useMemo(() => highlightTerms(search.parsed), [search.parsed])
  const results = search.results
  const searched = Boolean(q.trim())
  const loading = articlesLoading

  const categoryLabel = (id) => categories.find(c => c.id === id)?.label || CATEGORY_LABELS[id] || id
  const categoryIcon = (id) => categories.find(c => c.id === id)?.icon || CATEGORY_ICONS[id] || 'scroll'

  function updateParams(next) {
    const params = {}
    if (next.q?.trim()) params.q = next.q.trim()
    if (next.cat) params.cat = next.cat
    if (next.uni) params.uni = next.uni
    setSearchParams(params)
  }

  function handleSearch(e) {
    e.preventDefault()
    updateParams({ q: query, cat, uni })
  }

  function clearFilters() {
    updateParams({ q, cat: '', uni: '' })
  }

  function applySuggestion() {
    if (!search.suggestion) return
    setQuery(search.suggestion)
    updateParams({ q: search.suggestion, cat, uni })
  }

  const hasFilters = Boolean(cat || uni)

  return (
    <div className="animate-fade-in">
      <Seo title="Buscar" description={`Busque artigos na ${SITE_NAME}: busca inteligente com acentos, prefixo, frases, tags e filtros.`} path="/search" noindex />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Buscar</span>
      </div>

      <div className="p-5 max-w-3xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-5">
          Buscar no wiki
        </h1>

        <form onSubmit={handleSearch} className="flex gap-2 mb-3">
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder='Buscar artigos... ex: "casa norte", #magia'
            className="flex-1 border border-wiki-border text-sm px-3 py-2 focus:outline-none focus:border-wiki-navy text-wiki-text bg-wiki-surface rounded"
            autoFocus
          />
          <button type="submit" className="btn-primary px-5">
            {loading ? <Loader size={14} className="animate-spin" /> : <Search size={14} />}
            Buscar
          </button>
        </form>

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <select
            value={cat}
            onChange={e => updateParams({ q, cat: e.target.value, uni })}
            aria-label="Filtrar por categoria"
            className="border border-wiki-border bg-wiki-surface text-wiki-text text-xs px-2 py-1.5 rounded focus:outline-none focus:border-wiki-navy max-w-56"
          >
            <option value="">Todas as categorias</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <select
            value={uni}
            onChange={e => updateParams({ q, cat, uni: e.target.value })}
            aria-label="Filtrar por universo"
            className="border border-wiki-border bg-wiki-surface text-wiki-text text-xs px-2 py-1.5 rounded focus:outline-none focus:border-wiki-navy max-w-56"
          >
            <option value="">Todos os universos</option>
            {universes.map(u => <option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
          {hasFilters && (
            <button type="button" onClick={clearFilters}
              className="flex items-center gap-1 text-xs text-wiki-text-muted hover:text-wiki-charcoal px-1.5 py-1">
              <X size={12} /> Limpar filtros
            </button>
          )}
        </div>

        <p className="text-xs text-wiki-text-muted mb-5">
          A busca ignora acentos e maiúsculas, aceita prefixos e corrige pequenos erros de digitação.
          Use <code className="bg-wiki-silver/40 px-1 rounded">#tag</code> para tags e{' '}
          <code className="bg-wiki-silver/40 px-1 rounded">"palavra outra"</code> para frases exatas.
        </p>

        {!loading && searched && (
          <>
            <div className="text-sm text-wiki-text-muted mb-1 pb-2 border-b border-wiki-border flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                {results.length === 0
                  ? `Nenhum resultado para "${q}".`
                  : `${search.total} resultado${search.total !== 1 ? 's' : ''} para "${q}"`}
              </span>
              {hasFilters && (
                <span className="text-xs">
                  filtrando por
                  {cat && <> categoria <strong className="text-wiki-charcoal">{categoryLabel(cat)}</strong></>}
                  {cat && uni && ' e'}
                  {uni && <> universo <strong className="text-wiki-charcoal">{getUniverseLabel(uni, universes) || uni}</strong></>}
                </span>
              )}
              {search.relaxed && results.length > 0 && (
                <span className="text-xs px-2 py-0.5 rounded border border-wiki-gold/50 bg-wiki-gold/15 text-wiki-charcoal">
                  Resultados aproximados — nenhum artigo tem todos os termos
                </span>
              )}
            </div>

            {search.suggestion && (
              <p className="text-sm text-wiki-text-muted mb-4">
                Você quis dizer:{' '}
                <button type="button" onClick={applySuggestion} className="wiki-link font-medium">
                  {search.suggestion}
                </button>
                ?
              </p>
            )}

            {results.length === 0 ? (
              <div className="border border-wiki-border bg-wiki-bg-infobox rounded p-5 text-sm text-wiki-text">
                <p className="font-medium text-wiki-charcoal mb-1">Nada encontrado por aqui.</p>
                <ul className="list-disc ml-5 text-xs text-wiki-text-muted space-y-1 mb-3">
                  <li>Confira a ortografia ou tente menos palavras.</li>
                  <li>Use termos mais gerais (ex.: “reino” em vez de “reino de Alfa do norte”).</li>
                  <li>Remova filtros ou procure por uma tag com <code>#tag</code>.</li>
                </ul>
                <Link to={`/ask?q=${encodeURIComponent(q)}`} className="btn-primary text-xs inline-flex">
                  <Sparkles size={13} /> Perguntar à IA
                </Link>
              </div>
            ) : (
              <div className="space-y-0">
                {results.map((result, i) => {
                  const article = result.article
                  const uniLabel = getUniverseLabel(article.universe || 'geral', universes)
                  return (
                    <div key={article.id} className={`py-3 text-sm ${i !== 0 ? 'border-t border-wiki-border/50' : ''}`}>
                      <div className="flex items-start gap-2 flex-wrap">
                        <Link to={`/article/${article.id}`} className="wiki-link font-medium text-base">
                          <Highlighted text={article.title} terms={terms} />
                        </Link>
                        {article.code && (
                          <span className="text-[10px] font-mono text-wiki-text-muted mt-1">{article.code}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span className="text-wiki-text-muted text-xs flex items-center gap-1">
                          <CategoryIcon name={categoryIcon(article.category)} size={12} />
                          {categoryLabel(article.category)}
                        </span>
                        {uniLabel && (
                          <span className="text-[10px] uppercase tracking-wide text-wiki-text-muted border border-wiki-border rounded px-1.5 py-0.5">
                            {uniLabel}
                          </span>
                        )}
                        {article.tags?.map(tag => (
                          <span key={tag} className="category-tag">
                            <Highlighted text={`#${tag}`} terms={terms} />
                          </span>
                        ))}
                      </div>
                      {result.snippet.text && (
                        <p className="text-wiki-text-muted text-xs mt-1.5 leading-relaxed">
                          {result.snippet.field === 'timeline' && <span className="font-semibold text-wiki-charcoal">Linha do tempo: </span>}
                          {result.snippet.field === 'infobox' && <span className="font-semibold text-wiki-charcoal">Infobox: </span>}
                          <Highlighted text={result.snippet.text} terms={terms} />
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        {!searched && !loading && (
          <div className="text-xs text-wiki-text-muted border border-dashed border-wiki-border rounded p-4">
            Digite algo acima para buscar em títulos, resumos, conteúdo, linha do tempo, infobox e tabelas.
          </div>
        )}
      </div>
    </div>
  )
}
