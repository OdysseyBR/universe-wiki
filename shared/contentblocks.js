// ─── Conteúdo HTML da wiki → blocos nativos (módulo PURO) ────────────────────
// O editor salva o texto dos artigos em HTML (parágrafos, títulos, listas,
// citações, negrito, itálico, código, tabelas e as menções [[código]] já
// convertidas em <a href="/article/id">). O app nativo não tem DOM nem WebView:
// este módulo converte esse HTML (e o HTML gerado pelo assistente em
// shared/aimarkdown.js) em uma árvore simples de blocos e trechos que o React
// Native desenha com <Text>/<View>. Nada aqui executa HTML: tags desconhecidas
// viram texto, nunca código.
//
// Saída de parseContentHtml(html):
//   { blocks, toc }
//   blocks: [
//     { type: 'heading', level, id, inlines }
//     { type: 'paragraph', inlines }
//     { type: 'list', ordered, start?, items: [{ depth, inlines }] }
//     { type: 'quote', blocks }
//     { type: 'code', text }
//     { type: 'divider' }
//     { type: 'image', src, alt }
//     { type: 'table', rows: [{ header, cells: [inlines] }] }
//   ]
//   inlines: [
//     { type: 'text', text, bold?, italic?, strike?, underline?, code? }
//     { type: 'break' }
//     { type: 'wiki', id, inlines }          // link interno /article/{id}
//     { type: 'anchor', anchor, inlines }    // link #heading-...
//     { type: 'link', href, inlines }        // http(s):// ou mailto:
//     { type: 'path', path, inlines }        // caminho interno do site (/category/...)
//     { type: 'broken', inlines }            // menção quebrada (span.wiki-link-broken)
//   ]

const BLOCK_TAGS = new Set([
  'p', 'div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'figure', 'figcaption',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'hr',
  'table', 'img', 'center',
])

const VOID_TAGS = new Set([
  'br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'col', 'area', 'base', 'wbr',
])

const NAMED_ENTITIES = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  mdash: '—', ndash: '–', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•',
}

function safeCodePoint(n) {
  if (!Number.isFinite(n) || n <= 0 || n > 0x10ffff) return ''
  try { return String.fromCodePoint(n) } catch { return '' }
}

// Decodifica entidades HTML (&amp;, &#39;, &#x2014;...).
export function decodeEntities(value) {
  return String(value ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => {
      const key = name.toLowerCase()
      return key in NAMED_ENTITIES ? NAMED_ENTITIES[key] : match
    })
}

function parseAttrs(raw) {
  const attrs = {}
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let m
  while ((m = re.exec(String(raw || '')))) {
    const name = m[1].toLowerCase()
    if (name in attrs) continue
    attrs[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '')
  }
  return attrs
}

// Tags reconhecidas, texto e `<` solto (vira texto, nunca engole o caractere).
const TAG_RE = /<!--[\s\S]*?-->|<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>|<([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)|(<)/g

// Monta uma árvore leve de nós { tag, attrs, children } / { text }.
export function parseHtmlTree(html) {
  const root = { tag: '#root', attrs: {}, children: [] }
  const stack = [root]
  const re = new RegExp(TAG_RE.source, 'g')
  let m
  while ((m = re.exec(String(html ?? '')))) {
    const parent = stack[stack.length - 1]
    if (m[1]) {
      // tag de fechamento: procura o par mais próximo na pilha
      const tag = m[1].toLowerCase()
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) { stack.length = i; break }
      }
    } else if (m[2]) {
      const tag = m[2].toLowerCase()
      const rawAttrs = m[3] || ''
      const node = { tag, attrs: parseAttrs(rawAttrs), children: [] }
      parent.children.push(node)
      const selfClosing = VOID_TAGS.has(tag) || /\/\s*$/.test(rawAttrs)
      if (!selfClosing) stack.push(node)
    } else if (m[4]) {
      parent.children.push({ text: decodeEntities(m[4]) })
    } else if (m[5]) {
      parent.children.push({ text: '<' })
    }
  }
  return root
}

// ─── Inlines ─────────────────────────────────────────────────────────────────

function collapseWs(text) {
  return String(text ?? '').replace(/[\t\r\n\f ]+/g, ' ')
}

function textNode(text, style) {
  const node = { type: 'text', text }
  if (style.bold) node.bold = true
  if (style.italic) node.italic = true
  if (style.strike) node.strike = true
  if (style.underline) node.underline = true
  if (style.code) node.code = true
  return node
}

function sameTextStyle(a, b) {
  return !!a.bold === !!b.bold &&
    !!a.italic === !!b.italic &&
    !!a.strike === !!b.strike &&
    !!a.underline === !!b.underline &&
    !!a.code === !!b.code
}

function pushText(out, text, style) {
  if (!text) return
  const prev = out[out.length - 1]
  if (prev && prev.type === 'text' && sameTextStyle(prev, style)) {
    prev.text += text
    return
  }
  out.push(textNode(text, style))
}

function withFlag(style, flag) {
  return { ...style, [flag]: true }
}

function rawText(node) {
  if (!node) return ''
  if (node.text != null) return node.text
  if (node.tag === 'br') return '\n'
  return (node.children || []).map(rawText).join('')
}

// Limpa sobras: quebras nas pontas, quebras consecutivas e espaços extras.
function cleanInlines(list) {
  const out = []
  for (const item of list || []) {
    if (!item) continue
    if (item.type === 'text') {
      if (!item.text) continue
      const prev = out[out.length - 1]
      if (prev && prev.type === 'text' && sameTextStyle(prev, item)) {
        prev.text += item.text
        continue
      }
      out.push({ ...item })
      continue
    }
    if (item.type === 'break') {
      if (!out.length) continue
      if (out[out.length - 1].type === 'break') continue
      out.push(item)
      continue
    }
    out.push(item)
  }

  for (;;) {
    const first = out[0]
    if (!first) break
    if (first.type === 'break') { out.shift(); continue }
    if (first.type === 'text') {
      first.text = first.text.replace(/^\s+/, '')
      if (!first.text) { out.shift(); continue }
    }
    break
  }
  for (;;) {
    const last = out[out.length - 1]
    if (!last) break
    if (last.type === 'break') { out.pop(); continue }
    if (last.type === 'text') {
      last.text = last.text.replace(/\s+$/, '')
      if (!last.text) { out.pop(); continue }
    }
    break
  }
  return out
}

function makeLink(href, inlines) {
  const h = String(href || '').trim()
  if (!h) return inlines
  if (h.startsWith('/article/')) {
    const rawId = h.slice('/article/'.length).split(/[?#]/)[0]
    let id = ''
    try { id = decodeURIComponent(rawId) } catch { id = rawId }
    if (id) return { type: 'wiki', id, inlines }
    return inlines
  }
  if (h.startsWith('#')) return { type: 'anchor', anchor: h.slice(1), inlines }
  if (/^https?:\/\//i.test(h) || /^mailto:/i.test(h)) return { type: 'link', href: h, inlines }
  if (h.startsWith('/') && !h.startsWith('//')) return { type: 'path', path: h, inlines }
  // esquemas perigosos (javascript:, data:...) ou desconhecidos → só o texto
  return inlines
}

function inlinesFrom(nodes, style, out) {
  for (const node of nodes || []) {
    if (!node) continue
    if (node.text != null) {
      pushText(out, collapseWs(node.text), style)
      continue
    }
    const tag = node.tag
    if (tag === 'script' || tag === 'style') continue
    if (tag === 'br') { out.push({ type: 'break' }); continue }
    if (tag === 'strong' || tag === 'b') { inlinesFrom(node.children, withFlag(style, 'bold'), out); continue }
    if (tag === 'em' || tag === 'i' || tag === 'cite') { inlinesFrom(node.children, withFlag(style, 'italic'), out); continue }
    if (tag === 's' || tag === 'del' || tag === 'strike') { inlinesFrom(node.children, withFlag(style, 'strike'), out); continue }
    if (tag === 'u' || tag === 'ins') { inlinesFrom(node.children, withFlag(style, 'underline'), out); continue }
    if (tag === 'code' && !style.code) {
      pushText(out, collapseWs(rawText(node)), { ...style, code: true })
      continue
    }
    if (tag === 'a') {
      const children = cleanInlines(collectInlines(node.children, style))
      if (!children.length) continue
      const link = makeLink(node.attrs?.href, children)
      if (Array.isArray(link)) out.push(...link)
      else out.push(link)
      continue
    }
    if (tag === 'span' && /\bwiki-link-broken\b/.test(String(node.attrs?.class || ''))) {
      const children = cleanInlines(collectInlines(node.children, style))
      if (children.length) out.push({ type: 'broken', inlines: children })
      continue
    }
    if (tag === 'img') {
      const alt = String(node.attrs?.alt || '').trim()
      if (alt) pushText(out, alt, style)
      continue
    }
    if (BLOCK_TAGS.has(tag)) {
      // bloco dentro de contexto inline (ex.: <li><p>…</p></li>) → quebra de linha
      if (tag === 'p' || tag === 'div' || tag === 'section' || tag === 'li' || tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
        inlinesFrom(node.children, style, out)
        out.push({ type: 'break' })
      } else {
        inlinesFrom(node.children, style, out)
      }
      continue
    }
    // span, small, sup, sub, mark, label…: mantém o estilo e segue
    inlinesFrom(node.children, style, out)
  }
}

function collectInlines(nodes, style = {}) {
  const out = []
  inlinesFrom(nodes, style, out)
  return cleanInlines(out)
}

// ─── Blocos ──────────────────────────────────────────────────────────────────

function hasBlockChild(node) {
  for (const child of node.children || []) {
    if (child.text != null) continue
    if (BLOCK_TAGS.has(child.tag)) return true
    if (hasBlockChild(child)) return true
  }
  return false
}

function listToBlock(listNode, ordered, depth) {
  const items = []
  for (const child of listNode.children || []) {
    if (child.text != null) {
      const text = cleanInlines(collectInlines([child]))
      if (text.length) items.push({ depth, inlines: text })
      continue
    }
    if (child.tag !== 'li') continue
    const inlineNodes = []
    const nested = []
    for (const gc of child.children || []) {
      if (gc.text == null && (gc.tag === 'ul' || gc.tag === 'ol')) nested.push(gc)
      else inlineNodes.push(gc)
    }
    const inlines = cleanInlines(collectInlines(inlineNodes))
    if (inlines.length) items.push({ depth, inlines })
    for (const sub of nested) {
      for (const subBlock of listToBlock(sub, sub.tag === 'ol', depth + 1)) items.push(...subBlock.items)
    }
  }
  if (!items.length) return []
  const block = { type: 'list', ordered: !!ordered, items }
  const start = Number(listNode.attrs?.start)
  if (ordered && Number.isFinite(start) && start > 0 && start !== 1) block.start = start
  return [block]
}

function collectRows(node, rows = []) {
  for (const child of node.children || []) {
    if (child.text != null) continue
    if (child.tag === 'tr') rows.push(child)
    else if (child.tag === 'thead' || child.tag === 'tbody' || child.tag === 'tfoot') collectRows(child, rows)
  }
  return rows
}

function tableToBlock(node) {
  const rows = []
  for (const tr of collectRows(node)) {
    const cells = (tr.children || []).filter(c => c.text == null && (c.tag === 'th' || c.tag === 'td'))
    if (!cells.length) continue
    rows.push({
      header: cells.every(c => c.tag === 'th'),
      cells: cells.map(c => cleanInlines(collectInlines(c.children))),
    })
  }
  if (!rows.length) return null
  return { type: 'table', rows }
}

function treeToBlocks(container) {
  const out = []
  let inlineBuf = []

  function flush() {
    if (!inlineBuf.length) return
    const inlines = cleanInlines(collectInlines(inlineBuf))
    inlineBuf = []
    if (inlines.length) out.push({ type: 'paragraph', inlines })
  }

  for (const node of container.children || []) {
    if (!node) continue
    if (node.text != null) { inlineBuf.push(node); continue }
    const tag = node.tag
    // script/style nunca são conteúdo visível (e nada aqui executa código).
    if (tag === 'script' || tag === 'style') continue
    if (!BLOCK_TAGS.has(tag)) { inlineBuf.push(node); continue }

    if (tag === 'p') {
      flush()
      const inlines = cleanInlines(collectInlines(node.children))
      if (inlines.length) out.push({ type: 'paragraph', inlines })
      continue
    }
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      flush()
      const inlines = cleanInlines(collectInlines(node.children))
      if (inlines.length) {
        out.push({
          type: 'heading',
          level: Number(tag.slice(1)),
          id: node.attrs?.id || null,
          inlines,
        })
      }
      continue
    }
    if (tag === 'ul' || tag === 'ol') {
      flush()
      out.push(...listToBlock(node, tag === 'ol', 0))
      continue
    }
    if (tag === 'blockquote') {
      flush()
      const blocks = treeToBlocks(node)
      if (blocks.length) out.push({ type: 'quote', blocks })
      continue
    }
    if (tag === 'pre') {
      flush()
      out.push({ type: 'code', text: rawText(node).replace(/^\n+|\n+$/g, '') })
      continue
    }
    if (tag === 'hr') {
      flush()
      out.push({ type: 'divider' })
      continue
    }
    if (tag === 'img') {
      flush()
      const src = String(node.attrs?.src || '').trim()
      if (/^(https?:)?\/\//i.test(src) || src.startsWith('/')) {
        out.push({ type: 'image', src, alt: node.attrs?.alt || '' })
      }
      continue
    }
    if (tag === 'table') {
      flush()
      const table = tableToBlock(node)
      if (table) out.push(table)
      continue
    }
    if (tag === 'li') {
      flush()
      const inlines = cleanInlines(collectInlines(node.children))
      if (inlines.length) out.push({ type: 'paragraph', inlines })
      continue
    }
    // div, section, article, figure, center…: contêiner
    if (hasBlockChild(node)) {
      flush()
      out.push(...treeToBlocks(node))
    } else {
      inlineBuf.push(node)
    }
  }
  flush()
  return out
}

// ─── API pública ─────────────────────────────────────────────────────────────

// Texto puro de uma lista de inlines (para índice, testes e buscas).
export function inlinesToText(inlines = []) {
  return (inlines || []).map(item => {
    if (!item) return ''
    if (item.type === 'text') return item.text || ''
    if (item.type === 'break') return '\n'
    if (Array.isArray(item.inlines)) return inlinesToText(item.inlines)
    return ''
  }).join('')
}

// Texto puro de uma lista de blocos.
export function blocksToText(blocks = []) {
  return (blocks || []).map(b => {
    if (!b) return ''
    if (b.type === 'heading' || b.type === 'paragraph') return inlinesToText(b.inlines)
    if (b.type === 'list') return (b.items || []).map(it => inlinesToText(it.inlines)).join('\n')
    if (b.type === 'quote') return blocksToText(b.blocks)
    if (b.type === 'code') return b.text || ''
    if (b.type === 'table') return (b.rows || []).map(r => (r.cells || []).map(inlinesToText).join(' | ')).join('\n')
    return ''
  }).filter(Boolean).join('\n\n')
}

// HTML (da wiki ou do assistente) → { blocks, toc }.
// Títulos recebem id "heading-N" quando não têm; o índice (toc) só aparece
// com 2 ou mais títulos de nível 2/3, igual ao site.
export function parseContentHtml(html) {
  const tree = parseHtmlTree(String(html ?? ''))
  const blocks = treeToBlocks(tree)
  let index = 0
  const usedIds = new Set()
  const toc = []
  for (const block of blocks) {
    if (!block || block.type !== 'heading') continue
    let id = block.id
    if (!id || usedIds.has(id)) {
      do { id = `heading-${index}`; index += 1 } while (usedIds.has(id))
    }
    usedIds.add(id)
    block.id = id
    if (block.level === 2 || block.level === 3) {
      toc.push({ id, level: block.level, text: inlinesToText(block.inlines) })
    }
  }
  return { blocks, toc: toc.length >= 2 ? toc : [] }
}
