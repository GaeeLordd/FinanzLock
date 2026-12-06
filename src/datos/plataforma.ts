import type { Estado, Op } from '../dominio/documentos.ts'
import { aplicarOps, estadoVacio } from '../dominio/documentos.ts'
import type { Instantanea, Repositorio, Sincro } from './repositorio.ts'

// Dónde corre FinanzLock: en la PC (Electron, electron/preload.cjs) o en Android (Capacitor, android.ts).
// Las dos ofrecen lo mismo a la interfaz: PIN, datos por operaciones y actualizaciones. Cada una suma lo suyo
// para sincronizar: la PC atiende a los celulares (`pc`) y el celular se vincula a una PC (`celular`).
// En el navegador (npm run dev) no hay plataforma y la app guarda en localStorage.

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
  /** Dónde están los datos (en la PC, la carpeta). */
  carpeta: string
}

/** Lo que llega de afuera: datos cambiados por otro dispositivo y cómo va la sincronización. */
export interface Novedad {
  estado?: Partial<Estado>
  pendientes?: number
  sincro?: Sincro
}

export interface Dispositivo {
  id: string
  nombre: string
  creado: number
  visto: number | null
}

export interface Vinculo {
  codigo: string
  ips: string[]
  puerto: number
  /** El código QR en SVG. */
  qr: string
  vence: number
}

export interface Opciones {
  segundoPlano: boolean
  conWindows: boolean
}

/** La PC: atiende a los celulares vinculados. */
export interface LadoPC {
  iniciarVinculo(): Promise<Vinculo>
  cancelarVinculo(): Promise<void>
  listarDispositivos(): Promise<{ dispositivos: Dispositivo[]; vinculando: boolean; encendido: boolean; error: string; ips: string[] }>
  quitarDispositivo(id: string): Promise<void>
  alCambiarDispositivos(f: () => void): () => void
  leerOpciones(): Promise<Opciones>
  cambiarOpciones(o: Partial<Opciones>): Promise<Opciones>
}

export interface EstadoVinculo {
  pc: string
  ips: string[]
  ultima: number | null
  error: string
}

/** El celular: se vincula a una PC y sincroniza con ella. */
export interface LadoCelular {
  /** Con el texto del código QR o con la dirección y el código escritos a mano. */
  vincular(datos: { qr: string } | { direccion: string; codigo: string }): Promise<void>
  desvincular(): Promise<void>
  vinculo(): Promise<EstadoVinculo | null>
  sincronizar(): Promise<void>
  /** Escanea un código QR con la cámara. null si se canceló o no hay escáner. */
  escanear(): Promise<string | null>
}

export interface Plataforma {
  tipo: 'escritorio' | 'android'
  /** También bloquea: se llama una sola vez por apertura (ver datosDeInicio). */
  inicio(): Promise<Inicio>
  crearPin(pin: string): Promise<void>
  probarPin(pin: string): Promise<IntentoPin>
  cambiarPin(actual: string, nuevo: string): Promise<{ ok: boolean; error?: string }>
  bloquear(): Promise<void>
  leerDatos(): Promise<Partial<Estado> | null>
  escribir(ops: Op[]): Promise<void>
  alCambiar(f: (n: Novedad) => void): () => void
  buscarActualizacion(): Promise<Busqueda>
  /** En la PC, si sale bien, la app se reinicia y la promesa no llega a resolverse. En Android abre la descarga. */
  actualizar(): Promise<{ ok: boolean; error?: string; descarga?: boolean }>
  abrirCarpeta?(): Promise<unknown>
  /** Solo en la PC: pregunta y desinstala FinanzLock. false si se canceló. */
  desinstalar?(): Promise<boolean>
  /** Guarda o comparte un archivo (en Android el WebView no descarga solo). */
  entregarArchivo?(nombre: string, contenido: string, tipo: string): Promise<boolean>
  pc?: LadoPC
  celular?: LadoCelular
}

let actual: Plataforma | undefined
/** La plataforma en la que corre la app, o undefined en el navegador. */
export const plataforma = () => actual

/** Se llama una vez, antes de mostrar la app. */
export async function prepararPlataforma() {
  if (window.finanzlock) actual = (await import('./escritorio.ts')).crearEscritorio(window.finanzlock)
  else if (import.meta.env.MODE === 'android') actual = (await import('./android.ts')).crearAndroid()
}

let inicio: Inicio | null = null
/** Pide el estado al abrir y lo recuerda para Ajustes (volver a llamar a `inicio` bloquearía la app). */
export async function iniciar(p: Plataforma) {
  inicio = await p.inicio()
  return inicio
}
export const datosDeInicio = () => inicio

/** Los datos de la plataforma, con lo que se ve al instante y lo que llega de otros dispositivos. */
export function crearRepositorioPlataforma(p: Plataforma, inicial: Partial<Estado> | null): Repositorio {
  let estado: Estado = { ...estadoVacio(), ...(inicial ?? {}) }
  let pendientes = 0
  let sincro: Sincro | undefined
  const oyentes = new Set<(i: Instantanea) => void>()
  let fallar: (m: string) => void = () => {}
  const instantanea = (): Instantanea => ({ estado, listo: true, confirmado: true, pendientes, sincro })
  const avisar = () => { for (const f of oyentes) f(instantanea()) }
  let dejar: (() => void) | undefined

  return {
    // Los datos viven en el dispositivo; si está vinculado, el estado de la sincronización lo dice instantanea.sincro.
    local: true,
    suscribir(alCambiar, alFallar) {
      fallar = alFallar
      oyentes.add(alCambiar)
      dejar ??= p.alCambiar((n) => {
        if (n.estado) estado = { ...estadoVacio(), ...n.estado }
        if (n.pendientes !== undefined) pendientes = n.pendientes
        if (n.sincro) sincro = n.sincro
        avisar()
      })
      alCambiar(instantanea())
      return () => {
        oyentes.delete(alCambiar)
        if (!oyentes.size) {
          dejar?.()
          dejar = undefined
        }
      }
    },
    escribir(ops) {
      // Se ve al instante; la plataforma lo guarda y, si hace falta, lo manda a la PC.
      estado = aplicarOps(estado, ops)
      avisar()
      p.escribir(ops).catch(() => fallar('No se pudo guardar. Revisá que haya espacio.'))
    },
    verDesde() {},
    leerTodo: async () => ({ estado, completo: true }),
  }
}
