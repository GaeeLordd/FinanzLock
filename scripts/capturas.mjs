// Capturas del README (docs/capturas) con datos de ejemplo, en carpetas temporales: no toca datos reales.
// Antes: npx vite build y npx vite build --mode android.
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createReadStream, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { _electron as electron, chromium } from 'playwright-core'

const raiz = join(import.meta.dirname, '..')
process.chdir(raiz)
const salida = join(raiz, 'docs', 'capturas')
await mkdir(salida, { recursive: true })
const carpeta = await mkdtemp(join(tmpdir(), 'finanzlock-capturas-'))
const dolar = (r) => r.fulfill({
  headers: { 'Access-Control-Allow-Origin': '*' },
  json: ['oficial', 'blue'].map((casa) => ({
    moneda: 'USD', casa, compra: 1, venta: casa === 'blue' ? 1180 : 1150, fechaActualizacion: '2026-12-06T12:00:00.000Z',
  })),
})
const ir = (p, nombre) => p.getByRole('navigation').getByRole('button', { name: nombre, exact: true }).click()
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

async function primeraVez(p) {
  await p.getByText('Elegí un PIN').waitFor()
  await p.locator('#pin').fill('1234')
  await p.locator('#pin2').fill('1234')
  await p.getByRole('button', { name: 'Crear PIN' }).click()
  await p.getByRole('button', { name: 'Empezar' }).click()
  await p.locator('input[name=cambio]').fill('1180')
  const pesos = p.getByRole('button', { name: 'Pesos', exact: true })
  for (let i = 0; i < await pesos.count(); i++) await pesos.nth(i).click()
  await p.getByLabel('Sueldo por mes').fill('1.800.000')
  await p.getByLabel('Ahorro mínimo por mes').fill('300.000')
  await p.getByLabel('Meta ideal de ahorro').fill('450.000')
  await p.getByRole('button', { name: 'Empezar' }).click()
  await p.getByText('Disponible ahora').waitFor()
}
const gastos = [
  ['142.500', 'Comida', 'Supermercado'],
  ['38.000', 'Transporte', 'Nafta'],
  ['24.900', 'Ocio', 'Cine y cena'],
  ['18.700', 'Salud', 'Farmacia'],
  ['15.400', 'Internet y teléfono', 'Celular'],
  ['9.800', 'Suscripciones', 'Música'],
  ['32.000', 'Regalos', 'Cumple de Juli'],
]
async function anotar(p, lista) {
  await ir(p, 'Anotar')
  for (const [monto, cat, desc] of lista) {
    await p.locator('.rapido input[name=monto]').fill(monto)
    await p.locator('label.ficha', { hasText: new RegExp(`^${cat}$`) }).first().click()
    await p.locator('.rapido input[name=descripcion]').fill(desc)
    await p.locator('.rapido input[name=monto]').press('Enter')
    await p.getByText(desc).first().waitFor()
  }
  // Que se vaya el aviso de «Anotado» antes de la captura.
  await p.locator('.aviso').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {})
}

let app, navegador
const servidor = createServer((req, res) => {
  const base = join(raiz, 'dist-android')
  const ruta = normalize(join(base, decodeURIComponent(new URL(req.url, 'http://x').pathname)))
  const archivo = ruta.startsWith(base) && existsSync(ruta) && extname(ruta) ? ruta : join(base, 'index.html')
  const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }
  res.writeHead(200, { 'Content-Type': tipos[extname(archivo)] ?? 'application/octet-stream' })
  createReadStream(archivo).pipe(res)
})
try {
  app = await electron.launch({ args: ['.'], env: { ...process.env, FINANZLOCK_CARPETA: carpeta, FINANZLOCK_SIN_ACTUALIZAR: '1' } })
  await app.context().route('https://dolarapi.com/**', dolar)
  await app.context().route('https://criptoya.com/**', (r) => r.abort())
  const p = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1280, 820))
  await primeraVez(p)
  await anotar(p, gastos)
  await ir(p, 'Inicio')
  await espera(1500)
  await p.screenshot({ path: join(salida, 'pc-inicio.png') })
  await ir(p, 'Ajustes')
  await p.getByRole('button', { name: 'Vincular un celular' }).click()
  await p.locator('.codigo-qr').waitFor()
  await espera(500)
  await p.screenshot({ path: join(salida, 'pc-vincular.png') })

  await new Promise((r) => servidor.listen(0, '127.0.0.1', r))
  navegador = await chromium.launch({ channel: 'msedge' })
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await contexto.route('https://dolarapi.com/**', dolar)
  await contexto.route('https://criptoya.com/**', (r) => r.abort())
  await contexto.route('https://api.github.com/**', (r) => r.fulfill({ json: { tag_name: 'android-1' } }))
  const c = await contexto.newPage()
  await c.goto(`http://localhost:${servidor.address().port}/`)
  await primeraVez(c)
  await anotar(c, gastos)
  await ir(c, 'Inicio')
  await espera(1500)
  await c.screenshot({ path: join(salida, 'celular-inicio.png') })
  await ir(c, 'Anotar')
  await espera(800)
  await c.screenshot({ path: join(salida, 'celular-anotar.png') })
  console.log('listo')
} finally {
  await app?.close().catch(() => {})
  await navegador?.close().catch(() => {})
  servidor.close()
  await rm(carpeta, { recursive: true, force: true })
}
