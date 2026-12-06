import type { Estado } from '../dominio/documentos.ts'
import type { OpJSON } from '../dominio/transporte.ts'
import { codificarOps } from '../dominio/transporte.ts'
import type { Busqueda, Dispositivo, Inicio, IntentoPin, Opciones, Plataforma, Vinculo } from './plataforma.ts'

/** Lo que expone electron/preload.cjs. */
export interface ApiElectron {
  inicio(): Promise<Inicio>
  crearPin(pin: string): Promise<void>
  probarPin(pin: string): Promise<IntentoPin>
  cambiarPin(actual: string, nuevo: string): Promise<{ ok: boolean; error?: string }>
  bloquear(): Promise<void>
  leerDatos(): Promise<Partial<Estado> | null>
  escribirDatos(ops: OpJSON[]): Promise<void>
  alCambiarDatos(f: (estado: Partial<Estado>) => void): () => void
  abrirCarpeta(): Promise<string>
  /** Pregunta y, si se acepta, desinstala y cierra la app (la promesa no llega a resolverse). */
  desinstalar(): Promise<boolean>
  buscarActualizacion(): Promise<Busqueda>
  actualizar(): Promise<{ ok: boolean; error?: string }>
  iniciarVinculo(): Promise<Vinculo>
  cancelarVinculo(): Promise<void>
  listarDispositivos(): Promise<{ dispositivos: Dispositivo[]; vinculando: boolean; encendido: boolean; error: string; ips: string[] }>
  quitarDispositivo(id: string): Promise<void>
  alCambiarDispositivos(f: () => void): () => void
  leerOpciones(): Promise<Opciones>
  cambiarOpciones(o: Partial<Opciones>): Promise<Opciones>
}

declare global {
  interface Window {
    finanzlock?: ApiElectron
  }
}

/** FinanzLock en la PC: los datos los guarda el proceso principal de Electron. */
export function crearEscritorio(api: ApiElectron): Plataforma {
  return {
    tipo: 'escritorio',
    inicio: api.inicio,
    crearPin: api.crearPin,
    probarPin: api.probarPin,
    cambiarPin: api.cambiarPin,
    bloquear: api.bloquear,
    leerDatos: api.leerDatos,
    escribir: (ops) => api.escribirDatos(codificarOps(ops)),
    alCambiar: (f) => api.alCambiarDatos((estado) => f({ estado })),
    buscarActualizacion: api.buscarActualizacion,
    actualizar: api.actualizar,
    abrirCarpeta: api.abrirCarpeta,
    desinstalar: api.desinstalar,
    pc: {
      iniciarVinculo: api.iniciarVinculo,
      cancelarVinculo: api.cancelarVinculo,
      listarDispositivos: api.listarDispositivos,
      quitarDispositivo: api.quitarDispositivo,
      alCambiarDispositivos: api.alCambiarDispositivos,
      leerOpciones: api.leerOpciones,
      cambiarOpciones: api.cambiarOpciones,
    },
  }
}
