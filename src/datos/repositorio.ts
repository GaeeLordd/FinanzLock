import type { Estado, Op } from '../dominio/documentos.ts'
import type { Mes } from '../dominio/tipos.ts'

export interface Instantanea {
  estado: Estado
  /** Ya se leyó todo al menos una vez (del servidor o de la copia local). */
  listo: boolean
  /** La configuración fue confirmada por el servidor, no solo por la copia local. */
  confirmado: boolean
  /** Documentos guardados acá que todavía no llegaron al servidor. */
  pendientes: number
  /** FinanzLock: cómo va la sincronización con la PC o los celulares, para mostrarlo arriba. */
  sincro?: Sincro
}

export interface Sincro {
  clase: 'bien' | 'espera' | 'neutro'
  texto: string
}

export interface Repositorio {
  readonly local: boolean
  suscribir(alCambiar: (i: Instantanea) => void, alFallar: (mensaje: string) => void): () => void
  /** Se aplica al instante en pantalla; la subida al servidor ocurre cuando haya conexión. */
  escribir(ops: Op[]): void
  /** Amplía lo cargado para poder ver meses más viejos. */
  verDesde(mes: Mes): void
  /** Todos los datos, para el respaldo. `completo` es false si no se pudo consultar al servidor. */
  leerTodo(): Promise<{ estado: Estado; completo: boolean }>
}

/** FinanzLock no tiene cuentas: el tipo se mantiene para no cambiar el resto de la app. */
export interface Usuario {
  uid: string
  correo: string
}
