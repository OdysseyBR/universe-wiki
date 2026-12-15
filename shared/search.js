// ─── Busca da wiki (módulo PURO) ────────────────────────────────────────────
// Usado pelo site (página /search, paleta Ctrl+K, seletores do editor),
// pelas funções do Vercel (assistente de IA em /api/ask) e pelo app mobile.
// Sem React/Firebase/Node APIs.
//
// Recursos:
//   - ignora acentos, maiúsculas e pontuação;
//   - remove palavras vazias ("de", "que", "o"…);
//   - busca por prefixo ("rein" acha "Reino") e por frase exata ("..." );
//   - tolera erros de digitação (distância de edição) e sugere correção;
//   - filtra por #tag, categoria e universo;
//   - ranking por peso (título > código > tags > resumo > linha do tempo > …);
//   - devolve trecho com o termo encontrado (snippet) e segmentos para
//     destaque (<mark>).
//
// Contrato principal:
//   searchWikiArticles(articles, query, options) → {
//     results: [{ article, score, complete, matchedFields, snippet: { field, text } }],
//     total, relaxed, suggestion, parsed
//   }

// ─── Palavras vazias (pt-BR) ────────────────────────────────────────────────

const STOPWORDS = new Set([
  'a', 'o', 'e', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'ao', 'aos', 'a', 'as',
  'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'num', 'numa',
  'por', 'pelo', 'pela', 'pelos', 'pelas', 'para', 'pra', 'pro', 'com', 'sem',
  'sobre', 'entre', 'ate', 'apos', 'ante', 'contra', 'desde', 'perante',
  'que', 'quem', 'qual', 'quais', 'quando', 'onde', 'como', 'porque', 'porquê',
  'e', 'ou', 'mas', 'porem', 'se', 'senao', 'entao', 'tambem', 'ja', 'ainda',
  'muito', 'muita', 'muitos', 'muitas', 'mais', 'menos', 'so', 'apenas',
  'seu', 'sua', 'seus', 'suas', 'meu', 'minha', 'meus', 'minhas', 'teu', 'tua',
  'ele', 'ela', 'eles', 'elas', 'eu', 'tu', 'voce', 'voces', 'nos', 'vos',
  'isso', 'isto', 'aquilo', 'esse', 'essa', 'esses', 'essas', 'este', 'esta',
  'estes', 'estas', 'aquele', 'aquela', 'aqueles', 'aquelas', 'deste', 'desta',
  'desse', 'dessa', 'neste', 'nesta', 'nesse', 'nessa', 'disso', 'disto',
  'foi', 'foram', 'ser', 'sao', 'era', 'eram', 'sou', 'somos', 'estar', 'esta',
  'estao', 'estava', 'estavam', 'tem', 'tem', 'tinha', 'tinham', 'ter', 'ha',
  'havia', 'existia', 'nao', 'sim', 'ja', 'dos', 'dum', 'duma',
  'me', 'te', 'lhe', 'lhes', 'mim', 'ti', 'si', 'comigo', 'contigo',
  'todo', 'toda', 'todos', 'todas', 'algum', 'alguma', 'alguns', 'algumas',
  'nenhum', 'nenhuma', 'outro', 'outra', 'outros', 'outras', 'cada',
])

// ─── Normalização ───────────────────────────────────────────────────────────

// Minúsculas, sem acentos, só letras/números separados por espaço.
export function normalizeText(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Lista de palavras (normalizadas) de um texto.
export function tokenizeText(value) {
  const n = normalizeText(value)
  return n ? n.split(' ') : []
}

const ENTITIES = {
  'nbsp': ' ', 'amp': '&', 'lt': '<', 'gt': '>', 'quot': '"', 'apos': "'",
  'mdash': '—', 'ndash': '–', 'hellip': '…', 'ordm': 'º', 'ordf': 'ª',
  'aacute': 'á', 'agrave': 'à', 'acirc': 'â', 'atilde': 'ã', 'eacute': 'é',
  'ecirc': 'ê', 'iacute': 'í', 'oacute': 'ó', 'ocirc': 'ô', 'otilde': 'õ',
  'uacute': 'ú', 'ccedil': 'ç', 'Aacute': 'Á', 'Agrave': 'À', 'Acirc': 'Â',
  'Atilde': 'Ã', 'Eacute': 'É', 'Ecirc': 'Ê', 'Iacute': 'Í', 'Oacute': 'Ó',
  'Ocirc': 'Ô', 'Otilde': 'Õ', 'Uacute': 'Ú', 'Ccedil': 'Ç', 'laquo': '«',
  'raquo': '»', 'ldquo': '“', 'rdquo': '”', 'lsquo': '‘', 'rsquo': '’',
}

function decodeEntities(text) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const num = code[1].toLowerCase() === 'x'
        ? parseInt(code.slice(2), 16)
        : parseInt(code.slice(1), 10)
      try { return Number.isFinite(num) ? String.fromCodePoint(num) : match } catch { return match }
    }
    const named = ENTITIES[code] ?? ENTITIES[code.toLowerCase()]
    return named ?? match
  })
}

// HTML → texto puro legível (parágrafos e itens viram espaços).
export function htmlToText(html) {
  const raw = String(html ?? '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|tr|td|th|blockquote|table|section|br|hr)\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
  return decodeEntities(raw).replace(/\s+/g, ' ').trim()
}

// ─── Distância de edição (Levenshtein com corte) ─────────────────────────────

export function boundedLevenshtein(a, b, maxDist = 2) {
  if (a === b) return 0
  const la = a.length
  const lb = b.length
  if (Math.abs(la - lb) > maxDist) return maxDist + 1
  if (!la) return lb
  if (!lb) return la

  let prev = new Array(lb + 1)
  let curr = new Array(lb + 1)
  for (let j = 0; j <= lb; j++) prev[j] = j

  for (let i = 1; i <= la; i++) {
    curr[0] = i
    let rowMin = curr[0]
    const ca = a.charCodeAt(i - 1)
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1
      const v = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
      curr[j] = v
      if (v < rowMin) rowMin = v
    }
    if (rowMin > maxDist) return maxDist + 1
    const tmp = prev; prev = curr; curr = tmp
  }
  return prev[lb]
}

function maxEditsFor(term) {
  if (term.length >= 7) return 2
  if (term.length >= 4) return 1
  return 0
}

// ─── Consulta ───────────────────────────────────────────────────────────────

// Separa a consulta em { terms, phrases, tags } normalizados.
//   "frase exata"  → phrases
//   #tag           → tags
//   demais         → terms (sem palavras vazias, sem duplicatas)
export function parseQuery(raw) {
  let rest = String(raw ?? '')
  const phrases = []
  rest = rest.replace(/"([^"]*)"/g, (_, p) => {
    const n = normalizeText(p)
    if (n) phrases.push(n)
    return ' '
  })

  const terms = []
  const tags = []
  const seen = new Set()
  for (const token of rest.split(/\s+/).filter(Boolean)) {
    if (token.startsWith('#')) {
      const t = normalizeText(token.slice(1))
      if (t && !tags.includes(t)) tags.push(t)
      continue
    }
    for (const word of tokenizeText(token)) {
      if (STOPWORDS.has(word)) continue
      if (seen.has(word)) continue
      seen.add(word)
      terms.push(word)
    }
  }
  return { raw: String(raw ?? ''), terms, phrases, tags }
}

// Termos usados para destacar no trecho/título (inclui palavras das frases).
export function highlightTerms(parsed) {
  if (!parsed) return []
  return [...new Set([...parsed.terms, ...parsed.phrases.flatMap(p => p.split(' '))])]
}

// ─── Documento pesquisável ──────────────────────────────────────────────────

const FIELD_WEIGHTS = {
  title: 12,
  code: 9,
  tags: 7,
  summary: 5,
  timeline: 4,
  infobox: 3,
  relations: 2,
  family: 2,
  lists: 2,
  content: 1.5,
}

function makeField(text) {
  const tokens = text ? text.split(' ') : []
  return { text, tokens, tokenSet: new Set(tokens) }
}

function listsToText(richLists) {
  if (!Array.isArray(richLists)) return ''
  const parts = []
  for (const list of richLists) {
    if (!list) continue
    parts.push(list.title || '')
    for (const col of list.columns || []) parts.push(col?.name || '')
    for (const row of list.rows || []) {
      for (const cell of row?.cells || []) parts.push(cell || '')
    }
  }
  return parts.join(' ')
}

export function buildSearchDoc(article) {
  const a = article || {}
  const tags = (Array.isArray(a.tags) ? a.tags : []).map(normalizeText).filter(Boolean)
  const timeline = Array.isArray(a.timeline)
    ? a.timeline.map(ev => `${ev?.era || ''} ${ev?.title || ''} ${ev?.description || ''}`).join(' ')
    : ''
  const infobox = Array.isArray(a.infobox)
    ? a.infobox.map(row => `${row?.label || ''} ${row?.value || ''}`).join(' ')
    : ''
  const relations = Array.isArray(a.relations)
    ? a.relations.map(r => r?.code || '').join(' ')
    : ''
  const fam = a.family && typeof a.family === 'object' ? a.family : {}
  const family = [
    ...(Array.isArray(fam.parents) ? fam.parents : []),
    ...(Array.isArray(fam.spouses) ? fam.spouses : []),
    ...(Array.isArray(fam.children) ? fam.children : []),
  ].join(' ')

  const fields = {
    title: makeField(normalizeText(a.title)),
    code: makeField(normalizeText(a.code)),
    tags: makeField(tags.join(' ')),
    summary: makeField(normalizeText(htmlToText(a.summary))),
    timeline: makeField(normalizeText(timeline)),
    infobox: makeField(normalizeText(infobox)),
    relations: makeField(normalizeText(relations)),
    family: makeField(normalizeText(family)),
    lists: makeField(normalizeText(listsToText(a.richLists))),
    content: makeField(normalizeText(htmlToText(a.content))),
  }

  const allText = Object.values(fields).map(f => f.text).filter(Boolean).join(' ')
  const allTokens = new Set(allText ? allText.split(' ') : [])

  return { article: a, tags, fields, allText, allTokens }
}

// ─── Correspondência termo × campo ──────────────────────────────────────────

function matchTermInField(term, field) {
  if (!field || !field.tokens.length) return 0
  if (field.tokenSet.has(term)) return 1

  const maxDist = maxEditsFor(term)
  let best = 0
  for (const token of field.tokens) {
    if (term.length >= 2 && token.startsWith(term)) {
      // prefixo: quanto mais próximo do tamanho do token, melhor
      best = Math.max(best, 0.8 + 0.1 * (term.length / token.length))
      continue
    }
    if (maxDist > 0 && token.length >= 3) {
      const d = boundedLevenshtein(term, token, maxDist)
      if (d <= maxDist) best = Math.max(best, 0.55 - 0.05 * d)
    }
  }
  return best
}

// A consulta "casa" com o artigo? Devolve score + quais campos casaram.
function scoreDoc(doc, parsed) {
  let score = 0
  const matchedFields = new Set()
  let allTermsMatched = true
  let termsMatchedCount = 0
  const unmatchedTerms = []

  for (const term of parsed.terms) {
    let termScore = 0
    for (const [name, field] of Object.entries(doc.fields)) {
      const q = matchTermInField(term, field)
      if (q > 0) {
        termScore += FIELD_WEIGHTS[name] * q
        matchedFields.add(name)
      }
    }
    if (termScore > 0) {
      termsMatchedCount += 1
      score += termScore
    } else {
      allTermsMatched = false
      unmatchedTerms.push(term)
    }
  }

  let allPhrasesMatched = true
  for (const phrase of parsed.phrases) {
    let phraseScore = 0
    for (const [name, field] of Object.entries(doc.fields)) {
      if (field.text.includes(phrase)) {
        phraseScore += FIELD_WEIGHTS[name] * (name === 'content' ? 2 : 3)
        matchedFields.add(name)
      }
    }
    if (phraseScore > 0) score += phraseScore
    else allPhrasesMatched = false
  }

  let allTagsMatched = true
  for (const tag of parsed.tags) {
    const hit = doc.tags.some(t => t === tag || t.includes(tag))
    if (hit) {
      score += 6
      matchedFields.add('tags')
    } else {
      allTagsMatched = false
    }
  }

  const hasQuery = parsed.terms.length > 0 || parsed.phrases.length > 0 || parsed.tags.length > 0
  const complete = hasQuery && allTermsMatched && allPhrasesMatched && allTagsMatched
  const partialEligible = hasQuery && (
    termsMatchedCount > 0 ||
    parsed.phrases.some(p => Object.values(doc.fields).some(f => f.text.includes(p))) ||
    parsed.tags.some(tag => doc.tags.some(t => t === tag || t.includes(tag)))
  )

  return { score, complete, partialEligible, matchedFields, unmatchedTerms }
}

// ─── Sugestão "você quis dizer…" ────────────────────────────────────────────

function buildVocabulary(docs) {
  const freq = new Map()
  const fields = ['title', 'code', 'tags', 'summary', 'timeline', 'infobox']
  for (const doc of docs) {
    for (const name of fields) {
      const tokens = doc.fields[name].tokens
      // título, código e tags valem mais na hora de escolher a sugestão
      const weight = name === 'title' || name === 'code' || name === 'tags' ? 3 : 1
      for (const t of tokens) {
        if (t.length < 3) continue
        freq.set(t, (freq.get(t) || 0) + weight)
      }
    }
  }
  return freq
}

function suggestQuery(parsed, docs, vocabulary) {
  if (!parsed.terms.length) return null
  const replaced = []
  let changed = false

  for (const term of parsed.terms) {
    // termo já existe (exato ou como prefixo) em algum artigo? então está ok
    let known = false
    for (const doc of docs) {
      if (doc.allTokens.has(term)) { known = true; break }
      for (const tok of doc.allTokens) {
        if (term.length >= 2 && tok.startsWith(term)) { known = true; break }
      }
      if (known) break
    }
    if (known) { replaced.push(term); continue }

    const maxDist = maxEditsFor(term)
    let best = null
    let bestScore = -1
    if (maxDist > 0) {
      for (const [token, freq] of vocabulary) {
        const d = boundedLevenshtein(term, token, maxDist)
        if (d > maxDist) continue
        const score = freq * 10 - d
        if (score > bestScore) { best = token; bestScore = score }
      }
    }
    if (best && best !== term) {
      replaced.push(best)
      changed = true
    } else {
      replaced.push(term)
    }
  }

  if (!changed) return null
  const parts = []
  for (const p of parsed.phrases) parts.push(`"${p}"`)
  for (const tag of parsed.tags) parts.push(`#${tag}`)
  parts.push(...replaced)
  return parts.join(' ')
}

// ─── Trecho (snippet) ───────────────────────────────────────────────────────

function termMatchesWord(term, word) {
  if (!word) return false
  if (word === term) return true
  if (term.length >= 2 && word.startsWith(term)) return true
  const maxDist = maxEditsFor(term)
  if (maxDist > 0 && word.length >= 3) return boundedLevenshtein(term, word, maxDist) <= maxDist
  return false
}

function containsAnyTerm(text, terms) {
  if (!text || !terms.length) return false
  const words = normalizeText(text).split(' ')
  return words.some(w => terms.some(t => termMatchesWord(t, w)))
}

function findFirstTermIndex(text, terms) {
  if (!text || !terms.length) return -1
  const re = /[\p{L}\p{N}]+/gu
  let m
  while ((m = re.exec(text))) {
    const word = normalizeText(m[0])
    if (terms.some(t => termMatchesWord(t, word))) return m.index
  }
  return -1
}

function windowAround(text, index, maxLen) {
  if (text.length <= maxLen) return text
  let start = Math.max(0, index - Math.floor(maxLen * 0.35))
  let end = Math.min(text.length, start + maxLen)
  if (end - start < maxLen) start = Math.max(0, end - maxLen)
  // não cortar palavras no meio
  if (start > 0) {
    const sp = text.indexOf(' ', start)
    if (sp !== -1 && sp - start < 20) start = sp + 1
  }
  if (end < text.length) {
    const sp = text.lastIndexOf(' ', end)
    if (sp > start) end = sp
  }
  let out = text.slice(start, end).trim()
  if (start > 0) out = `…${out}`
  if (end < text.length) out = `${out}…`
  return out
}

export function extractSnippet(article, terms, { max = 200 } = {}) {
  const a = article || {}
  const list = (terms || []).filter(Boolean)

  // 1) Resumo — se contém algum termo, é o melhor trecho
  const summaryText = htmlToText(a.summary || '')
  if (summaryText && containsAnyTerm(summaryText, list)) {
    return { field: 'summary', text: windowAround(summaryText, Math.max(0, findFirstTermIndex(summaryText, list)), max) }
  }

  // 2) Conteúdo — janela ao redor do primeiro termo
  const contentText = htmlToText(a.content || '')
  const idx = findFirstTermIndex(contentText, list)
  if (idx >= 0) {
    return { field: 'content', text: windowAround(contentText, idx, max) }
  }

  // 3) Linha do tempo
  if (Array.isArray(a.timeline)) {
    for (const ev of a.timeline) {
      const text = [`${Number.isFinite(ev?.year) ? ev.year : ''}`.trim(), ev?.era, ev?.title, ev?.description]
        .filter(Boolean).join(' — ').trim()
      if (text && containsAnyTerm(text, list)) {
        return { field: 'timeline', text: windowAround(text, 0, max) }
      }
    }
  }

  // 4) Infobox
  if (Array.isArray(a.infobox)) {
    for (const row of a.infobox) {
      const text = [row?.label, row?.value].filter(Boolean).join(': ').trim()
      if (text && containsAnyTerm(text, list)) {
        return { field: 'infobox', text: windowAround(text, 0, max) }
      }
    }
  }

  // 5) Tabelas
  if (Array.isArray(a.richLists)) {
    for (const rl of a.richLists) {
      for (const row of rl?.rows || []) {
        const text = (row?.cells || []).filter(Boolean).join(' · ')
        if (text && containsAnyTerm(text, list)) {
          return { field: 'lists', text: windowAround(text, 0, max) }
        }
      }
    }
  }

  // 6) Sem termo em campo de texto → resumo ou começo do conteúdo
  const fallback = summaryText || contentText
  if (fallback) return { field: summaryText ? 'summary' : 'content', text: windowAround(fallback, 0, max) }
  return { field: 'none', text: '' }
}

// ─── Destaque ───────────────────────────────────────────────────────────────

// Quebra o texto em segmentos { text, match } para o front destacar os termos.
// Destaca a palavra inteira que casa (exato, prefixo ou erro de digitação).
export function highlightSegments(text, terms = []) {
  const src = String(text ?? '')
  const folded = (terms || []).map(normalizeText).filter(Boolean)
  if (!src) return []
  if (!folded.length) return [{ text: src, match: false }]

  const out = []
  const re = /[\p{L}\p{N}]+/gu
  let last = 0
  let m
  while ((m = re.exec(src))) {
    const word = normalizeText(m[0])
    const match = Boolean(word) && folded.some(t => termMatchesWord(t, word) && !(t.length === 1 && word.length > 1))
    if (m.index > last) out.push({ text: src.slice(last, m.index), match: false })
    out.push({ text: m[0], match })
    last = m.index + m[0].length
  }
  if (last < src.length) out.push({ text: src.slice(last), match: false })

  // junta segmentos vizinhos com o mesmo estado
  const merged = []
  for (const seg of out) {
    if (!seg.text) continue
    const prev = merged[merged.length - 1]
    if (prev && prev.match === seg.match) prev.text += seg.text
    else merged.push({ ...seg })
  }
  return merged
}

// ─── Busca principal ────────────────────────────────────────────────────────

function passesFilters(article, options) {
  if (!options.includeDrafts && article?.status === 'draft') return false
  if (options.category && article?.category !== options.category) return false
  if (options.universe && (article?.universe || 'geral') !== options.universe) return false
  return true
}

// `allowPartial`:
//   'fallback' (padrão) → só mostra resultados parciais (aproximados) quando
//                         nenhum artigo casa com todos os termos;
//   true                → sempre inclui parciais (usado pela IA);
//   false               → só resultados completos.
export function searchWikiArticles(articles, rawQuery, options = {}) {
  const opts = {
    includeDrafts: false,
    category: '',
    universe: '',
    allowPartial: 'fallback',
    limit: 50,
    ...options,
  }
  const parsed = parseQuery(rawQuery)
  const empty = {
    results: [],
    total: 0,
    relaxed: false,
    suggestion: null,
    parsed,
  }
  if (!parsed.terms.length && !parsed.phrases.length && !parsed.tags.length) return empty

  const docs = []
  for (const article of articles || []) {
    if (!passesFilters(article, opts)) continue
    docs.push(buildSearchDoc(article))
  }
  if (!docs.length) return empty

  const complete = []
  const partial = []
  for (const doc of docs) {
    const s = scoreDoc(doc, parsed)
    if (s.complete) {
      complete.push({ doc, ...s })
    } else if (s.partialEligible) {
      partial.push({ doc, ...s })
    }
  }

  const allowPartial = opts.allowPartial === true || (opts.allowPartial === 'fallback' && complete.length === 0)
  const chosen = allowPartial ? [...complete, ...partial] : complete

  chosen.sort((a, b) => {
    if (a.complete !== b.complete) return a.complete ? -1 : 1
    if (b.score !== a.score) return b.score - a.score
    const ta = String(a.doc.article?.title || '')
    const tb = String(b.doc.article?.title || '')
    return ta.localeCompare(tb, 'pt-BR')
  })

  const terms = highlightTerms(parsed)
  const results = chosen.slice(0, opts.limit).map(item => ({
    article: item.doc.article,
    score: Math.round(item.score * 100) / 100,
    complete: item.complete,
    matchedFields: [...item.matchedFields],
    snippet: extractSnippet(item.doc.article, terms),
  }))

  const relaxed = !complete.length && results.length > 0
  const suggestion = suggestQuery(parsed, docs, buildVocabulary(docs))

  return {
    results,
    total: chosen.length,
    relaxed,
    suggestion,
    parsed,
  }
}
