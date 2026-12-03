// ─── Gera os PNGs de marca a partir dos SVGs (og-image, apple-touch-icon) ────
// Uso:  npm install --no-save @resvg/resvg-js && node scripts/generate-icons.mjs
// Os SVGs-fonte ficam em assets-src/; os PNGs gerados vão para public/.

import { readFile, writeFile } from 'node:fs/promises'
import { Resvg } from '@resvg/resvg-js'

async function render(src, dest, width, opts = {}) {
  const svg = await readFile(src)
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: { loadSystemFonts: true, defaultFontFamily: 'Georgia' },
    ...opts,
  })
  const png = resvg.render().asPng()
  await writeFile(dest, png)
  console.log(`ok  ${dest}  (${width}px, ${png.length} bytes)`)
}

await render('assets-src/og-image.svg', 'public/og-image.png', 1200)
await render('public/favicon.svg', 'public/apple-touch-icon.png', 180, { background: '#284B63' })
