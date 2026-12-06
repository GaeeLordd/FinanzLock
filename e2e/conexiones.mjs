// Revisa las conexiones reales, sin simular nada: DolarApi, CriptoYa y el repositorio de GitHub.
// Abre la app con una carpeta de datos temporal (no toca tus datos). Necesita internet.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron } from 'playwright-core'

const NOMBRES = ['Oficial', 'Blue', 'MEP', 'MEP AL30', 'CCL', 'Mayorista', 'Cripto', 'Tarjeta']
const carpeta = await mkdtemp(join(tmpdir(), 'finanzlock-conexiones-'))
const problemas = []
let app
try {
  // Sin FINANZLOCK_SIN_ACTUALIZAR: busca actualizaciones como al abrirla de verdad.
  app = await electron.launch({ args: ['.'], env: { ...process.env, FINANZLOCK_CARPETA: carpeta } })
  const p = await app.firstWindow()
  p.on('pageerror', (e) => problemas.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') problemas.push(m.text()) })
  p.on('requestfailed', (r) => problemas.push(`${r.url()}: ${r.failure()?.errorText}`))
  const respuestas = {}
  p.on('response', (r) => {
    const host = new URL(r.url()).host
    if (host === 'dolarapi.com' || host === 'criptoya.com') respuestas[host] = r.status()
  })

  console.log('GitHub')
  const busqueda = await p.evaluate(() => window.finanzlock.buscarActualizacion())
  console.log(`  búsqueda de actualizaciones: ${busqueda.estado}${busqueda.cuantos ? ` (${busqueda.cuantos} commits)` : ''}`)
  assert.ok(['al-dia', 'hay'].includes(busqueda.estado), `no se pudo consultar el repositorio: ${busqueda.estado}`)

  console.log('Dólar')
  await p.getByText('Elegí un PIN').waitFor({ timeout: 30_000 })
  await p.locator('#pin').fill('1234')
  await p.locator('#pin2').fill('1234')
  await p.getByRole('button', { name: 'Crear PIN' }).click()
  await p.getByRole('button', { name: 'Empezar' }).click()
  await p.getByText(/Oficial · \$/).waitFor({ timeout: 20_000 })
  await p.locator('input[name=cambio]').fill('1500')
  await p.getByRole('button', { name: 'Empezar' }).click()
  await p.getByRole('navigation').getByRole('button', { name: 'Tipo de cambio', exact: true }).click()
  const tarjeta = p.locator('section.tarjeta', { hasText: 'Actualizar solo' })
  await tarjeta.getByText(/\$\s?[\d.]+/).first().waitFor({ timeout: 20_000 })
  const texto = (await tarjeta.innerText()).replace(/[  ]/g, ' ')
  const lineas = texto.split('\n').filter((l) => l.includes('$'))
  for (const l of lineas) console.log(`  ${l.trim()}`)
  for (const n of NOMBRES) {
    assert.ok(lineas.some((l) => new RegExp(`^${n}\\b(?! AL30)`).test(l.trim())) || texto.includes(n), `falta ${n}`)
  }
  assert.equal(respuestas['dolarapi.com'], 200, 'DolarApi no respondió 200')
  assert.equal(respuestas['criptoya.com'], 200, 'CriptoYa no respondió 200')
  assert.ok(lineas.some((l) => l.includes('MEP AL30')), 'falta el MEP AL30 de CriptoYa con valor')
  console.log(`  DolarApi ${respuestas['dolarapi.com']} · CriptoYa ${respuestas['criptoya.com']}`)
  await p.screenshot({ path: 'e2e/capturas/conexiones.png', fullPage: true })

  assert.deepEqual(problemas, [], 'sin errores en la consola ni pedidos fallidos')
  console.log('\nConexiones bien.')
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await app?.close().catch(() => {})
  await rm(carpeta, { recursive: true, force: true })
}
