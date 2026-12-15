// ─── Relatos de erros/sugestões (módulo PURO) ───────────────────────────────
// Usado pelo formulário do leitor (cliente) e pelos testes. Os mesmos limites
// estão espelhados nas regras do Firestore (firestore.rules → reports).
// O documento criado tem SEMPRE:
//   { articleId, articleTitle, articleCode, type, message, suggestion, contact,
//     status: 'open', createdAt: serverTimestamp() }
// Campos de moderação (adminNote, resolvedAt, resolvedBy, status) só podem ser
// alterados pelo admin nas regras.

export const REPORT_TYPES = [
  { id: 'factual', label: 'Erro factual', description: 'Informação incorreta, data errada, nome trocado…' },
  { id: 'broken-link', label: 'Link quebrado', description: 'Menção [[...]] que leva a um artigo que não existe.' },
  { id: 'formatting', label: 'Formatação', description: 'Texto quebrado, tabela desalinhada, imagem faltando…' },
  { id: 'suggestion', label: 'Sugestão de conteúdo', description: 'Falta um detalhe, um trecho ou um artigo inteiro.' },
  { id: 'other', label: 'Outro', description: 'Qualquer outra observação.' },
]

export const REPORT_TYPE_IDS = REPORT_TYPES.map(t => t.id)

export const REPORT_STATUSES = [
  { id: 'open', label: 'Aberto' },
  { id: 'resolved', label: 'Resolvido' },
  { id: 'archived', label: 'Arquivado' },
]

export const REPORT_LIMITS = {
  articleId: 128,
  articleTitle: 300,
  articleCode: 120,
  messageMin: 10,
  messageMax: 4000,
  suggestionMax: 4000,
  contactMax: 200,
  adminNoteMax: 4000,
}

// Intervalo mínimo entre dois relatos enviados do mesmo aparelho/navegador.
export const REPORT_COOLDOWN_MS = 60_000

// Quanto ainda falta (ms) para poder enviar outro relato; 0 = liberado.
export function reportCooldownRemaining(lastSentAt, now = Date.now()) {
  const last = Number(lastSentAt) || 0
  const nowMs = Number(now) || 0
  if (!last || last > nowMs) return 0
  return Math.max(0, REPORT_COOLDOWN_MS - (nowMs - last))
}

export function reportTypeLabel(type) {
  return REPORT_TYPES.find(t => t.id === type)?.label || 'Outro'
}

export function normalizeReportStatus(status) {
  return REPORT_STATUSES.some(s => s.id === status) ? status : 'open'
}

function clean(value) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
}

// Valida e normaliza o que o leitor envia. Devolve { ok, errors, value }.
// `errors` é um mapa campo → mensagem (em português) para o formulário.
export function validateReportInput(input = {}) {
  const errors = {}
  const value = {
    articleId: clean(input.articleId),
    articleTitle: clean(input.articleTitle),
    articleCode: clean(input.articleCode),
    type: clean(input.type),
    message: clean(input.message),
    suggestion: clean(input.suggestion),
    contact: clean(input.contact),
  }

  if (!value.articleId) errors.articleId = 'Artigo não identificado.'
  else if (value.articleId.length > REPORT_LIMITS.articleId) errors.articleId = 'Identificador do artigo muito longo.'

  if (value.articleTitle.length > REPORT_LIMITS.articleTitle) errors.articleTitle = 'Título do artigo muito longo.'
  if (value.articleCode.length > REPORT_LIMITS.articleCode) errors.articleCode = 'Código do artigo muito longo.'

  if (!REPORT_TYPE_IDS.includes(value.type)) errors.type = 'Escolha o tipo de relato.'

  if (value.message.length < REPORT_LIMITS.messageMin) {
    errors.message = `Descreva o problema com pelo menos ${REPORT_LIMITS.messageMin} caracteres.`
  } else if (value.message.length > REPORT_LIMITS.messageMax) {
    errors.message = `O relato pode ter no máximo ${REPORT_LIMITS.messageMax} caracteres.`
  }

  if (value.suggestion.length > REPORT_LIMITS.suggestionMax) {
    errors.suggestion = `A sugestão pode ter no máximo ${REPORT_LIMITS.suggestionMax} caracteres.`
  }
  if (value.contact.length > REPORT_LIMITS.contactMax) {
    errors.contact = `O contato pode ter no máximo ${REPORT_LIMITS.contactMax} caracteres.`
  }

  return { ok: Object.keys(errors).length === 0, errors, value }
}
