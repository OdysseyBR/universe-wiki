// ─── Diff simples palavra a palavra ─────────────────────────────────────────
// Usado no histórico de versões. Devolve uma lista de tokens
// { type: 'same' | 'add' | 'del', text } ou null quando o texto é grande
// demais (o chamador mostra os textos lado a lado).

function tokenize(text) {
  return String(text ?? '').split(/(\s+)/).filter(t => t.length > 0)
}

export function diffWords(oldText, newText, maxTokens = 900) {
  const a = tokenize(oldText)
  const b = tokenize(newText)
  if (a.length > maxTokens || b.length > maxTokens) return null

  const m = a.length
  const n = b.length
  // LCS: dp[i][j] = tamanho da maior subsequência comum de a[i:] e b[j:]
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1))
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j]
        ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }

  const out = []
  const push = (type, text) => {
    if (!text) return
    const last = out[out.length - 1]
    if (last && last.type === type) last.text += text
    else out.push({ type, text })
  }

  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (a[i] === b[j]) { push('same', a[i]); i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { push('del', a[i]); i++ }
    else { push('add', b[j]); j++ }
  }
  while (i < m) { push('del', a[i]); i++ }
  while (j < n) { push('add', b[j]); j++ }

  return out
}

// Lista os campos que mudaram entre duas versões (para o resumo do histórico).
const FIELD_LABELS = {
  title: 'Título',
  summary: 'Resumo',
  category: 'Categoria',
  universe: 'Universo',
  code: 'Código',
  tags: 'Tags',
  content: 'Conteúdo',
  infobox: 'Infobox',
  infoboxImages: 'Imagens da infobox',
  infoboxAudio: 'Áudio da infobox',
  richLists: 'Tabelas',
  timeline: 'Linha do tempo',
  relations: 'Relações',
  family: 'Família',
  status: 'Status',
}

export function changedFields(oldData = {}, newData = {}) {
  const keys = new Set([...Object.keys(oldData), ...Object.keys(newData)])
  const changed = []
  for (const key of keys) {
    if (!FIELD_LABELS[key]) continue
    if (JSON.stringify(oldData[key]) !== JSON.stringify(newData[key])) {
      changed.push({ key, label: FIELD_LABELS[key] })
    }
  }
  return changed
}
