import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, FileText, Pencil, Eye, Trash2 } from 'lucide-react'
import { getAllArticles, updateArticle, deleteArticle, CATEGORY_LABELS, CATEGORY_ICONS } from '../lib/db'
import { isDraft } from '../../shared/articles'
import { CategoryIcon } from '../lib/categoryIcons'
import { formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import Seo from '../components/Seo'

export default function Drafts() {
  const [drafts, setDrafts] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')

  function load() {
    setLoading(true)
    getAllArticles()
      .then(list => { setDrafts(list.filter(isDraft)); setLoading(false) })
      .catch(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  async function publish(a) {
    setBusyId(a.id)
    try {
      await updateArticle(a.id, { status: 'published' })
      setDrafts(prev => prev.filter(d => d.id !== a.id))
    } catch {
      alert('Erro ao publicar o rascunho.')
    } finally {
      setBusyId('')
    }
  }

  async function remove(a) {
    if (!window.confirm(`Deletar o rascunho "${a.title}"?`)) return
    setBusyId(a.id)
    try {
      await deleteArticle(a.id)
      setDrafts(prev => prev.filter(d => d.id !== a.id))
    } catch {
      alert('Erro ao deletar o rascunho.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="animate-fade-in">
      <Seo title="Rascunhos" description="Rascunhos de artigos da Vaha Wiki." path="/special/drafts" noindex />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <Link to="/special" className="wiki-link">Ferramentas especiais</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Rascunhos</span>
      </div>

      <div className="p-5 max-w-4xl">
        <h1 className="text-2xl font-bold text-wiki-charcoal font-sans pb-2 border-b border-wiki-border mb-3 flex items-center gap-2">
          <FileText size={22} /> Rascunhos
        </h1>
        <p className="text-sm text-wiki-text-muted mb-5">
          Artigos com estado <strong>Rascunho</strong>. Eles não aparecem nas listas públicas, na busca,
          na linha do tempo, no sitemap nem para leitores que não sejam admin. Publique quando estiverem prontos.
        </p>

        {loading ? (
          <div className="space-y-2">{[...Array(4)].map((_, i) => <div key={i} className="h-8 bg-wiki-silver/40 rounded animate-pulse" />)}</div>
        ) : drafts.length === 0 ? (
          <div className="border border-wiki-border bg-wiki-bg-sidebar p-5 text-sm text-wiki-text-muted italic text-center">
            Nenhum rascunho no momento. No editor, escolha <strong>Rascunho</strong> no campo “Estado da página” para guardar um artigo sem publicá-lo.
          </div>
        ) : (
          <>
            <p className="text-xs text-wiki-text-muted mb-3">
              {drafts.length} {drafts.length === 1 ? 'rascunho' : 'rascunhos'}
            </p>
            <ul className="divide-y divide-wiki-border/60 border-y border-wiki-border">
              {drafts.map(a => {
                const date = a.updatedAt?.toDate ? formatDistanceToNow(a.updatedAt.toDate(), { locale: ptBR, addSuffix: true }) : ''
                const busy = busyId === a.id
                return (
                  <li key={a.id} className="flex flex-wrap items-start gap-2 py-3 text-sm">
                    <CategoryIcon name={CATEGORY_ICONS[a.category] || 'scroll'} size={15} className="text-wiki-text-muted mt-0.5 flex-shrink-0" />
                    <div className="flex-1 min-w-48">
                      <Link to={`/article/${a.id}`} className="wiki-link font-semibold">{a.title}</Link>
                      <div className="text-[11px] text-wiki-text-muted mt-0.5">
                        {CATEGORY_LABELS[a.category] || a.category}
                        {a.code ? <> · <code className="font-mono">[[{a.code}]]</code></> : null}
                        {date ? ` · atualizado ${date}` : ''}
                      </div>
                      {a.summary && <p className="text-xs text-wiki-text-muted mt-0.5 line-clamp-2">{a.summary}</p>}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button onClick={() => publish(a)} disabled={busy}
                        className="btn-wiki text-xs py-1 disabled:opacity-40" title="Publicar rascunho">
                        <Eye size={12} /> Publicar
                      </button>
                      <Link to={`/edit/${a.id}`} className="btn-wiki text-xs py-1">
                        <Pencil size={12} /> Editar
                      </Link>
                      <button onClick={() => remove(a)} disabled={busy}
                        className="btn-danger text-xs py-1 disabled:opacity-40" title="Deletar rascunho">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
