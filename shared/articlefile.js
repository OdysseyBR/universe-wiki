// ─── Formato de arquivo de artigo para importar/exportar ─────────────────────
// Um arquivo .json guarda um artigo COMPLETO — textos, linhas da infobox,
// colunas e linhas das tabelas — mas NUNCA mídia (imagem/áudio): URLs do
// Cloudinary são de cada wiki e não viajam em arquivo.
//
//   { format: "vaha-wiki-article", version: 1, exportedAt, article: {...} }
//
// Módulo puro (sem dependências): roda no browser (ArticleEditor) e no Node
// (scripts/test-articlefile.mjs), igual aos demais módulos de shared/.

import { slugifyCode } from './wikilink.js'

export const ARTICLE_FILE_FORMAT = 'vaha-wiki-article'
export const ARTICLE_FILE_VERSION = 1

// Limites do editor — aplicados também na importação de arquivos externos.
export const FILE_LIMITS = {
  INFOBOX_ROWS: 15,
  LISTS: 10,
  COLUMNS: 10,
  LIST_ROWS: 50,
  TAGS: 30,
  CONTENT_CHARS: 400000,
  TIMELINE_EVENTS: 200,
  RELATIONS: 60,
  FAMILY_MEMBERS: 60,
}

const ROW_TYPES = ['normal', 'sub', 'section']
const COL_TYPES = ['text', 'image']
const RELATION_TYPES = ['ally', 'enemy', 'affiliation', 'family']

const str = v => (typeof v === 'string' ? v : '')

// ─── Sanitização ─────────────────────────────────────────────────────────────
// Barreira 1 contra XSS: o conteúdo é renderizado com dangerouslySetInnerHTML.
// Barreira 2 é o próprio TipTap, que ao fazer setContent() só aceita os nós e
// atributos do schema dele (o StarterKit nem tem <img> nem links).

const MEDIA_TAGS = /<\/?(?:img|audio|video|source|picture|embed|object)\b[^>]*>/gi
// Blocos perigosos: tag de abertura + conteúdo + fechamento (script/style/
// iframe não podem deixar o texto deles pra trás).
const DANGEROUS_BLOCK = /<(script|style|iframe|noscript|template|object)\b[^>]*>[\s\S]*?<\/\1\s*>/gi
// Tags perigosas soltas (sem fechamento ou aninhadas de forma estranha).
const DANGEROUS_TAGS = /<\/?(?:script|style|iframe|form|math|svg|template|noscript)\b[^>]*>/gi
const ON_ATTR = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi
const BAD_URL_ATTR = /\s+(?:href|src|action|formaction|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi
const DANGEROUS_URL = /(?:javascript|data|vbscript)\s*:/i

// Remove mídia (imagens/áudio/vídeo) — o arquivo é texto puro.
export function stripMedia(html) {
  return str(html).replace(MEDIA_TAGS, '')
}

// Remove tudo que possa executar código. Padrões removidos por completo
// (tag inteira com conteúdo), não só a abertura.
export function sanitizeHtml(html) {
  let out = str(html)
  out = out.replace(DANGEROUS_BLOCK, '')
  out = out.replace(DANGEROUS_TAGS, '')
  out = out.replace(MEDIA_TAGS, '')
  out = out.replace(ON_ATTR, '')
  // href/src só sobrevive se a URL não for de esquema perigoso; caso contrário
  // o atributo inteiro sai.
  out = out.replace(BAD_URL_ATTR, (match) => {
    const value = match.slice(match.indexOf('=') + 1).replace(/^["'\s]+|["'\s]+$/g, '')
    return DANGEROUS_URL.test(value) ? '' : match
  })
  return out
}

// ─── Normalização ────────────────────────────────────────────────────────────

function normTags(raw, warnings) {
  if (raw == null) return []
  if (!Array.isArray(raw)) {
    warnings.push('O campo "tags" não era uma lista — foi ignorado.')
    return []
  }
  const out = []
  for (const t of raw) {
    const v = str(t).trim()
    if (v && !out.includes(v)) out.push(v)
  }
  if (out.length > FILE_LIMITS.TAGS) {
    warnings.push(`Arquivo com ${out.length} tags — apenas as ${FILE_LIMITS.TAGS} primeiras foram mantidas.`)
    return out.slice(0, FILE_LIMITS.TAGS)
  }
  return out
}

function normInfobox(raw, warnings) {
  if (raw == null) return []
  if (!Array.isArray(raw)) {
    warnings.push('O campo "infobox" não era uma lista — foi ignorado.')
    return []
  }
  const rows = raw
    .filter(r => r && typeof r === 'object')
    .map(r => ({
      type: ROW_TYPES.includes(r.type) ? r.type : 'normal',
      label: str(r.label),
      value: str(r.value),
    }))
    .filter(r => r.label.trim() || r.value.trim())
  if (rows.length > FILE_LIMITS.INFOBOX_ROWS) {
    warnings.push(`Infobox com ${rows.length} linhas — apenas as ${FILE_LIMITS.INFOBOX_ROWS} primeiras foram mantidas.`)
    return rows.slice(0, FILE_LIMITS.INFOBOX_ROWS)
  }
  return rows
}

// Tabelas (richLists): { title, columns:[{name,type}], rows:[{cells:[]}] }.
// Células de coluna "image" viram "" — imagem não viaja em arquivo — mas a
// COLUNA é preservada, então o admin vê exatamente onde falta a foto.
function normRichLists(raw, warnings) {
  if (raw == null) return []
  if (!Array.isArray(raw)) {
    warnings.push('O campo "richLists" não era uma lista — foi ignorado.')
    return []
  }
  let lists = raw.filter(l => l && typeof l === 'object')
  if (lists.length > FILE_LIMITS.LISTS) {
    warnings.push(`Arquivo com ${lists.length} tabelas — apenas as ${FILE_LIMITS.LISTS} primeiras foram mantidas.`)
    lists = lists.slice(0, FILE_LIMITS.LISTS)
  }
  const out = []
  for (const l of lists) {
    const rawCols = Array.isArray(l.columns) ? l.columns.filter(c => c && typeof c === 'object') : []
    if (rawCols.length === 0) {
      warnings.push(`Tabela "${str(l.title).slice(0, 40)}" sem colunas foi ignorada.`)
      continue
    }
    let columns = rawCols.map(c => ({
      name: str(c.name),
      type: COL_TYPES.includes(c.type) ? c.type : 'text',
    }))
    if (columns.length > FILE_LIMITS.COLUMNS) {
      warnings.push(`Tabela "${str(l.title).slice(0, 40)}" com ${columns.length} colunas — apenas as ${FILE_LIMITS.COLUMNS} primeiras foram mantidas.`)
      columns = columns.slice(0, FILE_LIMITS.COLUMNS)
    }
    const rawRows = Array.isArray(l.rows) ? l.rows.filter(r => r && typeof r === 'object') : []
    let rows = rawRows
    if (rows.length > FILE_LIMITS.LIST_ROWS) {
      warnings.push(`Tabela "${str(l.title).slice(0, 40)}" com ${rows.length} linhas — apenas as ${FILE_LIMITS.LIST_ROWS} primeiras foram mantidas.`)
      rows = rows.slice(0, FILE_LIMITS.LIST_ROWS)
    }
    out.push({
      title: str(l.title),
      columns,
      rows: rows.map(r => {
        const cells = Array.isArray(r.cells) ? r.cells : []
        return {
          cells: columns.map((col, i) => {
            const v = cells[i]
            const text = v == null ? '' : typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''
            // Coluna de imagem: arquivo não carrega mídia → célula vazia.
            return col.type === 'image' ? '' : text
          }),
        }
      }),
    })
  }
  return out
}

// Linha do tempo: [{ year, era, title, description, code }]
function normTimeline(raw, warnings) {
  if (raw == null) return []
  if (!Array.isArray(raw)) {
    warnings.push('O campo "timeline" não era uma lista — foi ignorado.')
    return []
  }
  let events = raw.filter(e => e && typeof e === 'object')
  if (events.length > FILE_LIMITS.TIMELINE_EVENTS) {
    warnings.push(`Linha do tempo com ${events.length} eventos — apenas os ${FILE_LIMITS.TIMELINE_EVENTS} primeiros foram mantidos.`)
    events = events.slice(0, FILE_LIMITS.TIMELINE_EVENTS)
  }
  return events
    .map(e => {
      const yearNum = e.year === '' || e.year == null ? null : Number(e.year)
      return {
        year: Number.isFinite(yearNum) ? yearNum : null,
        era: str(e.era).trim(),
        title: str(e.title).trim(),
        description: str(e.description).trim(),
        code: slugifyCode(str(e.code)),
      }
    })
    .filter(e => e.title || e.description)
}

// Relações: [{ type, code }] — type em ally/enemy/affiliation/family.
function normRelations(raw, warnings) {
  if (raw == null) return []
  if (!Array.isArray(raw)) {
    warnings.push('O campo "relations" não era uma lista — foi ignorado.')
    return []
  }
  let relations = raw.filter(r => r && typeof r === 'object')
  if (relations.length > FILE_LIMITS.RELATIONS) {
    warnings.push(`Relações com ${relations.length} itens — apenas as ${FILE_LIMITS.RELATIONS} primeiras foram mantidas.`)
    relations = relations.slice(0, FILE_LIMITS.RELATIONS)
  }
  return relations
    .map(r => ({
      type: RELATION_TYPES.includes(r.type) ? r.type : 'affiliation',
      code: slugifyCode(str(r.code)),
    }))
    .filter(r => r.code)
}

// Família: { parents: [code], spouses: [code], children: [code] }
function normFamily(raw, warnings) {
  const empty = { parents: [], spouses: [], children: [] }
  if (raw == null) return empty
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    warnings.push('O campo "family" não era um objeto — foi ignorado.')
    return empty
  }
  const list = value => {
    if (!Array.isArray(value)) return []
    const out = []
    for (const item of value) {
      const c = slugifyCode(str(item))
      if (c && !out.includes(c)) out.push(c)
      if (out.length >= FILE_LIMITS.FAMILY_MEMBERS) break
    }
    return out
  }
  return {
    parents: list(raw.parents),
    spouses: list(raw.spouses),
    children: list(raw.children),
  }
}

// ─── Exportar ────────────────────────────────────────────────────────────────
// Monta o arquivo a partir do estado do editor. Mídia fica de fora por
// contrato: infoboxImages/infoboxAudio não entram, <img> sai do content e
// células de coluna image viram "".

export function serializeArticle(article = {}) {
  const warnings = []
  const content = sanitizeHtml(stripMedia(str(article.content)))
  return {
    format: ARTICLE_FILE_FORMAT,
    version: ARTICLE_FILE_VERSION,
    exportedAt: new Date().toISOString(),
    article: {
      title: str(article.title).trim(),
      summary: str(article.summary).trim(),
      category: str(article.category),
      universe: str(article.universe),
      code: slugifyCode(str(article.code)),
      tags: normTags(article.tags, warnings),
      content,
      infobox: normInfobox(article.infobox, warnings),
      richLists: normRichLists(article.richLists, warnings),
      status: article.status === 'draft' ? 'draft' : 'published',
      timeline: normTimeline(article.timeline, warnings),
      relations: normRelations(article.relations, warnings),
      family: normFamily(article.family, warnings),
    },
  }
}

// ─── Importar ────────────────────────────────────────────────────────────────
// Lê o texto do arquivo e devolve { ok, article, errors, warnings }.
// `errors` = não dá pra importar; `warnings` = importa, mas o admin precisa
// saber (limites aplicados, mídia detectada, categoria/universo desconhecidos).
//
// opts.categories / opts.universes: listas válidas da wiki ([{id,label}...]).
// Sem elas a checagem de categoria/universo é pulada (usado nos testes).

export function parseArticleFile(text, opts = {}) {
  const errors = []
  const warnings = []

  let raw
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, errors: ['O arquivo não é um JSON válido.'], warnings, article: null }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['O arquivo não contém um objeto de artigo.'], warnings, article: null }
  }

  if (raw.format !== ARTICLE_FILE_FORMAT) {
    errors.push(`Formato desconhecido: esperado "${ARTICLE_FILE_FORMAT}", veio "${str(raw.format) || '(ausente)'}".`)
  }
  const version = Number(raw.version)
  if (!Number.isFinite(version) || version < 1) {
    errors.push('Versão do arquivo ausente ou inválida.')
  } else if (version > ARTICLE_FILE_VERSION) {
    errors.push(`O arquivo usa a versão ${version}, mas este site entende até a ${ARTICLE_FILE_VERSION}. Atualize o site ou exporte de novo.`)
  }

  const a = raw.article
  if (!a || typeof a !== 'object' || Array.isArray(a)) {
    errors.push('O arquivo não tem o campo "article" com os dados do artigo.')
    return { ok: false, errors, warnings, article: null }
  }

  const title = str(a.title).trim()
  if (!title) errors.push('O artigo não tem título.')

  // Mídia tentando entrar no arquivo: avisa que ficou de fora.
  if (a.infoboxImages || a.infoboxAudio) {
    warnings.push('O arquivo continha imagens/áudio da infobox — ficaram de fora (mídia não viaja em arquivo).')
  }
  if (/<img\b/i.test(str(a.content)) || /<(?:audio|video)\b/i.test(str(a.content))) {
    warnings.push('O conteúdo continha imagens/áudio — removidos na importação.')
  }
  if (str(a.content).length > FILE_LIMITS.CONTENT_CHARS) {
    errors.push(`Conteúdo grande demais (${str(a.content).length} caracteres; máximo ${FILE_LIMITS.CONTENT_CHARS}).`)
  }

  if (errors.length) return { ok: false, errors, warnings, article: null }

  // Categoria e universo: precisam existir nesta wiki.
  let category = str(a.category)
  let universe = str(a.universe)
  const categories = Array.isArray(opts.categories) ? opts.categories : null
  const universes = Array.isArray(opts.universes) ? opts.universes : null
  if (categories && categories.length) {
    const valid = categories.some(c => (c && c.id) === category)
    if (!valid) {
      const fallback = categories[0]
      warnings.push(`A categoria "${category || '(vazia)'}" não existe nesta wiki — usada "${(fallback && fallback.label) || fallback.id}".`)
      category = fallback.id
    }
  }
  if (universes && universe && universes.length) {
    const valid = universes.some(u => (u && u.id) === universe)
    if (!valid) {
      warnings.push(`O universo "${universe}" não existe nesta wiki — escolha um universo antes de salvar.`)
      universe = ''
    }
  }

  // Código da menção: normaliza para slug e avisa se já pertence a outro
  // artigo (a trava definitiva de unicidade acontece ao salvar).
  let code = str(a.code).trim()
  if (code) {
    const normalized = slugifyCode(code)
    if (!normalized) {
      warnings.push(`O código "${code}" não tem caracteres válidos — ficará vazio e será gerado do título.`)
      code = ''
    } else if (normalized !== code) {
      warnings.push(`O código "${code}" foi normalizado para "${normalized}".`)
      code = normalized
    }
    const usedCodes = Array.isArray(opts.codes) ? opts.codes : null
    if (code && usedCodes && usedCodes.some(c => String(c ?? '').toLowerCase() === code)) {
      warnings.push(`O código "${code}" já é usado por outro artigo — troque antes de salvar.`)
    }
  }

  const article = {
    title,
    summary: str(a.summary).trim(),
    category,
    universe,
    code,
    tags: normTags(a.tags, warnings),
    content: sanitizeHtml(stripMedia(str(a.content))),
    infobox: normInfobox(a.infobox, warnings),
    richLists: normRichLists(a.richLists, warnings),
    status: a.status === 'draft' ? 'draft' : 'published',
    timeline: normTimeline(a.timeline, warnings),
    relations: normRelations(a.relations, warnings),
    family: normFamily(a.family, warnings),
  }

  return { ok: true, errors: [], warnings, article }
}
