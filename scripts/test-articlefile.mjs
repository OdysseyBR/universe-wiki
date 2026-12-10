// ─── Teste do formato de arquivo de artigo (import/export) ───────────────────
// Uso:  node scripts/test-articlefile.mjs

import { serializeArticle, parseArticleFile, sanitizeHtml, stripMedia, ARTICLE_FILE_FORMAT, FILE_LIMITS } from '../shared/articlefile.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}

const fullArticle = {
  title: 'Reino de Teste',
  summary: 'Um reino usado só pra teste.',
  category: 'reinos-e-nacoes',
  universe: 'vaha',
  code: 'reino-de-teste',
  tags: ['reino', 'teste', 'reino'], // duplicada
  content: '<p>Liga com <strong>negrito</strong> e <span>[[Outro]]</span>.</p><img src="https://x/img.png"><script>alert(1)</script>',
  infobox: [
    { type: 'section', label: 'Geral', value: '' },
    { type: 'normal', label: 'Capital', value: 'Testópolis' },
    { type: 'bogus', label: 'Rei', value: 'Fulano' }, // type inválido -> normal
  ],
  richLists: [
    {
      title: 'Reis',
      columns: [{ name: 'Nome', type: 'text' }, { name: 'Foto', type: 'image' }],
      rows: [
        { cells: ['Fulano', 'https://x/foto.png'] },
        { cells: ['Beltrano'] }, // célula faltando -> pad
        { cells: ['Extra', 'a', 'b'] }, // célula extra -> cortada
      ],
    },
    { title: 'Sem colunas', columns: [], rows: [] }, // descartada
  ],
}

console.log('\n== serializeArticle (export) ==')
{
  const file = serializeArticle(fullArticle)
  check('format correto', file.format === ARTICLE_FILE_FORMAT)
  check('version 1', file.version === 1)
  check('exportedAt ISO', typeof file.exportedAt === 'string' && !Number.isNaN(Date.parse(file.exportedAt)))
  const a = file.article
  check('titulo', a.title === 'Reino de Teste')
  check('code presente e slug', a.code === 'reino-de-teste', a.code)
  check('tags deduplicadas', JSON.stringify(a.tags) === JSON.stringify(['reino', 'teste']), JSON.stringify(a.tags))
  check('img removida do content', !/<img/i.test(a.content))
  check('script removida do content', !/<script/i.test(a.content))
  check('negrito preservado', a.content.includes('<strong>negrito</strong>'))
  check('wikilink preservado', a.content.includes('[[Outro]]'))
  check('infobox mantida', a.infobox.length === 3)
  check('type invalido vira normal', a.infobox[2].type === 'normal')
  check('NUNCA sai infoboxImages/infoboxAudio', !('infoboxImages' in a) && !('infoboxAudio' in a))
  check('coluna image preservada', a.richLists[0].columns.length === 2 && a.richLists[0].columns[1].type === 'image')
  check('celula de imagem vira ""', a.richLists[0].rows[0].cells[1] === '')
  check('celula faltando vira ""', a.richLists[0].rows[1].cells[1] === '')
  check('celula extra cortada', a.richLists[0].rows[2].cells.length === 2)
  check('tabela sem colunas descartada', a.richLists.length === 1)

  console.log('\n== roundtrip (export -> import) ==')
  const back = parseArticleFile(JSON.stringify(file))
  check('importa ok', back.ok, back.errors.join('; '))
  check('sem erros', back.errors.length === 0)
  check('titulo igual', back.article.title === 'Reino de Teste')
  check('code igual no roundtrip', back.article.code === 'reino-de-teste', back.article.code)
  check('tags iguais', JSON.stringify(back.article.tags) === JSON.stringify(['reino', 'teste']))
  check('infobox igual', JSON.stringify(back.article.infobox) === JSON.stringify(a.infobox))
  check('listas iguais', JSON.stringify(back.article.richLists) === JSON.stringify(a.richLists))
  check('content igual', back.article.content === a.content)
}

console.log('\n== parse: rejeições ==')
{
  const r1 = parseArticleFile('não é json')
  check('json invalido', !r1.ok && r1.errors[0].includes('JSON'))

  const r2 = parseArticleFile('{"format":"outro","version":1,"article":{"title":"X"}}')
  check('format errado', !r2.ok && r2.errors[0].includes('Formato'))

  const r3 = parseArticleFile(JSON.stringify({ format: ARTICLE_FILE_FORMAT, version: 99, article: { title: 'X' } }))
  check('versao futura', !r3.ok && r3.errors[0].includes('99'))

  const r4 = parseArticleFile(JSON.stringify({ format: ARTICLE_FILE_FORMAT, version: 1 }))
  check('sem article', !r4.ok && r4.errors[0].includes('article'))

  const r5 = parseArticleFile(JSON.stringify({ format: ARTICLE_FILE_FORMAT, version: 1, article: { summary: 'só resumo' } }))
  check('sem titulo', !r5.ok && r5.errors[0].includes('título'))

  const huge = 'x'.repeat(FILE_LIMITS.CONTENT_CHARS + 1)
  const r6 = parseArticleFile(JSON.stringify({ format: ARTICLE_FILE_FORMAT, version: 1, article: { title: 'X', content: huge } }))
  check('conteudo gigante', !r6.ok && r6.errors[0].includes('grande demais'))

  const arr = parseArticleFile('[]')
  check('top-level array', !arr.ok)
}

console.log('\n== parse: sanitização ==')
{
  const evil = {
    format: ARTICLE_FILE_FORMAT, version: 1,
    article: {
      title: 'Evil',
      content: '<p>oi</p><script>alert(1)</script><iframe src="https://x"></iframe><p onclick="evil()">clique</p><a href="javascript:alert(2)">link</a><a href="https://ok.com">bom</a><img src="x.png">',
    },
  }
  const r = parseArticleFile(JSON.stringify(evil))
  check('importa ok', r.ok, r.errors.join('; '))
  const c = r.article.content
  check('script sai', !c.includes('script'))
  check('iframe sai', !c.includes('iframe'))
  check('onclick sai', !c.includes('onclick'))
  check('javascript: sai', !c.includes('javascript:'))
  check('href seguro preservado', c.includes('https://ok.com'))
  check('img sai', !c.includes('<img'))
  check('texto preservado', c.includes('oi'))

  check('sanitizeHtml direto', sanitizeHtml('<b onclick=x>ok</b><script>bad</script>') === '<b>ok</b>')
  check('stripMedia direto', stripMedia('a<img src="x">b<audio></audio>c') === 'abc')
}

console.log('\n== parse: limites do editor ==')
{
  const manyRows = Array.from({ length: 20 }, (_, i) => ({ label: `L${i}`, value: 'v' }))
  const manyLists = Array.from({ length: 15 }, (_, i) => ({
    title: `T${i}`, columns: [{ name: 'A', type: 'text' }], rows: [{ cells: ['x'] }],
  }))
  const wide = {
    title: 'Larga',
    columns: Array.from({ length: 14 }, (_, i) => ({ name: `C${i}`, type: 'text' })),
    rows: [{ cells: Array(14).fill('x') }],
  }
  const tall = {
    title: 'Alta',
    columns: [{ name: 'A', type: 'text' }],
    rows: Array.from({ length: 60 }, () => ({ cells: ['x'] })),
  }
  const file = {
    format: ARTICLE_FILE_FORMAT, version: 1,
    article: { title: 'Limites', infobox: manyRows, richLists: [wide, tall, ...manyLists] },
  }
  const r = parseArticleFile(JSON.stringify(file))
  check('importa ok', r.ok, r.errors.join('; '))
  check(`infobox cortada em ${FILE_LIMITS.INFOBOX_ROWS}`, r.article.infobox.length === FILE_LIMITS.INFOBOX_ROWS)
  check(`listas cortadas em ${FILE_LIMITS.LISTS}`, r.article.richLists.length === FILE_LIMITS.LISTS)
  const wideBack = r.article.richLists[0]
  const tallBack = r.article.richLists[1]
  check(`colunas cortadas em ${FILE_LIMITS.COLUMNS}`, wideBack.columns.length === FILE_LIMITS.COLUMNS, `veio ${wideBack.columns.length}`)
  check(`linhas cortadas em ${FILE_LIMITS.LIST_ROWS}`, tallBack.rows.length === FILE_LIMITS.LIST_ROWS, `veio ${tallBack.rows.length}`)
  check('avisos de corte presentes', r.warnings.length >= 4, `${r.warnings.length} avisos`)
}

console.log('\n== parse: categoria/universo ==')
{
  const cats = [{ id: 'geografia', label: 'Geografia' }, { id: 'historia', label: 'História' }]
  const universes = [{ id: 'vaha', label: 'Vaha' }]
  const base = { format: ARTICLE_FILE_FORMAT, version: 1, article: { title: 'X' } }

  const ok1 = parseArticleFile(JSON.stringify({ ...base, article: { ...base.article, category: 'historia', universe: 'vaha' } }), { categories: cats, universes })
  check('validos sem aviso', ok1.ok && ok1.warnings.length === 0, ok1.warnings.join('; '))

  const badCat = parseArticleFile(JSON.stringify({ ...base, article: { ...base.article, category: 'nao-existe' } }), { categories: cats })
  check('categoria invalida -> default + aviso', badCat.ok && badCat.article.category === 'geografia' && badCat.warnings.some(w => w.includes('categoria')), badCat.warnings.join('; '))

  const badUni = parseArticleFile(JSON.stringify({ ...base, article: { ...base.article, universe: 'outra' } }), { categories: cats, universes })
  check('universo invalido -> vazio + aviso', badUni.ok && badUni.article.universe === '' && badUni.warnings.some(w => w.includes('universo')), badUni.warnings.join('; '))

  const semOpts = parseArticleFile(JSON.stringify(base))
  check('sem listas passadas nao valida cat/uni', semOpts.ok && semOpts.warnings.length === 0)
}

console.log('\n== parse: mídia detectada vira aviso ==')
{
  const file = {
    format: ARTICLE_FILE_FORMAT, version: 1,
    article: {
      title: 'Com midia',
      content: '<p>texto</p><img src="https://x/y.png">',
      infoboxImages: ['a.png', '', ''],
      infoboxAudio: 'https://x/a.mp3',
    },
  }
  const r = parseArticleFile(JSON.stringify(file))
  check('importa ok', r.ok)
  check('aviso de midia da infobox', r.warnings.some(w => w.includes('infobox')), r.warnings.join('; '))
  check('aviso de midia no conteudo', r.warnings.some(w => w.includes('conteúdo')), r.warnings.join('; '))
  check('img de fato removida', !/<img/i.test(r.article.content))
}

console.log('\n== parse: código da menção ==')
{
  const mk = (code, opts = {}) => parseArticleFile(JSON.stringify({
    format: ARTICLE_FILE_FORMAT, version: 1,
    article: { title: 'Com Código', ...(code !== undefined ? { code } : {}) },
  }), opts)

  const semCode = mk(undefined)
  check('sem code no arquivo -> vazio', semCode.ok && semCode.article.code === '')

  const okCode = mk('meu-artigo')
  check('code valido passa sem aviso', okCode.ok && okCode.article.code === 'meu-artigo' && okCode.warnings.length === 0, okCode.warnings.join('; '))

  const upper = mk('Meu-Artigo')
  check('code maiusculo normaliza', upper.ok && upper.article.code === 'meu-artigo')
  check('normalizacao avisa', upper.warnings.some(w => w.includes('normalizado')), upper.warnings.join('; '))

  const invalid = mk('!!!')
  check('code sem caracteres validos vira vazio', invalid.ok && invalid.article.code === '')
  check('invalido avisa', invalid.warnings.some(w => w.includes('caracteres válidos')), invalid.warnings.join('; '))

  const conflito = mk('thar', { codes: ['thar', 'outro'] })
  check('code duplicado avisa', conflito.ok && conflito.warnings.some(w => w.includes('já é usado')), conflito.warnings.join('; '))

  const proprio = mk('thar', { codes: ['outro'] })
  check('code proprio nao conflita', proprio.ok && proprio.warnings.length === 0, proprio.warnings.join('; '))
}

console.log(failures === 0 ? '\nTODOS OS TESTES PASSARAM\n' : `\n${failures} FALHA(S)\n`)
process.exit(failures === 0 ? 0 : 1)
