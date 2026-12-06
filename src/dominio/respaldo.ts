import type { Datos, Mes } from './tipos.ts'
import type { Coleccion, Doc, Estado, Op } from './documentos.ts'
import { COLECCIONES, esDocValido, esObjeto, estadoVacio, ID_VERSION } from './documentos.ts'
import { aUSD, montoParaEditar } from './dinero.ts'
import { mesesEntre, ultimoDia } from './fechas.ts'
import { cuotasDelMes, vigenteEn } from './vigencia.ts'
import { nombreCategoria } from './categorias.ts'

const FORMATO = 'finanzas-web'
const VERSION = 1

export function exportarCopia(estado: Estado, ahora: Date): string {
  return JSON.stringify({ formato: FORMATO, version: VERSION, creado: ahora.toISOString(), datos: estado }, null, 1)
}

export type Lectura = { ok: true; estado: Estado; total: number } | { ok: false; error: string }

/** Revisa la copia entera antes de aceptarla: si un solo dato está mal, no se importa nada. */
export function leerCopia(texto: string): Lectura {
  let x: unknown
  try {
    x = JSON.parse(texto)
  } catch {
    return { ok: false, error: 'El archivo no es una copia de seguridad válida.' }
  }
  if (!esObjeto(x) || x.formato !== FORMATO || !esObjeto(x.datos))
    return { ok: false, error: 'El archivo no es una copia de seguridad de esta app.' }
  if (x.version !== VERSION) return { ok: false, error: 'La copia es de otra versión de la app.' }
  const estado = estadoVacio()
  let total = 0
  for (const col of COLECCIONES) {
    // Las copias anteriores a los depósitos no tienen esa sección.
    const docs = x.datos[col] ?? (col === 'depositos' ? {} : undefined)
    if (!esObjeto(docs)) return { ok: false, error: `A la copia le falta la sección "${col}".` }
    for (const [id, doc] of Object.entries(docs)) {
      if (!esDocValido(col, id, doc)) return { ok: false, error: `La copia tiene un dato dañado en "${col}" (${id}).` }
      estado[col][id] = doc
      total++
    }
  }
  if (estado.config.general?.configurado !== true)
    return { ok: false, error: 'La copia está incompleta: no tiene la configuración inicial.' }
  return { ok: true, estado, total }
}

const DIA = 24 * 60 * 60_000
/** Cada cuánto se recuerda exportar una copia. */
export const DIAS_ENTRE_COPIAS = 30

/**
 * Si conviene recordar que se exporte una copia: pasó un mes desde la última o, si nunca se hizo,
 * desde que se empezó a usar la app (el primer mes con sueldo).
 */
export function tocaCopia(d: Datos, ahora: number): boolean {
  if (!d.configurado) return false
  const primerMes = d.sueldos.map((s) => s.mes).sort()[0]
  const desde = d.ultimaCopia ?? (primerMes ? Date.parse(`${primerMes}-01T00:00:00`) : NaN)
  return Number.isFinite(desde) && ahora - desde >= DIAS_ENTRE_COPIAS * DIA
}

/** La versión de datos es de la cuenta, no de la copia: el servidor no deja bajarla. */
const esDeLaCuenta = (col: Coleccion, id: string) => col === 'config' && id === ID_VERSION

/** `reemplazar` deja los datos igual que la copia; si no, suma la copia a lo que ya hay. */
export function opsImportar(actual: Estado, copia: Estado, reemplazar: boolean): Op[] {
  const ops: Op[] = []
  for (const col of COLECCIONES) {
    for (const [id, datos] of Object.entries(copia[col]) as [string, Doc][])
      if (!esDeLaCuenta(col, id)) ops.push({ tipo: 'guardar', col: col as Coleccion, id, datos })
    if (reemplazar)
      for (const id of Object.keys(actual[col]))
        if (!Object.hasOwn(copia[col], id) && !esDeLaCuenta(col, id)) ops.push({ tipo: 'borrar', col, id })
  }
  return ops
}

/** Lo que vuelve los datos a como estaban antes de `opsImportar(actual, copia, reemplazar)`. */
export function opsDeshacerImportar(actual: Estado, copia: Estado, reemplazar: boolean): Op[] {
  const ops: Op[] = []
  for (const col of COLECCIONES) {
    const tocados = new Set(Object.keys(copia[col]))
    if (reemplazar) for (const id of Object.keys(actual[col])) tocados.add(id)
    for (const id of tocados) {
      if (esDeLaCuenta(col, id)) continue
      const antes = actual[col][id]
      ops.push(antes ? { tipo: 'guardar', col, id, datos: antes } : { tipo: 'borrar', col, id })
    }
  }
  return ops
}

function celda(texto: string): string {
  // Evita que Excel interprete un nombre como fórmula.
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto
  return /[";\r\n]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro
}

/** CSV para Excel en español: punto y coma, coma decimal y marca UTF-8. */
export function exportarCSV(d: Datos, mesActual: Mes): string {
  const filas: string[][] = []
  const fila = (
    fecha: string, tipo: string, nombre: string, cat: string,
    x: { monto: number; moneda: 'ARS' | 'USD' }, cambio: number, pagado = '',
  ) =>
    filas.push([
      fecha, fecha.slice(0, 7), tipo, nombre, cat, montoParaEditar(x.monto), x.moneda,
      montoParaEditar(cambio), montoParaEditar(aUSD(x, cambio)), pagado,
    ])

  for (const p of d.puntuales)
    fila(p.fecha, 'Gasto puntual', p.nombre, nombreCategoria(d, p.categoriaId), p, p.cambio)
  for (const i of d.ingresos) fila(i.fecha, 'Ingreso extra', i.nombre, '', i, i.cambio)
  for (const a of d.depositos)
    fila(a.fecha, 'Ahorro', a.retiro ? ['Sacado del ahorro', a.nombre].filter(Boolean).join(': ') : 'Guardado en el ahorro', '', a, a.cambio)

  const inicios = [...d.gastosMensuales.map((g) => g.mesInicio), ...d.sueldos.map((s) => s.mes)].sort()
  for (const mes of inicios[0] ? mesesEntre(inicios[0], mesActual) : []) {
    const sueldo = vigenteEn(d.sueldos, mes)
    const cambio = vigenteEn(d.cambios, mes)?.valor ?? 0
    if (sueldo) fila(`${mes}-01`, 'Sueldo', 'Sueldo', '', sueldo, cambio)
    for (const c of cuotasDelMes(d, mes)) {
      const dia = String(Math.min(c.diaPago ?? 1, ultimoDia(mes))).padStart(2, '0')
      fila(`${mes}-${dia}`, 'Gasto mensual', c.nombre, nombreCategoria(d, c.categoriaId), c, c.cambio, c.pagado ? 'Sí' : 'No')
    }
    const real = d.meses.find((m) => m.mes === mes)?.ahorroReal
    if (real) fila(`${mes}-${ultimoDia(mes)}`, 'Ahorro', 'Ahorro registrado', '', real, real.cambio)
  }

  filas.sort((a, b) => a[0]!.localeCompare(b[0]!))
  const encabezado = ['Fecha', 'Mes', 'Tipo', 'Nombre', 'Categoría', 'Monto', 'Moneda', 'Pesos por dólar', 'Monto en USD', 'Pagado']
  return '﻿' + [encabezado, ...filas].map((f) => f.map(celda).join(';')).join('\r\n') + '\r\n'
}
