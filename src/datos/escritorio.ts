import type { Estado } from '../dominio/documentos.ts'
import { aplicarOps, estadoVacio } from '../dominio/documentos.ts'
import type { Instantanea, Repositorio } from './repositorio.ts'

// Lo que ofrece la app de escritorio (electron/preload.cjs). En el navegador (npm run dev) no existe.

export interface Version {
  hash: string
  fecha: string
}

export type Busqueda =
  | { estado: 'hay'; cuantos: number }
  | { estado: 'al-dia' | 'sin-conexion' | 'sin-permiso' | 'sin-git' | 'otra-rama' | 'distinto' | 'cambios-locales' }

export type IntentoPin = { ok: true } | { ok: false; esperar?: number; quedan?: number }

export interface Inicio {
  pin: 'crear' | 'pedir'
  version: Version | null
  /** Dónde están los datos en esta PC. */
  carpeta: string
}

export interface Escritorio {
  /** También bloquea: se llama una sola vez por apertura (ver datosDeInicio). */
  inicio(): Promise<Inicio>
  crearPin(pin: string): Promise<void>
  probarPin(pin: string): Promise<IntentoPin>
  cambiarPin(actual: string, nuevo: string): Promise<{ ok: boolean; error?: string }>
  bloquear(): Promise<void>
  leerDatos(): Promise<Partial<Estado> | null>
  guardarDatos(estado: Estado): Promise<void>
  abrirCarpeta(): Promise<string>
  buscarActualizacion(): Promise<Busqueda>
  /** Si sale bien, la app se reinicia y la promesa no llega a resolverse. */
  actualizar(): Promise<{ ok: boolean; error?: string }>
}

declare global {
  interface Window {
    finanzlock?: Escritorio
  }
}

export const escritorio: Escritorio | undefined = window.finanzlock

let inicio: Inicio | null = null
/** Pide el estado al abrir y lo recuerda para Ajustes (volver a llamar a `inicio` bloquearía la app). */
export async function iniciar(api: Escritorio) {
  inicio = await api.inicio()
  return inicio
}
export const datosDeInicio = () => inicio

/** Datos en un archivo de esta PC. Se cargan enteros al desbloquear y cada cambio guarda el archivo completo. */
export function crearRepositorioArchivo(api: Escritorio, inicial: Partial<Estado> | null): Repositorio {
  let estado: Estado = { ...estadoVacio(), ...(inicial ?? {}) }
  const oyentes = new Set<(i: Instantanea) => void>()
  let fallar: (m: string) => void = () => {}
  const instantanea = (): Instantanea => ({ estado, listo: true, confirmado: true, pendientes: 0 })

  return {
    local: true,
    suscribir(alCambiar, alFallar) {
      fallar = alFallar
      oyentes.add(alCambiar)
      alCambiar(instantanea())
      return () => void oyentes.delete(alCambiar)
    },
    escribir(ops) {
      estado = aplicarOps(estado, ops)
      for (const f of oyentes) f(instantanea())
      api.guardarDatos(estado).catch(() => fallar('No se pudo guardar en el disco. Revisá que haya espacio.'))
    },
    verDesde() {},
    leerTodo: async () => ({ estado, completo: true }),
  }
}
