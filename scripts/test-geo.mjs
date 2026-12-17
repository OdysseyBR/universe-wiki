// ─── Teste do módulo de geografia do Atlas (shared/geo.js) ───────────────────
// Uso:  node scripts/test-geo.mjs

import {
  MERCATOR_MAX_LAT, PLACE_TYPES, PLACE_TYPE_IDS,
  getPlaceType, normalizePlaceType, placeTypeLabel,
  isValidLatitude, isValidLongitude, isAtlasLatitude, clampLat, normalizeLon,
  latLonToPixel, pixelToLatLon, latLonToMercator, mercatorToLatLon,
  formatLat, formatLon, formatCoordinates,
  normalizeTags, normalizePlace, validatePlace,
  placeMatchesQuery, filterPlaces, countPlacesByType,
  LABEL_SIZES, LABEL_COLORS, LABEL_SIZE_IDS, LABEL_COLOR_IDS,
  getLabelSize, normalizeLabelSize, getLabelColor, normalizeLabelColor,
  normalizeLabel, validateLabel, filterLabels,
  ATLAS_MIN_ZOOM, ATLAS_MAX_ZOOM, normalizeMinZoom, isValidAtlasMinZoom,
} from '../shared/geo.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps

console.log('\n== tipos de pino ==')
check('11 tipos cadastrados', PLACE_TYPES.length === 11, String(PLACE_TYPES.length))
check('ids únicos', new Set(PLACE_TYPE_IDS).size === PLACE_TYPES.length)
check('tipo desconhecido vira outro', normalizePlaceType('castelo-voador') === 'outro')
check('getPlaceType encontra reino', getPlaceType('reino')?.label === 'Reino/Nação')
check('rótulo de tipo', placeTypeLabel('rio') === 'Rio/Lago/Mar')

console.log('\n== coordenadas ==')
check('lat válida', isValidLatitude(-23.5) && isValidLatitude(0) && !isValidLatitude(91))
check('lon válida', isValidLongitude(180) && isValidLongitude(-180) && !isValidLongitude(180.1))
check('lat do atlas limita em Mercator', isAtlasLatitude(85) && !isAtlasLatitude(86))
check('clampLat', clampLat(120) === 90 && clampLat(-120) === -90)
check('normalizeLon 190 → -170', near(normalizeLon(190), -170))
check('normalizeLon -190 → 170', near(normalizeLon(-190), 170))
check('normalizeLon 540 → -180', near(normalizeLon(540), -180))

{
  const p = latLonToPixel(0, 0)
  check('centro da textura', p.x === 4096 && p.y === 2048, JSON.stringify(p))
  const tl = latLonToPixel(90, -180)
  check('canto superior esquerdo', tl.x === 0 && tl.y === 0, JSON.stringify(tl))
  const br = latLonToPixel(-90, 179.999)
  check('canto inferior direito', br.x > 8190 && br.y === 4096, JSON.stringify(br))
  const ll = pixelToLatLon(4096, 2048)
  check('pixel central → 0,0', near(ll.lat, 0) && near(ll.lon, 0), JSON.stringify(ll))
  const rt = pixelToLatLon(p.x, p.y)
  check('ida e volta', near(rt.lat, 0) && near(rt.lon, 0))
}

console.log('\n== Mercator ==')
{
  const eq = latLonToMercator(0, 0)
  check('equador no meio', near(eq.x, 0.5) && near(eq.y, 0.5), JSON.stringify(eq))
  const north = latLonToMercator(MERCATOR_MAX_LAT, 0)
  check('topo Mercator', near(north.y, 0, 1e-5), String(north.y))
  const south = latLonToMercator(-MERCATOR_MAX_LAT, 0)
  check('base Mercator', near(south.y, 1, 1e-5), String(south.y))
  const back = mercatorToLatLon(0.5, 0.5)
  check('Mercator de volta', near(back.lat, 0) && near(back.lon, 0), JSON.stringify(back))
}

console.log('\n== formatação ==')
check('latitude norte', formatLat(12.3456, 2) === '12,35° N', formatLat(12.3456, 2))
check('latitude sul', formatLat(-3.1, 1) === '3,1° S', formatLat(-3.1, 1))
check('longitude leste', formatLon(45.678, 1) === '45,7° L', formatLon(45.678, 1))
check('longitude oeste', formatLon(-45.678, 1) === '45,7° O', formatLon(-45.678, 1))
check('coordenadas completas', formatCoordinates(12.3456, -45.678, 1) === '12,3° N · 45,7° O', formatCoordinates(12.3456, -45.678, 1))

console.log('\n== normalização ==')
check('tags por vírgula, sem duplicatas', JSON.stringify(normalizeTags('Magia, magia,  Reino , ,')) === JSON.stringify(['Magia', 'Reino']))
check('tags em array', JSON.stringify(normalizeTags([' a ', 'A', 'b'])) === JSON.stringify(['a', 'b']))
check('normalização não descarta tags (validação avisa)', normalizeTags(Array.from({ length: 12 }, (_, i) => `t${i}`)).length === 12)
{
  const p = normalizePlace({ name: '  Porto  ', type: 'cidade', lat: '-23.5', lon: '400', tags: 'porto, mar' })
  check('nome aparado', p.name === 'Porto')
  check('lat numérica', p.lat === -23.5)
  check('lon normalizada', p.lon === 40, String(p.lon))
  check('tipo preservado', p.type === 'cidade')
  check('tags normalizadas', JSON.stringify(p.tags) === JSON.stringify(['porto', 'mar']))
}

console.log('\n== validação ==')
{
  const ok = validatePlace({ name: 'Porto Real', type: 'cidade', lat: 12.5, lon: -45.2 })
  check('pino válido', ok.ok, JSON.stringify(ok.errors))
  check('valor normalizado devolvido', ok.value.name === 'Porto Real' && ok.value.lat === 12.5)

  const noName = validatePlace({ type: 'cidade', lat: 0, lon: 0 })
  check('nome obrigatório', !noName.ok && !!noName.errors.name)

  const badLat = validatePlace({ name: 'Polo', lat: 89, lon: 0 })
  check('lat acima do limite do globo', !badLat.ok && !!badLat.errors.lat)

  const badLon = validatePlace({ name: 'Fora', lat: 0, lon: 200 })
  check('lon fora do intervalo é rejeitada', !badLon.ok && !!badLon.errors.lon, JSON.stringify(badLon.errors))

  const emptyLat = validatePlace({ name: 'Vazio', lat: '', lon: '' })
  check('lat/lon vazias são rejeitadas', !emptyLat.ok && !!emptyLat.errors.lat && !!emptyLat.errors.lon, JSON.stringify(emptyLat.errors))

  const badImage = validatePlace({ name: 'Imagem', lat: 0, lon: 0, image: 'ftp://x' })
  check('URL de imagem inválida', !badImage.ok && !!badImage.errors.image)

  const badTags = validatePlace({ name: 'Tags', lat: 0, lon: 0, tags: Array.from({ length: 9 }, (_, i) => `t${i}`) })
  check('tags demais', !badTags.ok && !!badTags.errors.tags)
}

console.log('\n== busca e filtros ==')
const PLACES = [
  { id: '1', name: 'Porto Real', type: 'cidade', lat: 10, lon: 20, description: 'Capital do reino.', tags: ['porto', 'capital'] },
  { id: '2', name: 'Reino de Alfa', type: 'reino', lat: 20, lon: 30, description: 'Um reino próspero.', tags: ['nobreza'] },
  { id: '3', name: 'Floresta Sombria', type: 'floresta', lat: -5, lon: -60, description: 'Mata antiga ao norte de Porto Real.', tags: ['magia'] },
  { id: '4', name: 'Água Clara', type: 'rio', lat: 0, lon: 0, description: 'Rio de águas límpidas.', tags: [] },
]
{
  const byName = filterPlaces(PLACES, { query: 'porto' })
  check('busca por nome', byName[0]?.id === '1', byName.map(p => p.id).join(','))
  const accent = filterPlaces(PLACES, { query: 'agua' })
  check('busca ignora acento', accent[0]?.id === '4', accent.map(p => p.id).join(','))
  const inDesc = filterPlaces(PLACES, { query: 'mata' })
  check('busca na descrição', inDesc.length === 1 && inDesc[0].id === '3')
  const byTag = filterPlaces(PLACES, { query: 'magia' })
  check('busca por tag', byTag.length === 1 && byTag[0].id === '3')
  const byType = filterPlaces(PLACES, { query: 'floresta' })
  check('busca por tipo', byType.length === 1 && byType[0].id === '3')
  const multi = filterPlaces(PLACES, { query: 'porto montanha' })
  check('todos os termos precisam casar', multi.length === 0, multi.map(p => p.id).join(','))
  const alpha = filterPlaces(PLACES)
  check('sem busca fica alfabético', alpha.map(p => p.id).join(',') === '4,3,1,2', alpha.map(p => p.name).join(','))
  const onlyReino = filterPlaces(PLACES, { types: ['reino', 'floresta'] })
  check('filtro por tipos', onlyReino.map(p => p.id).join(',') === '3,2', onlyReino.map(p => p.id).join(','))
  const none = filterPlaces(PLACES, { types: [] })
  check('tipos vazios = nenhum', none.length === 0)
  check('sem filtro de tipo = todos', filterPlaces(PLACES, {}).length === 4)
  const rank = filterPlaces(PLACES, { query: 'porto' })
  check('nome vence descrição', rank[0]?.id === '1' && rank.length === 2, rank.map(p => p.id).join(','))
  check('pontuação null quando não casa', placeMatchesQuery(PLACES[0], 'xyz') === null)
}

console.log('\n== textos do mapa (labels) ==')
{
  check('3 tamanhos', LABEL_SIZES.length === 3 && LABEL_SIZE_IDS.join(',') === 'small,medium,large')
  check('3 cores', LABEL_COLORS.length === 3 && LABEL_COLOR_IDS.join(',') === 'claro,dourado,azul')
  check('tamanho desconhecido vira medium', normalizeLabelSize('gigante') === 'medium')
  check('cor desconhecida vira claro', normalizeLabelColor('rosa') === 'claro')
  check('getLabelSize acha large', getLabelSize('large')?.px === 21)
  check('getLabelColor acha dourado', getLabelColor('dourado')?.value === '#e8c45c')

  const l = normalizeLabel({ text: '  Mar de Vaha  ', size: 'large', color: 'azul', lat: '-10.5', lon: '400' })
  check('texto aparado', l.text === 'Mar de Vaha')
  check('tamanho preservado', l.size === 'large')
  check('cor preservada', l.color === 'azul')
  check('lat numérica', l.lat === -10.5)
  check('lon normalizada', l.lon === 40, String(l.lon))

  const okLabel = validateLabel({ text: 'Mar de Vaha', lat: 10, lon: 20 })
  check('texto válido', okLabel.ok, JSON.stringify(okLabel.errors))
  check('padrões aplicados', okLabel.value.size === 'medium' && okLabel.value.color === 'claro')

  const noText = validateLabel({ text: '   ', lat: 0, lon: 0 })
  check('texto obrigatório', !noText.ok && !!noText.errors.text)

  const longText = validateLabel({ text: 'x'.repeat(121), lat: 0, lon: 0 })
  check('texto longo demais', !longText.ok && !!longText.errors.text)

  const labelBadLat = validateLabel({ text: 'Polo', lat: 89, lon: 0 })
  check('lat acima do limite do globo', !labelBadLat.ok && !!labelBadLat.errors.lat)

  const labelBadLon = validateLabel({ text: 'Fora', lat: 0, lon: 200 })
  check('lon fora do intervalo é rejeitada', !labelBadLon.ok && !!labelBadLon.errors.lon)

  const labelEmptyCoords = validateLabel({ text: 'Sem posição', lat: '', lon: '' })
  check('lat/lon vazias são rejeitadas', !labelEmptyCoords.ok && !!labelEmptyCoords.errors.lat && !!labelEmptyCoords.errors.lon)

  const LABELS = [
    { id: '1', text: 'Mar de Vaha', lat: 0, lon: 0 },
    { id: '2', text: 'Terras Áridas', lat: 10, lon: 10 },
    { id: '3', text: 'Reino de Alfa', lat: 20, lon: 20 },
  ]
  const byLabelText = filterLabels(LABELS, 'vaha')
  check('busca por texto', byLabelText.length === 1 && byLabelText[0].id === '1')
  const labelAccent = filterLabels(LABELS, 'aridas')
  check('busca ignora acento', labelAccent.length === 1 && labelAccent[0].id === '2')
  const labelMulti = filterLabels(LABELS, 'reino alfa')
  check('todos os termos precisam casar', labelMulti.length === 1 && labelMulti[0].id === '3')
  const labelNone = filterLabels(LABELS, 'dragão')
  check('sem resultado', labelNone.length === 0)
  const labelAlpha = filterLabels(LABELS)
  check('ordem alfabética pt-BR', labelAlpha.map(l => l.id).join(',') === '1,3,2', labelAlpha.map(l => l.text).join(','))
}

console.log('\n== zoom mínimo opcional (minZoom) ==')
{
  check('limites do atlas', ATLAS_MIN_ZOOM === 0.65 && ATLAS_MAX_ZOOM === 7)
  check('vazio vira automático (null)', normalizeMinZoom('') === null && normalizeMinZoom(null) === null && normalizeMinZoom(undefined) === null)
  check('número vira décimo', normalizeMinZoom('2.84') === 2.8)
  check('valor mínimo aceito', isValidAtlasMinZoom(0.65) && normalizeMinZoom(0.65) === 0.7)
  check('valor máximo aceito', isValidAtlasMinZoom(7) && normalizeMinZoom(7) === 7)
  check('fora do intervalo é rejeitado', !isValidAtlasMinZoom(0.5) && !isValidAtlasMinZoom(7.5) && !isValidAtlasMinZoom('x'))

  const placeAuto = validatePlace({ name: 'Cidade', type: 'cidade', lat: 0, lon: 0 })
  check('pino sem minZoom fica automático', placeAuto.ok && placeAuto.value.minZoom === null)

  const placeManual = validatePlace({ name: 'Cidade', type: 'cidade', lat: 0, lon: 0, minZoom: '2.5' })
  check('pino com minZoom manual', placeManual.ok && placeManual.value.minZoom === 2.5)

  const placeBad = validatePlace({ name: 'Cidade', type: 'cidade', lat: 0, lon: 0, minZoom: 9 })
  check('pino com minZoom fora do intervalo falha', !placeBad.ok && !!placeBad.errors.minZoom)

  const labelAuto = validateLabel({ text: 'Mar', lat: 0, lon: 0 })
  check('texto sem minZoom fica automático', labelAuto.ok && labelAuto.value.minZoom === null)

  const labelManual = validateLabel({ text: 'Mar', lat: 0, lon: 0, minZoom: 1.7 })
  check('texto com minZoom manual', labelManual.ok && labelManual.value.minZoom === 1.7)

  const labelBad = validateLabel({ text: 'Mar', lat: 0, lon: 0, minZoom: 0.2 })
  check('texto com minZoom fora do intervalo falha', !labelBad.ok && !!labelBad.errors.minZoom)
}

console.log('\n== contagem por tipo ==')
{
  const counts = countPlacesByType(PLACES)
  check('conta cidade', counts.cidade === 1)
  check('conta reino', counts.reino === 1)
  check('conta floresta', counts.floresta === 1)
  check('conta rio', counts.rio === 1)
  check('conta tipo sem pino', counts.montanha === 0)
  check('todos os tipos presentes', PLACE_TYPE_IDS.every(id => counts[id] !== undefined))
}

console.log(failures ? `\n${failures} falha(s).\n` : '\nTodos os testes passaram.\n')
process.exit(failures ? 1 : 0)
