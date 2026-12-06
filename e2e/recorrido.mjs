// Prueba de punta a punta de la app de escritorio: PIN, primer inicio, datos en archivo, bloqueo y cambio de PIN.
// Usa una carpeta de datos temporal (FINANZLOCK_CARPETA): no toca los datos de verdad.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron } from 'playwright-core'

const carpeta = await mkdtemp(join(tmpdir(), 'finanzlock-'))
await mkdir('e2e/capturas', { recursive: true })
const problemas = []
const limpio = (t) => t.replace(/[  ]/g, ' ')
const cifra = (p, rotulo) => p.locator('.cifra', { hasText: rotulo }).locator('.monto').innerText().then(limpio)
const ir = (p, nombre) => p.getByRole('navigation').getByRole('button', { name: nombre, exact: true }).click()
async function esperarQue(desc, f, ms = 15000) {
  const fin = Date.now() + ms
  let ultimo
  for (;;) {
    try { await f(); break } catch (e) { ultimo = e }
    if (Date.now() > fin) throw new Error(`${desc}: ${ultimo.message}`)
    await new Promise((r) => setTimeout(r, 100))
  }
  console.log(`  ✓ ${desc}`)
}

async function abrir() {
  const app = await electron.launch({
    args: ['.'],
    env: { ...process.env, FINANZLOCK_CARPETA: carpeta, FINANZLOCK_SIN_ACTUALIZAR: '1' },
  })
  // DolarApi simulada: la prueba no depende de internet ni del valor del día.
  await app.context().route('https://dolarapi.com/**', (r) =>
    r.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: ['oficial', 'blue'].map((casa) => ({
        moneda: 'USD', casa, compra: 1, venta: casa === 'blue' ? 1680 : 1630, fechaActualizacion: '2026-11-30T20:56:00.000Z',
      })),
    }))
  await app.context().route('https://criptoya.com/**', (r) => r.abort())
  const p = await app.firstWindow()
  p.on('pageerror', (e) => problemas.push(e.message))
  p.on('console', (m) => {
    if (/Content.Security.Policy|same key|act\(|Maximum update/i.test(m.text())) problemas.push(m.text())
  })
  return { app, p }
}

async function entrar(p, pin) {
  await p.getByText('Ingresá tu PIN').waitFor()
  await p.locator('#pin').fill(pin)
  await p.getByRole('button', { name: 'Entrar' }).click()
}
const leerDesdeLaPagina = (p) => p.evaluate(() => window.finanzlock.leerDatos().then(() => 'abierto', () => 'bloqueado'))

let app
try {
  console.log('Primera vez: crear el PIN y configurar')
  let p
  ;({ app, p } = await abrir())
  await p.getByText('Elegí un PIN').waitFor()
  assert.equal(await leerDesdeLaPagina(p), 'bloqueado', 'sin PIN la página no puede leer los datos')
  await p.locator('#pin').fill('12ab34')
  assert.equal(await p.locator('#pin').inputValue(), '1234', 'el PIN acepta solo números')
  await p.locator('#pin2').fill('9999')
  await p.getByRole('button', { name: 'Crear PIN' }).click()
  await p.getByText('Los dos PIN no coinciden').waitFor()
  await p.locator('#pin2').fill('1234')
  await p.screenshot({ path: 'e2e/capturas/01-crear-pin.png' })
  await p.getByRole('button', { name: 'Crear PIN' }).click()

  await p.getByRole('button', { name: 'Empezar' }).click()
  await p.getByText('Blue · $ 1.680').waitFor()
  await p.locator('input[name=cambio]').fill('1500')
  await p.getByRole('button', { name: 'Empezar' }).click()
  await esperarQue('ingresos 800', async () => assert.equal(await cifra(p, 'Ingresos'), 'US$ 800'))
  await esperarQue('dice que es solo de esta PC', async () => assert.equal(limpio(await p.locator('.sincro').innerText()), 'Solo en este dispositivo'))

  console.log('Anotar un gasto y verlo en el archivo')
  await ir(p, 'Anotar')
  await p.locator('.rapido input[name=monto]').fill('25')
  await p.locator('.rapido input[name=descripcion]').fill('Café con medialunas')
  await p.locator('.rapido input[name=monto]').press('Enter')
  const archivo = join(carpeta, 'datos', 'finanzas.json')
  await esperarQue('guardado en finanzas.json', async () => assert.match(await readFile(archivo, 'utf8'), /Café con medialunas/))
  await ir(p, 'Inicio')
  await p.screenshot({ path: 'e2e/capturas/02-inicio.png' })

  console.log('Bloquear y desbloquear')
  await ir(p, 'Ajustes')
  await p.getByRole('heading', { name: 'Seguridad y datos' }).waitFor()
  await p.screenshot({ path: 'e2e/capturas/03-ajustes.png', fullPage: true })
  await p.getByRole('button', { name: 'Bloquear ahora' }).click()
  await p.getByText('Ingresá tu PIN').waitFor()
  assert.equal(await leerDesdeLaPagina(p), 'bloqueado', 'bloqueada no se pueden leer los datos')
  await entrar(p, '0000')
  await p.getByText('PIN incorrecto').waitFor()
  await p.screenshot({ path: 'e2e/capturas/04-pin-incorrecto.png' })
  await p.locator('#pin').fill('1234')
  await p.getByRole('button', { name: 'Entrar' }).click()
  await p.getByRole('heading', { name: 'Ajustes' }).waitFor()
  console.log('  ✓ vuelve a donde estaba')

  console.log('Cambiar el PIN')
  await ir(p, 'Ajustes')
  await p.getByRole('button', { name: 'Cambiar el PIN' }).click()
  const v = p.getByRole('dialog')
  await v.getByLabel('PIN actual').fill('1111')
  await v.getByLabel('PIN nuevo (4 a 8 números)').fill('567890')
  await v.getByLabel('Repetí el PIN nuevo').fill('567890')
  await v.getByRole('button', { name: 'Cambiar' }).click()
  await v.getByText('El PIN actual no es correcto').waitFor()
  await v.getByLabel('PIN actual').fill('1234')
  await v.getByRole('button', { name: 'Cambiar' }).click()
  await p.getByText('PIN cambiado').waitFor()
  await app.close()

  console.log('Volver a abrir: los datos siguen y vale el PIN nuevo')
  ;({ app, p } = await abrir())
  await entrar(p, '1234')
  await p.getByText('PIN incorrecto').waitFor()
  await p.locator('#pin').fill('567890')
  await p.getByRole('button', { name: 'Entrar' }).click()
  await ir(p, 'Anotar')
  await esperarQue('el gasto sigue guardado', () => p.getByText('Café con medialunas').first().waitFor({ timeout: 500 }))
  const respaldos = await readdir(join(carpeta, 'datos', 'respaldos'))
  assert.equal(respaldos.length, 1, 'hay una copia automática del día')
  assert.ok(existsSync(join(carpeta, 'pin.json')))
  assert.doesNotMatch(await readFile(join(carpeta, 'pin.json'), 'utf8'), /567890/, 'el PIN no se guarda en texto')
  await app.close()
  app = undefined

  assert.deepEqual(problemas, [], 'sin errores en la consola')
  console.log('\nTodo bien.')
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await app?.close().catch(() => {})
  await rm(carpeta, { recursive: true, force: true })
}
