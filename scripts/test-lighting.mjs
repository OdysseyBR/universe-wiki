// ─── Teste da iluminação do Atlas (src/lib/atlasLighting.js) ────────────────
// Uso:  node scripts/test-lighting.mjs

import {
  ATLAS_LIGHT_DIRECTION, ATLAS_LIGHT_OFFSET, ATLAS_LIGHTING_DEFAULTS,
  normalize3, mapLightPositionFor, multiplyMat4, invertMat4, computeViewModel,
  computeGlobeScreen, createSphereMesh, createAtlasLightingLayer,
  ATLAS_LIGHTING_LAYER_ID,
} from '../src/lib/atlasLighting.js'

let failures = 0
function check(name, cond, extra = '') {
  if (cond) console.log(`  ok   ${name}`)
  else { failures += 1; console.log(`  FALHA ${name}${extra ? ` — ${extra}` : ''}`) }
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps
const close3 = (a, b, eps = 1e-6) => a.every((v, i) => approx(v, b[i], eps))

// Mesma conversão do MapLibre: `sphericalToCartesian` + negação do `getSunPos`.
function sunFromMapLight([radius, azimuth, polar]) {
  const a = (azimuth + 90) * Math.PI / 180
  const p = polar * Math.PI / 180
  const cartesian = [
    radius * Math.cos(a) * Math.sin(p),
    radius * Math.sin(a) * Math.sin(p),
    radius * Math.cos(p),
  ]
  return normalize3(cartesian.map(v => -v))
}

console.log('\n== vetor de luz ==')
{
  const dir = normalize3(ATLAS_LIGHT_OFFSET)
  check('comprimento unitário', approx(Math.hypot(...dir), 1))
  check('luz à esquerda da câmera (x < 0)', dir[0] < 0)
  check('luz acima da câmera (y > 0)', dir[1] > 0)
  check('luz próxima da câmera (z > 0)', dir[2] > 0.8)
  check('vetor zero não quebra', close3(normalize3([0, 0, 0]), [0, 0, 1]))
}

console.log('\n== light.position do MapLibre ==')
{
  const position = mapLightPositionFor(ATLAS_LIGHT_DIRECTION)
  check('raio padrão 1,15', position[0] === 1.15)
  check('azimute e polar finitos', Number.isFinite(position[1]) && Number.isFinite(position[2]))
  check('setor polar além de 90° (sol do lado da câmera)', position[2] > 90 && position[2] < 180)
  check('ida e volta igual ao vetor de luz', close3(sunFromMapLight(position), ATLAS_LIGHT_DIRECTION))
  const custom = normalize3([0.4, -0.2, 0.9])
  check('ida e volta com outra direção', close3(sunFromMapLight(mapLightPositionFor(custom, 1.4)), custom))
}

console.log('\n== matrizes ==')
{
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  const a = [1.2, 0.3, -0.2, 0.1, -0.4, 1.5, 0.25, -0.15, 0.2, -0.1, 2.0, 0.3, 0.7, -1.3, 0.5, 1.0]
  const product = multiplyMat4(a, identity)
  check('multiplicação por identidade', Array.from(product).every((v, i) => approx(v, a[i])))
  const inverse = invertMat4(a)
  const id = multiplyMat4(a, inverse)
  check('inversa × original = identidade', Array.from(id).every((v, i) => approx(v, i % 5 === 0 ? 1 : 0)))
  check('matriz singular devolve null', invertMat4(new Float64Array(16)) === null)

  // P = identidade, VP = translação: P⁻¹·VP = VP.
  const translation = new Float64Array(identity)
  translation[12] = 3
  translation[13] = -2
  translation[14] = -8
  const view = computeViewModel(identity, translation)
  check('P⁻¹·VP com P identidade', Array.from(view).every((v, i) => approx(v, translation[i])))
  check('P⁻¹·VP com projeção simples', (() => {
    const projection = new Float64Array(identity)
    projection[0] = 2
    projection[5] = 2
    projection[10] = 1.2
    projection[11] = -1
    projection[14] = -0.2
    projection[15] = 0
    const mvp = multiplyMat4(projection, translation)
    const result = computeViewModel(projection, mvp)
    return result && Array.from(result).every((v, i) => approx(v, translation[i], 1e-5))
  })())
}

console.log('\n== malha da esfera ==')
{
  const mesh = createSphereMesh(8, 16)
  check('vértices esperados', mesh.positions.length === (8 + 1) * (16 + 1) * 3)
  check('índices esperados', mesh.indexCount === 8 * 16 * 6 && mesh.indices.length === mesh.indexCount)
  let unit = true
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const len = Math.hypot(mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2])
    if (!approx(len, 1, 1e-5)) { unit = false; break }
  }
  check('todos os vértices na esfera unitária', unit)

  // Frente anti-horária: a normal geométrica de cada triângulo aponta para fora.
  let badWinding = 0
  for (let i = 0; i < mesh.indexCount; i += 3) {
    const ia = mesh.indices[i] * 3
    const ib = mesh.indices[i + 1] * 3
    const ic = mesh.indices[i + 2] * 3
    const p = [mesh.positions[ia], mesh.positions[ia + 1], mesh.positions[ia + 2]]
    const q = [mesh.positions[ib], mesh.positions[ib + 1], mesh.positions[ib + 2]]
    const r = [mesh.positions[ic], mesh.positions[ic + 1], mesh.positions[ic + 2]]
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
    const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const centroid = [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3, (p[2] + q[2] + r[2]) / 3]
    const area2 = Math.hypot(...normal)
    if (area2 < 1e-10) continue // triângulos degenerados nos polos
    if (normal[0] * centroid[0] + normal[1] * centroid[1] + normal[2] * centroid[2] <= 0) badWinding += 1
  }
  check('triângulos com frente para fora', badWinding === 0)

  // Máscara de sombra do shader (mesma fórmula do GLSL): o centro e o lado
  // esquerdo ficam em dia pleno e a sombra cresce para a direita/baixo-direita.
  const smoothstep = (edge0, edge1, x) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
    return t * t * (3 - 2 * t)
  }
  const shadeAt = (x, y, z) => {
    const ndl = x * ATLAS_LIGHT_DIRECTION[0] + y * ATLAS_LIGHT_DIRECTION[1] + z * ATLAS_LIGHT_DIRECTION[2]
    const { shadow, shadowDay, shadowNight } = ATLAS_LIGHTING_DEFAULTS
    return shadow * (1 - smoothstep(shadowNight, shadowDay, ndl))
  }
  check('centro visível em dia pleno', shadeAt(0, 0, 1) === 0)
  check('borda esquerda segue em dia', shadeAt(-0.9, 0, 0.436) === 0)
  check('borda direita recebe sombra', shadeAt(0.9, 0, 0.436) > 0.4)
  check('sombra cai para baixo-direita', shadeAt(0.6, -0.6, 0.53) > shadeAt(-0.6, 0.6, 0.53))
  check('sombra máxima limitada ao parâmetro', shadeAt(0.9, -0.4, 0.1) <= ATLAS_LIGHTING_DEFAULTS.shadow + 1e-9)
  check('parâmetros de sombra ordenados (noite < dia)', ATLAS_LIGHTING_DEFAULTS.shadowNight < ATLAS_LIGHTING_DEFAULTS.shadowDay)
  check('brilho de borda positivo', ATLAS_LIGHTING_DEFAULTS.rim > 0 && ATLAS_LIGHTING_DEFAULTS.rimHalo > 0)
}

console.log('\n== projeção do globo na tela (halo) ==')
{
  const f = 1 / Math.tan((45 * Math.PI / 180) / 2)
  const width = 1000, height = 800
  // Projeção perspectiva do MapLibre (perspectiveNO): f/aspect em X, f em Y.
  const projection = new Float64Array([
    f / (width / height), 0, 0, 0,
    0, f, 0, 0,
    0, 0, (100 + 0.1) / (0.1 - 100), -1,
    0, 0, (2 * 100 * 0.1) / (0.1 - 100), 0,
  ])
  const viewModel = new Float64Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, -5, 1,
  ])
  const screen = computeGlobeScreen(projection, viewModel, width, height)
  check('centro no meio da tela', screen && approx(screen.centerX, width / 2, 1e-9) && approx(screen.centerY, height / 2, 1e-9))
  // sin(alpha) = R/d = 1/5 → tan(alpha) = 1 / sqrt(24); foco em pixels = f·H/2.
  const expected = 0.5 * f * height / Math.sqrt(24)
  check('raio aparente do globo', screen && approx(screen.radiusPx, expected, 1e-9), screen ? `obtido ${screen.radiusPx}, esperado ${expected}` : 'null')
  check('câmera dentro do globo devolve null', computeGlobeScreen(projection, new Float64Array([
    1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -0.5, 1,
  ]), width, height) === null)
}

console.log('\n== camada custom ==')
{
  const layer = createAtlasLightingLayer()
  check('id e tipo da camada', layer.id === ATLAS_LIGHTING_LAYER_ID && layer.type === 'custom' && layer.renderingMode === '3d')
}

console.log('')
if (failures > 0) {
  console.log(`${failures} teste(s) falharam.`)
  process.exit(1)
}
console.log('Todos os testes de iluminação passaram.')
