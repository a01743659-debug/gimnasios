// Genera los íconos PNG de la app a partir de public/favicon.svg. Uso: node scripts/iconos.mjs
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const svg = readFileSync('public/favicon.svg', 'utf8')
// maskable: el sistema recorta en círculo, así que el dibujo va más chico y el fondo llena todo.
const maskable = svg.replace('rx="112"', 'rx="0"').replace('<g fill="#fff">', '<g fill="#fff" transform="translate(76.8 76.8) scale(0.7)">')
const apple = svg.replace('rx="112"', 'rx="0"')
const browser = await chromium.launch()
const page = await browser.newPage()
for (const [file, size, src] of [['icon-192.png', 192, svg], ['icon-512.png', 512, svg], ['icon-maskable-512.png', 512, maskable], ['apple-touch-icon.png', 180, apple]]) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${src}`)
  await page.screenshot({ path: `public/${file}`, omitBackground: true })
}
await browser.close()
