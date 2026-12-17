// ─── Campo de estrelas do Atlas ─────────────────────────────────────────────
// Uso:  node scripts/make-atlas-stars.mjs
// Gera public/atlas/stars.webp (2048×1024, fundo transparente). Fica atrás do
// canvas do MapLibre; se o navegador não deixar o canvas transparente, a
// imagem simplesmente não aparece (sem quebrar nada).

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const W = 2048
const H = 1024
const buf = Buffer.alloc(W * H * 4)

// PRNG determinístico para o resultado não mudar a cada execução.
let seed = 0x9e3779b9
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 0x100000000
}

function addPixel(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= W || y >= H) return
  const i = (y * W + x) * 4
  const srcA = a
  const dstA = buf[i + 3] / 255
  const outA = srcA + dstA * (1 - srcA)
  if (outA <= 0) return
  buf[i] = Math.round((r * srcA + buf[i] * dstA * (1 - srcA)) / outA)
  buf[i + 1] = Math.round((g * srcA + buf[i + 1] * dstA * (1 - srcA)) / outA)
  buf[i + 2] = Math.round((b * srcA + buf[i + 2] * dstA * (1 - srcA)) / outA)
  buf[i + 3] = Math.round(outA * 255)
}

function addStar(x, y, radius, alpha, tint = [255, 255, 255]) {
  const r = Math.max(1, Math.ceil(radius * 2))
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d = Math.hypot(dx, dy)
      if (d > radius * 2) continue
      const falloff = Math.max(0, 1 - d / (radius * 2))
      addPixel(Math.round(x + dx), Math.round(y + dy), tint[0], tint[1], tint[2], alpha * falloff * falloff)
    }
  }
}

// Estrelas espalhadas.
for (let i = 0; i < 1500; i++) {
  const x = rnd() * W
  const y = rnd() * H
  const radius = 0.5 + rnd() * 1.1
  const alpha = 0.18 + rnd() * 0.7
  const tint = rnd() < 0.15 ? [190, 215, 255] : rnd() < 0.1 ? [255, 235, 200] : [255, 255, 255]
  addStar(x, y, radius, alpha, tint)
}

// Faixa leitosa diagonal, com muitas estrelas minúsculas.
for (let i = 0; i < 2600; i++) {
  const t = rnd()
  const x = t * W
  const baseY = H * 0.52 + Math.sin(t * Math.PI * 2) * H * 0.16
  const y = baseY + (rnd() + rnd() + rnd() - 1.5) * H * 0.09
  const radius = 0.35 + rnd() * 0.55
  addStar(x, y, radius, 0.08 + rnd() * 0.18, rnd() < 0.3 ? [170, 200, 255] : [255, 255, 255])
}

// Algumas estrelas mais brilhantes com um halo suave.
for (let i = 0; i < 26; i++) {
  const x = rnd() * W
  const y = rnd() * H
  addStar(x, y, 2.4 + rnd() * 1.6, 0.5 + rnd() * 0.4)
}

fs.mkdirSync('public/atlas', { recursive: true })
const out = 'public/atlas/stars.webp'
await sharp(buf, { raw: { width: W, height: H, channels: 4 } })
  .webp({ lossless: true, effort: 6 })
  .toFile(out)
console.log(`OK ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`)
