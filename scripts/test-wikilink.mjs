// ─── Teste do sistema de menções por código único ───────────────────────────
// Uso:  node scripts/test-wikilink.mjs

import {
  parseWikiLinks, slugifyCode, generateCode, uniqueCode, isValidCode,
} from '../shared/wikilink.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}

const articles = [
  { id: 'a1', title: 'Thar',            code: 'thar' },
  { id: 'a2', title: 'Thar',            code: 'thar-2' },   // título repetido!
  { id: 'a3', title: 'Montanha Gath',   code: 'montanha-gath' },
  { id: 'a4', title: 'Reino de Teste' },                    // antigo, sem código
  { id: 'a5', title: 'Outro Nome',      code: 'reino-xpto' },
]

console.log('\n== código (slug / validação / unicidade) ==')
{
  check('slug simples', slugifyCode('Reino de Teste') === 'reino-de-teste')
  check('slug acentos', slugifyCode('Anões & Corações') === 'anoes-coracoes')
  check('slug espaços extras', slugifyCode('  Foo   Bar  ') === 'foo-bar')
  check('generateCode = slug', generateCode('Thar') === 'thar')
  check('slug vazio', slugifyCode('!!!') === '')

  check('isValidCode ok', isValidCode('reino-de-teste'))
  check('isValidCode maiúscula não', !isValidCode('Reino'))
  check('isValidCode espaço não', !isValidCode('reino de teste'))
  check('isValidCode hífen inicial não', !isValidCode('-reino'))
  check('isValidCode vazio não', !isValidCode(''))
  check('isValidCode longo não', !isValidCode('a'.repeat(65)))

  check('uniqueCode livre', uniqueCode('thar', ['outro']) === 'thar')
  check('uniqueCode ocupado', uniqueCode('thar', ['thar']) === 'thar-2')
  check('uniqueCode ocupado 2x', uniqueCode('thar', ['thar', 'thar-2']) === 'thar-3')
  check('uniqueCode case-insensitive', uniqueCode('thar', ['THAR']) === 'thar-2')
  check('uniqueCode vazio vira artigo', uniqueCode('', []) === 'artigo')
}

console.log('\n== menção por código ==')
{
  const out = parseWikiLinks('<p>Vá em [[montanha-gath]].</p>', articles)
  check('codigo vira <a>', out.includes('<a href="/article/a3" class="wiki-link">'), out)
  check('exibe o TITULO do artigo', out.includes('>Montanha Gath</a>'), out)

  const out2 = parseWikiLinks('[[MONTANHA-GATH]]', articles)
  check('case-insensitive', out2.includes('href="/article/a3"'), out2)

  const out3 = parseWikiLinks('[[reino-xpto|o reino]]', articles)
  check('texto customizado', out3.includes('>o reino</a>'), out3)
  check('custom no artigo certo', out3.includes('href="/article/a5"'), out3)
}

console.log('\n== mesmos nomes, sem conflito ==')
{
  // Dois artigos chamados "Thar": cada código aponta pro seu.
  const t1 = parseWikiLinks('[[thar]]', articles)
  const t2 = parseWikiLinks('[[thar-2]]', articles)
  check('thar -> artigo 1', t1.includes('href="/article/a1"'), t1)
  check('thar-2 -> artigo 2', t2.includes('href="/article/a2"'), t2)
  check('ambos exibem o mesmo titulo', t1.includes('>Thar</a>') && t2.includes('>Thar</a>'))

  // Nome repetido SEM código em nenhum dos dois: [[Thar]] seria ambíguo —
  // mas aqui ambos têm código, e o case-insensitive casa [[Thar]] com "thar".
  const old = parseWikiLinks('[[Thar]]', [{ id: 'x1', title: 'Thar' }, { id: 'x2', title: 'Thar' }])
  check('titulo repetido sem codigo -> quebrado', old.includes('wiki-link-broken'), old)
  check('avisa ambiguidade', old.includes('ambíguo'), old)
}

console.log('\n== compatibilidade: sistema antigo por título ==')
{
  // Artigo antigo sem código continua mencionável pelo título (único).
  const out = parseWikiLinks('Veja [[Reino de Teste]] e [[Montanha Gath]].', articles)
  check('titulo unico resolve', out.includes('href="/article/a4"'), out)
  check('codigo tambem resolve (2a mencao)', out.includes('href="/article/a3"'), out)

  // Código tem PRIORIDADE sobre título: [[thar]] casa com o código mesmo
  // que outro artigo tenha título "Thar" — determinístico, nunca ambíguo.
  const prio = parseWikiLinks('[[thar]]', [{ id: 'z1', title: 'thar' }, ...articles])
  check('codigo vence titulo', prio.includes('href="/article/a1"'), prio)
}

console.log('\n== não encontrada / segurança ==')
{
  const broken = parseWikiLinks('[[nao-existe]]', articles)
  check('quebrada vira span', broken.includes('wiki-link-broken'), broken)
  check('sem href', !broken.includes('href='), broken)
  check('titulo explicativo', broken.includes('não existe ainda'), broken)

  const xss1 = parseWikiLinks('[[<img src=x onerror=alert(1)>]]', articles)
  check('XSS no alvo escapado', !xss1.includes('<img') && xss1.includes('&lt;img'), xss1)

  const xss2 = parseWikiLinks('[[thar|<script>alert(1)</script>]]', articles)
  check('XSS no texto escapado', !xss2.includes('<script>') && xss2.includes('&lt;script&gt;'), xss2)

  const xss3 = parseWikiLinks('Texto <b>puro</b> e [[thar]].', articles)
  check('HTML do artigo passa', xss3.includes('<b>puro</b>'), xss3)

  const empty = parseWikiLinks('sem menções [[aqui]]... esperando', articles)
  check('fora de [[]] intocado', empty.includes('esperando'), empty)
}

console.log(failures === 0 ? '\nTODOS OS TESTES PASSARAM\n' : `\n${failures} FALHA(S)\n`)
process.exit(failures === 0 ? 0 : 1)
