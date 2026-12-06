// Prueba de punta a punta de la sincronización por wifi: la app de escritorio (Electron, con su servidor) y la
// app de Android (la misma compilación web, en Chromium) se vinculan con el código y se pasan los cambios.
// Usa carpetas temporales: no toca los datos de verdad.
import assert from 'node:assert/strict'
import { createReadStream, existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { _electron as electron, chromium } from 'playwright-core'

const carpeta = await mkdtemp(join(tmpdir(), 'finanzlock-sincro-'))
await mkdir('e2e/capturas', { recursive: true })
const problemas = []
const limpio = (t) => t.replace(/[  ]/g, ' ')
const ir = (p, nombre) => p.getByRole('navigation').getByRole('button', { name: nombre, exact: true }).click()
async function esperarQue(desc, f, ms = 15000) {
  const fin = Date.now() + ms
  let ultimo
  for (;;) {
    try { await f(); break } catch (e) { ultimo = e }
    if (Date.now() > fin) throw new Error(`${desc}: ${ultimo.message}`)
    await new Promise((r) => setTimeout(r, 150))
  }
  console.log(`  ✓ ${desc}`)
}
const dolar = (r) => r.fulfill({
  headers: { 'Access-Control-Allow-Origin': '*' },
  json: ['oficial', 'blue'].map((casa) => ({
    moneda: 'USD', casa, compra: 1, venta: casa === 'blue' ? 1680 : 1630, fechaActualizacion: '2026-11-30T20:56:00.000Z',
  })),
})
const vigilar = (p, quien) => {
  p.on('pageerror', (e) => problemas.push(`${quien}: ${e.message}`))
  p.on('console', (m) => {
    if (/Content.Security.Policy|same key|act\(|Maximum update/i.test(m.text())) problemas.push(`${quien}: ${m.text()}`)
  })
}

// --- La PC ---
async function abrirPC() {
  const app = await electron.launch({
    args: ['.'],
    env: { ...process.env, FINANZLOCK_CARPETA: carpeta, FINANZLOCK_SIN_ACTUALIZAR: '1' },
  })
  await app.context().route('https://dolarapi.com/**', dolar)
  await app.context().route('https://criptoya.com/**', (r) => r.abort())
  const p = await app.firstWindow()
  vigilar(p, 'PC')
  return { app, p }
}

// --- El celular: la compilación de Android servida como página ---
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }
const raizAndroid = join(process.cwd(), 'dist-android')
const servidor = createServer((req, res) => {
  const ruta = normalize(join(raizAndroid, decodeURIComponent(new URL(req.url, 'http://x').pathname)))
  const archivo = ruta.startsWith(raizAndroid) && existsSync(ruta) && extname(ruta) ? ruta : join(raizAndroid, 'index.html')
  res.writeHead(200, { 'Content-Type': MIME[extname(archivo)] ?? 'application/octet-stream' })
  createReadStream(archivo).pipe(res)
})
await new Promise((r) => servidor.listen(0, '127.0.0.1', r))
const direccionCelular = `http://localhost:${servidor.address().port}/`

async function anotar(p, monto, descripcion) {
  await ir(p, 'Anotar')
  await p.locator('.rapido input[name=monto]').fill(monto)
  await p.locator('.rapido input[name=descripcion]').fill(descripcion)
  await p.locator('.rapido input[name=monto]').press('Enter')
}
const verGasto = (p, descripcion) => p.getByText(descripcion).first().waitFor({ timeout: 500 })
async function primeraVez(p) {
  await p.getByText('Elegí un PIN').waitFor()
  await p.locator('#pin').fill('1234')
  await p.locator('#pin2').fill('1234')
  await p.getByRole('button', { name: 'Crear PIN' }).click()
  await p.getByRole('button', { name: 'Empezar' }).click()
  await p.getByText('Blue · $ 1.680').waitFor()
  await p.locator('input[name=cambio]').fill('1500')
  await p.getByRole('button', { name: 'Empezar' }).click()
}

let pc
let navegador
try {
  console.log('La PC: primera vez y un gasto')
  pc = await abrirPC()
  await primeraVez(pc.p)
  await anotar(pc.p, '100', 'Gasto de la PC')
  const archivo = join(carpeta, 'datos', 'finanzas.json')
  await esperarQue('guardado en la PC', async () => assert.match(await readFile(archivo, 'utf8'), /Gasto de la PC/))

  console.log('El celular: primera vez, sin vincular')
  navegador = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }))
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 } })
  await contexto.route('https://dolarapi.com/**', dolar)
  await contexto.route('https://criptoya.com/**', (r) => r.abort())
  await contexto.route('https://api.github.com/**', (r) => r.fulfill({ json: { tag_name: 'android-1' } }))
  const c = await contexto.newPage()
  vigilar(c, 'celular')
  await c.goto(direccionCelular)
  await primeraVez(c)
  await anotar(c, '7', 'Gasto viejo del celular')
  await esperarQue('el celular guarda solo', () => verGasto(c, 'Gasto viejo del celular'))
  await esperarQue('sin vincular dice que es solo de este celular', async () =>
    assert.equal(limpio(await c.locator('.sincro').innerText()), 'Solo en este dispositivo'))

  console.log('Vincular')
  await ir(pc.p, 'Ajustes')
  await pc.p.getByRole('button', { name: 'Vincular un celular' }).click()
  const ventana = pc.p.getByRole('dialog')
  await ventana.locator('.codigo-qr').waitFor()
  const codigo = await ventana.locator('.codigo-grande').innerText()
  assert.match(codigo, /^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/, 'el código se ve en dos partes')
  await pc.p.screenshot({ path: 'e2e/capturas/sincro-01-codigo.png' })

  await ir(c, 'Más')
  await c.getByRole('heading', { name: 'Sincronizar con la PC' }).waitFor()
  await c.getByRole('button', { name: 'Escribir el código' }).click()
  const manual = c.getByRole('dialog')
  await manual.getByLabel('Dirección de la PC').fill('127.0.0.1')
  await manual.getByLabel('Código').fill('AAAAA-22222')
  await manual.getByRole('button', { name: 'Vincular' }).click()
  await manual.getByText('La PC no aceptó el código').waitFor()
  console.log('  ✓ un código equivocado no entra')
  await manual.getByLabel('Código').fill(codigo.toLowerCase())
  await manual.getByRole('button', { name: 'Vincular' }).click()
  await c.getByText('Vinculado con la PC').waitFor()
  await pc.p.getByText('Celular vinculado').waitFor()
  console.log('  ✓ la PC lo muestra en la lista')

  console.log('Los datos de la PC mandan sobre los del celular')
  await ir(c, 'Anotar')
  await esperarQue('el celular ve el gasto de la PC', () => verGasto(c, 'Gasto de la PC'))
  assert.equal(await c.getByText('Gasto viejo del celular').count(), 0, 'lo viejo del celular se reemplaza')
  await esperarQue('dice sincronizado', async () =>
    assert.match(limpio(await c.locator('.sincro').innerText()), /Sincronizado con/))

  console.log('Del celular a la PC')
  await anotar(c, '33', 'Anotado en el celular')
  await ir(pc.p, 'Anotar')
  await esperarQue('la PC lo ve sin recargar', () => verGasto(pc.p, 'Anotado en el celular'))
  assert.match(await readFile(archivo, 'utf8'), /Anotado en el celular/)

  console.log('De la PC al celular')
  await anotar(pc.p, '44', 'Anotado en la PC')
  await ir(c, 'Más')
  await c.getByRole('button', { name: 'Sincronizar ahora' }).click()
  await ir(c, 'Anotar')
  await esperarQue('el celular lo ve', () => verGasto(c, 'Anotado en la PC'))
  await c.screenshot({ path: 'e2e/capturas/sincro-02-celular.png' })

  console.log('Sin la PC: queda pendiente y llega después')
  await pc.app.close()
  pc = undefined
  await anotar(c, '55', 'Anotado sin la PC')
  await esperarQue('avisa que está sin la PC', async () =>
    assert.match(limpio(await c.locator('.sincro').innerText()), /Sin la PC · 1 cambio pendiente/), 20000)
  pc = await abrirPC()
  await pc.p.getByText('Ingresá tu PIN').waitFor()
  await ir(c, 'Más')
  await c.getByRole('button', { name: 'Sincronizar ahora' }).click()
  await esperarQue('llegó a la PC aunque estaba bloqueada', async () =>
    assert.match(await readFile(archivo, 'utf8'), /Anotado sin la PC/))
  await esperarQue('el celular quedó al día', async () =>
    assert.match(limpio(await c.locator('.sincro').innerText()), /Sincronizado con/))

  console.log('Desvincular desde la PC')
  await pc.p.locator('#pin').fill('1234')
  await pc.p.getByRole('button', { name: 'Entrar' }).click()
  await ir(pc.p, 'Ajustes')
  await pc.p.getByRole('button', { name: 'Desvincular' }).click()
  await pc.p.getByText('desvinculado').waitFor()
  await c.getByRole('button', { name: 'Sincronizar ahora' }).click()
  // Sin celulares vinculados la PC apaga su servidor, así que el celular directamente no la encuentra.
  await c.getByText(/La PC no reconoce este celular|No se encontró la PC/).waitFor()
  console.log('  ✓ el celular ya no entra')
  await c.screenshot({ path: 'e2e/capturas/sincro-03-desvinculado.png' })

  assert.deepEqual(problemas, [], 'sin errores en la consola')
  console.log('\nTodo bien.')
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await pc?.app.close().catch(() => {})
  await navegador?.close().catch(() => {})
  servidor.close()
  await rm(carpeta, { recursive: true, force: true })
}
