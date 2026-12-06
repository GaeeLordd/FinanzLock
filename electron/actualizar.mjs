// Actualiza FinanzLock desde su repositorio de GitHub (la carpeta de la app es un clon con git).
import { execFile, spawn } from 'node:child_process'
import { existsSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const RAMA = 'main'

function git(raiz, args, timeout = 20_000) {
  return new Promise((ok, mal) =>
    // Sin preguntas: ni en la consola ni con la ventana de inicio de sesión de Git Credential Manager.
    execFile('git', args, { cwd: raiz, timeout, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } },
      (e, salida, errores) => (e ? mal(Object.assign(e, { detalle: String(errores).trim() })) : ok(String(salida).trim()))),
  )
}

/** Por qué falló el fetch: GitHub no dejó entrar (sesión vencida o sin acceso al repositorio privado) o no hubo red. */
export function clasificarFalla(error) {
  const texto = `${error?.detalle ?? ''} ${error?.message ?? ''}`
  return /Repository not found|Authentication failed|could not read Username|terminal prompts disabled|Permission denied|\b403\b|\b401\b/i.test(texto)
    ? 'sin-permiso'
    : 'sin-conexion'
}

/** El commit que se está usando, para mostrarlo en la app. */
export async function versionActual(raiz) {
  try {
    const [hash, fecha] = (await git(raiz, ['log', '-1', '--format=%h|%cI'])).split('|')
    return { hash, fecha }
  } catch {
    return null
  }
}

/**
 * Compara con GitHub. Solo ofrece actualizar si se puede avanzar sin pisar nada:
 * en la rama main, sin cambios hechos a mano en los archivos y sin commits propios.
 */
export async function buscarActualizacion(raiz) {
  try {
    await git(raiz, ['rev-parse', '--is-inside-work-tree'])
  } catch {
    return { estado: 'sin-git' }
  }
  if ((await git(raiz, ['symbolic-ref', '--short', '-q', 'HEAD']).catch(() => '')) !== RAMA) return { estado: 'otra-rama' }
  try {
    await git(raiz, ['fetch', '--quiet', 'origin', RAMA], 15_000)
  } catch (e) {
    return { estado: clasificarFalla(e) }
  }
  const [local, remoto] = await Promise.all([git(raiz, ['rev-parse', 'HEAD']), git(raiz, ['rev-parse', `origin/${RAMA}`])])
  if (local === remoto) return { estado: 'al-dia' }
  const avanza = await git(raiz, ['merge-base', '--is-ancestor', 'HEAD', `origin/${RAMA}`]).then(() => true, () => false)
  if (!avanza) return { estado: 'distinto' }
  if (await git(raiz, ['status', '--porcelain', '--untracked-files=no'])) return { estado: 'cambios-locales' }
  return { estado: 'hay', cuantos: Number(await git(raiz, ['rev-list', '--count', `HEAD..origin/${RAMA}`])) }
}

/** Baja la versión nueva. Devuelve si cambiaron las dependencias (hace falta npm ci, con la app cerrada). */
export async function bajar(raiz) {
  const antes = await git(raiz, ['rev-parse', 'HEAD'])
  await git(raiz, ['merge', '--ff-only', '--quiet', `origin/${RAMA}`])
  const cambiados = (await git(raiz, ['diff', '--name-only', antes, 'HEAD'])).split('\n')
  return { antes, dependencias: cambiados.some((a) => a === 'package.json' || a === 'package-lock.json') }
}

/** Vuelve al commit anterior si la versión nueva no se pudo compilar (el árbol estaba limpio antes de bajarla). */
export const volver = (raiz, commit) => git(raiz, ['reset', '--hard', '--quiet', commit])

/**
 * Compila la interfaz con Vite en dist-nuevo y recién al terminar bien reemplaza dist,
 * así un error a mitad de camino no deja la app sin abrir. `node` es el ejecutable que corre Vite.
 */
export function compilar(raiz, node = process.execPath, env = { ELECTRON_RUN_AS_NODE: '1' }) {
  const nuevo = join(raiz, 'dist-nuevo')
  const vite = join(raiz, 'node_modules', 'vite', 'bin', 'vite.js')
  return new Promise((ok, mal) => {
    let errores = ''
    const p = spawn(node, [vite, 'build', '--outDir', nuevo, '--emptyOutDir', '--logLevel', 'error'],
      { cwd: raiz, windowsHide: true, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', ...env } })
    p.stderr.on('data', (d) => { errores += d })
    p.on('error', mal)
    p.on('exit', (codigo) => {
      const limpio = errores.replace(/\x1b\[[0-9;]*m/g, '').trim()
      if (codigo !== 0) return mal(new Error(limpio || `Vite terminó con código ${codigo}`))
      const dist = join(raiz, 'dist')
      const viejo = join(raiz, 'dist-viejo')
      rmSync(viejo, { recursive: true, force: true })
      if (existsSync(dist)) renameSync(dist, viejo)
      renameSync(nuevo, dist)
      rmSync(viejo, { recursive: true, force: true })
      ok()
    })
  })
}

/**
 * Cuando cambian las dependencias hay que reinstalarlas con la app cerrada (Electron está dentro de node_modules).
 * Abre una ventana de consola con scripts/actualizar.mjs, que espera a que la app se cierre y la vuelve a abrir.
 */
export function actualizarConLaAppCerrada(raiz) {
  const script = join(raiz, 'scripts', 'actualizar.mjs')
  spawn('cmd.exe', ['/d', '/c', 'start', 'FinanzLock - actualizando', 'node', script, String(process.pid)],
    { cwd: raiz, detached: true, stdio: 'ignore' }).unref()
}
