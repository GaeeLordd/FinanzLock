// Genera los PNG de los íconos a partir del dibujo SVG, usando Chrome o Edge instalados.
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const dibujo = (escala) => `
  <g transform="translate(256 256) scale(${escala}) translate(-256 -256)" fill="none" stroke-linecap="butt" stroke-width="62">
    <path d="M256 106 A150 150 0 0 1 385.9 331" stroke="#c8e66b"/>
    <path d="M374.2 348.3 A150 150 0 0 1 137.8 348.3" stroke="#7cc4ae"/>
    <path d="M126.1 331 A150 150 0 0 1 235.1 107.5" stroke="#f3f7f1"/>
  </g>`
const svg = (radio, escala) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radio}" fill="#124e43"/>${dibujo(escala)}</svg>\n`

/** Arma un .ico con PNG adentro (Windows Vista en adelante los lee así). */
function ico(pngs) {
  const cabecera = Buffer.alloc(6 + 16 * pngs.length)
  cabecera.writeUInt16LE(1, 2)
  cabecera.writeUInt16LE(pngs.length, 4)
  let desde = cabecera.length
  pngs.forEach(([lado, png], i) => {
    const e = 6 + 16 * i
    cabecera.writeUInt8(lado >= 256 ? 0 : lado, e)
    cabecera.writeUInt8(lado >= 256 ? 0 : lado, e + 1)
    cabecera.writeUInt16LE(1, e + 4)
    cabecera.writeUInt16LE(32, e + 6)
    cabecera.writeUInt32LE(png.length, e + 8)
    cabecera.writeUInt32LE(desde, e + 12)
    desde += png.length
  })
  return Buffer.concat([cabecera, ...pngs.map(([, png]) => png)])
}

await mkdir('public', { recursive: true })
await writeFile('public/icono.svg', svg(116, 1))
const navegador = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }))
const foto = async (lado, radio, escala) => {
  const pagina = await navegador.newPage({ viewport: { width: lado, height: lado } })
  await pagina.setContent(`<style>body{margin:0}svg{display:block;width:${lado}px}</style>${svg(radio, escala)}`)
  const png = await pagina.screenshot({ omitBackground: true })
  await pagina.close()
  return png
}
for (const lado of [192, 512]) await writeFile(`public/icono-${lado}.png`, await foto(lado, 116, 1))
// Ícono de la ventana, la barra de tareas y el acceso directo.
const tamanos = [16, 24, 32, 48, 64, 256]
await writeFile('public/icono.ico', ico(await Promise.all(tamanos.map(async (l) => [l, await foto(l, l * 116 / 512, 1)]))))
await navegador.close()
