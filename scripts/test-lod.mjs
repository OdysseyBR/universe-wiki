// ─── Teste dos níveis de detalhe/zoom do Atlas (shared/atlasLod.js) ─────────
// Uso:  node scripts/test-lod.mjs

import {
  ATLAS_MIN_ZOOM, ATLAS_MAX_ZOOM, ATLAS_INITIAL_ZOOM, ATLAS_FOCUS_ZOOM,
  ZOOM_BANDS, getZoomBand, formatZoom,
  resolvePinMinZoom, resolveLabelMinZoom, getPinPriority, getLabelPriority,
  compareLodItems, boxesCollide, resolveCollisions,
} from '../shared/atlasLod.js'
import { PLACE_TYPES, getPlaceType, LABEL_SIZES } from '../shared/geo.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}

console.log('\n== faixas de zoom ==')
check('zoom mínimo/inicial/máximo', ATLAS_MIN_ZOOM === 0.65 && ATLAS_INITIAL_ZOOM === 1.45 && ATLAS_MAX_ZOOM === 7)
check('zoom de foco', ATLAS_FOCUS_ZOOM === 3.2)
check('4 faixas', ZOOM_BANDS.length === 4 && ZOOM_BANDS.map(b => b.id).join(',') === 'world,continent,region,local')
check('mundo no início', getZoomBand(0.65).id === 'world')
check('1,59 ainda é mundo', getZoomBand(1.59).id === 'world')
check('1,6 começa continente', getZoomBand(1.6).id === 'continent')
check('2,79 ainda é continente', getZoomBand(2.79).id === 'continent')
check('2,8 começa região', getZoomBand(2.8).id === 'region')
check('3,79 ainda é região', getZoomBand(3.79).id === 'region')
check('3,8 começa local', getZoomBand(3.8).id === 'local')
check('7 continua local', getZoomBand(7).id === 'local')
check('zoom inválido cai em mundo', getZoomBand(NaN).id === 'world')
check('formata zoom com vírgula', formatZoom(2.8) === '2,8' && formatZoom(7) === '7,0')
check('zoom inválido vira travessão', formatZoom('x') === '—')

console.log('\n== zoom mínimo dos pinos ==')
check('continente aparece em 1,8', resolvePinMinZoom({ type: 'continente' }) === 1.8)
check('reino aparece em 1,8', resolvePinMinZoom({ type: 'reino' }) === 1.8)
check('cidade aparece em 2,8', resolvePinMinZoom({ type: 'cidade' }) === 2.8)
check('fortaleza aparece em 2,8', resolvePinMinZoom({ type: 'fortaleza' }) === 2.8)
check('vila aparece em 3,8', resolvePinMinZoom({ type: 'vila' }) === 3.8)
check('ruína aparece em 3,8', resolvePinMinZoom({ type: 'ruina' }) === 3.8)
check('tipo desconhecido cai em 3,8', resolvePinMinZoom({ type: 'nave' }) === 3.8)
check('todos os tipos têm minZoom padrão', PLACE_TYPES.every(t => Number.isFinite(t.minZoom) && Number.isFinite(t.rank)))
check('manual sobrescreve o padrão', resolvePinMinZoom({ type: 'vila', minZoom: 2.2 }) === 2.2)
check('manual inválido usa o padrão', resolvePinMinZoom({ type: 'cidade', minZoom: 'abc' }) === 2.8)

console.log('\n== zoom mínimo dos textos ==')
check('grande aparece em 1,6', resolveLabelMinZoom({ size: 'large' }) === 1.6)
check('médio aparece em 2,4', resolveLabelMinZoom({ size: 'medium' }) === 2.4)
check('pequeno aparece em 3,2', resolveLabelMinZoom({ size: 'small' }) === 3.2)
check('tamanho desconhecido cai em 2,4', resolveLabelMinZoom({ size: 'gigante' }) === 2.4)
check('todos os tamanhos têm minZoom padrão', LABEL_SIZES.every(s => Number.isFinite(s.minZoom)))
check('manual sobrescreve o tamanho', resolveLabelMinZoom({ size: 'small', minZoom: 1.9 }) === 1.9)

console.log('\n== prioridades ==')
check('continente vence reino', getPinPriority({ type: 'continente' }) > getPinPriority({ type: 'reino' }))
check('reino vence cidade', getPinPriority({ type: 'reino' }) > getPinPriority({ type: 'cidade' }))
check('cidade vence vila', getPinPriority({ type: 'cidade' }) > getPinPriority({ type: 'vila' }))
check('texto grande vence pequeno', getLabelPriority({ size: 'large' }) > getLabelPriority({ size: 'small' }))
check('tipo da tabela tem rank', getPlaceType('cidade').rank > 0)

console.log('\n== colisão de caixas ==')
const box = (id, left, top, extra = {}) => ({
  id, left, top, right: left + 30, bottom: top + 30,
  minZoom: 2.8, priority: 50, name: id, ...extra,
})
check('caixas separadas não colidem', !boxesCollide(box('a', 0, 0), box('b', 100, 100)))
check('caixas sobrepostas colidem', boxesCollide(box('a', 0, 0), box('b', 10, 10)))
check('gap faz caixas próximas colidirem', boxesCollide(box('a', 0, 0), box('b', 34, 0), 6))
check('sem gap não colidem', !boxesCollide(box('a', 0, 0), box('b', 34, 0), 2))

{
  const a = box('a', 0, 0)
  const b = box('b', 100, 0)
  const out = resolveCollisions([a, b])
  check('itens afastados ficam visíveis', out.has('a') && out.has('b') && out.size === 2)
}

{
  const cidade = box('cidade', 0, 0, { priority: 70, minZoom: 2.8 })
  const fortaleza = box('fortaleza', 8, 8, { priority: 65, minZoom: 2.8 })
  const out = resolveCollisions([fortaleza, cidade])
  check('maior prioridade vence na colisão', out.has('cidade') && !out.has('fortaleza'), [...out].join(','))
}

{
  const cidade = box('cidade', 0, 0, { priority: 70, minZoom: 2.8 })
  const fortaleza = box('fortaleza', 8, 8, { priority: 65, minZoom: 2.8 })
  const out = resolveCollisions([cidade, fortaleza])
  check('ordem de entrada não muda o resultado', out.has('cidade') && !out.has('fortaleza'))
}

{
  const cedo = box('cedo', 0, 0, { priority: 0, minZoom: 2.0 })
  const importante = box('importante', 4, 4, { priority: 100, minZoom: 2.8 })
  const out = resolveCollisions([importante, cedo])
  check('menor zoom mínimo tem preferência', out.has('cedo') && !out.has('importante'))
}

{
  const a = box('aurora', 0, 0, { name: 'Aurora' })
  const z = box('zeta', 4, 4, { name: 'Zeta' })
  const out = resolveCollisions([z, a])
  check('nome desempata em pt-BR', out.has('aurora') && !out.has('zeta'), [...out].join(','))
}

{
  const forced = box('vila', 0, 0, { forced: true, priority: 10, minZoom: 3.8 })
  const cidade = box('cidade', 5, 5, { priority: 70, minZoom: 2.8 })
  const out = resolveCollisions([cidade, forced])
  check('forçado sempre aparece', out.has('vila'))
  check('forçado ocupa espaço e esconde o resto', out.has('cidade') === false)
  check('forçado sobrepõe até quem tem prioridade maior', out.size === 1)
}

{
  const f1 = box('f1', 0, 0, { forced: true })
  const f2 = box('f2', 2, 2, { forced: true })
  const out = resolveCollisions([f1, f2])
  check('dois forçados aparecem juntos', out.has('f1') && out.has('f2') && out.size === 2)
}

{
  // Com mais zoom os pinos se afastam na tela e ambos aparecem.
  const perto1 = box('p1', 98, 0)
  const perto2 = box('p2', 100, 2)
  const longe1 = box('p1', 40, 0)
  const longe2 = box('p2', 180, 2)
  const noZoomBaixo = resolveCollisions([perto1, perto2])
  const noZoomAlto = resolveCollisions([longe1, longe2])
  check('no zoom baixo um pino colide', noZoomBaixo.size === 1)
  check('no zoom alto os dois aparecem', noZoomAlto.size === 2)
}

{
  const out = resolveCollisions([])
  check('lista vazia devolve Set vazio', out instanceof Set && out.size === 0)
  const outNull = resolveCollisions(null)
  check('null não quebra', outNull instanceof Set && outNull.size === 0)
}

console.log('\n== ordenação ==')
{
  const items = [
    { id: 'b', minZoom: 2.8, priority: 50, name: 'B' },
    { id: 'a', minZoom: 2.8, priority: 50, name: 'A' },
    { id: 'forced', minZoom: 7, priority: 0, name: 'Z', forced: true },
    { id: 'early', minZoom: 1.8, priority: 0, name: 'Z' },
  ]
  const sorted = [...items].sort(compareLodItems).map(i => i.id)
  check('ordem: forçado, menor zoom, prioridade, nome', sorted.join(',') === 'forced,early,a,b', sorted.join(','))
}

const label = failures === 0 ? 'Todos os testes passaram.' : `${failures} teste(s) falharam.`
console.log(`\n${label}`)
process.exit(failures === 0 ? 0 : 1)
