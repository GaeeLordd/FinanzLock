// Lo abre FinanzLock cuando una versión nueva cambia las dependencias: espera a que la app se cierre,
// las reinstala, compila y la vuelve a abrir. Corre con el Node instalado en la PC, en su propia ventana.
import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compilar } from '../electron/actualizar.mjs'

const raiz = dirname(dirname(fileURLToPath(import.meta.url)))
const pid = Number(process.argv[2])
const espera = (ms) => new Promise((f) => setTimeout(f, ms))
const vive = (p) => {
  try {
    process.kill(p, 0)
    return true
  } catch {
    return false
  }
}
async function terminarConError(mensaje) {
  console.error(`\n${mensaje}\nAbrí una consola en ${raiz} y ejecutá "npm ci" y después "npm run build".`)
  console.error('Esta ventana se cierra en 2 minutos.')
  await espera(120_000)
  process.exit(1)
}

console.log('Actualizando FinanzLock. No cierres esta ventana.\n')
for (let i = 0; pid && vive(pid) && i < 100; i++) await espera(300)

console.log('Instalando lo necesario…')
const ci = spawnSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: raiz, stdio: 'inherit', shell: true })
if (ci.status !== 0) await terminarConError('No se pudieron instalar las dependencias.')

console.log('\nPreparando la app…')
try {
  await compilar(raiz, process.execPath, {})
} catch (e) {
  await terminarConError(`No se pudo compilar: ${e.message}`)
}

const electron = createRequire(import.meta.url)('electron')
spawn(electron, ['.'], { cwd: raiz, detached: true, stdio: 'ignore' }).unref()
console.log('\nListo.')
