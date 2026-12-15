import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ChevronRight, History, ArrowLeft, RotateCcw, Loader, FileDiff,
  Clock, User, AlertCircle, Eye, FileText,
} from 'lucide-react'
import { getArticle, getRevisions, updateArticle, createRevision, CATEGORY_LABELS } from '../lib/db'
import { stripHtml } from '../lib/articleUtils'
import { articleSnapshot, revisionToData } from '../lib/revisions'
import { diffWords, changedFields } from '../lib/diff'
import { useAuth } from '../contexts/AuthContext'
import { format, formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import Seo from '../components/Seo'

const EMPTY_FAMILY = { parents: [], spouses: [], children: [] }

function toMillis(ts) {
  return ts?.toMillis ? ts.toMillis() : 0
}

function formatDate(ts) {
  const d = ts?.toDate?.()
  if (!d) return '—'
  return format(d, "dd 'de' MMM 'de' yyyy 'às' HH:mm", { locale: ptBR })
}

// Garante que uma versão restaurada tenha todos os campos esperados pelo app,
// mesmo que a revisão tenha sido salva antes de algum campo existir.
function normalizeForRestore(data) {
  return {
    title: data.title || '',
    summary: data.summary || '',
    category: data.category || 'universo',
    universe: data.universe || 'geral',
    code: data.code || '',
    tags: Array.isArray(data.tags) ? data.tags : [],
    content: typeof data.content === 'string' ? data.content : '',
    infobox: Array.isArray(data.infobox) ? data.infobox : [],
    infoboxImages: Array.isArray(data.infoboxImages) && data.infoboxImages.length === 3
      ? data.infoboxImages
      : ['', '', ''],
    infoboxAudio: data.infoboxAudio || '',
    richLists: Array.isArray(data.richLists) ? data.richLists : [],
    timeline: Array.isArray(data.timeline) ? data.timeline : [],
    relations: Array.isArray(data.relations) ? data.relations : [],
    family: data.family && typeof data.family === 'object'
      ? { ...EMPTY_FAMILY, ...data.family }
      : { ...EMPTY_FAMILY },
    status: data.status === 'draft' ? 'draft' : 'published',
  }
}

function WordDiff({ oldText, newText }) {
  const tokens = useMemo(() => diffWords(oldText, newText), [oldText, newText])
  if (tokens === null) {
    return (
      <div className="grid md:grid-cols-2 gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-wiki-text-muted mb-1">Antes</p>
          <pre className="text-xs bg-wiki-bg-sidebar border border-wiki-border p-2 rounded whitespace-pre-wrap max-h-80 overflow-y-auto">{oldText || '—'}</pre>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-wiki-text-muted mb-1">Depois</p>
          <pre className="text-xs bg-wiki-bg-sidebar border border-wiki-border p-2 rounded whitespace-pre-wrap max-h-80 overflow-y-auto">{newText || '—'}</pre>
        </div>
      </div>
    )
  }
  return (
    <div className="text-sm leading-relaxed whitespace-pre-wrap break-words bg-wiki-bg-sidebar border border-wiki-border rounded p-3">
      {tokens.length === 0 && <span className="text-wiki-text-muted italic">(vazio)</span>}
      {tokens.map((t, i) => {
        if (t.type === 'add') return <span key={i} className="diff-add">{t.text}</span>
        if (t.type === 'del') return <span key={i} className="diff-del">{t.text}</span>
        return <span key={i}>{t.text}</span>
      })}
    </div>
  )
}

function compareBullets(a, b) {
  const list = items => (Array.isArray(items) ? items.map(x => JSON.stringify(x)) : [])
  const la = list(a)
  const lb = list(b)
  const added = lb.filter(x => !la.includes(x))
  const removed = la.filter(x => !lb.includes(x))
  return { added, removed }
}

function FieldValueDiff({ field, oldVal, newVal }) {
  if (['timeline', 'relations'].includes(field)) {
    const { added, removed } = compareBullets(oldVal, newVal)
    return (
      <div className="text-xs space-y-1">
        <p className="text-wiki-text-muted">{added.length} adicionado(s), {removed.length} removido(s).</p>
        {added.map((x, i) => <div key={`a${i}`} className="diff-add break-all">{x}</div>)}
        {removed.map((x, i) => <div key={`r${i}`} className="diff-del break-all">{x}</div>)}
      </div>
    )
  }
  if (field === 'family') {
    const keys = ['parents', 'spouses', 'children']
    const labels = { parents: 'Pais', spouses: 'Cônjuges', children: 'Filhos' }
    const rows = keys.map(k => {
      const { added, removed } = compareBullets(oldVal?.[k], newVal?.[k])
      if (!added.length && !removed.length) return null
      return (
        <div key={k} className="text-xs">
          <span className="font-semibold text-wiki-text-muted">{labels[k]}:</span>{' '}
          {added.map(x => <span key={`a${x}`} className="diff-add mr-1">{x}</span>)}
          {removed.map(x => <span key={`r${x}`} className="diff-del mr-1">{x}</span>)}
        </div>
      )
    }).filter(Boolean)
    if (!rows.length) return <span className="text-xs text-wiki-text-muted">—</span>
    return <div className="space-y-1">{rows}</div>
  }
  if (Array.isArray(oldVal) || Array.isArray(newVal)) {
    const fmt = v => (Array.isArray(v) ? v.join(', ') : v ?? '')
    return (
      <div className="text-xs space-y-1">
        {fmt(oldVal) && <div className="text-wiki-text-muted line-through break-words">{fmt(oldVal)}</div>}
        <div className="break-words">{fmt(newVal) || '—'}</div>
      </div>
    )
  }
  if (field === 'status' || field === 'category') {
    const label = v => field === 'category'
      ? (CATEGORY_LABELS[v] || v || '—')
      : (v === 'draft' ? 'Rascunho' : 'Publicado')
    return (
      <div className="text-xs flex items-center gap-2">
        <span className="diff-del">{label(oldVal)}</span>
        <span className="text-wiki-text-muted">→</span>
        <span className="diff-add">{label(newVal)}</span>
      </div>
    )
  }
  return (
    <div className="grid md:grid-cols-2 gap-2">
      <pre className="text-[11px] bg-wiki-bg-sidebar border border-wiki-border p-2 rounded whitespace-pre-wrap max-h-48 overflow-y-auto text-wiki-text-muted">{JSON.stringify(oldVal ?? null, null, 2)}</pre>
      <pre className="text-[11px] bg-wiki-bg-sidebar border border-wiki-border p-2 rounded whitespace-pre-wrap max-h-48 overflow-y-auto">{JSON.stringify(newVal ?? null, null, 2)}</pre>
    </div>
  )
}

export default function ArticleHistory() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [article, setArticle] = useState(null)
  const [revisions, setRevisions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('current')
  const [restoring, setRestoring] = useState('')

  useEffect(() => {
    window.scrollTo(0, 0)
    setLoading(true)
    setError('')
    Promise.all([getArticle(id), getRevisions(id)])
      .then(([art, revs]) => {
        if (!art) { setError('Artigo não encontrado.'); setLoading(false); return }
        setArticle(art)
        setRevisions(revs)
        // Padrão: revisão mais recente (versão anterior) → versão atual.
        setFromId(revs[0]?.id || 'current')
        setToId('current')
        setLoading(false)
      })
      .catch(() => { setError('Não foi possível carregar o histórico.'); setLoading(false) })
  }, [id])

  const currentData = useMemo(() => (article ? articleSnapshot(article) : {}), [article])
  const revById = useMemo(() => Object.fromEntries(revisions.map(r => [r.id, r])), [revisions])

  function dataFor(key) {
    if (key === 'current' || !key) return currentData
    const rev = revById[key]
    return rev ? revisionToData(rev) : {}
  }

  const fromData = useMemo(() => dataFor(fromId), [fromId, currentData, revById])
  const toData = useMemo(() => dataFor(toId), [toId, currentData, revById])
  const changes = useMemo(() => changedFields(fromData, toData), [fromData, toData])
  const contentChanged = fromData.content !== toData.content

  async function restore(rev) {
    if (!window.confirm('Restaurar esta versão? O conteúdo atual será salvo no histórico antes de ser substituído.')) return
    setRestoring(rev.id)
    try {
      await createRevision(id, articleSnapshot(article), user?.email || '')
      await updateArticle(id, normalizeForRestore(revisionToData(rev)))
      navigate(`/article/${id}`)
    } catch {
      alert('Erro ao restaurar a versão.')
      setRestoring('')
    }
  }

  if (loading) {
    return (
      <div className="p-6 space-y-3 animate-pulse">
        <div className="h-6 w-64 bg-wiki-silver/40 rounded" />
        <div className="h-24 bg-wiki-silver/40 rounded" />
        <div className="h-40 bg-wiki-silver/40 rounded" />
      </div>
    )
  }

  if (error || !article) {
    return (
      <div className="p-8 text-center">
        <AlertCircle size={26} className="mx-auto text-wiki-text-muted mb-2" />
        <p className="text-wiki-text-muted italic mb-3">{error || 'Artigo não encontrado.'}</p>
        <Link to="/" className="wiki-link text-sm">← Voltar ao início</Link>
      </div>
    )
  }

  const fromLabel = key => {
    if (key === 'current') return 'Versão atual'
    const rev = revById[key]
    return rev ? `Substituída em ${formatDate(rev.savedAt)}` : '—'
  }

  const options = revisions.map((rev, i) => (
    <option key={rev.id} value={rev.id}>
      {i === 0 ? 'Última anterior — ' : `#${revisions.length - i} — `}
      {formatDate(rev.savedAt)}
      {rev.title ? ` · ${rev.title}` : ''}
    </option>
  ))

  const currentUpdated = article.updatedAt?.toDate?.()
    ? formatDate(article.updatedAt)
    : '—'

  return (
    <div className="animate-fade-in">
      <Seo title={`Histórico — ${article.title}`} path={`/article/${id}/history`} noindex />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <Link to={`/article/${id}`} className="wiki-link truncate max-w-48">{article.title}</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Histórico</span>
      </div>

      <div className="p-5 max-w-5xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-2 border-b border-wiki-border">
          <div>
            <h1 className="text-2xl font-bold text-wiki-charcoal font-sans flex items-center gap-2">
              <History size={22} /> Histórico de versões
            </h1>
            <p className="text-sm text-wiki-text-muted mt-1">
              Artigo: <Link to={`/article/${id}`} className="wiki-link font-medium">{article.title}</Link>
            </p>
          </div>
          <Link to={`/article/${id}`} className="btn-wiki text-xs"><ArrowLeft size={12} /> Voltar ao artigo</Link>
        </div>

        {/* Lista de versões */}
        <section>
          <h2 className="text-lg font-bold text-wiki-charcoal font-sans border-b border-wiki-border pb-1 mb-2 flex items-center gap-1.5">
            <Clock size={16} /> Versões ({revisions.length + 1})
          </h2>
          <p className="text-xs text-wiki-text-muted mb-3">
            Cada vez que um artigo é editado, a versão anterior é guardada aqui automaticamente.
            “Substituída em” é o momento em que aquela versão foi trocada pela seguinte.
          </p>
          <ul className="border border-wiki-border divide-y divide-wiki-border rounded overflow-hidden">
            <li className="flex flex-wrap items-center gap-2 px-3 py-2.5 bg-wiki-teal/5">
              <span className="w-2 h-2 rounded-full bg-wiki-teal flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-wiki-charcoal flex items-center gap-1.5">
                  <Eye size={13} className="text-wiki-teal" /> Versão atual
                </div>
                <div className="text-[11px] text-wiki-text-muted">
                  Atualizada em {currentUpdated}
                  {article.code ? <> · <code className="font-mono">[[{article.code}]]</code></> : null}
                </div>
              </div>
              <button onClick={() => { setToId('current') }} className="btn-wiki text-xs py-1">
                Comparar como “Depois”
              </button>
            </li>
            {revisions.map((rev, i) => {
              const isFrom = fromId === rev.id
              const isTo = toId === rev.id
              return (
                <li key={rev.id} className={`flex flex-wrap items-center gap-2 px-3 py-2.5 ${isFrom || isTo ? 'bg-wiki-bg-infobox' : ''}`}>
                  <span className="w-2 h-2 rounded-full bg-wiki-border-dark flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-wiki-charcoal">
                      {rev.title || '(sem título)'}
                      {i === 0 && <span className="ml-2 text-[10px] uppercase tracking-wide text-wiki-teal font-bold">mais recente</span>}
                    </div>
                    <div className="text-[11px] text-wiki-text-muted flex flex-wrap items-center gap-x-2">
                      <span>Substituída em {formatDate(rev.savedAt)}</span>
                      {rev.savedAt?.toDate && (
                        <span className="text-wiki-text-muted/80">({formatDistanceToNow(rev.savedAt.toDate(), { locale: ptBR, addSuffix: true })})</span>
                      )}
                      {rev.savedBy && <span className="inline-flex items-center gap-0.5"><User size={10} /> {rev.savedBy}</span>}
                      {rev.status === 'draft' && <span className="text-wiki-charcoal bg-wiki-gold/20 border border-wiki-gold/40 px-1 rounded">rascunho</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button onClick={() => setFromId(rev.id)}
                      className={`btn-wiki text-[11px] py-1 ${isFrom ? 'border-wiki-red/50 text-wiki-red' : ''}`}
                      title="Usar esta versão como o “Antes” da comparação">
                      Antes
                    </button>
                    <button onClick={() => setToId(rev.id)}
                      className={`btn-wiki text-[11px] py-1 ${isTo ? 'border-wiki-teal/60 text-wiki-teal' : ''}`}
                      title="Usar esta versão como o “Depois” da comparação">
                      Depois
                    </button>
                    <button onClick={() => restore(rev)} disabled={!!restoring}
                      className="btn-wiki text-[11px] py-1 disabled:opacity-40" title="Restaurar esta versão">
                      {restoring === rev.id
                        ? <Loader size={11} className="animate-spin" />
                        : <RotateCcw size={11} />}
                      Restaurar
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
          {revisions.length === 0 && (
            <p className="text-xs text-wiki-text-muted italic mt-2 px-1">
              Ainda não há versões anteriores guardadas. Elas são criadas na próxima vez que este artigo for editado e salvo.
            </p>
          )}
        </section>

        {/* Comparação */}
        <section>
          <h2 className="text-lg font-bold text-wiki-charcoal font-sans border-b border-wiki-border pb-1 mb-3 flex items-center gap-1.5">
            <FileDiff size={16} /> Comparar versões
          </h2>

          <div className="grid md:grid-cols-2 gap-3 mb-4">
            <div>
              <label className="block text-[11px] font-bold text-wiki-text-muted uppercase tracking-wider mb-1">Antes (versão antiga)</label>
              <select value={fromId} onChange={e => setFromId(e.target.value)}
                className="w-full text-xs border border-wiki-border px-2 py-1.5 text-wiki-text bg-wiki-surface focus:outline-none focus:border-wiki-navy">
                <option value="current">Versão atual</option>
                {options}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-wiki-text-muted uppercase tracking-wider mb-1">Depois (versão nova)</label>
              <select value={toId} onChange={e => setToId(e.target.value)}
                className="w-full text-xs border border-wiki-border px-2 py-1.5 text-wiki-text bg-wiki-surface focus:outline-none focus:border-wiki-navy">
                <option value="current">Versão atual</option>
                {options}
              </select>
            </div>
          </div>

          <div className="text-xs text-wiki-text-muted mb-3 flex flex-wrap items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded bg-wiki-bg-sidebar border border-wiki-border text-wiki-charcoal font-medium truncate max-w-full">{fromLabel(fromId)}</span>
            <span>→</span>
            <span className="px-1.5 py-0.5 rounded bg-wiki-bg-sidebar border border-wiki-border text-wiki-charcoal font-medium truncate max-w-full">{fromLabel(toId)}</span>
          </div>

          {fromId === toId ? (
            <div className="border border-wiki-border bg-wiki-bg-sidebar p-4 text-sm text-wiki-text-muted italic text-center">
              Escolha duas versões diferentes para ver as diferenças.
            </div>
          ) : changes.length === 0 && !contentChanged ? (
            <div className="border border-wiki-border bg-wiki-bg-sidebar p-4 text-sm text-wiki-text-muted italic text-center">
              Nenhuma diferença encontrada entre essas duas versões.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold text-wiki-text-muted">Campos alterados:</span>
                {changes.map(c => (
                  <span key={c.key} className="px-1.5 py-0.5 rounded bg-wiki-navy/10 border border-wiki-navy/25 text-wiki-navy font-medium">{c.label}</span>
                ))}
                {changes.length === 0 && <span className="text-wiki-text-muted italic">—</span>}
              </div>

              {changes.some(c => c.key === 'title') && (
                <div>
                  <h3 className="text-sm font-bold text-wiki-charcoal mb-1.5 flex items-center gap-1"><FileText size={13} /> Título</h3>
                  <WordDiff oldText={fromData.title || ''} newText={toData.title || ''} />
                </div>
              )}

              {changes.some(c => c.key === 'summary') && (
                <div>
                  <h3 className="text-sm font-bold text-wiki-charcoal mb-1.5 flex items-center gap-1"><FileText size={13} /> Resumo</h3>
                  <WordDiff oldText={fromData.summary || ''} newText={toData.summary || ''} />
                </div>
              )}

              {contentChanged && (
                <div>
                  <h3 className="text-sm font-bold text-wiki-charcoal mb-1.5 flex items-center gap-1"><FileText size={13} /> Conteúdo</h3>
                  <p className="text-[11px] text-wiki-text-muted mb-1.5">
                    Comparação do texto do artigo (sem formatação HTML). <span className="diff-add">Adicionado</span> · <span className="diff-del">Removido</span>
                  </p>
                  <WordDiff oldText={stripHtml(fromData.content)} newText={stripHtml(toData.content)} />
                </div>
              )}

              {changes.filter(c => !['title', 'summary', 'content'].includes(c.key)).map(c => (
                <div key={c.key}>
                  <h3 className="text-sm font-bold text-wiki-charcoal mb-1.5">{c.label}</h3>
                  <FieldValueDiff field={c.key} oldVal={fromData[c.key]} newVal={toData[c.key]} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
