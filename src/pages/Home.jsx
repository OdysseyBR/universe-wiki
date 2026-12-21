import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { getRecentArticles, getPublishedArticles, getAllCategories, CATEGORY_LABELS, CATEGORY_ICONS } from '../lib/db'
import { CategoryIcon } from '../lib/categoryIcons'
import { Plus, Clock, ChevronRight, Globe, Globe2, ListTree, History, Map as MapIcon, BookOpen, Info, Shuffle, Sparkles } from 'lucide-react'
import { getUniverseLabel, useUniverses } from '../lib/universes'
import { formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import Seo from '../components/Seo'

const QUICK_LINKS = [
  { to: '/special/all', label: 'Todas as páginas', icon: ListTree },
  { to: '/timeline', label: 'Linha do tempo', icon: History },
  { to: '/maps', label: 'Mapas', icon: MapIcon },
  { to: '/glossary', label: 'Glossário', icon: BookOpen },
  { to: '/special/random', label: 'Artigo aleatório', icon: Shuffle },
  { to: '/about', label: 'Sobre a Wiki', icon: Info },
]

export default function Home() {
  const { isAdmin } = useAuth()
  const [recent, setRecent] = useState([])
  const [allPublished, setAllPublished] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const universes = useUniverses()

  useEffect(() => {
    Promise.all([getRecentArticles(10), getPublishedArticles(), getAllCategories()]).then(([arts, published, cats]) => {
      setRecent(arts)
      setAllPublished(published)
      setCategories(cats)
      setLoading(false)
    })
  }, [])

  const stats = useMemo(() => ({
    articles: allPublished.length,
    categories: new Set(allPublished.map(a => a.category).filter(Boolean)).size,
    universes: new Set(allPublished.map(a => a.universe).filter(Boolean)).size,
  }), [allPublished])

  return (
    <div className="p-6 pb-28 max-w-4xl animate-fade-in">
      <Seo path="/" />

      {/* Atalhos flutuantes para o Atlas e a IA */}
      <div className="fixed bottom-4 right-4 z-20 flex flex-col items-end gap-2 print:hidden sm:bottom-6 sm:right-6">
        <Link
          to="/ask"
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-wiki-teal-dark px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-black/20 transition-transform hover:-translate-y-0.5 hover:bg-wiki-teal focus:outline-none focus-visible:ring-2 focus-visible:ring-wiki-gold sm:px-4 sm:py-2.5 sm:text-sm"
          title="Perguntar à IA sobre a wiki"
        >
          <Sparkles size={15} className="flex-shrink-0" />
          Perguntar à IA
        </Link>
        <Link
          to="/atlas"
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-wiki-navy px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-black/20 transition-transform hover:-translate-y-0.5 hover:bg-wiki-navy-light focus:outline-none focus-visible:ring-2 focus-visible:ring-wiki-gold sm:px-4 sm:py-2.5 sm:text-sm"
          title="Explorar o Atlas de Valenmor"
        >
          <Globe2 size={15} className="flex-shrink-0" />
          Atlas de Valenmor
        </Link>
      </div>

      {/* Title */}
      <div className="border-b border-wiki-border pb-3 mb-5">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans">Bem-vindo ao Vaha Wiki</h1>
        <p className="text-sm text-wiki-text-muted mt-1">
          A enciclopédia do universo literário — {loading
            ? '...'
            : `${stats.articles} ${stats.articles === 1 ? 'artigo publicado' : 'artigos publicados'} em ${stats.categories} ${stats.categories === 1 ? 'categoria' : 'categorias'} e ${stats.universes} ${stats.universes === 1 ? 'universo' : 'universos'}`}
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Main */}
        <div className="flex-1 min-w-0">

          {/* Intro box */}
          <div className="border border-wiki-border bg-wiki-bg-infobox p-4 mb-5 text-sm">
            <p className="text-wiki-text leading-relaxed">
              Este wiki documenta o universo literário criado pelo autor — um mundo realista com múltiplas
              histórias que abrangem temas como ciência, política, cultura e muito mais. Use o menu lateral
              para navegar pelas categorias ou a busca para encontrar artigos específicos.
            </p>
          </div>

          {/* Exploração rápida */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-6">
            {QUICK_LINKS.map(item => {
              const Icon = item.icon
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex items-center gap-2 border border-wiki-border bg-wiki-bg-sidebar px-3 py-2 text-xs text-wiki-link hover:border-wiki-teal hover:bg-wiki-surface transition-colors rounded"
                >
                  <Icon size={14} className="flex-shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              )
            })}
          </div>

          {/* Atualizados recentemente */}
          <div className="mb-6">
            <h2 className="text-lg font-bold text-wiki-charcoal border-b border-wiki-border pb-1 mb-3 font-sans">
              Atualizados recentemente
            </h2>
            {loading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => <div key={i} className="h-6 bg-wiki-silver/40 rounded animate-pulse" />)}
              </div>
            ) : recent.length === 0 ? (
              <div className="text-sm text-wiki-text-muted italic py-4">
                Nenhum artigo ainda.{' '}
                {isAdmin && <Link to="/new" className="wiki-link">Criar o primeiro artigo →</Link>}
              </div>
            ) : (
              <ul className="space-y-0">
                {recent.map((article, i) => {
                  const date = article.updatedAt?.toDate
                    ? formatDistanceToNow(article.updatedAt.toDate(), { locale: ptBR, addSuffix: true })
                    : ''
                  return (
                    <li key={article.id} className={`flex items-start gap-2 py-2 text-sm ${i !== 0 ? 'border-t border-wiki-border/50' : ''}`}>
                      <span className="text-wiki-text-muted mt-0.5 flex-shrink-0">
                        <CategoryIcon name={CATEGORY_ICONS[article.category]} size={14} />
                      </span>
                      <div className="flex-1 min-w-0">
                        <Link to={`/article/${article.id}`} className="wiki-link font-medium">
                          {article.title}
                        </Link>
                        {getUniverseLabel(article.universe, universes) && (
                          <span className="inline-flex items-center gap-0.5 ml-2 text-xs bg-wiki-teal/10 border border-wiki-teal/25 text-wiki-teal px-1.5 py-0.5 rounded font-medium">
                            <Globe size={9} />
                            {getUniverseLabel(article.universe, universes)}
                          </span>
                        )}
                        {article.summary && (
                          <span className="text-wiki-text-muted ml-2 text-xs">— {article.summary}</span>
                        )}
                      </div>
                      <span className="text-wiki-text-muted text-xs flex-shrink-0 flex items-center gap-1">
                        <Clock size={10} /> {date}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
            <div className="mt-3">
              <Link to="/special/recent" className="text-xs wiki-link inline-flex items-center gap-1">
                Ver todas as mudanças recentes <ChevronRight size={11} />
              </Link>
            </div>
          </div>
        </div>

        {/* Sidebar right */}
        <div className="lg:w-56 flex-shrink-0 space-y-4">
          {/* Categorias */}
          <div className="border border-wiki-border">
            <div className="bg-wiki-navy text-white text-sm font-bold px-3 py-2">
              Categorias
            </div>
            <ul className="divide-y divide-wiki-border">
              {categories.map(cat => (
                <li key={cat.id}>
                  <Link
                    to={`/category/${cat.id}`}
                    className="flex items-center gap-2 px-3 py-2 text-sm text-wiki-link hover:bg-wiki-bg-sidebar transition-colors"
                  >
                    <CategoryIcon name={cat.icon} size={16} className="flex-shrink-0" />
                    <span>{cat.label}</span>
                    <ChevronRight size={12} className="ml-auto text-wiki-text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Admin box */}
          {isAdmin && (
            <div className="border border-wiki-teal/30 bg-wiki-teal/5 p-3">
              <p className="text-xs font-bold text-wiki-teal uppercase tracking-wider mb-2">Admin</p>
              <Link to="/new" className="btn-primary text-xs py-1.5 w-full justify-center">
                <Plus size={13} /> Novo artigo
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
