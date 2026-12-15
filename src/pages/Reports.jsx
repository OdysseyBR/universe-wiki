import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDistanceToNow, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Flag, Loader, ExternalLink, Check, RotateCcw, Archive, Trash2, Save,
  ChevronRight, Search, AlertTriangle, Mail,
} from 'lucide-react'
import { getReports, setReportStatus, setReportNote, deleteReport } from '../lib/reports'
import { REPORT_TYPES, REPORT_STATUSES, REPORT_LIMITS, reportTypeLabel } from '../../shared/reports'
import { normalizeText } from '../../shared/search'
import { useAuth } from '../contexts/AuthContext'
import Seo from '../components/Seo'

const STATUS_STYLE = {
  open: 'bg-wiki-gold/20 border-wiki-gold/50 text-wiki-charcoal',
  resolved: 'bg-wiki-teal/15 border-wiki-teal/40 text-wiki-teal',
  archived: 'bg-wiki-silver/40 border-wiki-border text-wiki-text-muted',
}

const TYPE_STYLE = {
  factual: 'bg-wiki-red/10 border-wiki-red/30 text-wiki-red',
  'broken-link': 'bg-wiki-navy/10 border-wiki-navy/30 text-wiki-navy',
  formatting: 'bg-wiki-silver/40 border-wiki-border text-wiki-text',
  suggestion: 'bg-wiki-teal/15 border-wiki-teal/40 text-wiki-teal',
  other: 'bg-wiki-silver/40 border-wiki-border text-wiki-text-muted',
}

function statusLabel(id) {
  return REPORT_STATUSES.find(s => s.id === id)?.label || 'Aberto'
}

function formatDate(ts) {
  try {
    if (!ts) return '—'
    const date = ts.toDate ? ts.toDate() : new Date(ts)
    if (Number.isNaN(date.getTime())) return '—'
    return `${formatDistanceToNow(date, { locale: ptBR, addSuffix: true })} (${format(date, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })})`
  } catch { return '—' }
}

function ReportCard({ report, userEmail, onStatus, onNote, onDelete }) {
  const [note, setNote] = useState(report.adminNote || '')
  const [savingNote, setSavingNote] = useState(false)
  const [busy, setBusy] = useState('')

  useEffect(() => { setNote(report.adminNote || '') }, [report.adminNote])

  const status = report.status || 'open'
  const dirtyNote = note !== (report.adminNote || '')

  async function saveNote() {
    setSavingNote(true)
    try { await onNote(report, note) } finally { setSavingNote(false) }
  }

  async function changeStatus(next) {
    setBusy(next)
    try { await onStatus(report, next) } finally { setBusy('') }
  }

  return (
    <article className="border border-wiki-border bg-wiki-bg-infobox rounded p-4 space-y-3">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wide border ${TYPE_STYLE[report.type] || TYPE_STYLE.other}`}>
            <Flag size={10} /> {reportTypeLabel(report.type)}
          </span>
          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wide border ${STATUS_STYLE[status] || STATUS_STYLE.open}`}>
            {statusLabel(status)}
          </span>
          <span className="text-[11px] text-wiki-text-muted">{formatDate(report.createdAt)}</span>
        </div>
        <Link to={`/article/${report.articleId}`} className="wiki-link text-xs font-medium inline-flex items-center gap-1">
          <ExternalLink size={11} /> {report.articleTitle || report.articleId}
        </Link>
      </div>

      {report.articleCode && (
        <p className="text-[10px] font-mono text-wiki-text-muted -mt-1">[[{report.articleCode}]]</p>
      )}

      {/* Mensagem */}
      <div>
        <p className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-1">Relato</p>
        <p className="text-sm text-wiki-text whitespace-pre-wrap break-words">{report.message}</p>
      </div>

      {report.suggestion && (
        <div className="border-l-2 border-wiki-teal pl-3">
          <p className="text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-1">Sugestão do leitor</p>
          <p className="text-sm text-wiki-text whitespace-pre-wrap break-words">{report.suggestion}</p>
        </div>
      )}

      {report.contact && (
        <p className="text-xs text-wiki-text-muted flex items-center gap-1.5">
          <Mail size={12} /> Contato informado: <span className="text-wiki-charcoal break-all">{report.contact}</span>
        </p>
      )}

      {report.resolvedBy && status !== 'open' && (
        <p className="text-[11px] text-wiki-text-muted">
          {status === 'resolved' ? 'Resolvido' : 'Arquivado'} por {report.resolvedBy} · {formatDate(report.resolvedAt)}
        </p>
      )}

      {/* Nota interna */}
      <div>
        <label className="block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-1.5" htmlFor={`note-${report.id}`}>
          Nota interna (só o admin vê)
        </label>
        <div className="flex gap-2 items-start">
          <textarea
            id={`note-${report.id}`}
            value={note}
            onChange={e => setNote(e.target.value)}
            rows={2}
            maxLength={REPORT_LIMITS.adminNoteMax}
            placeholder="Ex.: corrigido em 15/12, faltava a referência…"
            className="flex-1 border border-wiki-border bg-wiki-surface px-2.5 py-1.5 text-xs text-wiki-text placeholder-wiki-silver focus:outline-none focus:border-wiki-navy rounded resize-y"
          />
          <button type="button" onClick={saveNote} disabled={!dirtyNote || savingNote} className="btn-wiki text-xs disabled:opacity-50">
            {savingNote ? <Loader size={12} className="animate-spin" /> : <Save size={12} />} Salvar nota
          </button>
        </div>
      </div>

      {/* Ações */}
      <div className="flex flex-wrap gap-2 pt-1 border-t border-wiki-border/60">
        {status !== 'resolved' && (
          <button type="button" onClick={() => changeStatus('resolved')} disabled={busy !== ''} className="btn-primary text-xs py-1.5">
            {busy === 'resolved' ? <Loader size={12} className="animate-spin" /> : <Check size={12} />} Marcar como resolvido
          </button>
        )}
        {status !== 'open' && (
          <button type="button" onClick={() => changeStatus('open')} disabled={busy !== ''} className="btn-wiki text-xs py-1.5">
            {busy === 'open' ? <Loader size={12} className="animate-spin" /> : <RotateCcw size={12} />} Reabrir
          </button>
        )}
        {status !== 'archived' && (
          <button type="button" onClick={() => changeStatus('archived')} disabled={busy !== ''} className="btn-wiki text-xs py-1.5">
            {busy === 'archived' ? <Loader size={12} className="animate-spin" /> : <Archive size={12} />} Arquivar
          </button>
        )}
        <button type="button" onClick={() => onDelete(report)} disabled={busy !== ''} className="btn-danger text-xs py-1.5 ml-auto">
          <Trash2 size={12} /> Excluir
        </button>
      </div>
    </article>
  )
}

export default function Reports() {
  const { user } = useAuth()
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('open')
  const [typeFilter, setTypeFilter] = useState('')
  const [term, setTerm] = useState('')
  const [actionError, setActionError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      setReports(await getReports())
    } catch (err) {
      if (err?.code === 'permission-denied') {
        setError('Sem permissão para ler os relatos. Publique as regras atualizadas do Firestore (com o bloco match /reports) no Firebase Console.')
      } else {
        setError(err?.message || 'Não foi possível carregar os relatos.')
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const counts = useMemo(() => {
    const c = { open: 0, resolved: 0, archived: 0, all: reports.length }
    for (const r of reports) {
      const s = r.status || 'open'
      if (c[s] !== undefined) c[s] += 1
    }
    return c
  }, [reports])

  const filtered = useMemo(() => {
    const t = normalizeText(term)
    return reports.filter(r => {
      const status = r.status || 'open'
      if (statusFilter !== 'all' && status !== statusFilter) return false
      if (typeFilter && r.type !== typeFilter) return false
      if (t) {
        const hay = normalizeText(`${r.articleTitle || ''} ${r.articleCode || ''} ${r.articleId || ''} ${r.message || ''} ${r.suggestion || ''}`)
        if (!hay.includes(t)) return false
      }
      return true
    })
  }, [reports, statusFilter, typeFilter, term])

  async function handleStatus(report, status) {
    setActionError('')
    try {
      await setReportStatus(report.id, status, user?.email || '')
      setReports(prev => prev.map(r => r.id === report.id
        ? { ...r, status, resolvedBy: status === 'open' ? '' : (user?.email || ''), resolvedAt: status === 'open' ? null : new Date() }
        : r))
    } catch (err) {
      setActionError(err?.message || 'Não foi possível atualizar o relato.')
    }
  }

  async function handleNote(report, note) {
    setActionError('')
    try {
      await setReportNote(report.id, note)
      setReports(prev => prev.map(r => r.id === report.id ? { ...r, adminNote: note } : r))
    } catch (err) {
      setActionError(err?.message || 'Não foi possível salvar a nota.')
    }
  }

  async function handleDelete(report) {
    if (!window.confirm(`Excluir o relato sobre "${report.articleTitle || report.articleId}"? Esta ação não pode ser desfeita.`)) return
    setActionError('')
    try {
      await deleteReport(report.id)
      setReports(prev => prev.filter(r => r.id !== report.id))
    } catch (err) {
      setActionError(err?.message || 'Não foi possível excluir o relato.')
    }
  }

  const tabs = [
    { id: 'open', label: 'Abertos', count: counts.open },
    { id: 'resolved', label: 'Resolvidos', count: counts.resolved },
    { id: 'archived', label: 'Arquivados', count: counts.archived },
    { id: 'all', label: 'Todos', count: counts.all },
  ]

  return (
    <div className="animate-fade-in">
      <Seo title="Relatos de erros" path="/special/reports" noindex />
      <div className="border-b border-wiki-border bg-wiki-bg-sidebar px-5 py-2 flex items-center gap-1 text-xs text-wiki-text-muted">
        <Link to="/" className="wiki-link">Início</Link>
        <ChevronRight size={11} />
        <Link to="/special" className="wiki-link">Ferramentas especiais</Link>
        <ChevronRight size={11} />
        <span className="text-wiki-charcoal font-medium">Relatos</span>
      </div>

      <div className="p-5 max-w-4xl">
        <div className="flex items-center justify-between gap-3 flex-wrap pb-2 border-b border-wiki-border mb-4">
          <h1 className="text-2xl font-bold text-wiki-charcoal font-sans flex items-center gap-2">
            <Flag size={20} className="text-wiki-teal" /> Relatos de erros e sugestões
          </h1>
          <button type="button" onClick={load} disabled={loading} className="btn-wiki text-xs">
            {loading ? <Loader size={12} className="animate-spin" /> : <RotateCcw size={12} />} Atualizar
          </button>
        </div>

        {/* Abas de status com contadores */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {tabs.map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded text-xs border transition-colors ${
                statusFilter === tab.id
                  ? 'bg-wiki-navy/10 border-wiki-navy/30 text-wiki-navy font-semibold'
                  : 'border-wiki-border text-wiki-text-muted hover:text-wiki-charcoal'
              }`}
            >
              {tab.label} <span className="ml-0.5 opacity-70">({tab.count})</span>
            </button>
          ))}
        </div>

        {/* Filtros */}
        <div className="flex flex-wrap gap-2 mb-5">
          <div className="flex items-center gap-1 border border-wiki-border bg-wiki-surface rounded px-2 flex-1 min-w-48">
            <Search size={13} className="text-wiki-text-muted flex-shrink-0" />
            <input
              type="text"
              value={term}
              onChange={e => setTerm(e.target.value)}
              placeholder="Filtrar por artigo, código ou texto..."
              className="flex-1 bg-transparent outline-none text-xs text-wiki-text placeholder-wiki-silver py-1.5"
            />
          </div>
          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
            aria-label="Filtrar por tipo"
            className="border border-wiki-border bg-wiki-surface text-wiki-text text-xs px-2 py-1.5 rounded focus:outline-none focus:border-wiki-navy"
          >
            <option value="">Todos os tipos</option>
            {REPORT_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>

        {actionError && (
          <p className="flex items-center gap-1.5 text-xs text-wiki-red bg-wiki-red/10 border border-wiki-red/30 rounded px-3 py-2 mb-4">
            <AlertTriangle size={13} className="flex-shrink-0" /> {actionError}
          </p>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader size={22} className="animate-spin text-wiki-teal" />
          </div>
        ) : error ? (
          <div className="border border-wiki-red/30 bg-wiki-red/10 rounded p-4 text-sm text-wiki-text">
            <p className="flex items-center gap-1.5 font-semibold text-wiki-red mb-1">
              <AlertTriangle size={14} /> Não foi possível carregar
            </p>
            <p className="text-xs text-wiki-text-muted">{error}</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="border border-dashed border-wiki-border rounded p-8 text-center text-sm text-wiki-text-muted">
            <Flag size={22} className="mx-auto mb-2 opacity-50" />
            {reports.length === 0
              ? 'Nenhum relato enviado ainda.'
              : 'Nenhum relato com esses filtros.'}
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map(report => (
              <ReportCard
                key={report.id}
                report={report}
                userEmail={user?.email || ''}
                onStatus={handleStatus}
                onNote={handleNote}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
