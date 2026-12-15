import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, BookOpen, Search } from 'lucide-react'
import { getPublishedArticles, CATEGORY_LABELS, CATEGORY_ICONS } from '../lib/db'
import { CategoryIcon } from '../lib/categoryIcons'
import Seo from '../components/Seo'
import { groupGlossaryEntries, filterWikiTerms } from '../../shared/glossary'

export default function Glossary() {
  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')

  useEffect(() => {
    getPublishedArticles()
      .then(list => { setArticles(list); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const entries = useMemo(() => {
    const term = q.trim().toLowerCase()
    return articles
      .filter(a => {
        if (!term) return true
        return (a.title || '').toLowerCase().includes(term) ||
          (a.code || '').toLowerCase().includes(term) ||
          (a.summary || '').toLowerCase().includes(term)
      })
      .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'))
  }, [articles, q])

  const groups = useMemo(() => groupGlossaryEntries(entries), [entries])

  const letters = useMemo(() => groups.map(g => g[0]), [groups])
  const wikiTerms = useMemo(() => filterWikiTerms(q), [q])

  return (
    <div className="animate-fade-in">
      <Seo title="Glossário" description="Glossário da Vaha Wiki: definições rápidas de termos, personagens, lugares e conceitos do universo." path="/glossary" />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Glossário</span>
      </div>

      <div className="p-5 max-w-4xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-3 flex items-center gap-2">
          <BookOpen size={22} /> Glossário
        </h1>
        <p className="text-sm text-wiki-text-muted mb-4">
          Definições rápidas dos termos registrados na wiki. Cada verbete traz o resumo do artigo e o link para a página completa.
        </p>

        <div className="flex items-center gap-1.5 border border-wiki-border bg-wiki-surface px-2 rounded mb-4 max-w-md">
          <Search size={13} className="text-wiki-text-muted flex-shrink-0" />
          <input
            type="text"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Buscar termo, código ou definição..."
            className="flex-1 py-1.5 text-sm bg-transparent outline-none text-wiki-text placeholder-wiki-silver"
          />
        </div>

        {letters.length > 1 && (
          <div className="flex flex-wrap gap-1 mb-5 pb-3 border-b border-wiki-border">
            {letters.map(l => (
              <a key={l} href={`#letra-${l === '#' ? 'num' : l}`}
                className="text-xs font-bold text-wiki-link border border-wiki-border bg-wiki-bg-sidebar hover:border-wiki-teal px-2 py-0.5 rounded">
                {l}
              </a>
            ))}
          </div>
        )}

        {loading ? (
          <div className="space-y-2">{[...Array(6)].map((_, i) => <div key={i} className="h-8 bg-wiki-silver/40 rounded animate-pulse" />)}</div>
        ) : entries.length === 0 ? (
          <div className="border border-wiki-border bg-wiki-bg-sidebar p-5 text-sm text-wiki-text-muted italic text-center">
            {articles.length === 0
              ? 'Ainda não há artigos publicados para formar o glossário.'
              : `Nenhum termo encontrado para “${q}”.`}
          </div>
        ) : (
          <>
            <p className="text-xs text-wiki-text-muted mb-4">
              {entries.length} {entries.length === 1 ? 'termo' : 'termos'}
              {entries.length !== articles.length ? ` de ${articles.length}` : ''}
            </p>
            <div className="space-y-6">
              {groups.map(([letter, items]) => (
                <section key={letter} id={`letra-${letter === '#' ? 'num' : letter}`} className="scroll-mt-4">
                  <h2 className="text-lg font-bold text-wiki-navy border-b border-wiki-border pb-1 mb-2 font-sans">{letter}</h2>
                  <dl className="space-y-3">
                    {items.map(a => (
                      <div key={a.id} className="border-b border-wiki-border/50 pb-3 last:border-b-0">
                        <dt className="flex flex-wrap items-center gap-2">
                          <CategoryIcon name={CATEGORY_ICONS[a.category] || 'scroll'} size={14} className="text-wiki-text-muted flex-shrink-0" />
                          <Link to={`/article/${a.id}`} className="wiki-link font-semibold text-sm">{a.title}</Link>
                          {a.code && <code className="text-[10px] font-mono text-wiki-text-muted border border-wiki-border bg-wiki-bg-sidebar px-1 py-0.5 rounded">[[{a.code}]]</code>}
                          <span className="text-[10px] uppercase tracking-wide text-wiki-text-muted">{CATEGORY_LABELS[a.category] || a.category}</span>
                        </dt>
                        <dd className="text-sm text-wiki-text mt-1 ml-5">
                          {a.summary || <span className="italic text-wiki-text-muted">Sem resumo cadastrado — abra o artigo para ver a definição completa.</span>}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          </>
        )}

        {wikiTerms.length > 0 && (
          <section className="mt-8 pt-4 border-t border-wiki-border">
            <h2 className="text-lg font-bold text-wiki-charcoal font-sans border-b border-wiki-border pb-1 mb-3">
              Termos da wiki
            </h2>
            <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {wikiTerms.map(t => (
                <div key={t.term}>
                  <dt className="font-semibold text-wiki-charcoal">{t.term}</dt>
                  <dd className="text-xs text-wiki-text-muted">{t.def}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </div>
  )
}
