import { useEffect, useState } from 'react'
import { X, Flag, Loader, CheckCircle2, AlertTriangle } from 'lucide-react'
import { createReport } from '../lib/reports'
import { REPORT_TYPES, REPORT_LIMITS, validateReportInput } from '../../shared/reports'

const COOLDOWN_KEY = 'vaha_report_cooldown'
const COOLDOWN_MS = 60_000 // 1 minuto entre relatos enviados deste navegador

function readCooldownRemaining() {
  try {
    const last = Number(localStorage.getItem(COOLDOWN_KEY) || 0)
    return Math.max(0, COOLDOWN_MS - (Date.now() - last))
  } catch { return 0 }
}

export default function ReportModal({ article, onClose }) {
  const [type, setType] = useState('factual')
  const [message, setMessage] = useState('')
  const [suggestion, setSuggestion] = useState('')
  const [contact, setContact] = useState('')
  const [honeypot, setHoneypot] = useState('') // isca anti-spam: humano nunca preenche
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape' && !sending) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, sending])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    // Isca preenchida → robô. Finge sucesso e não grava nada.
    if (honeypot.trim()) { setDone(true); return }

    const remaining = readCooldownRemaining()
    if (remaining > 0) {
      setError(`Você acabou de enviar um relato. Aguarde ${Math.ceil(remaining / 1000)}s para enviar outro.`)
      return
    }

    const result = validateReportInput({
      articleId: article.id,
      articleTitle: article.title || '',
      articleCode: article.code || '',
      type, message, suggestion, contact,
    })
    if (!result.ok) {
      setFieldErrors(result.errors)
      setError('Confira os campos destacados.')
      return
    }
    setFieldErrors({})
    setSending(true)
    try {
      await createReport(article, { type, message, suggestion, contact })
      try { localStorage.setItem(COOLDOWN_KEY, String(Date.now())) } catch { /* sem storage */ }
      setDone(true)
    } catch (err) {
      setError(err?.code === 'permission-denied'
        ? 'Não foi possível enviar o relato agora (envio indisponível). Tente novamente mais tarde.'
        : (err?.message || 'Não foi possível enviar o relato. Tente novamente.'))
    } finally {
      setSending(false)
    }
  }

  const inputCls = 'w-full border border-wiki-border bg-wiki-surface px-3 py-2 text-sm text-wiki-text placeholder-wiki-silver focus:outline-none focus:border-wiki-navy rounded'
  const labelCls = 'block text-xs font-bold text-wiki-text-muted uppercase tracking-wider mb-1.5'

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center pt-[8vh] px-4 print:hidden"
      onClick={() => { if (!sending) onClose() }}
      role="dialog"
      aria-modal="true"
      aria-label="Relatar erro ou sugerir edição"
    >
      <div
        className="w-full max-w-lg bg-wiki-surface border border-wiki-border rounded-lg shadow-2xl overflow-hidden max-h-[84vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-wiki-border bg-wiki-bg-sidebar">
          <div className="flex items-center gap-2 text-sm font-semibold text-wiki-charcoal">
            <Flag size={15} className="text-wiki-teal" /> Relatar erro / sugerir edição
          </div>
          <button type="button" onClick={onClose} disabled={sending}
            className="text-wiki-text-muted hover:text-wiki-charcoal" aria-label="Fechar">
            <X size={17} />
          </button>
        </div>

        {done ? (
          <div className="p-6 text-center">
            <CheckCircle2 size={36} className="mx-auto text-wiki-teal mb-3" />
            <p className="text-sm font-semibold text-wiki-charcoal mb-1">Relato enviado!</p>
            <p className="text-xs text-wiki-text-muted mb-4">
              Obrigado por ajudar a melhorar a wiki. O administrador vai revisar o seu relato sobre “{article.title}”.
            </p>
            <button type="button" onClick={onClose} className="btn-primary mx-auto">Fechar</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-4 space-y-4 overflow-y-auto">
            <p className="text-xs text-wiki-text-muted">
              Artigo: <strong className="text-wiki-charcoal">{article.title}</strong>
            </p>

            <div>
              <label className={labelCls}>Tipo de relato</label>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {REPORT_TYPES.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setType(t.id)}
                    title={t.description}
                    className={`text-left px-2.5 py-1.5 rounded border text-xs transition-colors ${
                      type === t.id
                        ? 'border-wiki-navy/40 bg-wiki-navy/10 text-wiki-navy font-semibold'
                        : 'border-wiki-border text-wiki-text-muted hover:border-wiki-navy/30 hover:text-wiki-charcoal'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {fieldErrors.type && <p className="text-xs text-wiki-red mt-1">{fieldErrors.type}</p>}
            </div>

            <div>
              <label htmlFor="report-message" className={labelCls}>O que está errado? *</label>
              <textarea
                id="report-message"
                value={message}
                onChange={e => setMessage(e.target.value)}
                rows={4}
                maxLength={REPORT_LIMITS.messageMax}
                placeholder="Descreva o erro ou o que pode ser melhorado neste artigo..."
                className={`${inputCls} resize-y`}
              />
              <div className="flex items-center justify-between mt-1">
                {fieldErrors.message
                  ? <p className="text-xs text-wiki-red">{fieldErrors.message}</p>
                  : <span className="text-[11px] text-wiki-text-muted">Mínimo de {REPORT_LIMITS.messageMin} caracteres.</span>}
                <span className="text-[11px] text-wiki-text-muted">{message.length}/{REPORT_LIMITS.messageMax}</span>
              </div>
            </div>

            <div>
              <label htmlFor="report-suggestion" className={labelCls}>Sugestão de correção (opcional)</label>
              <textarea
                id="report-suggestion"
                value={suggestion}
                onChange={e => setSuggestion(e.target.value)}
                rows={3}
                maxLength={REPORT_LIMITS.suggestionMax}
                placeholder="Como deveria ser? Pode sugerir o texto corrigido..."
                className={`${inputCls} resize-y`}
              />
              {fieldErrors.suggestion && <p className="text-xs text-wiki-red mt-1">{fieldErrors.suggestion}</p>}
            </div>

            <div>
              <label htmlFor="report-contact" className={labelCls}>Contato (opcional)</label>
              <input
                id="report-contact"
                type="text"
                value={contact}
                onChange={e => setContact(e.target.value)}
                maxLength={REPORT_LIMITS.contactMax}
                placeholder="E-mail ou usuário, caso queira retorno"
                className={inputCls}
              />
              {fieldErrors.contact && <p className="text-xs text-wiki-red mt-1">{fieldErrors.contact}</p>}
            </div>

            {/* Isca anti-spam — escondida de pessoas */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="report-website">Não preencha</label>
              <input id="report-website" type="text" tabIndex={-1} autoComplete="off"
                value={honeypot} onChange={e => setHoneypot(e.target.value)} />
            </div>

            {error && (
              <p className="flex items-start gap-1.5 text-xs text-wiki-red bg-wiki-red/10 border border-wiki-red/30 rounded px-2.5 py-2">
                <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" /> {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} disabled={sending} className="btn-wiki">Cancelar</button>
              <button type="submit" disabled={sending} className="btn-primary">
                {sending ? <Loader size={14} className="animate-spin" /> : <Flag size={14} />}
                {sending ? 'Enviando...' : 'Enviar relato'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
