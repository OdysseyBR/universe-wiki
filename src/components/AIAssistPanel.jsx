import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Sparkles, ChevronDown, ChevronUp, Loader, Check, X, Copy, RotateCcw,
  AlertTriangle, AtSign,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { requestAssist } from '../lib/assist'
import { diffWords } from '../lib/diff'
import {
  ASSIST_TASKS, ASSIST_LIMITS, suggestMentions, resultToPlainText,
} from '../../shared/assist'
import { sanitizeHtml } from '../../shared/articlefile'
import { htmlToText } from '../../shared/search'

const RUN_LABELS = {
  meta: 'Sugerir resumo e tags',
  structure: 'Sugerir estrutura',
  review: 'Revisar texto',
  contradictions: 'Procurar contradições',
  draft: 'Gerar rascunho',
}

const REL_LABELS = { ally: 'Aliado', enemy: 'Inimigo', affiliation: 'Afiliação', family: 'Família' }
const FAMILY_LABELS = { parents: 'Pais', spouses: 'Cônjuges', children: 'Filhos' }

const SEVERITY_STYLE = {
  alta: 'bg-wiki-red/10 border-wiki-red/30 text-wiki-red',
  media: 'bg-wiki-gold/20 border-wiki-gold/50 text-wiki-charcoal',
  baixa: 'bg-wiki-teal/10 border-wiki-teal/40 text-wiki-teal',
}

function SeverityBadge({ severity }) {
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wide ${SEVERITY_STYLE[severity] || SEVERITY_STYLE.media}`}>
      {severity || 'media'}
    </span>
  )
}

function articleTitleByCode(articles, code) {
  const c = String(code || '').toLowerCase()
  const hit = (articles || []).find(a => String(a?.code || '').toLowerCase() === c)
  return hit?.title || ''
}

// Diff palavra a palavra entre o texto atual e o revisado (texto puro).
function ReviewDiff({ oldHtml, newHtml }) {
  const tokens = useMemo(
    () => diffWords(htmlToText(oldHtml || ''), htmlToText(newHtml || ''), 1400),
    [oldHtml, newHtml]
  )
  if (!tokens) {
    return (
      <pre className="text-xs whitespace-pre-wrap break-words font-sans text-wiki-text bg-wiki-bg-sidebar border border-wiki-border rounded p-3 max-h-72 overflow-y-auto">
        {htmlToText(newHtml || '')}
      </pre>
    )
  }
  return (
    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-wiki-text bg-wiki-bg-sidebar border border-wiki-border rounded p-3 max-h-72 overflow-y-auto">
      {tokens.map((t, i) => (
        t.type === 'same'
          ? <span key={i}>{t.text}</span>
          : <span key={i} className={t.type === 'add' ? 'diff-add' : 'diff-del'}>{t.text}</span>
      ))}
    </p>
  )
}

function PreviewBlock({ title, children, onAccept, acceptLabel, acceptDisabled, onDiscard, discardLabel, extraActions }) {
  return (
    <div className="border border-wiki-teal/40 bg-wiki-surface rounded-lg overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 bg-wiki-teal/10 border-b border-wiki-teal/30 text-xs font-semibold text-wiki-teal">
        <Sparkles size={13} /> {title}
      </div>
      <div className="p-3 space-y-3">
        {children}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-wiki-border">
          {extraActions}
          <button type="button" onClick={onDiscard} className="btn-wiki text-xs py-1.5">
            <X size={12} /> {discardLabel || 'Descartar'}
          </button>
          {onAccept && (
            <button type="button" onClick={onAccept} disabled={acceptDisabled} className="btn-primary text-xs py-1.5 disabled:opacity-50">
              <Check size={13} /> {acceptLabel || 'Aceitar'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default function AIAssistPanel({
  article,
  getArticle,
  categories = [],
  universes = [],
  allArticles = [],
  isEditing = false,
  onApplyMeta,
  onApplyStructure,
  onApplyReview,
  onApplyDraft,
  onInsertMention,
}) {
  const { getToken, isAdmin } = useAuth()
  const [open, setOpen] = useState(true)
  const [task, setTask] = useState('meta')
  const [topics, setTopics] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const [applied, setApplied] = useState('')
  const [mentions, setMentions] = useState([])
  const [tick, setTick] = useState(0)
  const [copied, setCopied] = useState(false)

  const refreshMentions = useCallback(() => {
    const current = (typeof getArticle === 'function' ? getArticle() : article) || article || {}
    try {
      setMentions(suggestMentions(current, { articles: allArticles, categories, universes, limit: 6 }))
    } catch {
      setMentions([])
    }
  }, [getArticle, article, allArticles, categories, universes])

  useEffect(() => {
    refreshMentions()
  }, [refreshMentions, tick])

  if (!isAdmin) return null

  const activeTask = ASSIST_TASKS.find(t => t.id === task) || ASSIST_TASKS[0]
  const draftTooShort = task === 'draft' && topics.trim().length < ASSIST_LIMITS.topicsMin

  function selectTask(id) {
    if (loading) return
    setTask(id)
    setPreview(null)
    setError('')
    setApplied('')
  }

  async function run() {
    if (loading) return
    if (task === 'draft' && topics.trim().length < ASSIST_LIMITS.topicsMin) {
      setError(`Escreva ao menos ${ASSIST_LIMITS.topicsMin} caracteres de tópicos para gerar o rascunho.`)
      return
    }
    if (task === 'draft' && topics.trim().length > ASSIST_LIMITS.topicsMax) {
      setError(`Os tópicos podem ter no máximo ${ASSIST_LIMITS.topicsMax} caracteres.`)
      return
    }
    setLoading(true)
    setError('')
    setApplied('')
    setPreview(null)
    setCopied(false)
    try {
      const current = (typeof getArticle === 'function' ? getArticle() : article) || article || {}
      const data = await requestAssist({
        task,
        article: current,
        ...(task === 'draft' ? { topics: topics.trim() } : {}),
      }, getToken)
      setPreview({ task: data.task || task, result: data.result, warnings: data.warnings || [], model: data.model || '', provider: data.provider || '' })
    } catch (err) {
      setError(err?.message || 'Não foi possível concluir a solicitação.')
    } finally {
      setLoading(false)
    }
  }

  function accept(handler, message) {
    if (!preview) return
    try {
      handler(preview.result)
      setApplied(message || 'Sugestão aplicada ao editor. Revise e clique em Salvar para gravar.')
      setPreview(null)
      setError('')
      setTick(t => t + 1)
    } catch (err) {
      setError(err?.message || 'Não foi possível aplicar a sugestão.')
    }
  }

  function discard() {
    setPreview(null)
    setError('')
    setCopied(false)
  }

  async function copyAnalysis() {
    if (!preview) return
    try {
      await navigator.clipboard.writeText(resultToPlainText(preview.task, preview.result))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard indisponível */ }
  }

  function insertMention(mention) {
    if (typeof onInsertMention === 'function') {
      onInsertMention(mention.target)
      setApplied(`Menção ${mention.mention} inserida no cursor do editor. Clique em Salvar para gravar.`)
      setTick(t => t + 1)
    }
  }

  const inputCls = 'w-full border border-wiki-border bg-wiki-surface px-3 py-2 text-sm text-wiki-text placeholder-wiki-silver focus:outline-none focus:border-wiki-navy rounded'
  const labelCls = 'block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-1.5'

  // ── Pré-visualização por tarefa ────────────────────────────────────────────
  let previewNode = null
  if (preview) {
    const { task: pTask, result: r, warnings } = preview
    const warningsNode = warnings?.length ? (
      <ul className="text-[11px] text-wiki-text-muted bg-wiki-bg-sidebar border border-wiki-border rounded px-2.5 py-2 space-y-0.5 list-disc ml-0 pl-6">
        {warnings.map((w, i) => <li key={i}>{w}</li>)}
      </ul>
    ) : null

    if (pTask === 'meta') {
      const currentTags = (article?.tags || []).map(t => String(t).toLowerCase())
      const suggestedTags = r.tags || []
      const suggestedLower = new Set(suggestedTags.map(t => String(t).toLowerCase()))
      const removedTags = (article?.tags || []).filter(t => !suggestedLower.has(String(t).toLowerCase()))
      previewNode = (
        <PreviewBlock
          title="Sugestão de resumo e tags"
          onAccept={() => accept(onApplyMeta, 'Resumo e tags aplicados ao editor. Clique em Salvar para gravar.')}
          acceptLabel="Aceitar resumo e tags"
          acceptDisabled={!r.hasChanges}
          onDiscard={discard}
        >
          {r.reason && <p className="text-xs text-wiki-text-muted">{r.reason}</p>}
          <div>
            <p className={labelCls}>Resumo</p>
            <p className="text-xs text-wiki-text-muted mb-1">Atual: <span className="text-wiki-text">{article?.summary || '(vazio)'}</span></p>
            <p className="text-sm text-wiki-charcoal bg-wiki-teal/5 border border-wiki-teal/30 rounded px-2.5 py-1.5">{r.summary || '(vazio)'}</p>
          </div>
          <div>
            <p className={labelCls}>Tags</p>
            <div className="flex flex-wrap gap-1.5">
              {suggestedTags.length ? suggestedTags.map(t => (
                <span key={t} className={`category-tag ${currentTags.includes(String(t).toLowerCase()) ? '' : '!border-wiki-teal/50 !bg-wiki-teal/10 !text-wiki-teal font-semibold'}`}>
                  {t}{currentTags.includes(String(t).toLowerCase()) ? '' : ' +'}
                </span>
              )) : <span className="text-xs text-wiki-text-muted">(nenhuma)</span>}
            </div>
            {removedTags.length > 0 && (
              <p className="text-[11px] text-wiki-text-muted mt-1.5">
                Saem: {removedTags.map((t, i) => <span key={t} className="line-through mr-1">{t}{i < removedTags.length - 1 ? ',' : ''}</span>)}
              </p>
            )}
          </div>
          {!r.hasChanges && <p className="text-xs text-wiki-text-muted italic">Nada a alterar: a sugestão é igual ao que já está no editor.</p>}
          {warningsNode}
        </PreviewBlock>
      )
    } else if (pTask === 'structure') {
      const added = r.added || {}
      const rels = added.relations || []
      const fam = added.family || { parents: [], spouses: [], children: [] }
      const evs = added.timeline || []
      previewNode = (
        <PreviewBlock
          title="Sugestão de relações, família, linha do tempo, categoria e universo"
          onAccept={() => accept(onApplyStructure, 'Estrutura aplicada ao editor. Clique em Salvar para gravar.')}
          acceptLabel="Aceitar estrutura"
          acceptDisabled={!r.hasChanges}
          onDiscard={discard}
        >
          {r.summary && <p className="text-xs text-wiki-text-muted">{r.summary}</p>}
          {!r.hasChanges && <p className="text-xs text-wiki-text-muted italic">Nenhum acréscimo sugerido — o editor fica como está.</p>}
          {r.changed?.category && (
            <p className="text-sm text-wiki-charcoal"><strong>Categoria:</strong> {article?.category || '—'} → <span className="text-wiki-teal font-semibold">{r.category}</span></p>
          )}
          {r.changed?.universe && (
            <p className="text-sm text-wiki-charcoal"><strong>Universo:</strong> {article?.universe || '—'} → <span className="text-wiki-teal font-semibold">{r.universe}</span></p>
          )}
          {rels.length > 0 && (
            <div>
              <p className={labelCls}>Relações a acrescentar</p>
              <ul className="space-y-1 text-sm">
                {rels.map((rel, i) => {
                  const title = articleTitleByCode(allArticles, rel.code)
                  return (
                    <li key={`${rel.type}-${rel.code}-${i}`} className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-wiki-navy border border-wiki-navy/30 bg-wiki-navy/10 rounded px-1.5 py-0.5">{REL_LABELS[rel.type] || rel.type}</span>
                      <span className="text-wiki-charcoal">{title || rel.code}</span>
                      <code className="text-[11px] font-mono text-wiki-text-muted">[[{rel.code}]]</code>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          {(fam.parents?.length || fam.spouses?.length || fam.children?.length) > 0 && (
            <div>
              <p className={labelCls}>Família a acrescentar</p>
              <ul className="space-y-1 text-sm">
                {['parents', 'spouses', 'children'].map(group => (fam[group] || []).map(code => (
                  <li key={`${group}-${code}`} className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-wiki-gold border border-wiki-gold/50 bg-wiki-gold/10 rounded px-1.5 py-0.5">{FAMILY_LABELS[group]}</span>
                    <span className="text-wiki-charcoal">{articleTitleByCode(allArticles, code) || code}</span>
                    <code className="text-[11px] font-mono text-wiki-text-muted">[[{code}]]</code>
                  </li>
                )))}
              </ul>
            </div>
          )}
          {evs.length > 0 && (
            <div>
              <p className={labelCls}>Eventos a acrescentar na linha do tempo</p>
              <ul className="space-y-1 text-sm">
                {evs.map((ev, i) => (
                  <li key={i} className="border-l-2 border-wiki-teal pl-2.5">
                    <span className="font-mono text-xs text-wiki-text-muted">{ev.year ?? 'sem ano'}{ev.era ? ` · ${ev.era}` : ''}</span>
                    {ev.title && <span className="font-semibold text-wiki-charcoal"> — {ev.title}</span>}
                    {ev.description && <p className="text-xs text-wiki-text">{ev.description}</p>}
                    {ev.code && <code className="text-[11px] font-mono text-wiki-text-muted">[[{ev.code}]]</code>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {warningsNode}
        </PreviewBlock>
      )
    } else if (pTask === 'review') {
      const issues = r.issues || []
      previewNode = (
        <PreviewBlock
          title="Revisão do texto"
          onAccept={r.hasChanges && r.reviewedHtml ? () => accept(onApplyReview, 'Revisão aplicada ao conteúdo do editor. Revise e clique em Salvar para gravar.') : undefined}
          acceptLabel="Aceitar revisão"
          acceptDisabled={!r.hasChanges || !r.reviewedHtml}
          onDiscard={discard}
          discardLabel={r.hasChanges ? 'Descartar' : 'Fechar'}
        >
          {r.summary && <p className="text-xs text-wiki-text-muted">{r.summary}</p>}
          {issues.length > 0 ? (
            <div>
              <p className={labelCls}>Problemas apontados ({issues.length})</p>
              <ul className="space-y-2">
                {issues.map((issue, i) => (
                  <li key={i} className="border border-wiki-border bg-wiki-bg-infobox rounded px-2.5 py-2">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <SeverityBadge severity={issue.severity} />
                      {issue.quote && <span className="text-xs italic text-wiki-text-muted">“{issue.quote}”</span>}
                    </div>
                    <p className="text-sm text-wiki-charcoal">{issue.problem}</p>
                    {issue.suggestion && <p className="text-xs text-wiki-teal mt-0.5">Sugestão: {issue.suggestion}</p>}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-wiki-text-muted italic">Nenhum problema listado pela IA.</p>
          )}
          {r.hasChanges && r.reviewedHtml && (
            <div>
              <p className={labelCls}>Diff (vermelho sai, verde entra)</p>
              <ReviewDiff oldHtml={article?.content || ''} newHtml={r.reviewedHtml} />
            </div>
          )}
          {warningsNode}
        </PreviewBlock>
      )
    } else if (pTask === 'contradictions') {
      const list = r.contradictions || []
      previewNode = (
        <PreviewBlock
          title="Contradições encontradas com outros artigos"
          onDiscard={discard}
          discardLabel="Fechar"
          extraActions={(
            <button type="button" onClick={copyAnalysis} className="btn-wiki text-xs py-1.5">
              {copied ? <Check size={12} className="text-wiki-teal" /> : <Copy size={12} />} {copied ? 'Copiado!' : 'Copiar análise'}
            </button>
          )}
        >
          {r.summary && <p className="text-xs text-wiki-text-muted">{r.summary}</p>}
          {list.length === 0 ? (
            <p className="text-sm text-wiki-teal bg-wiki-teal/10 border border-wiki-teal/30 rounded px-3 py-2">
              Nenhuma contradição encontrada entre este artigo e os relacionados. (Análise informativa: nada é alterado no artigo.)
            </p>
          ) : (
            <>
              <ul className="space-y-2">
                {list.map((c, i) => (
                  <li key={i} className="border border-wiki-border bg-wiki-bg-infobox rounded px-2.5 py-2">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <SeverityBadge severity={c.severity} />
                      <span className="text-xs font-semibold text-wiki-charcoal">{c.articleTitle || 'Outro artigo'}</span>
                      {c.articleCode && <code className="text-[11px] font-mono text-wiki-text-muted">[[{c.articleCode}]]</code>}
                    </div>
                    {c.excerpt && <p className="text-xs italic text-wiki-text-muted mb-1">“{c.excerpt}”</p>}
                    <p className="text-sm text-wiki-charcoal">{c.conflict}</p>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-wiki-text-muted italic">Análise informativa: nada é alterado no artigo. Corrija manualmente onde fizer sentido.</p>
            </>
          )}
          {warningsNode}
        </PreviewBlock>
      )
    } else if (pTask === 'draft') {
      const safeHtml = sanitizeHtml(r.content || '')
      previewNode = (
        <PreviewBlock
          title="Pré-visualização do rascunho"
          onAccept={() => accept(onApplyDraft, isEditing
            ? 'Rascunho aplicado ao editor (título, resumo, tags e conteúdo). Revise e clique em Salvar para gravar.'
            : 'Rascunho aplicado ao editor como RASCUNHO. Revise e clique em Salvar para gravar.')}
          acceptLabel="Aceitar e preencher o editor"
          acceptDisabled={!r.content}
          onDiscard={discard}
        >
          <p className="text-[11px] text-wiki-text-muted">
            {isEditing
              ? 'Aceitar substitui título, resumo, tags e conteúdo do editor (o estado e a mídia atuais são mantidos).'
              : 'Aceitar preenche título, resumo, tags e conteúdo e marca o artigo como Rascunho.'}
          </p>
          <div className="grid sm:grid-cols-2 gap-2 text-xs">
            <div><span className="font-bold text-wiki-text-muted uppercase tracking-wider text-[10px] block">Título</span><span className="text-wiki-charcoal font-semibold">{r.title || '(sem título)'}</span></div>
            <div><span className="font-bold text-wiki-text-muted uppercase tracking-wider text-[10px] block">Categoria / Universo</span><span className="text-wiki-charcoal">{r.category || '—'} · {r.universe || '—'}</span></div>
          </div>
          {r.summary && <p className="text-sm text-wiki-text"><span className="font-bold text-wiki-text-muted uppercase tracking-wider text-[10px] block mb-0.5">Resumo</span>{r.summary}</p>}
          {r.tags?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {r.tags.map(t => <span key={t} className="category-tag">{t}</span>)}
            </div>
          )}
          <div className="border border-wiki-border rounded bg-wiki-bg-main p-3 max-h-80 overflow-y-auto">
            <div className="wiki-content text-sm" dangerouslySetInnerHTML={{ __html: safeHtml }} />
          </div>
          {r.summaryNote && <p className="text-xs text-wiki-text-muted">{r.summaryNote}</p>}
          {warningsNode}
        </PreviewBlock>
      )
    }
  }

  return (
    <div className="border border-wiki-border bg-wiki-bg-infobox/60 rounded-lg print:hidden">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <button type="button" onClick={() => setOpen(v => !v)} className="flex items-center gap-2 text-sm font-semibold text-wiki-charcoal text-left">
          <Sparkles size={15} className="text-wiki-teal" />
          Assistente de edição (IA)
          <span className="text-[10px] font-semibold uppercase tracking-wide text-wiki-teal border border-wiki-teal/40 bg-wiki-teal/10 rounded px-1.5 py-0.5">Só admin</span>
        </button>
        <button type="button" onClick={() => setOpen(v => !v)} className="text-wiki-text-muted hover:text-wiki-charcoal p-1" aria-label={open ? 'Recolher assistente' : 'Expandir assistente'}>
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>

      {open && (
        <div className="px-3 pb-3 space-y-3 border-t border-wiki-border pt-3">
          <p className="text-[11px] text-wiki-text-muted leading-relaxed">
            A IA apenas <strong>sugere</strong>. Tudo aparece primeiro num preview com <strong>Aceitar</strong> ou <strong>Descartar</strong>.
            Nada é gravado até você clicar em <strong>Salvar</strong> no editor.
          </p>

          {/* Tarefas */}
          <div>
            <label className={labelCls}>O que a IA deve fazer?</label>
            <div className="flex flex-wrap gap-1.5">
              {ASSIST_TASKS.map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTask(t.id)}
                  disabled={loading}
                  title={t.description}
                  className={`px-2.5 py-1.5 rounded border text-xs transition-colors disabled:opacity-60 ${
                    task === t.id
                      ? 'bg-wiki-navy/10 border-wiki-navy/30 text-wiki-navy font-semibold'
                      : 'border-wiki-border bg-wiki-surface text-wiki-text-muted hover:border-wiki-navy/30 hover:text-wiki-charcoal'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-wiki-text-muted mt-1.5">{activeTask.description}</p>
          </div>

          {/* Tópicos (só para rascunho) */}
          {task === 'draft' && (
            <div>
              <label htmlFor="ai-assist-topics" className={labelCls}>Tópicos / ideias para o rascunho *</label>
              <textarea
                id="ai-assist-topics"
                value={topics}
                onChange={e => setTopics(e.target.value)}
                rows={4}
                maxLength={ASSIST_LIMITS.topicsMax}
                disabled={loading}
                placeholder="Ex.: Personagem X — origem, quem é, o que fez na guerra, relações com Y e Z, o que ainda está em aberto..."
                className={`${inputCls} resize-y`}
              />
              <div className="flex items-center justify-between mt-1 text-[11px] text-wiki-text-muted">
                <span>Mínimo de {ASSIST_LIMITS.topicsMin} caracteres. Use fatos que você quer no rascunho.</span>
                <span>{topics.length}/{ASSIST_LIMITS.topicsMax}</span>
              </div>
            </div>
          )}

          {/* Ação */}
          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" onClick={run} disabled={loading || draftTooShort} className="btn-primary text-xs py-1.5 disabled:opacity-50">
              {loading ? <Loader size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {loading ? 'Consultando a IA...' : RUN_LABELS[task] || 'Analisar com IA'}
            </button>
            {preview && !loading && (
              <span className="text-[11px] text-wiki-text-muted">Há um preview em aberto abaixo.</span>
            )}
          </div>

          {loading && (
            <p className="text-xs text-wiki-text-muted flex items-center gap-2">
              <Loader size={12} className="animate-spin" /> A IA está lendo o artigo e os artigos publicados da wiki...
            </p>
          )}

          {error && (
            <div className="flex items-start gap-2 text-xs text-wiki-red bg-wiki-red/10 border border-wiki-red/30 rounded px-3 py-2">
              <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p>{error}</p>
                {task === 'draft' && draftTooShort && !error.includes('tópicos') && (
                  <p className="mt-1 text-wiki-text-muted">Dica: descreva ao menos alguns fatos sobre o assunto para a IA montar o rascunho.</p>
                )}
              </div>
            </div>
          )}

          {applied && (
            <div className="flex items-center gap-2 text-xs text-wiki-teal bg-wiki-teal/10 border border-wiki-teal/30 rounded px-3 py-2">
              <Check size={13} className="flex-shrink-0" /> <span className="flex-1">{applied}</span>
              <button type="button" onClick={() => setApplied('')} className="text-wiki-text-muted hover:text-wiki-charcoal" aria-label="Fechar aviso"><X size={12} /></button>
            </div>
          )}

          {previewNode}

          {/* Menções determinísticas (sem IA) */}
          <div className="border-t border-wiki-border pt-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider flex items-center gap-1.5">
                <AtSign size={13} /> Menções sugeridas <span className="normal-case font-normal">(sem IA)</span>
              </p>
              <button type="button" onClick={() => setTick(t => t + 1)} className="text-[11px] text-wiki-text-muted hover:text-wiki-teal inline-flex items-center gap-1">
                <RotateCcw size={11} /> Atualizar
              </button>
            </div>
            {mentions.length === 0 ? (
              <p className="text-[11px] text-wiki-text-muted italic">
                {allArticles.length === 0
                  ? 'Carregando artigos da wiki...'
                  : 'Nenhuma menção pendente: os artigos relacionados já são citados ou o texto ainda é curto.'}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {mentions.map(m => (
                  <li key={m.id} className="flex items-start justify-between gap-2 border border-wiki-border bg-wiki-surface rounded px-2.5 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-wiki-charcoal truncate">
                        {m.title} <code className="font-mono text-[10px] font-normal text-wiki-text-muted">[[{m.target}]]</code>
                      </p>
                      {m.reasons.slice(0, 2).map((reason, i) => (
                        <p key={i} className="text-[11px] text-wiki-text-muted leading-snug">{reason}</p>
                      ))}
                    </div>
                    <button type="button" onClick={() => insertMention(m)} className="btn-wiki text-[11px] py-1 px-2 flex-shrink-0" title={`Inserir ${m.mention} no cursor`}>
                      <AtSign size={11} /> Inserir
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
