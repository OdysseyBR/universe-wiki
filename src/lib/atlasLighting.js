// ─── Iluminação do globo do Atlas (MapLibre) ────────────────────────────────
// O globo é iluminado como se o sol estivesse junto à câmera, um pouco acima
// e à esquerda: o lado visível fica sempre de dia e a sombra suave aparece na
// borda direita/baixo-direita, acompanhando o movimento do planeta.
//
// A luz é aplicada por uma camada `custom` do MapLibre (`atlas-lighting`)
// desenhada sobre o globo com a mesma matriz da esfera. O shader escurece o
// que está no framebuffer (preto com alfa pré-multiplicado), então textura e
// camadas raster recebem a mesma iluminação; pinos e textos HTML ficam por
// cima, sempre legíveis. Um segundo traço aditivo, em espaço de tela,
// desenha o brilho de atmosfera na silhueta, mais forte do lado do sol. A
// atmosfera nativa do MapLibre fica desligada no estilo para não lavar o mapa.
//
// Na mesma passada da sombra entra o espalhamento atmosférico interno
// (Rayleigh azul mais forte na borda e no lado do dia + Mie quente perto do
// sol), espelhando `atmosphereScattering` de shared/atlasAtmosphere.js.

import { ATLAS_SCATTERING_DEFAULTS } from '../../shared/atlasAtmosphere.js'

export const ATLAS_LIGHTING_LAYER_ID = 'atlas-lighting'

// Direção da luz em espaço de câmera (x direita, y cima, z para a câmera).
// O deslocamento para a esquerda/cima joga a sombra para a direita/baixo.
export const ATLAS_LIGHT_OFFSET = [-0.38, 0.30, 1]

export const ATLAS_LIGHTING_DEFAULTS = Object.freeze({
  shadow: 0.66,       // intensidade máxima da sombra no lado oposto ao sol
  shadowDay: 0.62,    // acima deste dot(n, luz) o globo fica em dia pleno
  shadowNight: -0.28, // abaixo deste dot(n, luz) a sombra atinge o máximo
  limb: 0.16,         // escurecimento discreto em toda a borda do globo
  edgeFade: 0.10,     // suaviza a silhueta (evita franja fora do globo)
  rim: 0.45,          // brilho de atmosfera na borda (0 desliga)
  rimHalo: 0.09,      // largura do halo externo, em raios do globo
  rimInner: 0.04,     // largura do brilho para dentro da silhueta, em raios
  rimColor: [0.55, 0.72, 1.0], // azul claro, como poeira atmosférica
  scatter: 0.6,       // ganho do espalhamento interno sobre o disco (0 desliga)
})

export function normalize3(vector) {
  const [x, y, z] = vector
  const length = Math.hypot(x, y, z)
  if (!length) return [0, 0, 1]
  return [x / length, y / length, z / length]
}

export const ATLAS_LIGHT_DIRECTION = normalize3(ATLAS_LIGHT_OFFSET)

// Converte o vetor de luz (espaço de câmera, apontando para o sol) para o
// `light.position` do MapLibre ([raio, azimute°, polar°]), cuja convenção é
// a de `sphericalToCartesian` do estilo — o MapLibre nega o vetor resultante
// ao calcular a posição do sol na atmosfera. `anchor: 'viewport'` mantém a
// luz presa à câmera.
export function mapLightPositionFor(direction, radius = 1.15) {
  const [dx, dy, dz] = normalize3(direction)
  const sx = -dx
  const sy = -dy
  const sz = -dz
  const cosPolar = Math.max(-1, Math.min(1, sz))
  const polar = Math.acos(cosPolar)
  const sinPolar = Math.sin(polar)
  const azimuth = sinPolar > 1e-6
    ? (Math.atan2(sy, sx) - Math.PI / 2) * 180 / Math.PI
    : 0
  const azimuthDeg = ((azimuth % 360) + 360) % 360
  return [radius, azimuthDeg, polar * 180 / Math.PI]
}

// ─── Álgebra de matrizes (coluna-maior, como o WebGL) ───────────────────────

export function multiplyMat4(a, b) {
  const out = new Float64Array(16)
  for (let column = 0; column < 4; column += 1) {
    const b0 = b[column * 4]
    const b1 = b[column * 4 + 1]
    const b2 = b[column * 4 + 2]
    const b3 = b[column * 4 + 3]
    for (let row = 0; row < 4; row += 1) {
      out[column * 4 + row] = a[row] * b0 + a[4 + row] * b1 + a[8 + row] * b2 + a[12 + row] * b3
    }
  }
  return out
}

export function invertMat4(a) {
  const out = new Float64Array(16)
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3]
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7]
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11]
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15]

  const b00 = a00 * a11 - a01 * a10
  const b01 = a00 * a12 - a02 * a10
  const b02 = a00 * a13 - a03 * a10
  const b03 = a01 * a12 - a02 * a11
  const b04 = a01 * a13 - a03 * a11
  const b05 = a02 * a13 - a03 * a12
  const b06 = a20 * a31 - a21 * a30
  const b07 = a20 * a32 - a22 * a30
  const b08 = a20 * a33 - a23 * a30
  const b09 = a21 * a32 - a22 * a31
  const b10 = a21 * a33 - a23 * a31
  const b11 = a22 * a33 - a23 * a32

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06
  if (!det) return null
  det = 1.0 / det

  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det

  return out
}

// A matriz de visão do globo é P⁻¹ · VP: leva a esfera unitária local até o
// espaço da câmera, onde a luz é definida.
export function computeViewModel(projectionMatrix, modelViewProjectionMatrix) {
  const inverseProjection = invertMat4(projectionMatrix)
  if (!inverseProjection) return null
  return multiplyMat4(inverseProjection, modelViewProjectionMatrix)
}

// ─── Malha da esfera ────────────────────────────────────────────────────────
// Esfera unitária centrada na origem, com triângulos em ordem anti-horária
// vistos de fora (frente). O MapLibre aplica a mesma matriz do globo.

export function createSphereMesh(latSegments = 64, lonSegments = 128) {
  const rows = latSegments + 1
  const cols = lonSegments + 1
  const positions = new Float32Array(rows * cols * 3)
  let offset = 0
  for (let iy = 0; iy < rows; iy += 1) {
    const phi = -Math.PI / 2 + Math.PI * (iy / latSegments)
    const cosPhi = Math.cos(phi)
    const sinPhi = Math.sin(phi)
    for (let ix = 0; ix < cols; ix += 1) {
      const theta = 2 * Math.PI * (ix / lonSegments)
      positions[offset] = cosPhi * Math.cos(theta)
      positions[offset + 1] = sinPhi
      positions[offset + 2] = cosPhi * Math.sin(theta)
      offset += 3
    }
  }

  const indices = new Uint16Array(latSegments * lonSegments * 6)
  let index = 0
  for (let iy = 0; iy < latSegments; iy += 1) {
    for (let ix = 0; ix < lonSegments; ix += 1) {
      const a = iy * cols + ix
      const b = (iy + 1) * cols + ix
      const c = (iy + 1) * cols + ix + 1
      const d = iy * cols + ix + 1
      indices[index] = a
      indices[index + 1] = b
      indices[index + 2] = c
      indices[index + 3] = a
      indices[index + 4] = c
      indices[index + 5] = d
      index += 6
    }
  }

  return { positions, indices, indexCount: indices.length }
}

// ─── Shaders ────────────────────────────────────────────────────────────────

const VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 a_pos;

uniform mat4 u_mvp;        // esfera unitária local -> clip (matriz do globo)
uniform mat4 u_view_model; // esfera unitária local -> espaço da câmera

out vec3 v_view_normal;

void main() {
  v_view_normal = mat3(u_view_model) * a_pos;
  gl_Position = u_mvp * vec4(a_pos, 1.0);
}
`

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 v_view_normal;

uniform vec3 u_light_dir; // espaço da câmera: da superfície para o sol
uniform float u_shadow;
uniform float u_shadow_day;
uniform float u_shadow_night;
uniform float u_limb;
uniform float u_edge_fade;
uniform float u_scatter;
uniform float u_haze;
uniform vec3 u_rayleigh_color;
uniform vec3 u_warm_color;
uniform float u_forward;
uniform float u_mie_g;

out vec4 fragColor;

// Fase de Mie (Henyey-Greenstein normalizada em 0..1), como em
// shared/atlasAtmosphere.js (mieForwardScatter).
float mieForward(float cosTheta, float g) {
  float gg = clamp(g, 0.0, 0.95);
  float denom = max(1e-4, 1.0 + gg * gg - 2.0 * gg * cosTheta);
  float phase = (1.0 - gg * gg) / (denom * sqrt(denom));
  return clamp(phase / 5.8, 0.0, 1.0);
}

void main() {
  vec3 n = normalize(v_view_normal);
  float ndl = dot(n, u_light_dir);
  float nz = clamp(n.z, 0.0, 1.0);

  // O centro e o lado esquerdo (voltados para o sol) ficam em dia pleno; a
  // sombra cresce em direção à borda direita/baixo-direita e é suave.
  float shade = u_shadow * (1.0 - smoothstep(u_shadow_night, u_shadow_day, ndl));

  // Escurecimento de borda em toda a circunferência, dando volume à esfera.
  float limb = u_limb * pow(1.0 - nz, 3.0);

  float alpha = clamp(shade + limb, 0.0, 0.9);
  // Suaviza a silhueta para a sombra não vazar fora do globo.
  float edgeFade = smoothstep(0.0, u_edge_fade, nz);
  alpha *= edgeFade;

  // Espalhamento interno (mesmas fórmulas de atmosphereScattering): Rayleigh
  // azul mais forte na borda e no lado do dia, Mie quente perto do sol.
  float cosT = clamp(ndl, -1.0, 1.0);
  float edge = 1.0 - nz;
  float day = 0.25 + 0.75 * smoothstep(-0.35, 0.55, cosT);
  float rayleigh = u_haze * (0.35 + 0.65 * day) * (0.45 + 1.95 * pow(edge, 2.4));
  float mie = u_forward * mieForward(cosT, u_mie_g) * (0.45 + 0.55 * edge);
  vec3 scatter = (u_rayleigh_color * rayleigh + u_warm_color * mie) * u_scatter * edgeFade;

  // Preto com alfa pré-multiplicado (multiplica a cor do globo por 1 - alpha)
  // + o espalhamento aditivo já pré-multiplicado.
  fragColor = vec4(scatter, alpha);
}
`

// Halo de atmosfera em espaço de tela: um triângulo cobre o viewport inteiro
// e o fragmento calcula a distância até o centro do globo, sem depender da
// malha 3D nem do buffer de profundidade.
const GLOW_VERTEX_SHADER = `#version 300 es
precision highp float;

void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`

const GLOW_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec2 u_center;    // centro do globo, em pixels do framebuffer
uniform float u_radius;   // raio aparente do globo, em pixels
uniform vec2 u_light_xy;  // direção do sol no plano da tela (y para cima)
uniform float u_halo;     // largura do halo externo (em raios do globo)
uniform float u_inner;    // largura do brilho interno (em raios do globo)
uniform float u_rim;
uniform vec3 u_rim_color;

out vec4 fragColor;

void main() {
  vec2 d = gl_FragCoord.xy - u_center;
  float dist = length(d);
  float r = dist / u_radius;
  if (r > 1.0 + u_halo) discard;

  // Faixa centrada na silhueta (r = 1): some suavemente para fora e para
  // dentro, formando um halo de atmosfera sem borda dura.
  float outer = 1.0 - smoothstep(1.0, 1.0 + u_halo, r);
  float inner = smoothstep(1.0 - u_inner, 1.0, r);
  float band = outer * inner;

  // O lado voltado para o sol brilha mais; o lado da sombra quase não tem halo.
  vec2 dir = d / max(dist, 1e-4);
  float side = smoothstep(-0.6, 0.9, dot(dir, u_light_xy));
  float glow = u_rim * band * (0.25 + 0.75 * side);
  if (glow <= 0.001) discard;

  fragColor = vec4(u_rim_color, glow);
}
`

function compileShader(gl, type, source) {
  const shader = gl.createShader(type)
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'erro desconhecido'
    gl.deleteShader(shader)
    throw new Error(`shader de iluminação: ${info}`)
  }
  return shader
}

function createProgram(gl, vertexSource = VERTEX_SHADER, fragmentSource = FRAGMENT_SHADER) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource)
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource)
  const program = gl.createProgram()
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || 'erro desconhecido'
    gl.deleteProgram(program)
    throw new Error(`programa de iluminação: ${info}`)
  }
  return program
}

// ─── Camada custom do MapLibre ──────────────────────────────────────────────

// Projeta o centro e o raio aparente do globo (em pixels do framebuffer) a
// partir da matriz de visão e da projeção. Usado pelo halo em espaço de tela.
export function computeGlobeScreen(projectionMatrix, viewModel, width, height) {
  const w = viewModel[15] || 1
  const cx = viewModel[12] / w
  const cy = viewModel[13] / w
  const cz = viewModel[14] / w
  const radius = Math.hypot(viewModel[0], viewModel[1], viewModel[2]) / Math.abs(w)
  const distance = -cz
  if (!(radius > 0) || !(distance > radius)) return null

  const clipX = projectionMatrix[0] * cx + projectionMatrix[4] * cy + projectionMatrix[8] * cz + projectionMatrix[12]
  const clipY = projectionMatrix[1] * cx + projectionMatrix[5] * cy + projectionMatrix[9] * cz + projectionMatrix[13]
  const clipW = projectionMatrix[3] * cx + projectionMatrix[7] * cy + projectionMatrix[11] * cz + projectionMatrix[15]
  if (!(clipW > 0)) return null

  const centerX = ((clipX / clipW) * 0.5 + 0.5) * width
  const centerY = ((clipY / clipW) * 0.5 + 0.5) * height
  // O foco em pixels é o mesmo nos dois eixos; usa a média por segurança.
  const focal = 0.25 * (
    Math.abs(projectionMatrix[0]) * width + Math.abs(projectionMatrix[5]) * height
  )
  const tanAlpha = radius / Math.sqrt(distance * distance - radius * radius)
  return { centerX, centerY, radiusPx: focal * tanAlpha }
}

export function createAtlasLightingLayer(options = {}) {
  const shadow = options.shadow ?? ATLAS_LIGHTING_DEFAULTS.shadow
  const shadowDay = options.shadowDay ?? ATLAS_LIGHTING_DEFAULTS.shadowDay
  const shadowNight = options.shadowNight ?? ATLAS_LIGHTING_DEFAULTS.shadowNight
  const limb = options.limb ?? ATLAS_LIGHTING_DEFAULTS.limb
  const edgeFade = options.edgeFade ?? ATLAS_LIGHTING_DEFAULTS.edgeFade
  const rim = options.rim ?? ATLAS_LIGHTING_DEFAULTS.rim
  const rimHalo = options.rimHalo ?? ATLAS_LIGHTING_DEFAULTS.rimHalo
  const rimInner = options.rimInner ?? ATLAS_LIGHTING_DEFAULTS.rimInner
  const rimColor = options.rimColor ?? ATLAS_LIGHTING_DEFAULTS.rimColor
  const scatter = options.scatter ?? ATLAS_LIGHTING_DEFAULTS.scatter
  const scattering = ATLAS_SCATTERING_DEFAULTS
  const lightDirection = normalize3(options.lightDirection ?? ATLAS_LIGHT_DIRECTION)
  const lightDirArray = new Float32Array(lightDirection)
  const rimColorArray = new Float32Array(rimColor)
  const rayleighColorArray = new Float32Array(scattering.rayleighColor)
  const warmColorArray = new Float32Array(scattering.warmColor)
  // Direção do sol no plano da tela (x direita, y para cima), normalizada.
  const lightXY = normalize3([lightDirection[0], lightDirection[1], 0])
  const lightXYArray = new Float32Array([lightXY[0] || 0, lightXY[1] || 1])

  let program = null
  let uniforms = null
  let glowProgram = null
  let glowUniforms = null
  let vertexArray = null
  let vertexBuffer = null
  let indexBuffer = null
  let indexCount = 0

  function cleanup(gl) {
    if (vertexArray) gl.deleteVertexArray(vertexArray)
    if (vertexBuffer) gl.deleteBuffer(vertexBuffer)
    if (indexBuffer) gl.deleteBuffer(indexBuffer)
    if (program) gl.deleteProgram(program)
    if (glowProgram) gl.deleteProgram(glowProgram)
    vertexArray = null
    vertexBuffer = null
    indexBuffer = null
    program = null
    uniforms = null
    glowProgram = null
    glowUniforms = null
  }

  return {
    id: ATLAS_LIGHTING_LAYER_ID,
    type: 'custom',
    renderingMode: '3d',

    onAdd(map, gl) {
      try {
        program = createProgram(gl)
        uniforms = {
          mvp: gl.getUniformLocation(program, 'u_mvp'),
          viewModel: gl.getUniformLocation(program, 'u_view_model'),
          lightDir: gl.getUniformLocation(program, 'u_light_dir'),
          shadow: gl.getUniformLocation(program, 'u_shadow'),
          shadowDay: gl.getUniformLocation(program, 'u_shadow_day'),
          shadowNight: gl.getUniformLocation(program, 'u_shadow_night'),
          limb: gl.getUniformLocation(program, 'u_limb'),
          edgeFade: gl.getUniformLocation(program, 'u_edge_fade'),
          scatter: gl.getUniformLocation(program, 'u_scatter'),
          haze: gl.getUniformLocation(program, 'u_haze'),
          rayleighColor: gl.getUniformLocation(program, 'u_rayleigh_color'),
          warmColor: gl.getUniformLocation(program, 'u_warm_color'),
          forward: gl.getUniformLocation(program, 'u_forward'),
          mieG: gl.getUniformLocation(program, 'u_mie_g'),
        }

        if (rim > 0) {
          glowProgram = createProgram(gl, GLOW_VERTEX_SHADER, GLOW_FRAGMENT_SHADER)
          glowUniforms = {
            center: gl.getUniformLocation(glowProgram, 'u_center'),
            radius: gl.getUniformLocation(glowProgram, 'u_radius'),
            lightXY: gl.getUniformLocation(glowProgram, 'u_light_xy'),
            halo: gl.getUniformLocation(glowProgram, 'u_halo'),
            inner: gl.getUniformLocation(glowProgram, 'u_inner'),
            rim: gl.getUniformLocation(glowProgram, 'u_rim'),
            rimColor: gl.getUniformLocation(glowProgram, 'u_rim_color'),
          }
        }

        const mesh = createSphereMesh()
        indexCount = mesh.indexCount

        vertexArray = gl.createVertexArray()
        gl.bindVertexArray(vertexArray)

        vertexBuffer = gl.createBuffer()
        gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer)
        gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW)
        gl.enableVertexAttribArray(0)
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)

        indexBuffer = gl.createBuffer()
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)

        gl.bindVertexArray(null)
      } catch (error) {
        console.error('Atlas: falha ao preparar a iluminação do globo.', error)
        cleanup(gl)
      }
    },

    render(gl, args) {
      if (!program || !uniforms) return
      // Só desenha quando o MapLibre está realmente renderizando o globo.
      const transition = args?.defaultProjectionData?.projectionTransition
      if (transition != null && transition <= 0.001) return

      const mvp = args.modelViewProjectionMatrix
      const projection = args.projectionMatrix
      if (!mvp || !projection) return
      const viewModel = computeViewModel(projection, mvp)
      if (!viewModel) return

      // A camada cobre só o hemisfério frontal com a mesma geometria do globo;
      // sem teste de profundidade para não brigar com o z do raster.
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.STENCIL_TEST)
      gl.enable(gl.CULL_FACE)
      gl.cullFace(gl.BACK)
      gl.frontFace(gl.CCW)
      gl.enable(gl.BLEND)

      // 1ª passada: sombra multiplicativa sobre o globo já desenhado.
      gl.useProgram(program)
      gl.bindVertexArray(vertexArray)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.uniformMatrix4fv(uniforms.mvp, false, new Float32Array(mvp))
      gl.uniformMatrix4fv(uniforms.viewModel, false, new Float32Array(viewModel))
      gl.uniform3fv(uniforms.lightDir, lightDirArray)
      gl.uniform1f(uniforms.shadow, shadow)
      gl.uniform1f(uniforms.shadowDay, shadowDay)
      gl.uniform1f(uniforms.shadowNight, shadowNight)
      gl.uniform1f(uniforms.limb, limb)
      gl.uniform1f(uniforms.edgeFade, edgeFade)
      gl.uniform1f(uniforms.scatter, scatter)
      gl.uniform1f(uniforms.haze, scattering.haze)
      gl.uniform3fv(uniforms.rayleighColor, rayleighColorArray)
      gl.uniform3fv(uniforms.warmColor, warmColorArray)
      gl.uniform1f(uniforms.forward, scattering.forward)
      gl.uniform1f(uniforms.mieG, scattering.mieG)
      gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0)
      gl.bindVertexArray(null)

      // 2ª passada: halo de atmosfera aditivo em espaço de tela.
      if (glowProgram && glowUniforms) {
        const width = gl.drawingBufferWidth
        const height = gl.drawingBufferHeight
        const screen = computeGlobeScreen(projection, viewModel, width, height)
        if (screen) {
          gl.useProgram(glowProgram)
          gl.bindVertexArray(vertexArray)
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE)
          gl.uniform2f(glowUniforms.center, screen.centerX, screen.centerY)
          gl.uniform1f(glowUniforms.radius, screen.radiusPx)
          gl.uniform2fv(glowUniforms.lightXY, lightXYArray)
          gl.uniform1f(glowUniforms.halo, rimHalo)
          gl.uniform1f(glowUniforms.inner, rimInner)
          gl.uniform1f(glowUniforms.rim, rim)
          gl.uniform3fv(glowUniforms.rimColor, rimColorArray)
          gl.drawArrays(gl.TRIANGLES, 0, 3)
          gl.bindVertexArray(null)
        }
      }

      gl.useProgram(null)
    },

    onRemove(map, gl) {
      cleanup(gl)
    },
  }
}
