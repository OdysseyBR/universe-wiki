// ─── Teste do módulo de camadas do Atlas (shared/atlasLayers.js) ─────────────
// Uso:  node scripts/test-layers.mjs

import {
  LAYER_IMAGE_PREFIX, LAYER_DEFAULT_OPACITY, LAYER_OPACITY_MIN, LAYER_OPACITY_MAX,
  LAYER_NAME_MAX, LAYER_DESCRIPTION_MAX, LAYER_ORDER_MAX,
  normalizeLayerSlug, normalizeLayerOpacity, isValidLayerOpacity,
  normalizeLayerOrder, isValidLayerOrder, isLayerImagePath,
  normalizeLayer, validateLayer, sortLayers, getDefaultActiveLayerIds,
  getNextLayerOrder, resolveLayerOpacity, formatLayerOpacity, filterLayers,
  LAYER_RENDER_MODE_IMAGE, LAYER_RENDER_MODE_RELIEF3D, LAYER_RENDER_MODES,
  normalizeLayerRenderMode, isValidLayerRenderMode, isRelief3DLayer,
  activateLayer, resolveLayerToggle, normalizeActiveLayerIds,
} from '../shared/atlasLayers.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}

console.log('\n== constantes ==')
check('prefixo público', LAYER_IMAGE_PREFIX === '/atlas/layers/')
check('opacidade padrão 0,7', LAYER_DEFAULT_OPACITY === 0.7)
check('limites de opacidade', LAYER_OPACITY_MIN === 0.05 && LAYER_OPACITY_MAX === 1)

console.log('\n== slug ==')
check('Rotas Marítimas → rotas-maritimas', normalizeLayerSlug('Rotas Marítimas') === 'rotas-maritimas')
check('Rotas Mar → rotas-mar', normalizeLayerSlug('Rotas Mar') === 'rotas-mar')
check('acentos e espaços extras', normalizeLayerSlug('  Mapa__do  Relevo!! ') === 'mapa-do-relevo')
check('vazio', normalizeLayerSlug('') === '' && normalizeLayerSlug(null) === '')
check('limita a 60 caracteres', normalizeLayerSlug('a'.repeat(100)).length === 60)

console.log('\n== opacidade ==')
check('vazio usa padrão', normalizeLayerOpacity('') === 0.7 && normalizeLayerOpacity(undefined) === 0.7)
check('inválido usa padrão', normalizeLayerOpacity('abc') === 0.7)
check('arredonda em centésimos', normalizeLayerOpacity(0.333) === 0.33)
check('limita acima de 1', normalizeLayerOpacity(5) === 1)
check('limita abaixo de 0,05', normalizeLayerOpacity(0) === 0.05 && normalizeLayerOpacity(-1) === 0.05)
check('aceita decimal com vírgula? (não: Number)', normalizeLayerOpacity('0.6') === 0.6)
check('isValidLayerOpacity', isValidLayerOpacity(0.05) && isValidLayerOpacity(1) && !isValidLayerOpacity(0.01) && !isValidLayerOpacity('x'))
check('resolveLayerOpacity usa override', resolveLayerOpacity({ opacity: 0.6 }, 0.9) === 0.9)
check('resolveLayerOpacity usa padrão da camada', resolveLayerOpacity({ opacity: 0.6 }, undefined) === 0.6)
check('formata percentual', formatLayerOpacity(0.6) === '60%' && formatLayerOpacity(1) === '100%')

console.log('\n== ordem ==')
check('normaliza inteiro', normalizeLayerOrder('3') === 3 && normalizeLayerOrder(2.6) === 3)
check('limita entre 0 e 9999', normalizeLayerOrder(-5) === 0 && normalizeLayerOrder(LAYER_ORDER_MAX + 10) === LAYER_ORDER_MAX)
check('inválido vira 0', normalizeLayerOrder('abc') === 0 && normalizeLayerOrder(undefined) === 0)
check('isValidLayerOrder', isValidLayerOrder(0) && isValidLayerOrder(9999) && !isValidLayerOrder(1.5) && !isValidLayerOrder(-1) && !isValidLayerOrder(10000))

console.log('\n== caminho da imagem ==')
check('webp local', isLayerImagePath('/atlas/layers/relevo.webp'))
check('png local', isLayerImagePath('/atlas/layers/fronteiras.png'))
check('URL http(s)', isLayerImagePath('https://exemplo.com/camada.webp') && isLayerImagePath('http://exemplo.com/camada.png'))
check('rejeita pasta errada', !isLayerImagePath('/img/relevo.webp'))
check('rejeita extensão inválida', !isLayerImagePath('/atlas/layers/relevo.jpg'))
check('rejeita vazio', !isLayerImagePath('') && !isLayerImagePath(null))
check('rejeita javascript:', !isLayerImagePath('javascript:alert(1)'))

console.log('\n== normalização e validação ==')
{
  const n = normalizeLayer({
    name: '  Relevo  ', description: '  Montanhas  ', image: ' /atlas/layers/relevo.webp ',
    opacity: '0.6', defaultVisible: 'true', order: '1',
  })
  check('normaliza campos', n.name === 'Relevo' && n.description === 'Montanhas' && n.image === '/atlas/layers/relevo.webp' && n.opacity === 0.6 && n.defaultVisible === true && n.order === 1, JSON.stringify(n))
  check('booleanos em string', normalizeLayer({ defaultVisible: 'false' }).defaultVisible === false && normalizeLayer({ defaultVisible: '1' }).defaultVisible === true)
  check('renderMode padrão é image', normalizeLayer({}).renderMode === LAYER_RENDER_MODE_IMAGE)
  check('normaliza renderMode relief3d', normalizeLayer({ renderMode: ' RELIEF3D ' }).renderMode === LAYER_RENDER_MODE_RELIEF3D)
  check('renderMode desconhecido vira image', normalizeLayer({ renderMode: 'outro' }).renderMode === LAYER_RENDER_MODE_IMAGE)
  const relief = validateLayer({ name: 'Relevo 3D', image: '/atlas/layers/relevo.webp', renderMode: 'relief3d' })
  check('aceita renderMode relief3d', relief.ok && relief.value.renderMode === LAYER_RENDER_MODE_RELIEF3D, JSON.stringify(relief.errors))
  const badMode = validateLayer({ name: 'X', image: '/atlas/layers/a.webp', renderMode: 'globo' })
  check('rejeita renderMode inválido', !badMode.ok && !!badMode.errors.renderMode, JSON.stringify(badMode.errors))
  check('constantes de renderMode', LAYER_RENDER_MODES.join(',') === 'image,relief3d' && isValidLayerRenderMode('image') && isValidLayerRenderMode('relief3d') && !isValidLayerRenderMode('x'))
  check('isRelief3DLayer', isRelief3DLayer({ renderMode: 'relief3d' }) && !isRelief3DLayer({}) && !isRelief3DLayer({ renderMode: 'image' }))
}
{
  const ok = validateLayer({ name: 'Relevo', image: '/atlas/layers/relevo.webp' })
  check('válido com padrões', ok.ok && ok.value.opacity === 0.7 && ok.value.order === 0 && ok.value.defaultVisible === false, JSON.stringify(ok))
}
{
  const bad = validateLayer({ name: '', image: '' })
  check('exige nome e imagem', !bad.ok && !!bad.errors.name && !!bad.errors.image)
}
{
  const long = validateLayer({ name: 'x'.repeat(LAYER_NAME_MAX + 1), description: 'y'.repeat(LAYER_DESCRIPTION_MAX + 1), image: '/atlas/layers/a.webp' })
  check('limites de texto', !long.ok && !!long.errors.name && !!long.errors.description)
}
{
  const bad = validateLayer({ name: 'X', image: '/outro/x.webp', opacity: 0, order: 1.5 })
  check('rejeita imagem/opacidade/ordem', !bad.ok && !!bad.errors.image && !!bad.errors.opacity && !!bad.errors.order, JSON.stringify(bad.errors))
}
{
  const ok = validateLayer({ name: 'X', image: 'https://exemplo.com/x.webp', opacity: '0.5', order: '10' })
  check('aceita URL e números em string', ok.ok, JSON.stringify(ok.errors))
}

console.log('\n== ordenação e padrões ==')
{
  const layers = [
    { id: 'c', name: 'Rotas', order: 3, defaultVisible: false },
    { id: 'b', name: 'Fronteiras', order: 2, defaultVisible: false },
    { id: 'a', name: 'Relevo', order: 1, defaultVisible: true },
    { id: 'd', name: 'Alpha', order: 2, defaultVisible: true },
  ]
  const sorted = sortLayers(layers)
  check('ordem crescente e nome no empate', sorted.map(l => l.id).join(',') === 'a,d,b,c', sorted.map(l => l.id).join(','))
  check('não muta a lista', layers[0].id === 'c')
  check('defaultVisible ordenado', JSON.stringify(getDefaultActiveLayerIds(layers)) === JSON.stringify(['a', 'd']))
  check('próxima ordem = máx + 1', getNextLayerOrder(layers) === 4)
  check('próxima ordem sem camadas = 1', getNextLayerOrder([]) === 1)
}

console.log('\n== relevo 3D e exclusão mútua ==')
{
  const layers = [
    { id: 'plano', name: 'Relevo', image: '/atlas/layers/relevo.webp', order: 1, defaultVisible: true, renderMode: 'image' },
    { id: 'tresd', name: 'Relevo 3D', image: '/atlas/layers/relevo.webp', order: 1, defaultVisible: true, renderMode: 'relief3d' },
    { id: 'fronteiras', name: 'Fronteiras', image: '/atlas/layers/fronteiras.webp', order: 2, defaultVisible: true },
    { id: 'outra3d', name: 'Outro 3D', image: '/atlas/layers/relevo.webp', order: 3, defaultVisible: false, renderMode: 'relief3d' },
  ]
  const defaults = getDefaultActiveLayerIds(layers)
  check('3D prevalece sobre a plana de mesma imagem', defaults.includes('tresd') && !defaults.includes('plano') && defaults.includes('fronteiras'), defaults.join(','))
  check('plana continua podendo ser ligada', activateLayer(layers, new Set(), 'plano').has('plano'))
  const comPlano = new Set(['plano'])
  check('ligar 3D desliga a plana de mesma imagem', resolveLayerToggle(layers, comPlano, 'tresd').has('tresd') && !resolveLayerToggle(layers, comPlano, 'tresd').has('plano'))
  const com3d = new Set(['tresd', 'fronteiras'])
  const ligouPlano = resolveLayerToggle(layers, com3d, 'plano')
  check('ligar plana desliga a 3D correspondente', ligouPlano.has('plano') && !ligouPlano.has('tresd') && ligouPlano.has('fronteiras'))
  const ligouOutra = resolveLayerToggle(layers, new Set(['plano', 'tresd', 'fronteiras']), 'outra3d')
  check('ligar outra 3D desliga as demais 3D e a plana', ligouOutra.has('outra3d') && !ligouOutra.has('tresd') && !ligouOutra.has('plano') && ligouOutra.has('fronteiras'))
  const desligou = resolveLayerToggle(layers, new Set(['tresd']), 'tresd')
  check('desligar só remove a própria camada', !desligou.has('tresd') && desligou.size === 0)
  const normalizado = normalizeActiveLayerIds(layers, new Set(['plano', 'tresd', 'outra3d', 'sumiu', 'fronteiras']))
  check('normaliza conflitos: maior 3D vence', normalizado.has('outra3d') && !normalizado.has('tresd') && !normalizado.has('plano') && normalizado.has('fronteiras') && !normalizado.has('sumiu'), [...normalizado].join(','))
  const naoMuta = new Set(['plano'])
  resolveLayerToggle(layers, naoMuta, 'tresd')
  check('não muta o Set recebido', naoMuta.size === 1 && naoMuta.has('plano'))
}

console.log('\n== busca ==')
{
  const layers = [
    { id: 'a', name: 'Relevo', description: 'Montanhas e planaltos', image: '/atlas/layers/relevo.webp', order: 1 },
    { id: 'b', name: 'Fronteiras', description: 'Reinos e nações', image: '/atlas/layers/fronteiras.webp', order: 2 },
    { id: 'c', name: 'Rotas Marítimas', description: 'Comércio e navegação', image: '/atlas/layers/rotas-maritimas.webp', order: 3 },
  ]
  check('busca vazia devolve ordenado', filterLayers(layers, '').map(l => l.id).join(',') === 'a,b,c')
  check('busca por nome sem acento', filterLayers(layers, 'maritimas').map(l => l.id).join(',') === 'c')
  check('busca por descrição', filterLayers(layers, 'reinos').map(l => l.id).join(',') === 'b')
  check('busca por arquivo', filterLayers(layers, 'fronteiras.webp').map(l => l.id).join(',') === 'b')
  check('todos os termos casam', filterLayers(layers, 'comercio rotas').map(l => l.id).join(',') === 'c')
  check('sem resultado', filterLayers(layers, 'dragões').length === 0)
}

console.log('')
if (failures > 0) {
  console.log(`${failures} teste(s) falharam.`)
  process.exit(1)
}
console.log('Todos os testes de camadas passaram.')
