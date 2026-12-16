// ─── Testes do app mobile (Expo / React Native) ──────────────────────────────
// Uso:  node scripts/test-mobile.mjs
//
// O app não pode ser executado aqui (precisa de Expo/Android/iOS), então este
// teste cobre duas frentes:
//   1. Módulos PUROS usados pelo app (shared/contentblocks.js, time.js,
//      glossary.js, reports.js, articleutils.js, aimarkdown.js, search.js…).
//   2. Integridade estática do projeto em mobile/: rotas e telas presentes,
//      imports relativos resolvendo para arquivos existentes, nenhum import do
//      site/src ou do SDK firebase, nenhum WebView/dangerouslySetInnerHTML,
//      dependências declaradas, variáveis públicas permitidas, app.json/eas.json
//      válidos, ícones PNG 1024×1024 e regras de segurança do relato (REST).

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  decodeEntities, parseHtmlTree, parseContentHtml, blocksToText, inlinesToText,
} from '../shared/contentblocks.js'
import {
  toDate, formatRelativeTime, formatDate, formatDateTime,
} from '../shared/time.js'
import {
  WIKI_TERMS, glossaryLetter, groupGlossaryEntries, filterWikiTerms,
} from '../shared/glossary.js'
import {
  REPORT_COOLDOWN_MS, reportCooldownRemaining, validateReportInput, REPORT_LIMITS,
} from '../shared/reports.js'
import {
  stripHtml, sortByTitle, getBacklinks, getRelatedArticles, computeOrphans, RELATION_TYPES,
} from '../shared/articleutils.js'
import { renderAssistantMarkdown } from '../shared/aimarkdown.js'
import { normalizeText } from '../shared/search.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MOBILE = path.join(ROOT, 'mobile')

let failures = 0
let passes = 0
function check(name, cond, extra = '') {
  if (cond) { passes += 1; console.log(`  ok   ${name}`) }
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}
function section(title) {
  console.log(`\n── ${title} ${'─'.repeat(Math.max(2, 62 - title.length))}`)
}
function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8')
}
function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel))
}

// ═════════════════════════════════════════════════════════════════════════════
section('contentblocks: entidades e árvore HTML')
// ═════════════════════════════════════════════════════════════════════════════

check('decodeEntities decodifica nomeadas, decimais e hexadecimais',
  decodeEntities('&amp; &#39; &#x2014; &mdash; &nbsp; &lt; &gt; &quot; &apos;') === `& ' — —   < > " '`)
check('decodeEntities preserva entidades desconhecidas e não quebra código inválido',
  decodeEntities('&desconhecida; &#xZZ; &#999999999;') === '&desconhecida; &#xZZ; ')
check('decodeEntities remove code points inválidos sem lançar erro',
  decodeEntities('&#0; &#x110000; ok') === '  ok')

{
  const tree = parseHtmlTree('<div class="a"><p id="x">Oi <b>tudo</b> &amp; bem</p><br><img src="a.png"></div>')
  check('parseHtmlTree cria a raiz e os filhos', tree.tag === '#root' && tree.children.length === 1)
  const div = tree.children[0]
  check('parseHtmlTree decodifica atributos', div.attrs.class === 'a')
  check('parseHtmlTree reconhece tags aninhadas', div.children[0].tag === 'p' && div.children[0].attrs.id === 'x')
  check('parseHtmlTree trata <br> e <img> como void (não empilham)', div.children.length === 3 && div.children[1].tag === 'br' && div.children[2].tag === 'img')
  check('parseHtmlTree preserva texto com entidades', div.children[0].children.some(c => c.text === ' & bem'))
}
{
  const tree = parseHtmlTree('<p>a < b e c <3</p><p>fim</p>')
  const p = tree.children[0]
  check('parseHtmlTree trata "<" solto como texto', p.children.map(c => c.text).join('') === 'a < b e c <3')
  check('parseHtmlTree não engole a tag seguinte após "<" solto', tree.children.length === 2 && tree.children[1].tag === 'p')
}
{
  const tree = parseHtmlTree('<p>antes<!-- comentário -->depois</p>')
  check('parseHtmlTree ignora comentários HTML', tree.children[0].children.map(c => c.text).join('') === 'antesdepois')
}

// ═════════════════════════════════════════════════════════════════════════════
section('contentblocks: blocos, inlines e índice (toc)')
// ═════════════════════════════════════════════════════════════════════════════

{
  const html = [
    '<h2>História</h2>',
    '<p>O <strong>Reino</strong> &amp; a <em>fronteira</em>.</p>',
    '<h3>Detalhes</h3>',
    '<ul><li>Um</li><li>Dois<ul><li>Dois A</li></ul></li></ul>',
    '<h4>Nível 4</h4>',
  ].join('')
  const { blocks, toc } = parseContentHtml(html)
  check('títulos viram blocos heading com nível', blocks[0].type === 'heading' && blocks[0].level === 2 && blocks[2].level === 3)
  check('títulos recebem ids sequenciais heading-N', blocks[0].id === 'heading-0' && blocks[2].id === 'heading-1' && blocks[4].id === 'heading-2')
  check('toc inclui h2 e h3, mas não h4', toc.length === 2 && toc[0].text === 'História' && toc[0].level === 2 && toc[1].text === 'Detalhes' && toc[1].level === 3)
  check('toc usa os mesmos ids dos blocos', toc[0].id === blocks[0].id && toc[1].id === blocks[2].id)

  const para = blocks[1]
  check('parágrafo mantém negrito, itálico e entidades',
    para.type === 'paragraph' &&
    para.inlines[0].text === 'O ' &&
    para.inlines[1].bold === true && para.inlines[1].text === 'Reino' &&
    para.inlines[2].text === ' & a ' &&
    para.inlines[3].italic === true && para.inlines[3].text === 'fronteira' &&
    para.inlines[4].text === '.')
  check('inlinesToText reconstrói o texto do parágrafo', inlinesToText(para.inlines) === 'O Reino & a fronteira.')

  const list = blocks[3]
  check('lista não ordenada mantém itens e profundidade',
    list.type === 'list' && list.ordered === false &&
    list.items.length === 3 &&
    list.items[0].depth === 0 && inlinesToText(list.items[0].inlines) === 'Um' &&
    list.items[1].depth === 0 && inlinesToText(list.items[1].inlines) === 'Dois' &&
    list.items[2].depth === 1 && inlinesToText(list.items[2].inlines) === 'Dois A')
}
{
  const { blocks } = parseContentHtml('<ol start="3"><li>Três</li><li>Quatro</li></ol>')
  check('lista ordenada guarda start', blocks[0].type === 'list' && blocks[0].ordered === true && blocks[0].start === 3 && blocks[0].items.length === 2)
  const normal = parseContentHtml('<ol><li>Um</li></ol>').blocks[0]
  check('lista ordenada sem start não polui o bloco', normal.ordered === true && !('start' in normal))
}
{
  const oneHeading = parseContentHtml('<h2>Só um</h2><p>texto</p>')
  check('um único título não gera índice (regra do site: >= 2)', oneHeading.toc.length === 0)
  const withId = parseContentHtml('<h2 id="custom">A</h2><h2 id="custom">B</h2>')
  check('ids repetidos/fora do padrão são renomeados para heading-N',
    withId.blocks[0].id === 'custom' && withId.blocks[1].id !== 'custom' && withId.blocks[1].id.startsWith('heading-'))
  check('heading ids antigos (heading-0) não colidem ao gerar novos',
    withId.toc[0].id === 'custom' && withId.toc[1].id === 'heading-0')
}

// Estilos inline e quebras de linha
{
  const { blocks } = parseContentHtml('<p><s>riscado</s> <u>sublinhado</u> <code>x = 1</code><br>linha 2</p>')
  const inl = blocks[0].inlines
  check('strike, underline e code viram flags inline',
    inl.some(i => i.type === 'text' && i.strike && i.text === 'riscado') &&
    inl.some(i => i.type === 'text' && i.underline && i.text === 'sublinhado') &&
    inl.some(i => i.type === 'text' && i.code && i.text === 'x = 1'))
  check('<br> vira inline break', inl.some(i => i.type === 'break'))
  check('inlinesToText traduz break como quebra de linha', inlinesToText(inl) === 'riscado sublinhado x = 1\nlinha 2')
}
{
  const { blocks } = parseContentHtml('<p><strong><em>negrito e itálico</em></strong></p>')
  check('estilos aninhados combinam na mesma inline', blocks[0].inlines[0].bold === true && blocks[0].inlines[0].italic === true)
}

// Links e menções
{
  const html = '<p>' +
    '<a href="/article/reino-x">Reino X</a> ' +
    '<a href="#secao">secao</a> ' +
    '<a href="https://example.com/a?b=1">fora</a> ' +
    '<a href="mailto:alguem@example.com">email</a> ' +
    '<a href="/category/geografia">cat</a> ' +
    '<a href="javascript:alert(1)">mau</a> ' +
    '<a href="data:text/html,oi">dado</a> ' +
    '<span class="wiki-link-broken" title="x">Falta</span>' +
    '</p>'
  const { blocks } = parseContentHtml(html)
  const inl = blocks[0].inlines
  const wiki = inl.find(i => i.type === 'wiki')
  const anchor = inl.find(i => i.type === 'anchor')
  const links = inl.filter(i => i.type === 'link')
  const pathLink = inl.find(i => i.type === 'path')
  const broken = inl.find(i => i.type === 'broken')
  check('link /article/{id} vira inline wiki com id decodificado', wiki && wiki.id === 'reino-x' && inlinesToText(wiki.inlines) === 'Reino X')
  check('link #ancora vira inline anchor', anchor && anchor.anchor === 'secao' && inlinesToText(anchor.inlines) === 'secao')
  check('links http(s) e mailto viram inline link', links.length === 2 && links[0].href === 'https://example.com/a?b=1' && links[1].href === 'mailto:alguem@example.com')
  check('caminho interno /category/... vira inline path', pathLink && pathLink.path === '/category/geografia')
  check('javascript: e data: NÃO viram link (só texto)', !inl.some(i => i.type === 'link' && /javascript:|data:/i.test(i.href || '')))
  check('texto de links perigosos não é perdido', blocksToText(blocks).includes('mau') && blocksToText(blocks).includes('dado'))
  check('span.wiki-link-broken vira inline broken', broken && inlinesToText(broken.inlines) === 'Falta')
  check('id com URL encoding é decodificado', parseContentHtml('<p><a href="/article/reino%20x">R</a></p>').blocks[0].inlines[0].id === 'reino x')
}

// Blocos variados
{
  const html = [
    '<blockquote><p>Citação <strong>forte</strong></p></blockquote>',
    '<pre><code>const a = 1;\nif (a &lt; 2) {}</code></pre>',
    '<hr>',
    '<p>Antes</p><img src="https://img.example/a.png" alt="Foto"><img src="data:image/png;base64,AAA"><img src="x" onerror="alert(1)">',
  ].join('')
  const { blocks } = parseContentHtml(html)
  const quote = blocks.find(b => b.type === 'quote')
  const code = blocks.find(b => b.type === 'code')
  const divider = blocks.find(b => b.type === 'divider')
  const images = blocks.filter(b => b.type === 'image')
  check('blockquote vira bloco quote com blocos internos', quote && quote.blocks[0].type === 'paragraph' && quote.blocks[0].inlines.some(i => i.bold && i.text === 'forte'))
  check('pre/code preserva texto e quebras, sem HTML', code && code.text === 'const a = 1;\nif (a < 2) {}')
  check('hr vira divider', !!divider)
  check('img http(s) vira bloco image', images.length === 1 && images[0].src === 'https://img.example/a.png' && images[0].alt === 'Foto')
  check('img data: e src inválido são descartados (sem bloco image)', !images.some(i => /^data:/.test(i.src) || i.src === 'x'))
}
{
  const { blocks } = parseContentHtml('<p>Olá <img src="https://x/y.png" alt="Foto"> fim</p>')
  check('img dentro de parágrafo usa o alt como texto', blocksToText(blocks) === 'Olá Foto fim')
}
{
  const html = '<table><thead><tr><th>Nome</th><th>Valor</th></tr></thead><tbody><tr><td>Um</td><td><strong>Dois</strong></td></tr></tbody></table>'
  const { blocks } = parseContentHtml(html)
  const table = blocks[0]
  check('tabela vira bloco table com linhas', table.type === 'table' && table.rows.length === 2)
  check('linha de cabeçalho (th) marcada como header', table.rows[0].header === true && inlinesToText(table.rows[0].cells[0]) === 'Nome')
  check('células de dados preservam inlines', table.rows[1].header === false && table.rows[1].cells[1][0].bold === true && table.rows[1].cells[1][0].text === 'Dois')
  check('blocksToText serializa tabela', blocksToText(blocks) === 'Nome | Valor\nUm | Dois')
}
{
  const { blocks } = parseContentHtml('<p>a &lt; b</p><script>alert(1)</script><style>p{color:red}</style><p>fim</p>')
  check('script e style são ignorados (conteúdo não vaza como texto)', blocksToText(blocks) === 'a < b\n\nfim')
  const noText = parseContentHtml('<div><p>Um</p>texto solto <strong>forte</strong></div>')
  check('div contêiner desce para os filhos e preserva texto solto',
    noText.blocks.some(b => b.type === 'paragraph' && inlinesToText(b.inlines) === 'Um') &&
    noText.blocks.some(b => b.type === 'paragraph' && inlinesToText(b.inlines) === 'texto solto forte'))
  const textOnly = parseContentHtml('<p>Um</p>fora do parágrafo')
  check('texto solto na raiz vira parágrafo', textOnly.blocks.length === 2 && textOnly.blocks[1].type === 'paragraph' && inlinesToText(textOnly.blocks[1].inlines) === 'fora do parágrafo')
}
{
  const empty = parseContentHtml('')
  check('HTML vazio devolve blocks/toc vazios', Array.isArray(empty.blocks) && empty.blocks.length === 0 && empty.toc.length === 0)
  const ws = parseContentHtml('<p>   </p><p>&nbsp;</p>')
  check('parágrafos só com espaços não viram blocos', ws.blocks.length === 0)
  const liBlocks = parseContentHtml('<li><p>Item com parágrafo</p></li>')
  check('li com <p> interno não duplica quebras', blocksToText(liBlocks.blocks) === 'Item com parágrafo')
}

// ═════════════════════════════════════════════════════════════════════════════
section('contentblocks + aimarkdown: resposta do assistente vira blocos nativos')
// ═════════════════════════════════════════════════════════════════════════════

{
  const articles = [
    { id: 'reino-de-alfa', title: 'Reino de Alfa', code: 'reino-de-alfa', status: 'published', content: '<p>Fundado em 514.</p>' },
    { id: 'rei-alfa', title: 'Rei Alfa', code: 'rei-alfa', status: 'published', content: '<p>Fundador.</p>' },
  ]
  const md = [
    '## Resposta direta',
    'O [[reino-de-alfa]] foi fundado em **514** por [[Rei Alfa|o rei]].',
    '',
    '## Contexto',
    '- Primeiro item',
    '- Segundo item com `código`',
    '',
    '> Observação importante',
    '',
    '### Informações relacionadas',
    'Veja [[codigo-inexistente]] e [[rei-alfa]].',
  ].join('\n')
  const html = renderAssistantMarkdown(md, articles)
  const { blocks, toc } = parseContentHtml(html)
  const types = blocks.map(b => b.type)
  const wikis = blocks.flatMap(b => (b.type === 'paragraph' ? b.inlines : [])).filter(i => i.type === 'wiki')
  const broken = blocks.flatMap(b => (b.type === 'paragraph' ? b.inlines : [])).filter(i => i.type === 'broken')
  check('markdown do assistente gera títulos, parágrafos, lista e citação',
    types.includes('heading') && types.includes('paragraph') && types.includes('list') && types.includes('quote'))
  check('menções [[codigo]] resolvidas viram inline wiki com id do artigo',
    wikis.length === 3 && wikis[0].id === 'reino-de-alfa' && wikis[1].id === 'rei-alfa' && wikis[2].id === 'rei-alfa')
  check('menção com texto customizado ([[codigo|texto]]) mantém o texto',
    inlinesToText(wikis[1].inlines) === 'o rei' && inlinesToText(wikis[2].inlines) === 'Rei Alfa' && inlinesToText(wikis[0].inlines) === 'Reino de Alfa')
  check('menção inexistente vira inline broken', broken.length === 1 && inlinesToText(broken[0].inlines) === 'codigo-inexistente')
  check('negrito do markdown vira inline bold', blocks.some(b => b.type === 'paragraph' && (b.inlines || []).some(i => i.bold && i.text === '514')))
  check('código inline do markdown vira inline code', blocks.some(b => b.type === 'list' && b.items.some(it => it.inlines.some(i => i.code && i.text === 'código'))))
  check('toc da resposta tem os títulos do assistente', toc.length >= 2 && toc[0].text === 'Resposta direta')
  check('texto do assistente não contém HTML cru executável', !blocksToText(blocks).includes('<'))
}

// ═════════════════════════════════════════════════════════════════════════════
section('time: datas em pt-BR')
// ═════════════════════════════════════════════════════════════════════════════

{
  const d = new Date('2026-12-15T12:00:00Z')
  check('toDate aceita Date', toDate(d)?.getTime() === d.getTime())
  check('toDate aceita Timestamp com toDate()', toDate({ toDate: () => new Date(5000) })?.getTime() === 5000)
  check('toDate aceita Timestamp com toMillis()', toDate({ toMillis: () => 7000 })?.getTime() === 7000)
  check('toDate aceita { seconds, nanoseconds }', toDate({ seconds: 3, nanoseconds: 500_000_000 })?.getTime() === 3500)
  check('toDate aceita número (ms)', toDate(1500)?.getTime() === 1500)
  check('toDate aceita string ISO', toDate('2026-01-02T03:04:05.000Z')?.toISOString() === '2026-01-02T03:04:05.000Z')
  check('toDate rejeita nulos, vazios e inválidos', toDate(null) === null && toDate(undefined) === null && toDate('') === null && toDate('não é data') === null && toDate(NaN) === null && toDate({}) === null && toDate(new Date('x')) === null)
  check('toDate ignora Timestamp quebrado', toDate({ toDate: () => { throw new Error('x') } }) === null && toDate({ toMillis: () => NaN }) === null)
}

{
  const now = Date.UTC(2026, 11, 15, 12, 0, 0)
  const ago = (ms) => new Date(now - ms)
  check('formatRelativeTime: segundos → "agora mesmo"', formatRelativeTime(ago(30_000), now) === 'agora mesmo')
  check('formatRelativeTime: 1 minuto', formatRelativeTime(ago(60_000), now) === 'há 1 minuto')
  check('formatRelativeTime: 5 minutos', formatRelativeTime(ago(5 * 60_000), now) === 'há 5 minutos')
  check('formatRelativeTime: 3 horas', formatRelativeTime(ago(3 * 3_600_000), now) === 'há 3 horas')
  check('formatRelativeTime: 2 dias', formatRelativeTime(ago(2 * 86_400_000), now) === 'há 2 dias')
  check('formatRelativeTime: 2 meses', formatRelativeTime(ago(65 * 86_400_000), now) === 'há 2 meses')
  check('formatRelativeTime: 1 ano', formatRelativeTime(ago(400 * 86_400_000), now) === 'há 1 ano')
  check('formatRelativeTime: futuro → "em ..."', formatRelativeTime(new Date(now + 2 * 3_600_000), now) === 'em 2 horas')
  check('formatRelativeTime: aceita Date como now', formatRelativeTime(ago(60_000), new Date(now)) === 'há 1 minuto')
  check('formatRelativeTime: valor inválido → string vazia', formatRelativeTime(null, now) === '' && formatRelativeTime('xxx', now) === '')
}

{
  const local = new Date(2026, 0, 2, 3, 4, 5)
  check('formatDate: dd/mm/aaaa', formatDate(local) === '02/01/2026')
  check('formatDateTime: dd/mm/aaaa às HH:mm', formatDateTime(local) === '02/01/2026 às 03:04')
  check('formatDate/formatDateTime: inválido → vazio', formatDate(null) === '' && formatDateTime('x') === '')
}

// ═════════════════════════════════════════════════════════════════════════════
section('glossário')
// ═════════════════════════════════════════════════════════════════════════════

check('WIKI_TERMS tem os termos da wiki', Array.isArray(WIKI_TERMS) && WIKI_TERMS.length === 9 && WIKI_TERMS.every(t => t.term && t.def))
check('glossaryLetter tira acento e usa maiúscula', glossaryLetter('Ávila') === 'A' && glossaryLetter('éolo') === 'E' && glossaryLetter('  zeta') === 'Z')
check('glossaryLetter usa # para não-letras', glossaryLetter('3M') === '#' && glossaryLetter('') === '#' && glossaryLetter(null) === '#')
{
  const groups = groupGlossaryEntries([
    { title: 'Zeta', id: 1 }, { title: 'Ávila', id: 2 }, { title: '123', id: 3 }, { title: 'Belo', id: 4 }, { title: 'Aurora', id: 5 },
  ])
  check('groupGlossaryEntries ordena A–Z com # no fim', groups.map(g => g[0]).join(',') === 'A,B,Z,#')
  check('groupGlossaryEntries preserva a ordem dentro da letra', groups[0][1].map(x => x.title).join(',') === 'Ávila,Aurora')
  check('groupGlossaryEntries lida com lista vazia', groupGlossaryEntries([]).length === 0)
}
check('filterWikiTerms busca por termo e definição', filterWikiTerms('mapa').some(t => t.term === 'Mapa') && filterWikiTerms('rascunho').some(t => t.term === 'Rascunho'))
check('filterWikiTerms vazio devolve todos; inexistente devolve nada', filterWikiTerms('').length === WIKI_TERMS.length && filterWikiTerms('zzzzzz').length === 0)

// ═════════════════════════════════════════════════════════════════════════════
section('relatos: cooldown e validação compartilhados com o app')
// ═════════════════════════════════════════════════════════════════════════════

check('REPORT_COOLDOWN_MS = 60s', REPORT_COOLDOWN_MS === 60_000)
check('reportCooldownRemaining: recém-enviado → 60s restantes', reportCooldownRemaining(1_000_000, 1_000_000) === 60_000)
check('reportCooldownRemaining: 30s depois → 30s restantes', reportCooldownRemaining(1_000_000, 1_030_000) === 30_000)
check('reportCooldownRemaining: 60s depois → liberado', reportCooldownRemaining(1_000_000, 1_060_000) === 0)
check('reportCooldownRemaining: 90s depois → liberado', reportCooldownRemaining(1_000_000, 1_090_000) === 0)
check('reportCooldownRemaining: sem registro → liberado', reportCooldownRemaining('', 1_000_000) === 0 && reportCooldownRemaining(null, 1_000_000) === 0 && reportCooldownRemaining(0, 1_000_000) === 0)
check('reportCooldownRemaining: relógio no passado → liberado (não trava)', reportCooldownRemaining(2_000_000, 1_000_000) === 0)
check('reportCooldownRemaining: aceita string (AsyncStorage)', reportCooldownRemaining('1000000', 1_020_000) === 40_000)

{
  const ok = validateReportInput({
    articleId: 'reino-de-alfa', articleTitle: 'Reino de Alfa', articleCode: 'reino-de-alfa',
    type: 'factual', message: 'A data de fundação está errada, o correto é 515.', suggestion: 'Trocar 514 por 515.', contact: '',
  })
  check('validateReportInput aceita relato válido', ok.ok === true && Object.keys(ok.errors).length === 0)
  check('campos do relato são exatamente os esperados (sem status/createdAt)',
    Object.keys(ok.value).sort().join(',') === 'articleCode,articleId,articleTitle,contact,message,suggestion,type')
  const bad = validateReportInput({ articleId: 'x', type: 'hack', message: 'curta' })
  check('validateReportInput rejeita tipo inválido e mensagem curta', bad.ok === false && !!bad.errors.type && !!bad.errors.message)
  const tooLong = validateReportInput({ articleId: 'x', type: 'other', message: 'a'.repeat(REPORT_LIMITS.messageMax + 1) })
  check('validateReportInput rejeita mensagem acima do limite', tooLong.ok === false && !!tooLong.errors.message)
}

// ═════════════════════════════════════════════════════════════════════════════
section('articleutils e search (reexportados do site, usados no app)')
// ═════════════════════════════════════════════════════════════════════════════

{
  const a = { id: 'a', title: 'Alfa', code: 'a', status: 'published', category: 'c', tags: ['t'], content: '<p>Veja [[b]] e [[nao-existe]].</p>' }
  const b = { id: 'b', title: 'Beta', code: 'b', status: 'published', category: 'c', tags: ['t'], content: '<p>Nada.</p>' }
  const draft = { id: 'd', title: 'Rascunho', code: 'd', status: 'draft', category: 'c', tags: [], content: '<p>[[b]]</p>' }
  const all = [a, b, draft]
  check('stripHtml limpa tags e espaços', stripHtml('<p>Olá <strong>mundo</strong> &amp; cia</p>') === 'Olá mundo & cia')
  check('sortByTitle ordena em pt-BR', ['Zeta', 'Ávila', 'Belo'].map(t => ({ title: t })).sort(sortByTitle).map(x => x.title).join(',') === 'Ávila,Belo,Zeta')
  const back = getBacklinks(b, all)
  check('getBacklinks ignora rascunhos', back.length === 1 && back[0].id === 'a')
  const related = getRelatedArticles(a, all, 6)
  check('getRelatedArticles ignora rascunhos e mantém afinidade', related.length === 1 && related[0].id === 'b')
  const orphans = computeOrphans([a, b])
  check('computeOrphans considera quem não é citado', orphans.length === 1 && orphans[0].id === 'a')
  check('RELATION_TYPES tem os 4 tipos com rótulos', RELATION_TYPES.length === 4 && RELATION_TYPES.every(r => r.id && r.label && r.color))
  check('normalizeText (busca) tira acentos e pontuação', normalizeText('  Ávila & Cia — 2º  ') === 'avila cia 2')
}

// ═════════════════════════════════════════════════════════════════════════════
section('mobile: arquivos, rotas e telas')
// ═════════════════════════════════════════════════════════════════════════════

const EXPECTED_FILES = [
  'mobile/package.json', 'mobile/app.json', 'mobile/eas.json', 'mobile/README.md', 'mobile/.env.example',
  'mobile/babel.config.js', 'mobile/metro.config.js', 'mobile/.gitignore',
  'mobile/assets/icon.png', 'mobile/assets/adaptive-icon.png', 'mobile/assets/splash-icon.png',
  'mobile/scripts/make-icons.mjs',
  'mobile/app/_layout.jsx', 'mobile/app/+not-found.jsx',
  'mobile/app/(tabs)/_layout.jsx', 'mobile/app/(tabs)/index.jsx', 'mobile/app/(tabs)/search.jsx',
  'mobile/app/(tabs)/ask.jsx', 'mobile/app/(tabs)/more.jsx',
  'mobile/app/article/[id].jsx', 'mobile/app/category/[cat].jsx', 'mobile/app/timeline.jsx',
  'mobile/app/maps/index.jsx', 'mobile/app/maps/[id].jsx', 'mobile/app/glossary.jsx',
  'mobile/app/recent.jsx', 'mobile/app/all.jsx', 'mobile/app/random.jsx', 'mobile/app/about.jsx',
  'mobile/app/report.jsx',
  'mobile/src/context/WikiDataContext.jsx',
  'mobile/src/components/ui.jsx', 'mobile/src/components/ArticleCard.jsx', 'mobile/src/components/HtmlContent.jsx',
  'mobile/src/components/ArticleParts.jsx', 'mobile/src/components/ReportForm.jsx',
  'mobile/src/lib/config.js', 'mobile/src/lib/firestoreRest.js', 'mobile/src/lib/cache.js',
  'mobile/src/lib/wiki.js', 'mobile/src/lib/askClient.js', 'mobile/src/lib/theme.js',
  'docs/app-mobile.md', 'scripts/test-mobile.mjs',
]
for (const f of EXPECTED_FILES) check(`existe ${f}`, exists(f))

// Rotas do Stack no _layout.jsx ↔ arquivos reais
{
  const layout = read('mobile/app/_layout.jsx')
  const names = [...layout.matchAll(/<Stack\.Screen\s+name="([^"]+)"/g)].map(m => m[1])
  check('_layout registra as telas do Stack', names.includes('(tabs)') && names.includes('article/[id]') && names.includes('report'))
  for (const name of names) {
    const candidates = [
      `mobile/app/${name}.jsx`, `mobile/app/${name}.js`,
      `mobile/app/${name}/_layout.jsx`, `mobile/app/${name}/index.jsx`,
    ]
    check(`Stack.Screen "${name}" tem arquivo de rota`, candidates.some(exists), candidates.join(' | '))
  }
  const tabsLayout = read('mobile/app/(tabs)/_layout.jsx')
  const tabNames = [...tabsLayout.matchAll(/<Tabs\.Screen\s+name="([^"]+)"/g)].map(m => m[1])
  check('abas principais: index, search, ask, more', tabNames.sort().join(',') === 'ask,index,more,search')
  for (const name of tabNames) check(`aba "${name}" tem tela`, exists(`mobile/app/(tabs)/${name}.jsx`))
  check('relatório abre como modal', /name="report"[^>]*presentation:\s*'modal'/.test(layout))
  check('relatório usa ReportForm e confirma artigo publicado', read('mobile/app/report.jsx').includes('ReportForm') && read('mobile/app/report.jsx').includes('fetchArticle'))
}

// ═════════════════════════════════════════════════════════════════════════════
section('mobile: imports, pureza e regras de segurança')
// ═════════════════════════════════════════════════════════════════════════════

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.expo' || e.name === 'assets' || e.name === 'android' || e.name === 'ios') continue
    const full = path.join(dir, e.name)
    if (e.isDirectory()) walkFiles(full, exts, out)
    else if (exts.some(ext => e.name.endsWith(ext))) out.push(full)
  }
  return out
}

const sourceFiles = [...walkFiles(path.join(MOBILE, 'app'), ['.js', '.jsx']), ...walkFiles(path.join(MOBILE, 'src'), ['.js', '.jsx'])]
const pkg = JSON.parse(read('mobile/package.json'))
const depNames = new Set(Object.keys(pkg.dependencies || {}))
const pkgName = (spec) => spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]

function resolveRelative(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec)
  const candidates = [base, `${base}.js`, `${base}.jsx`, `${base}.json`, path.join(base, 'index.js'), path.join(base, 'index.jsx')]
  return candidates.find(c => fs.existsSync(c) && fs.statSync(c).isFile()) || null
}

const allowedEnv = new Set([
  'EXPO_PUBLIC_WIKI_URL',
  'EXPO_PUBLIC_FIREBASE_API_KEY', 'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN', 'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  'EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET', 'EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', 'EXPO_PUBLIC_FIREBASE_APP_ID',
])
const forbiddenPatterns = [
  ['dangerouslySetInnerHTML', /dangerouslySetInnerHTML/],
  ['WebView', /\bWebView\b|react-native-webview/],
  ['eval(', /\beval\s*\(/],
  ['new Function', /\bnew\s+Function\s*\(/],
  ['import do SDK firebase', /from\s+['"]firebase(\/|['"])/],
]

// Remove comentários antes de procurar padrões proibidos (comentários podem
// citar "WebView" para dizer que o app NÃO usa, por exemplo).
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1')
}
const codeOf = new Map(sourceFiles.map(f => [f, stripComments(fs.readFileSync(f, 'utf8'))]))

let importCount = 0
let mobileShared = new Set()
let problems = []
for (const file of sourceFiles) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/')
  const src = fs.readFileSync(file, 'utf8')
  const specs = []
  for (const m of src.matchAll(/(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)) specs.push(m[1])
  for (const m of src.matchAll(/import\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) specs.push(m[1])
  for (const spec of specs) {
    importCount += 1
    if (spec.startsWith('.')) {
      const resolved = resolveRelative(file, spec)
      if (!resolved) { problems.push(`${rel}: import não resolve → ${spec}`); continue }
      const relTarget = path.relative(ROOT, resolved).replace(/\\/g, '/')
      if (!relTarget.startsWith('shared/') && !relTarget.startsWith('mobile/')) {
        problems.push(`${rel}: import proibido fora de shared/mobile → ${spec}`)
      } else if (relTarget.startsWith('shared/')) {
        mobileShared.add(relTarget)
      }
    } else {
      const name = pkgName(spec)
      if (!depNames.has(name)) problems.push(`${rel}: dependência não declarada em package.json → ${spec}`)
    }
  }
  const code = codeOf.get(file)
  for (const [label, re] of forbiddenPatterns) {
    if (re.test(code)) problems.push(`${rel}: padrão proibido (${label})`)
  }
  for (const m of src.matchAll(/EXPO_PUBLIC_[A-Z0-9_]+/g)) {
    if (!allowedEnv.has(m[0])) problems.push(`${rel}: variável de ambiente não permitida → ${m[0]}`)
  }
}
check(`${sourceFiles.length} arquivos JS/JSX analisados em mobile/app e mobile/src`, sourceFiles.length >= 20)
check(`${importCount} imports relativos/pacotes resolvem e usam só deps declaradas`, problems.length === 0, problems.slice(0, 6).join(' ; '))
check('app importa módulos puros de ../shared (mesma fonte do site)', mobileShared.size >= 10, [...mobileShared].join(', '))
check('nenhuma tela mobile usa WebView/dangerouslySetInnerHTML/eval', !sourceFiles.some(f => /WebView|dangerouslySetInnerHTML|\beval\s*\(/.test(codeOf.get(f))))

// Módulos de shared/ usados pelo app precisam ser PUROS (sem servidor/navegador).
{
  const impure = []
  for (const relTarget of mobileShared) {
    const src = read(relTarget)
    if (/process\.env/.test(src)) impure.push(`${relTarget}: process.env`)
    if (/from\s+['"]node:/.test(src)) impure.push(`${relTarget}: import node:`)
    if (/\bdocument\./.test(src)) impure.push(`${relTarget}: document`)
    if (/\bwindow\./.test(src)) impure.push(`${relTarget}: window`)
    if (/dangerouslySetInnerHTML/.test(src)) impure.push(`${relTarget}: dangerouslySetInnerHTML`)
  }
  check('todos os módulos shared/ importados pelo app são puros', impure.length === 0, impure.join(' ; '))
  const required = ['shared/contentblocks.js', 'shared/time.js', 'shared/glossary.js', 'shared/reports.js', 'shared/search.js', 'shared/aimarkdown.js', 'shared/ask.js', 'shared/articleutils.js', 'shared/articles.js']
  const missing = required.filter(m => !mobileShared.has(m))
  check('app usa os módulos compartilhados esperados', missing.length === 0, `faltando: ${missing.join(', ')}`)
}

// ═════════════════════════════════════════════════════════════════════════════
section('mobile: configuração, dependências e ícones')
// ═════════════════════════════════════════════════════════════════════════════

check('package.json: main expo-router/entry', pkg.main === 'expo-router/entry')
check('package.json: scripts start/android/ios/icons', ['start', 'android', 'ios', 'icons'].every(s => pkg.scripts?.[s]))
check('package.json: SDK 58 (expo ~58, expo-router ~58, RN 0.88, React 19.3)',
  /^~58\./.test(pkg.dependencies.expo) && /^~58\./.test(pkg.dependencies['expo-router']) &&
  pkg.dependencies['react-native'] === '0.88.2' && pkg.dependencies.react === '19.3.0')
check('package.json: sem o SDK firebase (app usa REST)', !depNames.has('firebase'))
check('package.json: dependências usadas declaradas',
  ['expo-image', 'expo-clipboard', 'expo-status-bar', 'react-native-safe-area-context', 'react-native-gesture-handler', 'react-native-screens', 'react-native-reanimated', 'react-native-worklets', '@react-native-async-storage/async-storage', '@expo/vector-icons'].every(d => depNames.has(d)))
check('package.json: não é um wrapper web (sem react-dom/react-native-web/webview)', !depNames.has('react-dom') && !depNames.has('react-native-web') && !depNames.has('react-native-webview'))
check('package.json: babel-preset-expo em devDependencies (necessário para o Metro/Babel)',
  typeof pkg.devDependencies?.['babel-preset-expo'] === 'string' && pkg.devDependencies['babel-preset-expo'].startsWith('~58.'))
check('package.json: override de react-dom alinhado ao react do SDK (19.3.0)',
  pkg.overrides?.['react-dom'] === pkg.dependencies.react)

{
  const appJson = JSON.parse(read('mobile/app.json')).expo
  check('app.json: nome, slug e scheme', appJson.name === 'Vaha Wiki' && appJson.slug === 'vaha-wiki' && appJson.scheme === 'vahawiki')
  check('app.json: identificadores Android/iOS', appJson.android?.package === 'xyz.vahawiki.app' && appJson.ios?.bundleIdentifier === 'xyz.vahawiki.app')
  check('app.json: plugin expo-router', Array.isArray(appJson.plugins) && appJson.plugins.some(p => p === 'expo-router' || (Array.isArray(p) && p[0] === 'expo-router')))
  check('app.json: orientação retrato', appJson.orientation === 'portrait')
  for (const key of ['icon', 'android.adaptiveIcon.foregroundImage']) {
    const value = key.split('.').reduce((o, k) => o?.[k], appJson)
    check(`app.json: ${key} aponta para arquivo existente`, typeof value === 'string' && exists(path.join('mobile', value)))
  }
  const eas = JSON.parse(read('mobile/eas.json'))
  check('eas.json: perfis development, preview (APK) e production (AAB)',
    !!eas.build?.development && eas.build?.preview?.android?.buildType === 'apk' && eas.build?.production?.android?.buildType === 'app-bundle')
}

{
  // PNG: assinatura + IHDR largura/altura 1024×1024
  for (const icon of ['icon.png', 'adaptive-icon.png', 'splash-icon.png']) {
    const buf = fs.readFileSync(path.join(MOBILE, 'assets', icon))
    const sig = buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
    const w = buf.readUInt32BE(16)
    const h = buf.readUInt32BE(20)
    check(`ícone ${icon} é PNG 1024×1024`, sig && w === 1024 && h === 1024, `sig=${sig} ${w}x${h}`)
  }
}

// ═════════════════════════════════════════════════════════════════════════════
section('mobile: dados, relato via REST, IA e offline')
// ═════════════════════════════════════════════════════════════════════════════

{
  const cfg = read('mobile/src/lib/config.js')
  check('config: URL do site vem de shared/site.js e pode ser trocada por EXPO_PUBLIC_WIKI_URL',
    cfg.includes("from '../../../shared/site.js'") && cfg.includes('EXPO_PUBLIC_WIKI_URL'))
  check('config: projeto Firebase público universe-wiki', cfg.includes("'universe-wiki'") && cfg.includes('AIza'))
  check('config: nunca lê chave de IA no app', !/EXPO_PUBLIC_[A-Z_]*(GROQ|CEREBRAS|OPENAI|SECRET)/.test(cfg))
  const envExample = read('mobile/.env.example')
  check('.env.example não define chaves secretas de IA', !/^\s*(EXPO_PUBLIC_)?(GROQ|CEREBRAS|OPENAI)_API_KEY\s*=/m.test(envExample))
  check('.env.example documenta WIKI_URL e Firebase público', envExample.includes('EXPO_PUBLIC_WIKI_URL') && envExample.includes('EXPO_PUBLIC_FIREBASE_API_KEY'))
}

{
  const rest = read('mobile/src/lib/firestoreRest.js')
  check('REST: lê Firestore v1 com a chave pública', rest.includes('firestore.googleapis.com/v1/projects/') && rest.includes('key=${encodeURIComponent(FIREBASE.apiKey)}'))
  check('REST: timestamps viram Date', /case|timestampValue/.test(rest) && rest.includes('new Date(v.timestampValue)'))
  check('REST: relato usa commit com exists:false (só criação)', rest.includes('currentDocument: { exists: false }') && rest.includes("update: { name, fields: encodeFields(fields) }"))
  check('REST: createdAt usa REQUEST_TIME do servidor (nunca do cliente)', rest.includes("fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME'"))
  check('REST: relato grava os campos validados e deixa createdAt só para o transform',
    rest.includes('fields: encodeFields(fields)') && rest.includes("'createdAt'") && !/status\s*:/.test(rest))

  const wiki = read('mobile/src/lib/wiki.js')
  check('wiki.js: filtra rascunhos com isPublished', wiki.includes("import { isPublished }") && wiki.includes('docs.filter(isPublished)') && wiki.includes('if (!doc || !isPublished(doc)) return null'))
  check('wiki.js: relato valida com shared/reports e força status open', wiki.includes('validateReportInput') && wiki.includes("status: 'open'"))
  check('wiki.js: listas usam cache com TTL', wiki.includes('cachedLoad(') && wiki.includes('CACHE_TTL.articles'))
  const cache = read('mobile/src/lib/cache.js')
  check('cache: devolve dado salvo como stale quando a rede falha', cache.includes('stale: true') && cache.includes("error: err"))
  check('cache: usa AsyncStorage com prefixo versionado', cache.includes("from '@react-native-async-storage/async-storage'") && cache.includes("'vaha_cache_v1:'"))
  const ctx = read('mobile/src/context/WikiDataContext.jsx')
  check('contexto: carrega artigos/categorias/universos/mapas em paralelo e tem refresh', ctx.includes('fetchPublishedArticles') && ctx.includes('Promise.all([') && ctx.includes('const refresh'))
  check('contexto: expõe índice de menções (buildArticleIndex)', ctx.includes('buildArticleIndex'))
}

{
  const ask = read('mobile/src/lib/askClient.js')
  check('askClient: chama POST {WIKI_URL}/api/ask', ask.includes('`${WIKI_URL}/api/ask`') && ask.includes("method: 'POST'"))
  check('askClient: streaming com expo/fetch + fallback para res.text()', ask.includes("from 'expo/fetch'") && ask.includes('getReader') && ask.includes('res.text()'))
  check('askClient: lê fontes do header X-Sources com decodeURIComponent + JSON', ask.includes("get?.('x-sources')") && ask.includes('decodeURIComponent') && ask.includes('JSON.parse'))
  check('askClient: envia histórico e articleCode opcional', ask.includes('articleCode') && ask.includes('history'))
  check('assistente no app renderiza markdown pelo shared/aimarkdown.js', read('mobile/app/(tabs)/ask.jsx').includes('renderAssistantMarkdown') && read('mobile/app/(tabs)/ask.jsx').includes('HtmlContent'))
  check('assistente salva histórico no aparelho (chave versionada)', read('mobile/app/(tabs)/ask.jsx').includes('STORAGE_KEYS.askHistory') && read('mobile/src/lib/config.js').includes('vaha_mobile_ask_v1'))
}

{
  const form = read('mobile/src/components/ReportForm.jsx')
  check('ReportForm: honeypot anti-spam', form.includes('honeypot') && form.includes('honeypot.trim()'))
  check('ReportForm: cooldown de 60s compartilhado (reportCooldownRemaining)', form.includes('reportCooldownRemaining') && form.includes('STORAGE_KEYS.reportCooldown'))
  check('ReportForm: usa limites/tipos do shared/reports.js', form.includes('REPORT_TYPES') && form.includes('REPORT_LIMITS') && form.includes('validateReportInput'))
  const htmlComp = read('mobile/src/components/HtmlContent.jsx')
  check('HtmlContent desenha blocos nativos (Text/View/Image) a partir de parseContentHtml', htmlComp.includes('parseContentHtml') && htmlComp.includes('<Text') && htmlComp.includes('<Image'))
  check('HtmlContent não usa DOM nem injeção de HTML', !/dangerouslySetInnerHTML\s*=/.test(htmlComp) && !/react-native-webview|<WebView/.test(htmlComp))
  const articleScreen = read('mobile/app/article/[id].jsx')
  check('tela do artigo: parseWikiLinks + navegação interna + relatar erro + perguntar', articleScreen.includes('parseWikiLinks') && articleScreen.includes('onWikiLink') && articleScreen.includes("pathname: '/report'") && articleScreen.includes("pathname: '/ask'"))
  check('tela do artigo: só mostra artigo publicado (fetchArticle filtra rascunho)', articleScreen.includes('fetchArticle(id)'))
  check('busca do app usa shared/search.js (mesma do site)', read('mobile/app/(tabs)/search.jsx').includes('searchWikiArticles') && read('mobile/app/(tabs)/search.jsx').includes('highlightSegments'))
  check('mapas usam resolveWikiTarget e coordenadas percentuais', read('mobile/app/maps/[id].jsx').includes('resolveWikiTarget') && read('mobile/app/maps/[id].jsx').includes('`${left}%`'))
  check('glossário usa shared/glossary.js', read('mobile/app/glossary.jsx').includes('groupGlossaryEntries') && read('mobile/app/glossary.jsx').includes('filterWikiTerms'))
  check('site e app compartilham o glossário (Glossary.jsx importa shared/glossary)', read('src/pages/Glossary.jsx').includes("shared/glossary"))
  check('site reexporta articleUtils de shared/articleutils.js', read('src/lib/articleUtils.js').includes("shared/articleutils.js"))
  check('site usa reportCooldownRemaining do módulo compartilhado', read('src/components/ReportModal.jsx').includes('reportCooldownRemaining'))
}

// ═════════════════════════════════════════════════════════════════════════════
// Resultado
// ═════════════════════════════════════════════════════════════════════════════
console.log(`\n${failures === 0 ? 'TODOS OS TESTES PASSARAM' : 'HOUVE FALHAS'} — ${passes} ok, ${failures} falha(s)`)
process.exit(failures === 0 ? 0 : 1)
