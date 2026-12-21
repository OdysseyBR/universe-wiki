// ─── Camadas WebGL da atmosfera do Atlas (MapLibre) ─────────────────────────
// Três camadas `custom` desenhadas sobre o relevo e abaixo de `atlas-lighting`:
//   atlas-climate-overlay  overlay climático (chuva anual/aridez)
//   atlas-clouds           nuvens altas, nuvens baixas (com base no relevo) e chuva
//   atlas-wind-arrows      setas de vento orientadas pelo campo u,v
//
// As texturas RGBA8 vêm do worker de clima (src/lib/atlasClimateRuntime.js):
// campos = R elevação, G nuvem baixa, B chuva, A nuvem alta; clima = cor/alfa
// do overlay; vento = u,v em ±24 m/s e velocidade. Os raios das camadas usam
// as mesmas fórmulas puras de shared/atlasAtmosphere.js, acompanhando o exagero
// do relevo 3D (shared/atlasRelief.js) para as nuvens não atravessarem o solo.
// Nenhuma densidade é inventada: onde o campo físico é zero, a camada some — o
// ruído procedural apenas modula a densidade já existente e advecta o detalhe
// visual no mesmo sentido e na mesma escala de tempo do campo (1× = 1 hora
// simulada por segundo real).

import {
  ATLAS_CLIMATE_OVERLAY_LAYER_ID, ATLAS_CLOUDS_LAYER_ID, ATLAS_WIND_ARROWS_LAYER_ID,
  ATLAS_ATMOSPHERE_LAYER_IDS, ATLAS_ATMOSPHERE_DEFAULTS, ATLAS_FIELD_TEXTURE_RANGE,
  ATLAS_WIND_TEXTURE_RANGE, ATLAS_SCATTERING_DEFAULTS,
  highCloudShellRadius, windArrowsShellRadius, windArrowSpacingDeg, windArrowPoints,
} from '../../shared/atlasAtmosphere.js'
import {
  ATLAS_CLIMATE_NLON, ATLAS_CLIMATE_NLAT, ATLAS_CLIMATE_EARTH_RADIUS,
} from '../../shared/atlasClimate.js'
import { reliefExaggerationForZoom } from '../../shared/atlasRelief.js'
import { ATLAS_LIGHTING_LAYER_ID, ATLAS_LIGHT_DIRECTION, computeViewModel, normalize3 } from './atlasLighting'

const DEG = Math.PI / 180
const TEX_W = ATLAS_CLIMATE_NLON
const TEX_H = ATLAS_CLIMATE_NLAT
const ELEV_RANGE_M = ATLAS_FIELD_TEXTURE_RANGE.elevationM
const FIELD_MM = ATLAS_FIELD_TEXTURE_RANGE.cloudMm
const WIND_RANGE = ATLAS_WIND_TEXTURE_RANGE
// Radianos de deslocamento no globo por (m/s · hora simulada): 3600 s / R.
const DRIFT_RAD_PER_MS_HOUR = 3600 / ATLAS_CLIMATE_EARTH_RADIUS

const DEFAULTS = ATLAS_ATMOSPHERE_DEFAULTS

// ─── Malha geográfica da esfera (mesma convenção do MapLibre) ───────────────
// Posições unitárias com x = sen(lon)cos(lat), y = sen(lat), z = cos(lon)cos(lat)
// e UV equirretangular (u = (lon+180)/360, v = (90-lat)/180). Triângulos em
// ordem anti-horária vistos de fora (frente para fora).
export function createAtmosphereFieldMesh(latSegments = 72, lonSegments = 144) {
  const rows = latSegments + 1
  const cols = lonSegments + 1
  const positions = new Float32Array(rows * cols * 3)
  const uvs = new Float32Array(rows * cols * 2)
  let p = 0
  let t = 0
  for (let iy = 0; iy < rows; iy += 1) {
    const lat = -90 + 180 * (iy / latSegments)
    const latRad = lat * DEG
    const cosLat = Math.cos(latRad)
    const sinLat = Math.sin(latRad)
    for (let ix = 0; ix < cols; ix += 1) {
      const lon = -180 + 360 * (ix / lonSegments)
      const lonRad = lon * DEG
      positions[p] = Math.sin(lonRad) * cosLat
      positions[p + 1] = sinLat
      positions[p + 2] = Math.cos(lonRad) * cosLat
      p += 3
      uvs[t] = (lon + 180) / 360
      uvs[t + 1] = (90 - lat) / 180
      t += 2
    }
  }
  const indices = new Uint16Array(latSegments * lonSegments * 6)
  let k = 0
  for (let iy = 0; iy < latSegments; iy += 1) {
    for (let ix = 0; ix < lonSegments; ix += 1) {
      const a = iy * cols + ix
      const b = (iy + 1) * cols + ix
      const c = (iy + 1) * cols + ix + 1
      const d = iy * cols + ix + 1
      indices[k] = a; indices[k + 1] = d; indices[k + 2] = c
      indices[k + 3] = a; indices[k + 4] = c; indices[k + 5] = b
      k += 6
    }
  }
  return { positions, uvs, indices, indexCount: indices.length }
}

// Geometria das setas de vento para um espaçamento (graus): cada seta é um
// quad com atributos intercalados (lat, lon, s 0..1, t -1..1). O vertex shader
// orienta e dimensiona a seta pelo campo de vento amostrado na textura.
export function buildWindArrowGeometry(zoom) {
  const spacingDeg = windArrowSpacingDeg(zoom)
  const points = windArrowPoints(zoom)
  const data = new Float32Array(points.length * 6 * 4)
  const corners = [
    [0, -1], [1, -1], [1, 1],
    [0, -1], [1, 1], [0, 1],
  ]
  let o = 0
  for (const point of points) {
    for (const [s, t] of corners) {
      data[o] = point.lat
      data[o + 1] = point.lon
      data[o + 2] = s
      data[o + 3] = t
      o += 4
    }
  }
  return { data, vertexCount: points.length * 6, spacingDeg, arrowCount: points.length }
}

// ─── Shaders ────────────────────────────────────────────────────────────────

const FIELD_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec2 a_uv;

uniform mat4 u_mvp;
uniform mat4 u_view_model;
uniform sampler2D u_field;
uniform float u_mode;            // 0 overlay, 1 nuvem baixa, 2 chuva
uniform float u_exag;
uniform float u_cloud_base;
uniform float u_clearance;
uniform float u_earth_radius;

out vec2 v_uv;
out vec3 v_local;
out vec3 v_view_normal;

void main() {
  v_uv = a_uv;
  v_local = a_pos;
  float h = texture(u_field, a_uv).r * ${ELEV_RANGE_M.toFixed(1)};
  float alt;
  if (u_mode < 0.5) {
    alt = h * u_exag + u_clearance * u_exag;
  } else if (u_mode < 1.5) {
    alt = max(u_cloud_base * u_exag, (h + u_clearance) * u_exag);
  } else {
    alt = max((h + u_clearance) * u_exag, u_cloud_base * 0.55 * u_exag);
  }
  float radius = 1.0 + alt / u_earth_radius;
  vec3 world = a_pos * radius;
  v_view_normal = mat3(u_view_model) * a_pos;
  gl_Position = u_mvp * vec4(world, 1.0);
}
`

const OVERLAY_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;
in vec3 v_view_normal;

uniform sampler2D u_climate;
uniform float u_opacity;

out vec4 fragColor;

void main() {
  vec3 n = normalize(v_view_normal);
  if (n.z <= 0.0) discard;
  vec4 c = texture(u_climate, v_uv);
  float alpha = c.a * u_opacity * smoothstep(0.0, 0.03, n.z);
  if (alpha <= 0.002) discard;
  fragColor = vec4(c.rgb * alpha, alpha);
}
`

const CLOUD_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec2 a_uv;

uniform mat4 u_mvp;
uniform mat4 u_view_model;
uniform sampler2D u_field;
uniform float u_high;
uniform float u_exag;
uniform float u_cloud_base;
uniform float u_cloud_clearance;
uniform float u_high_radius;
uniform float u_earth_radius;

out vec2 v_uv;
out vec3 v_local;
out vec3 v_view_normal;

void main() {
  v_uv = a_uv;
  v_local = a_pos;
  float radius;
  if (u_high > 0.5) {
    radius = u_high_radius;
  } else {
    float h = texture(u_field, a_uv).r * ${ELEV_RANGE_M.toFixed(1)};
    float alt = max(u_cloud_base * u_exag, (h + u_cloud_clearance) * u_exag);
    radius = 1.0 + alt / u_earth_radius;
  }
  v_view_normal = mat3(u_view_model) * a_pos;
  gl_Position = u_mvp * vec4(a_pos * radius, 1.0);
}
`

const NOISE_GLSL = `
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z
  );
}

float fbm(vec3 p) {
  return 0.55 * vnoise(p) + 0.30 * vnoise(p * 2.03 + vec3(11.7)) + 0.15 * vnoise(p * 4.11 + vec3(5.3));
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float pnoise2(vec2 x, float period) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, period);
  float x1 = mod(i.x + 1.0, period);
  float a = hash21(vec2(x0, i.y));
  float b = hash21(vec2(x1, i.y));
  float c = hash21(vec2(x0, i.y + 1.0));
  float d = hash21(vec2(x1, i.y + 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`

const CLOUD_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;
in vec3 v_local;
in vec3 v_view_normal;

uniform sampler2D u_field;
uniform sampler2D u_wind;
uniform vec3 u_light_dir;
uniform float u_high;
uniform float u_scale_mm;
uniform float u_threshold;
uniform float u_softness;
uniform float u_opacity;
uniform float u_anim;            // horas simuladas desde o início da cena
uniform vec3 u_lit_color;
uniform vec3 u_shadow_color;
uniform vec3 u_warm_color;

out vec4 fragColor;

${NOISE_GLSL}

void main() {
  vec4 field = texture(u_field, v_uv);
  float raw = u_high > 0.5 ? field.a : field.g;
  float mm = raw * ${FIELD_MM.toFixed(3)};
  float value = mm / u_scale_mm;
  float base = smoothstep(u_threshold, u_threshold + u_softness, value);
  if (base <= 0.003) discard;

  vec3 origin = normalize(v_local);
  vec3 eastRaw = cross(vec3(0.0, 1.0, 0.0), origin);
  float eastLen = length(eastRaw);
  vec3 east = eastLen > 1e-4 ? eastRaw / eastLen : vec3(1.0, 0.0, 0.0);
  vec3 north = cross(origin, east);
  vec4 windSample = texture(u_wind, v_uv);
  vec2 wind = (windSample.rg * 2.0 - 1.0) * ${WIND_RANGE.toFixed(1)};
  vec3 flow = east * wind.x + north * wind.y;
  // Deslocamento em radianos para acompanhar a advecção do campo físico
  // (1× = 1 hora simulada por segundo real; u_anim já acumula horas × velocidade).
  vec3 drift = flow * (u_anim * ${DRIFT_RAD_PER_MS_HOUR.toFixed(7)});
  vec3 advected = origin - drift;

  float seed = u_high > 0.5 ? 7.3 : 1.7;
  vec3 noisePos;
  if (u_high > 0.5) {
    noisePos = vec3(advected.x * 2.6, advected.y * 5.2, advected.z * 2.6) + vec3(seed);
  } else {
    noisePos = advected * 4.2 + vec3(seed);
  }
  float n = fbm(noisePos);
  // O detalhe só modula a densidade física: base zero continua zero.
  float detail = u_high > 0.5 ? mix(0.42, 1.0, smoothstep(0.22, 0.8, n)) : mix(0.58, 1.0, n);
  float density = clamp(base * detail, 0.0, 1.0) * smoothstep(0.0, 0.015, base);
  if (density <= 0.004) discard;

  vec3 nrm = normalize(v_view_normal);
  float ndl = dot(nrm, u_light_dir);
  float light = smoothstep(-0.35, 0.7, ndl);
  vec3 col = mix(u_shadow_color, u_lit_color, light);
  col += u_warm_color * 0.16 * pow(max(ndl, 0.0), 3.0);
  if (u_high < 0.5) {
    float rainMm = field.b * ${FIELD_MM.toFixed(3)};
    col *= 1.0 - 0.32 * smoothstep(0.02, 0.14, rainMm);
  }
  float alpha = density * u_opacity * (u_high > 0.5 ? 0.62 : 1.0);
  alpha *= smoothstep(0.0, 0.08, nrm.z);
  if (alpha <= 0.003) discard;
  fragColor = vec4(col * alpha, alpha);
}
`

const RAIN_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;
in vec3 v_view_normal;

uniform sampler2D u_field;
uniform vec3 u_light_dir;
uniform float u_rain_scale_mm;
uniform float u_rain_threshold;
uniform float u_rain_softness;
uniform float u_opacity;
uniform float u_anim;
uniform vec3 u_color;

out vec4 fragColor;

${NOISE_GLSL}

void main() {
  float rainMm = texture(u_field, v_uv).b * ${FIELD_MM.toFixed(3)};
  float base = smoothstep(u_rain_threshold, u_rain_threshold + u_rain_softness, rainMm / u_rain_scale_mm);
  if (base <= 0.004) discard;

  // Cortinas verticais que descem com o tempo (v cresce para o sul/baixo).
  float streakA = pnoise2(vec2(v_uv.x * 120.0, v_uv.y * 22.0 - u_anim * 0.9), 120.0);
  float streakB = pnoise2(vec2(v_uv.x * 47.0 + 3.0, v_uv.y * 9.0 - u_anim * 1.5), 47.0);
  float curtain = clamp(0.28 + 0.55 * streakA + 0.38 * streakB, 0.0, 1.0);

  vec3 nrm = normalize(v_view_normal);
  float light = 0.55 + 0.45 * smoothstep(-0.4, 0.6, dot(nrm, u_light_dir));
  float alpha = base * u_opacity * curtain * light * smoothstep(0.0, 0.06, nrm.z);
  if (alpha <= 0.004) discard;
  fragColor = vec4(u_color * alpha, alpha);
}
`

const WIND_ARROW_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec2 a_latlon;
layout(location = 1) in vec2 a_corner;

uniform mat4 u_mvp;
uniform mat4 u_view_model;
uniform sampler2D u_wind;
uniform float u_radius;
uniform float u_spacing;

out vec2 v_corner;
out vec3 v_view_normal;
out float v_speed;

void main() {
  float lat = radians(a_latlon.x);
  float lon = radians(a_latlon.y);
  float cl = cos(lat);
  float sl = sin(lat);
  float co = cos(lon);
  float so = sin(lon);
  vec3 origin = vec3(so * cl, sl, co * cl);
  vec3 east = vec3(co, 0.0, -so);
  vec3 north = vec3(-sl * so, cl, -sl * co);
  vec2 uv = vec2((a_latlon.y + 180.0) / 360.0, (90.0 - a_latlon.x) / 180.0);
  vec4 windSample = texture(u_wind, uv);
  vec2 wind = (windSample.rg * 2.0 - 1.0) * ${WIND_RANGE.toFixed(1)};
  float speed = length(wind);
  vec3 dir = east * wind.x + north * wind.y;
  float dirLen = length(dir);
  vec3 axis = dirLen > 1e-4 ? dir / dirLen : east;
  vec3 side = cross(origin, axis);
  // Mesma escala de windArrowStrength (shared/atlasAtmosphere.js).
  float strength = clamp(0.42 + speed / 16.0, 0.45, 1.25);
  float len = u_spacing * 0.62 * strength;
  float halfWidth = len * 0.26;
  float s = a_corner.x;
  float t = a_corner.y;
  vec3 pos = origin * u_radius + axis * ((s - 0.5) * len) + side * (t * halfWidth);
  v_corner = a_corner;
  v_view_normal = mat3(u_view_model) * origin;
  v_speed = speed;
  gl_Position = u_mvp * vec4(pos, 1.0);
}
`

const WIND_ARROW_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_corner;
in vec3 v_view_normal;
in float v_speed;

uniform float u_opacity;
uniform vec3 u_color;

out vec4 fragColor;

void main() {
  float s = v_corner.x;
  float t = abs(v_corner.y);
  float headStart = 0.60;
  float halfWidth = s > headStart ? (1.0 - (s - headStart) / (1.0 - headStart)) : 0.24;
  if (t > halfWidth) discard;
  vec3 nrm = normalize(v_view_normal);
  if (nrm.z <= 0.03) discard;
  float fade = smoothstep(0.03, 0.22, nrm.z) * smoothstep(0.0, 0.10, s);
  float alpha = u_opacity * fade * (0.62 + 0.38 * clamp(v_speed / 12.0, 0.0, 1.0));
  if (alpha <= 0.004) discard;
  fragColor = vec4(u_color * alpha, alpha);
}
`

// ─── Utilitários WebGL ──────────────────────────────────────────────────────

function compileShader(gl, type, source, label) {
  const shader = gl.createShader(type)
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'erro desconhecido'
    gl.deleteShader(shader)
    throw new Error(`shader de atmosfera (${label}): ${info}`)
  }
  return shader
}

function createProgram(gl, vertexSource, fragmentSource, label) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource, `${label}/v`)
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource, `${label}/f`)
  const program = gl.createProgram()
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || 'erro desconhecido'
    gl.deleteProgram(program)
    throw new Error(`programa de atmosfera (${label}): ${info}`)
  }
  return program
}

function uniformsFor(gl, program, names) {
  const out = {}
  for (const name of names) out[name] = gl.getUniformLocation(program, name)
  return out
}

function createFieldTexture(gl) {
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, TEX_W, TEX_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  return texture
}

function uploadTexture(gl, texture, data, sub = false) {
  if (!data || data.length < TEX_W * TEX_H * 4) return false
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  if (sub) {
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEX_W, TEX_H, gl.RGBA, gl.UNSIGNED_BYTE, data)
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, TEX_W, TEX_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
  }
  return true
}

function createFieldMeshBuffers(gl) {
  const mesh = createAtmosphereFieldMesh()
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  const posBuffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
  const uvBuffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0)
  const indexBuffer = gl.createBuffer()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)
  gl.bindVertexArray(null)
  return { vao, posBuffer, uvBuffer, indexBuffer, indexCount: mesh.indexCount }
}

function deleteFieldMeshBuffers(gl, buffers) {
  if (!buffers) return
  if (buffers.vao) gl.deleteVertexArray(buffers.vao)
  if (buffers.posBuffer) gl.deleteBuffer(buffers.posBuffer)
  if (buffers.uvBuffer) gl.deleteBuffer(buffers.uvBuffer)
  if (buffers.indexBuffer) gl.deleteBuffer(buffers.indexBuffer)
}

function isGlobeRendering(args) {
  const transition = args?.defaultProjectionData?.projectionTransition
  return !(transition != null && transition <= 0.001)
}

function prepareMatrices(args) {
  const mvp = args?.modelViewProjectionMatrix
  const projection = args?.projectionMatrix
  if (!mvp || !projection) return null
  const viewModel = computeViewModel(projection, mvp)
  if (!viewModel) return null
  return { mvp: new Float32Array(mvp), viewModel: new Float32Array(viewModel) }
}

// Relógio visual compartilhado: acumula horas simuladas (1× = 1 hora por
// segundo real) e para quando a simulação está pausada. O ruído procedural
// usa essas horas para advectar o detalhe na mesma escala do campo físico.
function makeAnimClock() {
  return {
    hours: 0,
    last: 0,
    advance(paused, speed) {
      const now = typeof performance !== 'undefined' ? performance.now() : 0
      if (!this.last) this.last = now
      const dt = Math.min(0.12, Math.max(0, (now - this.last) / 1000))
      this.last = now
      if (!paused) this.hours += dt * (Math.max(0.25, Number(speed) || 1))
      return this.hours
    },
  }
}

// ─── Camada 1: overlay climático ────────────────────────────────────────────

export function createAtlasClimateOverlayLayer({ runtime, options }) {
  let program = null, uniforms = null, mesh = null
  let fieldTexture = null, climateTexture = null
  let uploaded = false

  function cleanup(gl) {
    deleteFieldMeshBuffers(gl, mesh); mesh = null
    if (program) gl.deleteProgram(program)
    if (fieldTexture) gl.deleteTexture(fieldTexture)
    if (climateTexture) gl.deleteTexture(climateTexture)
    program = null; uniforms = null; fieldTexture = null; climateTexture = null
    uploaded = false
  }

  return {
    id: ATLAS_CLIMATE_OVERLAY_LAYER_ID,
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, gl) {
      try {
        program = createProgram(gl, FIELD_VERTEX_SHADER, OVERLAY_FRAGMENT_SHADER, 'overlay')
        uniforms = uniformsFor(gl, program, [
          'u_mvp', 'u_view_model', 'u_field', 'u_mode', 'u_exag', 'u_cloud_base',
          'u_clearance', 'u_earth_radius', 'u_climate', 'u_opacity',
        ])
        mesh = createFieldMeshBuffers(gl)
        fieldTexture = createFieldTexture(gl)
        climateTexture = createFieldTexture(gl)
      } catch (error) {
        console.error('Atlas: falha ao preparar o overlay climático.', error)
        cleanup(gl)
      }
    },
    render(gl, args) {
      if (!program || !mesh || !options.overlayVisible || !isGlobeRendering(args)) return
      const matrices = prepareMatrices(args)
      if (!matrices) return
      if (!uploaded) {
        const frame = runtime.getFrame()
        const climate = runtime.getClimateTexture()
        if (!frame?.data || !climate) return
        // O overlay só usa a elevação (canal R, estática) e a climatologia;
        // ambos vêm do equilíbrio e não mudam durante a sessão.
        if (!uploadTexture(gl, fieldTexture, frame.data, false)) return
        if (!uploadTexture(gl, climateTexture, climate, false)) return
        uploaded = true
      }
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.STENCIL_TEST)
      gl.enable(gl.CULL_FACE)
      gl.cullFace(gl.BACK)
      gl.frontFace(gl.CCW)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(program)
      gl.bindVertexArray(mesh.vao)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, fieldTexture)
      gl.uniform1i(uniforms.u_field, 0)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, climateTexture)
      gl.uniform1i(uniforms.u_climate, 1)
      gl.uniformMatrix4fv(uniforms.u_mvp, false, matrices.mvp)
      gl.uniformMatrix4fv(uniforms.u_view_model, false, matrices.viewModel)
      gl.uniform1f(uniforms.u_mode, 0)
      gl.uniform1f(uniforms.u_exag, reliefExaggerationForZoom(options.zoom))
      gl.uniform1f(uniforms.u_cloud_base, 0)
      gl.uniform1f(uniforms.u_clearance, DEFAULTS.overlayClearanceM)
      gl.uniform1f(uniforms.u_earth_radius, ATLAS_CLIMATE_EARTH_RADIUS)
      gl.uniform1f(uniforms.u_opacity, options.overlayOpacity)
      gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0)
      gl.bindVertexArray(null)
      gl.useProgram(null)
      gl.activeTexture(gl.TEXTURE0)
    },
    onRemove(map, gl) { cleanup(gl) },
  }
}

// ─── Camada 2: nuvens altas, nuvens baixas e chuva ──────────────────────────

export function createAtlasCloudsLayer({ runtime, options }) {
  let cloudProgram = null, cloudUniforms = null
  let rainProgram = null, rainUniforms = null
  let mesh = null
  let fieldTexture = null, windTexture = null
  let fieldVersion = -1, windUploaded = false
  const clock = makeAnimClock()
  const lightDirArray = new Float32Array(normalize3(ATLAS_LIGHT_DIRECTION))
  const litColor = new Float32Array([1.0, 0.985, 0.955])
  const shadowColor = new Float32Array([0.52, 0.63, 0.80])
  const warmColor = new Float32Array(ATLAS_SCATTERING_DEFAULTS.warmColor)
  const rainColor = new Float32Array([0.16, 0.24, 0.34])

  function cleanup(gl) {
    deleteFieldMeshBuffers(gl, mesh); mesh = null
    if (cloudProgram) gl.deleteProgram(cloudProgram)
    if (rainProgram) gl.deleteProgram(rainProgram)
    if (fieldTexture) gl.deleteTexture(fieldTexture)
    if (windTexture) gl.deleteTexture(windTexture)
    cloudProgram = null; rainProgram = null; cloudUniforms = null; rainUniforms = null
    fieldTexture = null; windTexture = null; fieldVersion = -1; windUploaded = false
  }

  function drawMesh(gl) {
    gl.bindVertexArray(mesh.vao)
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0)
    gl.bindVertexArray(null)
  }

  return {
    id: ATLAS_CLOUDS_LAYER_ID,
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, gl) {
      try {
        cloudProgram = createProgram(gl, CLOUD_VERTEX_SHADER, CLOUD_FRAGMENT_SHADER, 'clouds')
        cloudUniforms = uniformsFor(gl, cloudProgram, [
          'u_mvp', 'u_view_model', 'u_field', 'u_wind', 'u_light_dir', 'u_high',
          'u_exag', 'u_cloud_base', 'u_cloud_clearance', 'u_high_radius', 'u_earth_radius',
          'u_scale_mm', 'u_threshold', 'u_softness', 'u_opacity', 'u_anim',
          'u_lit_color', 'u_shadow_color', 'u_warm_color',
        ])
        rainProgram = createProgram(gl, FIELD_VERTEX_SHADER, RAIN_FRAGMENT_SHADER, 'rain')
        rainUniforms = uniformsFor(gl, rainProgram, [
          'u_mvp', 'u_view_model', 'u_field', 'u_mode', 'u_exag', 'u_cloud_base',
          'u_clearance', 'u_earth_radius', 'u_light_dir', 'u_rain_scale_mm',
          'u_rain_threshold', 'u_rain_softness', 'u_opacity', 'u_anim', 'u_color',
        ])
        mesh = createFieldMeshBuffers(gl)
        fieldTexture = createFieldTexture(gl)
        windTexture = createFieldTexture(gl)
      } catch (error) {
        console.error('Atlas: falha ao preparar as nuvens do Atlas.', error)
        cleanup(gl)
      }
    },
    render(gl, args) {
      if (!cloudProgram || !rainProgram || !mesh || !options.cloudsVisible || !isGlobeRendering(args)) return
      const matrices = prepareMatrices(args)
      if (!matrices) return
      const frame = runtime.getFrame()
      if (!frame?.data) return
      if (frame.version !== fieldVersion) {
        if (!uploadTexture(gl, fieldTexture, frame.data, fieldVersion >= 0)) return
        fieldVersion = frame.version
      }
      if (!windUploaded) {
        const wind = runtime.getWindTexture()
        if (!wind || !uploadTexture(gl, windTexture, wind, false)) return
        windUploaded = true
      }
      const exag = reliefExaggerationForZoom(options.zoom)
      const anim = clock.advance(!!options.paused, options.speed)

      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.STENCIL_TEST)
      gl.enable(gl.CULL_FACE)
      gl.cullFace(gl.BACK)
      gl.frontFace(gl.CCW)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, fieldTexture)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, windTexture)

      // 1) Chuva (mais perto do solo, atrás das nuvens baixas).
      if (options.rainVisible) {
        gl.useProgram(rainProgram)
        gl.uniform1i(rainUniforms.u_field, 0)
        gl.uniformMatrix4fv(rainUniforms.u_mvp, false, matrices.mvp)
        gl.uniformMatrix4fv(rainUniforms.u_view_model, false, matrices.viewModel)
        gl.uniform1f(rainUniforms.u_mode, 2)
        gl.uniform1f(rainUniforms.u_exag, exag)
        gl.uniform1f(rainUniforms.u_cloud_base, DEFAULTS.cloudBaseM)
        gl.uniform1f(rainUniforms.u_clearance, DEFAULTS.rainClearanceM)
        gl.uniform1f(rainUniforms.u_earth_radius, ATLAS_CLIMATE_EARTH_RADIUS)
        gl.uniform3fv(rainUniforms.u_light_dir, lightDirArray)
        gl.uniform1f(rainUniforms.u_rain_scale_mm, DEFAULTS.rainScaleMm)
        gl.uniform1f(rainUniforms.u_rain_threshold, DEFAULTS.rainThreshold)
        gl.uniform1f(rainUniforms.u_rain_softness, DEFAULTS.rainSoftness)
        gl.uniform1f(rainUniforms.u_opacity, options.rainOpacity)
        gl.uniform1f(rainUniforms.u_anim, anim)
        gl.uniform3fv(rainUniforms.u_color, rainColor)
        drawMesh(gl)
      }

      // 2) Nuvens baixas (base no NCL e acompanhando o relevo exagerado).
      gl.useProgram(cloudProgram)
      gl.uniform1i(cloudUniforms.u_field, 0)
      gl.uniform1i(cloudUniforms.u_wind, 1)
      gl.uniformMatrix4fv(cloudUniforms.u_mvp, false, matrices.mvp)
      gl.uniformMatrix4fv(cloudUniforms.u_view_model, false, matrices.viewModel)
      gl.uniform3fv(cloudUniforms.u_light_dir, lightDirArray)
      gl.uniform1f(cloudUniforms.u_exag, exag)
      gl.uniform1f(cloudUniforms.u_cloud_base, DEFAULTS.cloudBaseM)
      gl.uniform1f(cloudUniforms.u_cloud_clearance, DEFAULTS.cloudClearanceM)
      gl.uniform1f(cloudUniforms.u_earth_radius, ATLAS_CLIMATE_EARTH_RADIUS)
      gl.uniform1f(cloudUniforms.u_high, 0)
      gl.uniform1f(cloudUniforms.u_scale_mm, DEFAULTS.lowCloudScaleMm)
      gl.uniform1f(cloudUniforms.u_threshold, DEFAULTS.lowCloudThreshold)
      gl.uniform1f(cloudUniforms.u_softness, DEFAULTS.lowCloudSoftness)
      gl.uniform1f(cloudUniforms.u_opacity, options.cloudsOpacity)
      gl.uniform1f(cloudUniforms.u_anim, anim)
      gl.uniform3fv(cloudUniforms.u_lit_color, litColor)
      gl.uniform3fv(cloudUniforms.u_shadow_color, shadowColor)
      gl.uniform3fv(cloudUniforms.u_warm_color, warmColor)
      drawMesh(gl)

      // 3) Nuvens altas (shell fixo acima das nuvens baixas mais altas; o raio
      // depende do zoom pelo exagero do relevo — shared/atlasAtmosphere.js).
      gl.uniform1f(cloudUniforms.u_high, 1)
      gl.uniform1f(cloudUniforms.u_high_radius, highCloudShellRadius(options.zoom))
      gl.uniform1f(cloudUniforms.u_scale_mm, DEFAULTS.highCloudScaleMm)
      gl.uniform1f(cloudUniforms.u_threshold, DEFAULTS.highCloudThreshold)
      gl.uniform1f(cloudUniforms.u_softness, DEFAULTS.highCloudSoftness)
      drawMesh(gl)

      gl.useProgram(null)
      gl.activeTexture(gl.TEXTURE0)
    },
    onRemove(map, gl) { cleanup(gl) },
  }
}

// ─── Camada 3: setas de vento ───────────────────────────────────────────────

export function createAtlasWindArrowsLayer({ runtime, options }) {
  let program = null, uniforms = null
  let vao = null, buffer = null, vertexCount = 0
  let windTexture = null, windUploaded = false
  let geometrySpacing = 0
  const color = new Float32Array([0.86, 0.95, 1.0])

  function cleanup(gl) {
    if (vao) gl.deleteVertexArray(vao)
    if (buffer) gl.deleteBuffer(buffer)
    if (program) gl.deleteProgram(program)
    if (windTexture) gl.deleteTexture(windTexture)
    vao = null; buffer = null; program = null; uniforms = null
    windTexture = null; vertexCount = 0; windUploaded = false; geometrySpacing = 0
  }

  function buildGeometry(gl, zoom) {
    const geometry = buildWindArrowGeometry(zoom)
    if (!vao) {
      vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0)
      gl.enableVertexAttribArray(1)
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8)
      gl.bindVertexArray(null)
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, geometry.data, gl.DYNAMIC_DRAW)
    gl.bindBuffer(gl.ARRAY_BUFFER, null)
    vertexCount = geometry.vertexCount
    geometrySpacing = geometry.spacingDeg
  }

  return {
    id: ATLAS_WIND_ARROWS_LAYER_ID,
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, gl) {
      try {
        program = createProgram(gl, WIND_ARROW_VERTEX_SHADER, WIND_ARROW_FRAGMENT_SHADER, 'wind')
        uniforms = uniformsFor(gl, program, [
          'u_mvp', 'u_view_model', 'u_wind', 'u_radius', 'u_spacing', 'u_opacity', 'u_color',
        ])
        windTexture = createFieldTexture(gl)
      } catch (error) {
        console.error('Atlas: falha ao preparar as setas de vento.', error)
        cleanup(gl)
      }
    },
    render(gl, args) {
      if (!program || !options.windVisible || !isGlobeRendering(args)) return
      const matrices = prepareMatrices(args)
      if (!matrices) return
      if (!windUploaded) {
        const wind = runtime.getWindTexture()
        if (!wind || !uploadTexture(gl, windTexture, wind, false)) return
        windUploaded = true
      }
      const zoom = options.zoom
      const spacingDeg = windArrowSpacingDeg(zoom)
      if (spacingDeg !== geometrySpacing || vertexCount === 0) buildGeometry(gl, zoom)
      if (vertexCount === 0) return
      const radius = windArrowsShellRadius(zoom)

      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.STENCIL_TEST)
      gl.disable(gl.CULL_FACE)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(program)
      gl.bindVertexArray(vao)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, windTexture)
      gl.uniform1i(uniforms.u_wind, 0)
      gl.uniformMatrix4fv(uniforms.u_mvp, false, matrices.mvp)
      gl.uniformMatrix4fv(uniforms.u_view_model, false, matrices.viewModel)
      gl.uniform1f(uniforms.u_radius, radius)
      gl.uniform1f(uniforms.u_spacing, spacingDeg * DEG)
      gl.uniform1f(uniforms.u_opacity, options.windOpacity)
      gl.uniform3fv(uniforms.u_color, color)
      gl.drawArrays(gl.TRIANGLES, 0, vertexCount)
      gl.bindVertexArray(null)
      gl.useProgram(null)
    },
    onRemove(map, gl) { cleanup(gl) },
  }
}

// ─── Sincronização das camadas com o mapa ───────────────────────────────────

const atmosphereStates = new WeakMap()

function atmosphereStateFor(map) {
  let state = atmosphereStates.get(map)
  if (!state) {
    state = {
      runtime: null,
      options: {
        zoom: 0,
        speed: 1,
        paused: false,
        overlayVisible: false,
        cloudsVisible: false,
        rainVisible: false,
        windVisible: false,
        overlayOpacity: DEFAULTS.overlayOpacity,
        cloudsOpacity: DEFAULTS.cloudsOpacity,
        rainOpacity: DEFAULTS.rainOpacity,
        windOpacity: DEFAULTS.windOpacity,
      },
      layers: new Map(),
    }
    atmosphereStates.set(map, state)
  }
  return state
}

// Cria/remove e ordena as camadas de atmosfera conforme o estado. Todas ficam
// abaixo de `atlas-lighting` e acima das camadas raster/relevo; o MapLibre
// (`syncAtlasLayers` em atlasMap.js) insere novos rasters antes da primeira
// camada de atmosfera presente.
export function syncAtlasAtmosphereLayers(map, runtime, state = {}) {
  if (!map) return
  const entry = atmosphereStateFor(map)
  if (entry.runtime !== runtime) {
    for (const layerId of ATLAS_ATMOSPHERE_LAYER_IDS) {
      if (map.getLayer(layerId)) map.removeLayer(layerId)
    }
    entry.layers.clear()
    entry.runtime = runtime
  }
  const options = entry.options
  options.zoom = Number(state.zoom) || 0
  options.speed = Number(state.speed) || 1
  options.paused = !!state.paused
  options.overlayVisible = !!state.overlayVisible
  options.cloudsVisible = !!state.cloudsVisible
  options.rainVisible = state.rainVisible !== false && !!state.cloudsVisible
  options.windVisible = !!state.windVisible
  options.overlayOpacity = state.overlayOpacity ?? DEFAULTS.overlayOpacity
  options.cloudsOpacity = state.cloudsOpacity ?? DEFAULTS.cloudsOpacity
  options.rainOpacity = state.rainOpacity ?? DEFAULTS.rainOpacity
  options.windOpacity = state.windOpacity ?? DEFAULTS.windOpacity

  const enabled = !!runtime && !runtime.failed && !!state.enabled
  const wanted = {
    [ATLAS_CLIMATE_OVERLAY_LAYER_ID]: enabled && options.overlayVisible,
    [ATLAS_CLOUDS_LAYER_ID]: enabled && options.cloudsVisible,
    [ATLAS_WIND_ARROWS_LAYER_ID]: enabled && options.windVisible,
  }
  const factories = {
    [ATLAS_CLIMATE_OVERLAY_LAYER_ID]: createAtlasClimateOverlayLayer,
    [ATLAS_CLOUDS_LAYER_ID]: createAtlasCloudsLayer,
    [ATLAS_WIND_ARROWS_LAYER_ID]: createAtlasWindArrowsLayer,
  }
  for (const layerId of ATLAS_ATMOSPHERE_LAYER_IDS) {
    const exists = !!map.getLayer(layerId)
    if (wanted[layerId] && !exists) {
      const layer = factories[layerId]({ runtime, options })
      const beforeId = map.getLayer(ATLAS_LIGHTING_LAYER_ID) ? ATLAS_LIGHTING_LAYER_ID : undefined
      map.addLayer(layer, beforeId)
      entry.layers.set(layerId, layer)
    } else if (!wanted[layerId] && exists) {
      map.removeLayer(layerId)
      entry.layers.delete(layerId)
    }
  }
  // Ordem fixa do bloco: overlay → nuvens → setas, logo abaixo da iluminação.
  const desiredOrder = ATLAS_ATMOSPHERE_LAYER_IDS.filter(layerId => wanted[layerId] && map.getLayer(layerId))
  const currentOrder = (map.getStyle?.()?.layers || [])
    .map(layer => layer?.id)
    .filter(id => ATLAS_ATMOSPHERE_LAYER_IDS.includes(id))
  if (currentOrder.join('|') !== desiredOrder.join('|')) {
    const beforeId = map.getLayer(ATLAS_LIGHTING_LAYER_ID) ? ATLAS_LIGHTING_LAYER_ID : undefined
    for (const layerId of desiredOrder) map.moveLayer(layerId, beforeId)
  }
}

export function removeAtlasAtmosphereLayers(map) {
  if (!map) return
  for (const layerId of [...ATLAS_ATMOSPHERE_LAYER_IDS].reverse()) {
    if (map.getLayer(layerId)) map.removeLayer(layerId)
  }
  const entry = atmosphereStates.get(map)
  if (entry) {
    entry.layers.clear()
    entry.runtime = null
  }
}
