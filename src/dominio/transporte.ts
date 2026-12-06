import type { Doc, Op } from './documentos.ts'
import { COLECCIONES, esId, esObjeto, QUITAR } from './documentos.ts'

// Las operaciones viajan como JSON (al proceso principal de la PC y entre el celular y la PC).
// QUITAR es un Symbol y no pasa a JSON: viaja como { $quitar: 1 }. electron/ops.mjs entiende la misma marca.

export const MARCA_QUITAR = '$quitar'

export type OpJSON =
  | { tipo: 'guardar' | 'combinar'; col: string; id: string; datos: Doc }
  | { tipo: 'borrar'; col: string; id: string }

function reemplazar(x: Doc, f: (v: unknown) => unknown): Doc {
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, f(v)]))
}

const aJSON = (v: unknown): unknown => (v === QUITAR ? { [MARCA_QUITAR]: 1 } : esObjeto(v) ? reemplazar(v, aJSON) : v)
const esMarca = (v: unknown) => esObjeto(v) && Object.keys(v).length === 1 && v[MARCA_QUITAR] === 1
const deJSON = (v: unknown): unknown => (esMarca(v) ? QUITAR : esObjeto(v) ? reemplazar(v, deJSON) : v)

export const codificarOps = (ops: Op[]): OpJSON[] =>
  ops.map((op) => (op.tipo === 'borrar' ? op : { ...op, datos: reemplazar(op.datos, aJSON) }))

/** Lo que llega de afuera se revisa: una operación que no se entiende hace fallar el lote entero. */
export function decodificarOps(x: unknown): Op[] {
  if (!Array.isArray(x)) throw new Error('Operaciones inválidas')
  return x.map((op: unknown) => {
    if (!esObjeto(op) || !(COLECCIONES as readonly unknown[]).includes(op.col) || !esId(op.id)) throw new Error('Operación inválida')
    const col = op.col as Op['col']
    if (op.tipo === 'borrar') return { tipo: 'borrar', col, id: op.id }
    if ((op.tipo !== 'guardar' && op.tipo !== 'combinar') || !esObjeto(op.datos)) throw new Error('Operación inválida')
    return { tipo: op.tipo, col, id: op.id, datos: reemplazar(op.datos, deJSON) }
  })
}
