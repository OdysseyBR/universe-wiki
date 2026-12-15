import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, BookOpen, Search } from 'lucide-react'
import { getPublishedArticles, CATEGORY_LABELS, CATEGORY_ICONS } from '../lib/db'
import { CategoryIcon } from '../lib/categoryIcons'
import Seo from '../components/Seo'

const WIKI_TERMS = [
  { term: 'Artigo', def: 'Página da wiki sobre um personagem, lugar, evento, conceito etc.' },
  { term: 'Backlink (Mencionado em)', def: 'Lista de outros artigos que citam este artigo com uma menção [[código]].' },
  { term: 'Código de menção', def: 'Identificador curto e único de um artigo, usado dentro de [[código]] para criar links entre páginas.' },
  { term: 'Infobox', def: 'Tabela lateral com os dados resumidos do artigo (ex.: nascimento, capital, governo).' },
  { term: 'Linha do tempo', def: 'Sequência cronológica de eventos; pode existir dentro de cada artigo e reunida na página Linha do tempo.' },
  { term: 'Mapa', def: 'Imagem de um território com marcadores clicáveis que apontam para artigos.' },
  { term: 'Rascunho', def: 'Artigo ainda não publicado, visível apenas para administradores.' },
  { term: 'Relação', def: 'Vínculo declarado entre dois artigos: aliado, inimigo, afiliação ou família.' },
  { term: 'Universo', def: 'Agrupamento temático ao qual um artigo pertence.' },
]

function firstLetter(title) {
  const s = String(title || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  const c = s[0]
  return c >= 'A' && c <= 'Z' ? c : '#'
}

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

  const groups = useMemo(() => {
    const map = new Map()
    for (const a of entries) {
      const letter = firstLetter(a.title)
      if (!map.has(letter)) map.set(letter, [])
      map.get(letter).push(a)
    }
    return [...map.entries()].sort((a, b) => {
      if (a[0] === '#') return 1
      if (b[0] === '#') return -1
      return a[0].localeCompare(b[0])
    })
  }, [entries])

  const letters = useMemo(() => groups.map(g => g[0]), [groups])
  const wikiTerms = useMemo(() => {
    const term = q.trim().toLowerCase()
    return WIKI_TERMS.filter(t => !term || t.term.toLowerCase().includes(term) || t.def.toLowerCase().includes(term))
  }, [q])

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
