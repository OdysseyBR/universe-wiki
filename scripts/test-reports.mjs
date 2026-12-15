// ─── Teste dos relatos de erro/sugestão (shared/reports.js) ──────────────────
// Uso:  node scripts/test-reports.mjs

import { readFile } from 'node:fs/promises'
import {
  REPORT_TYPES, REPORT_TYPE_IDS, REPORT_STATUSES, REPORT_LIMITS,
  reportTypeLabel, normalizeReportStatus, validateReportInput,
} from '../shared/reports.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}

const base = {
  articleId: 'reino-alfa',
  articleTitle: 'Reino de Alfa',
  articleCode: 'reino-alfa',
  type: 'factual',
  message: 'A data de fundação está errada no texto.',
  suggestion: 'O correto seria o ano 514.',
  contact: 'leitor@exemplo.com',
}

console.log('\n== relato válido ==')
{
  const r = validateReportInput(base)
  check('válido', r.ok, JSON.stringify(r.errors))
  check('sem erros', Object.keys(r.errors).length === 0)
  check('mantém os campos', r.value.articleId === 'reino-alfa' && r.value.type === 'factual' && r.value.message === base.message)
  check('não inclui status/admin', !('status' in r.value) && !('adminNote' in r.value) && !('createdAt' in r.value))
  const keys = Object.keys(r.value).sort().join(',')
  check('apenas os 7 campos públicos', keys === 'articleCode,articleId,articleTitle,contact,message,suggestion,type', keys)
}

console.log('\n== normalização ==')
{
  const r = validateReportInput({
    ...base,
    message: '  Linha 1\r\nLinha 2 com\u0000caractere de controle  ',
    contact: '  fulano  ',
  })
  check('trim + CRLF + remove controle', r.ok && r.value.message === 'Linha 1\nLinha 2 comcaractere de controle', JSON.stringify(r.value.message))
  check('trim no contato', r.value.contact === 'fulano')
  const r2 = validateReportInput({ ...base, suggestion: undefined, contact: null })
  check('opcionais ausentes viram string vazia', r2.ok && r2.value.suggestion === '' && r2.value.contact === '')
}

console.log('\n== erros de validação ==')
{
  const noArticle = validateReportInput({ ...base, articleId: '' })
  check('sem artigo → erro', !noArticle.ok && Boolean(noArticle.errors.articleId))

  const badType = validateReportInput({ ...base, type: 'spam' })
  check('tipo inválido → erro', !badType.ok && Boolean(badType.errors.type))

  const shortMsg = validateReportInput({ ...base, message: 'curto' })
  check('mensagem curta → erro', !shortMsg.ok && Boolean(shortMsg.errors.message), shortMsg.errors.message)

  const spacesMsg = validateReportInput({ ...base, message: '              ' })
  check('mensagem só com espaços → erro', !spacesMsg.ok && Boolean(spacesMsg.errors.message))

  const longMsg = validateReportInput({ ...base, message: 'a'.repeat(REPORT_LIMITS.messageMax + 1) })
  check('mensagem longa → erro', !longMsg.ok && Boolean(longMsg.errors.message))

  const maxMsg = validateReportInput({ ...base, message: 'a'.repeat(REPORT_LIMITS.messageMax) })
  check('mensagem no limite → ok', maxMsg.ok)

  const longSugg = validateReportInput({ ...base, suggestion: 'a'.repeat(REPORT_LIMITS.suggestionMax + 1) })
  check('sugestão longa → erro', !longSugg.ok && Boolean(longSugg.errors.suggestion))

  const longContact = validateReportInput({ ...base, contact: 'a'.repeat(REPORT_LIMITS.contactMax + 1) })
  check('contato longo → erro', !longContact.ok && Boolean(longContact.errors.contact))

  const longTitle = validateReportInput({ ...base, articleTitle: 'a'.repeat(REPORT_LIMITS.articleTitle + 1) })
  check('título longo → erro', !longTitle.ok && Boolean(longTitle.errors.articleTitle))

  const longCode = validateReportInput({ ...base, articleCode: 'a'.repeat(REPORT_LIMITS.articleCode + 1) })
  check('código longo → erro', !longCode.ok && Boolean(longCode.errors.articleCode))

  const longId = validateReportInput({ ...base, articleId: 'a'.repeat(REPORT_LIMITS.articleId + 1) })
  check('id longo → erro', !longId.ok && Boolean(longId.errors.articleId))

  const multiple = validateReportInput({ articleId: '', type: 'x', message: '' })
  check('vários erros de uma vez', Object.keys(multiple.errors).length >= 3, JSON.stringify(Object.keys(multiple.errors)))
}

console.log('\n== tipos e status ==')
{
  check('5 tipos definidos', REPORT_TYPES.length === 5)
  check('ids únicos', new Set(REPORT_TYPE_IDS).size === REPORT_TYPE_IDS.length)
  check('label conhecido', reportTypeLabel('broken-link') === 'Link quebrado')
  check('label desconhecido → Outro', reportTypeLabel('nope') === 'Outro')
  check('status válidos', REPORT_STATUSES.map(s => s.id).join(',') === 'open,resolved,archived')
  check('status inválido → open', normalizeReportStatus('banana') === 'open' && normalizeReportStatus('resolved') === 'resolved')
  for (const t of REPORT_TYPE_IDS) {
    check(`tipo "${t}" aceito`, validateReportInput({ ...base, type: t }).ok)
  }
}

console.log('\n== regras do Firestore espelham os limites ==')
{
  const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8')
  check('existe match /reports', /match \/reports\/\{reportId\}/.test(rules))
  check('create valida status open', rules.includes("request.resource.data.status == 'open'"))
  check('create valida createdAt do servidor', rules.includes('request.resource.data.createdAt == request.time'))
  check('create restringe aos 9 campos', rules.includes("'articleId', 'articleTitle', 'articleCode', 'type', 'message'"))
  check('limite de mensagem 4000 nas regras', rules.includes('request.resource.data.message.size() <= 4000'))
  check('limite mínimo 10 nas regras', rules.includes('request.resource.data.message.size() >= 10'))
  check('leitura só admin', /allow read, update, delete: if request\.auth != null/.test(rules))
}

console.log(failures === 0 ? '\nTODOS OS TESTES PASSARAM\n' : `\n${failures} FALHA(S)\n`)
process.exit(failures === 0 ? 0 : 1)
