import { useSyncExternalStore } from 'react'
import type { Busqueda } from '../datos/plataforma.ts'
import { plataforma } from '../datos/plataforma.ts'

// FinanzLock se actualiza desde su repositorio de GitHub: al abrir compara con la última versión y, si hay
// una nueva, la baja, la compila y se reinicia sola. Las pantallas solo leen el estado.

let hayVersionNueva = false
/** GitHub no dejó entrar al repositorio: sin esto la app dejaría de actualizarse sin avisar. */
let sinPermiso = false
let actualizando = false
let error = ''
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())
const espera = (ms: number) => new Promise<null>((f) => setTimeout(() => f(null), ms))

/** Cuánto se espera al abrir antes de seguir sin la respuesta de GitHub (si llega después, se ofrece actualizar). */
const ESPERA_AL_ABRIR = 4000

export async function buscarVersionNueva(): Promise<Busqueda | null> {
  const p = plataforma()
  if (!p) return null
  const r = await p.buscarActualizacion().catch(() => ({ estado: 'sin-conexion' }) as const)
  if (r.estado === 'hay' && !hayVersionNueva) {
    hayVersionNueva = true
    avisar()
  }
  if ((r.estado === 'sin-permiso') !== sinPermiso) {
    sinPermiso = r.estado === 'sin-permiso'
    avisar()
  }
  return r
}

/** Baja la versión nueva y reinicia la app. Mientras tanto se ve la portada con «Actualizando…». */
export async function actualizarApp() {
  const p = plataforma()
  if (actualizando || !p) return
  actualizando = true
  error = ''
  avisar()
  const r: { ok: boolean; error?: string; descarga?: boolean } = await p.actualizar().catch((e: Error) => ({ ok: false, error: e.message }))
  // En Android se abrió la descarga: la instala Android y la app sigue abierta mientras tanto.
  if (r.descarga) {
    actualizando = false
    hayVersionNueva = false
    avisar()
    return
  }
  // En la PC, si salió bien, la app ya se está reiniciando.
  if (r.ok) return
  actualizando = false
  error = r.error ?? 'No se pudo actualizar.'
  avisar()
}

let alAbrir: Promise<void> | undefined
/** Al abrir: si GitHub responde enseguida y hay versión nueva, actualiza sola antes de pedir el PIN. */
export function revisarAlAbrir(): Promise<void> {
  alAbrir ??= (async () => {
    const r = await Promise.race([buscarVersionNueva(), espera(ESPERA_AL_ABRIR)])
    // En Android no se actualiza sola (habría que abrir la descarga cada vez): se ofrece con un aviso.
    if (r?.estado === 'hay' && plataforma()?.tipo === 'escritorio') await actualizarApp()
  })()
  return alAbrir
}

const suscribir = (f: () => void) => {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}

export const useVersionNueva = () => useSyncExternalStore(suscribir, () => hayVersionNueva)
export const useActualizando = () => useSyncExternalStore(suscribir, () => actualizando)
export const useErrorActualizacion = () => useSyncExternalStore(suscribir, () => error)
export const useSinPermiso = () => useSyncExternalStore(suscribir, () => sinPermiso)

export const AYUDA_SIN_PERMISO =
  'GitHub no dejó entrar al repositorio de FinanzLock (la sesión de Git venció o esta cuenta no tiene acceso), así que no se puede actualizar. ' +
  'Abrí una consola en la carpeta de la app y ejecutá «git fetch»: te pide iniciar sesión de nuevo.'
