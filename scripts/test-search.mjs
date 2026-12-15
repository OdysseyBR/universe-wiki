// ─── Teste do módulo de busca (shared/search.js) ─────────────────────────────
// Uso:  node scripts/test-search.mjs

import {
  normalizeText, tokenizeText, htmlToText, parseQuery, highlightTerms,
  boundedLevenshtein, searchWikiArticles, highlightSegments, extractSnippet,
} from '../shared/search.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}

const ARTICLES = [
  {
    id: 'reino-alfa', code: 'reino-alfa', title: 'Reino de Alfa', category: 'reinos-e-nacoes',
    universe: 'vaha', tags: ['reino', 'história'], status: 'published',
    summary: 'Um reino próspero ao norte.',
    content: '<p>O Reino de Alfa foi fundado no ano 512 por <strong>Rei Fundador</strong>. Sua capital é <span>Alfópolis</span>.</p><p>Faz fronteira com o Reino de Beta e mantém uma grande biblioteca de magia.</p>',
    timeline: [{ year: 512, era: 'Segunda Era', title: 'Coroação de Alfa', description: 'O primeiro rei assume o trono.' }],
    infobox: [{ label: 'Capital', value: 'Alfópolis' }, { label: 'Religião', value: 'Culto ao Sol' }],
    relations: [{ type: 'ally', code: 'reino-beta' }],
    family: { parents: [], spouses: [], children: ['principe-alfa'] },
  },
  {
    id: 'casa-norte', code: 'casa-norte', title: 'Casa do Norte', category: 'familias-e-dinastias',
    universe: 'vaha', tags: ['nobre', 'reino'], status: 'published',
    summary: 'Família nobre que governa o norte gelado.',
    content: '<p>Uma casa antiga ligada ao Reino de Alfa por laços de sangue.</p>',
    timeline: [{ year: -300, era: 'Era Antiga', title: 'Origem da casa', description: '' }],
    infobox: [], relations: [], family: { parents: [], spouses: [], children: [] },
  },
  {
    id: 'reino-beta', code: 'reino-beta', title: 'Reino de Beta', category: 'reinos-e-nacoes',
    universe: 'vasoria', tags: ['reino', 'comércio'], status: 'published',
    summary: 'Reino vizinho, famoso pelo comércio marítimo.',
    content: '<p>Beta floresceu graças ao comércio e à sua frota.</p>',
    timeline: [], infobox: [], relations: [], family: { parents: [], spouses: [], children: [] },
  },
  {
    id: 'orbe-magico', code: 'orbe-magico', title: 'Orbe Mágico', category: 'objetos-e-artefatos',
    universe: 'arka', tags: ['magia', 'artefato'], status: 'published',
    summary: 'Artefato antigo de magia pura.',
    content: '<p>O orbe amplifica feitiços e é procurado por magos de todo o continente. A palavra reino aparece só de passagem.</p>',
    timeline: [], infobox: [{ label: 'Origem', value: 'Arka' }],
    relations: [], family: { parents: [], spouses: [], children: [] },
  },
  {
    id: 'rascunho-secreto', code: 'rascunho-secreto', title: 'Reino Secreto', category: 'reinos-e-nacoes',
    universe: 'vaha', tags: ['reino'], status: 'draft',
    summary: 'Rascunho que não deve aparecer.',
    content: '<p>Reino de Alfa secreto.</p>',
    timeline: [], infobox: [], relations: [], family: {},
  },
]

const ids = r => r.results.map(x => x.article.id)
const search = (q, opts = {}) => searchWikiArticles(ARTICLES, q, opts)

console.log('\n== normalização ==')
check('remove acentos e maiúsculas', normalizeText('  Reino de Alfa — Alfópolis! ') === 'reino de alfa alfopolis')
check('tokenize', JSON.stringify(tokenizeText('Casa-Norte, 512')) === JSON.stringify(['casa', 'norte', '512']))
check('htmlToText separa blocos e remove tags', htmlToText('<p>Olá <b>mundo</b></p><p>café &amp; pão</p>') === 'Olá mundo café & pão')
check('entidades numéricas', htmlToText('<p>Ano &#53;&#49;&#50; &mdash; ok</p>') === 'Ano 512 — ok', htmlToText('<p>Ano &#53;&#49;&#50; &mdash; ok</p>'))

console.log('\n== consulta ==')
{
  const p = parseQuery('"casa norte" #Magia reino de alfa reino')
  check('frase exata', JSON.stringify(p.phrases) === JSON.stringify(['casa norte']))
  check('tag normalizada', JSON.stringify(p.tags) === JSON.stringify(['magia']))
  check('palavras vazias removidas e deduplicadas', JSON.stringify(p.terms) === JSON.stringify(['reino', 'alfa']), JSON.stringify(p.terms))
  check('highlightTerms inclui palavras da frase', JSON.stringify(highlightTerms(p)) === JSON.stringify(['reino', 'alfa', 'casa', 'norte']))
  const onlyStop = parseQuery('o que é')
  check('consulta só com palavras vazias fica vazia', onlyStop.terms.length === 0 && onlyStop.phrases.length === 0 && onlyStop.tags.length === 0)
}

console.log('\n== distância de edição ==')
check('iguais → 0', boundedLevenshtein('reino', 'reino', 2) === 0)
check('uma troca → 1', boundedLevenshtein('reino', 'reinoo', 1) === 1)
check('corte respeitado', boundedLevenshtein('abcdef', 'uvwxyz', 2) === 3)
check('diferença de tamanho grande', boundedLevenshtein('a', 'abcdefgh', 2) === 3)

console.log('\n== busca básica e acentos ==')
{
  const r1 = search('reino')
  check('acha os 4 publicados com o termo (não o rascunho)', r1.results.length === 4 && !ids(r1).includes('rascunho-secreto'), ids(r1).join(','))
  check('todos completos', r1.results.every(x => x.complete))
  const r2 = search('ALFOPOLIS')
  check('sem acento acha Alfópolis (conteúdo)', ids(r2).length === 1 && ids(r2)[0] === 'reino-alfa')
  const r3 = search('HISTORIA')
  check('sem acento acha tag história', ids(r3).includes('reino-alfa'))
  check('sugestão nula quando tudo casou', r1.suggestion === null, String(r1.suggestion))
}

console.log('\n== ranking ==')
{
  const r = search('reino')
  const order = ids(r)
  check('título pesa mais que conteúdo', order.indexOf('reino-alfa') < order.indexOf('orbe-magico') && order.indexOf('reino-beta') < order.indexOf('orbe-magico'), order.join(','))
  const titleHit = r.results.find(x => x.article.id === 'reino-alfa')
  check('título marcado nos campos', titleHit.matchedFields.includes('title'))
}

console.log('\n== prefixo e erro de digitação ==')
{
  const rp = search('rein')
  check('prefixo acha os reinos', rp.results.length === 4, ids(rp).join(','))
  const rt = search('reinoo')
  check('erro de digitação ainda acha', rt.results.length >= 2, ids(rt).join(','))
  check('sugere a correção', rt.suggestion === 'reino', String(rt.suggestion))
  const rt2 = search('reinno')
  check('outro erro de digitação também acha', rt2.results.length >= 2 && rt2.suggestion === 'reino', `${ids(rt2).join(',')} / ${rt2.suggestion}`)
  const rShort = search('xyzabc')
  check('consulta sem nada não retorna nada', rShort.results.length === 0)
  check('sem sugestão para termo sem parecido', rShort.suggestion === null, String(rShort.suggestion))
}

console.log('\n== frase exata ==')
{
  const r = search('"casa norte"')
  check('acha pelo código da menção como frase', ids(r).includes('casa-norte'), ids(r).join(','))
  const r2 = search('"reino de alfa"')
  check('frase no título/conteúdo', ids(r2).includes('reino-alfa'), ids(r2).join(','))
  const r3 = search('"beta alfa"')
  check('frase inexistente não acha', r3.results.length === 0, ids(r3).join(','))
}

console.log('\n== tags ==')
{
  const r = search('#magia')
  check('#magia acha só o orbe', JSON.stringify(ids(r)) === JSON.stringify(['orbe-magico']), ids(r).join(','))
  const r2 = search('#reino')
  check('#reino acha 3 publicados', r2.results.length === 3, ids(r2).join(','))
  const r3 = search('#nao-existe')
  check('#tag inexistente não acha', r3.results.length === 0)
  const r4 = search('#magia orbe')
  check('tag + termo combinam', JSON.stringify(ids(r4)) === JSON.stringify(['orbe-magico']))
}

console.log('\n== filtros ==')
{
  const r = search('reino', { category: 'reinos-e-nacoes' })
  check('filtro de categoria', r.results.length === 2 && ids(r).every(id => id.startsWith('reino-')), ids(r).join(','))
  const r2 = search('reino', { universe: 'vasoria' })
  check('filtro de universo', JSON.stringify(ids(r2)) === JSON.stringify(['reino-beta']), ids(r2).join(','))
  const r3 = search('reino', { universe: 'geral' })
  check('universo geral não acha vaha (default dos artigos é geral)', r3.results.length === 0)
  const r4 = search('reino', { includeDrafts: true })
  check('admin vê rascunhos quando inclui', ids(r4).includes('rascunho-secreto'))
}

console.log('\n== parcial / relaxado ==')
{
  const r = search('reino inexistente')
  check('cai para aproximados quando nada casa com tudo', r.results.length > 0 && r.relaxed === true, ids(r).join(','))
  check('resultados relaxados não são completos', r.results.every(x => !x.complete))
  const r2 = search('reino inexistente', { allowPartial: false })
  check('allowPartial false → nenhum resultado', r2.results.length === 0)
  const r3 = search('dia reino alfa fundado', { allowPartial: true })
  check('pergunta longa acha o reino (IA)', ids(r3).includes('reino-alfa'), ids(r3).join(','))
  const r4 = search('512')
  check('ano da linha do tempo é pesquisável', ids(r4).includes('reino-alfa'), ids(r4).join(','))
  const r5 = search('principe alfa')
  check('códigos de família são pesquisáveis', ids(r5).includes('reino-alfa'), ids(r5).join(','))
  const r6 = search('reino-beta')
  check('relação (código de outro artigo) é pesquisável', ids(r6).includes('reino-alfa'), ids(r6).join(','))
}

console.log('\n== snippet e destaque ==')
{
  const r = search('biblioteca')
  const hit = r.results.find(x => x.article.id === 'reino-alfa')
  check('acha no conteúdo', Boolean(hit), ids(r).join(','))
  check('snippet vem do conteúdo', hit.snippet.field === 'content' && hit.snippet.text.includes('biblioteca'), JSON.stringify(hit.snippet))
  const r2 = search('próspero')
  const hit2 = r2.results.find(x => x.article.id === 'reino-alfa')
  check('snippet prefere resumo', hit2.snippet.field === 'summary' && hit2.snippet.text.includes('próspero'), JSON.stringify(hit2.snippet))
  const r3 = search('coroacao')
  const hit3 = r3.results.find(x => x.article.id === 'reino-alfa')
  check('snippet acha na linha do tempo', hit3.snippet.field === 'timeline' && hit3.snippet.text.includes('Coroação'), JSON.stringify(hit3.snippet))
  const r4 = search('frota')
  const hit4 = r4.results.find(x => x.article.id === 'reino-beta')
  check('snippet do conteúdo', hit4.snippet.text.includes('frota'), JSON.stringify(hit4.snippet))

  const long = extractSnippet({ content: `<p>${'palavra '.repeat(80)}alvo ${'fim '.repeat(80)}</p>` }, ['alvo'], { max: 120 })
  check('snippet longo é cortado com …', long.text.startsWith('…') && long.text.endsWith('…') && long.text.length <= 124, long.text)

  const segs = highlightSegments('O Reino de Alfa e o reinado', ['rein'])
  const marked = segs.filter(s => s.match).map(s => s.text)
  check('destaque pega palavras com prefixo', marked.includes('Reino') && marked.includes('reinado'), JSON.stringify(segs))
  const segs2 = highlightSegments('Casa do Norte', ['casa', 'norte'])
  check('destaque sem acento em texto com acento', highlightSegments('A História mágica', ['historia', 'magica']).filter(s => s.match).length === 2)
  check('texto sem termos vira um segmento', highlightSegments('abc', []).length === 1 && highlightSegments('', ['a']).length === 0)
  check('segmentos preservam o texto original', segs.map(s => s.text).join('') === 'O Reino de Alfa e o reinado')
}

console.log('\n== consulta vazia ==')
{
  const r = search('')
  check('vazia → sem resultados', r.results.length === 0 && r.total === 0)
  const r2 = search('   o de que   ')
  check('só stopwords → sem resultados', r2.results.length === 0)
  const r3 = searchWikiArticles([], 'reino')
  check('sem artigos → sem resultados', r3.results.length === 0)
}

console.log(failures === 0 ? '\nTODOS OS TESTES PASSARAM\n' : `\n${failures} FALHA(S)\n`)
process.exit(failures === 0 ? 0 : 1)
