// ─── Datas em pt-BR (módulo PURO) ────────────────────────────────────────────
// Usado pelo app mobile (que não carrega date-fns) e pelos testes. Aceita
// Date, Timestamp do Firestore (toDate/toMillis), número (ms) ou string ISO.

export function toDate(value) {
  if (value == null) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'object') {
    if (typeof value.toDate === 'function') {
      try {
        const d = value.toDate()
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null
      } catch { return null }
    }
    if (typeof value.toMillis === 'function') {
      try {
        const ms = value.toMillis()
        return Number.isFinite(ms) ? new Date(ms) : null
      } catch { return null }
    }
    if (typeof value.seconds === 'number') {
      const ms = value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6)
      return Number.isFinite(ms) ? new Date(ms) : null
    }
    return null
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  if (typeof value === 'string') {
    if (!value.trim()) return null
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const MONTH = 30 * DAY
const YEAR = 365 * DAY

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`
}

// "agora mesmo", "há 5 minutos", "há 2 dias", "em 3 horas"…
// `now` pode ser injetado nos testes (ms ou Date).
export function formatRelativeTime(value, now = Date.now()) {
  const date = toDate(value)
  if (!date) return ''
  const nowMs = now instanceof Date ? now.getTime() : Number(now)
  if (!Number.isFinite(nowMs)) return ''
  const diff = nowMs - date.getTime()
  const abs = Math.abs(diff)
  const future = diff < 0
  const wrap = (text) => (future ? `em ${text}` : `há ${text}`)

  if (abs < 45_000) return 'agora mesmo'
  if (abs < HOUR) return wrap(plural(Math.max(1, Math.round(abs / MINUTE)), 'minuto', 'minutos'))
  if (abs < DAY) return wrap(plural(Math.max(1, Math.round(abs / HOUR)), 'hora', 'horas'))
  if (abs < 30 * DAY) return wrap(plural(Math.max(1, Math.round(abs / DAY)), 'dia', 'dias'))
  if (abs < 365 * DAY) return wrap(plural(Math.max(1, Math.round(abs / MONTH)), 'mês', 'meses'))
  return wrap(plural(Math.max(1, Math.round(abs / YEAR)), 'ano', 'anos'))
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

// "dd/mm/aaaa"
export function formatDate(value) {
  const d = toDate(value)
  if (!d) return ''
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`
}

// "dd/mm/aaaa às HH:mm"
export function formatDateTime(value) {
  const d = toDate(value)
  if (!d) return ''
  return `${formatDate(d)} às ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}
