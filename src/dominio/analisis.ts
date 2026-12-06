/** Presupuestos, metas, tendencias y búsqueda: cálculos sobre los datos, sin interfaz. */
import { normalizar, ordenadas } from './categorias.ts'
import { convertir, dividirRedondeando } from './dinero.ts'
import { mesesEntre, sumarMeses } from './fechas.ts'
import type { ResumenMes } from './resumen.ts'
import { resumenMes } from './resumen.ts'
import type { Datos, Fecha, GastoPuntual, Mes, Meta } from './tipos.ts'

// --- Presupuesto por categoría ----------------------------------------------------

export interface Presupuesto {
  categoriaId: string
  nombre: string
  /** En la moneda de la cuenta del mes, como el resumen. */
  gastado: number
  tope: number
  /** Gastado sobre el tope, en milésimas (1000 = 100 %). */
  uso: number
}

/** A partir de qué uso se avisa que se está por llegar al tope. */
export const AVISO_PRESUPUESTO = 800

export function presupuestos(d: Datos, r: ResumenMes): Presupuesto[] {
  return ordenadas(d.categorias).flatMap((c) => {
    if (!c.tope || c.tope.monto <= 0 || c.archivada) return []
    const tope = convertir(c.tope.monto, c.tope.moneda, r.moneda, r.cambio)
    const gastado = r.porCategoria.find((x) => x.categoriaId === c.id)?.monto ?? 0
    return [{ categoriaId: c.id, nombre: c.nombre, gastado, tope, uso: tope > 0 ? dividirRedondeando(gastado * 1000, tope) : 0 }]
  })
}

// --- Metas de ahorro ----------------------------------------------------------------

export interface AvanceMeta {
  /** Lo guardado para la meta, en su moneda. La otra moneda se valúa con el dólar de hoy. */
  juntado: number
  falta: number
  /** Milésimas de la meta (1000 = completa). */
  avance: number
  /** Meses que quedan hasta `hasta`, contando este. null si la meta no tiene fecha o ya pasó. */
  meses: number | null
  /** Cuánto guardar por mes para llegar a tiempo. */
  porMes: number | null
}

export function avanceMeta(d: Datos, m: Meta, mesActual: Mes, cambio: number): AvanceMeta {
  let juntado = 0
  for (const x of d.depositos)
    if (x.metaId === m.id) juntado += (x.retiro ? -1 : 1) * convertir(x.monto, x.moneda, m.moneda, cambio)
  const falta = Math.max(0, m.monto - juntado)
  const meses = m.hasta && m.hasta >= mesActual ? mesesEntre(mesActual, m.hasta).length : null
  return {
    juntado,
    falta,
    avance: m.monto > 0 ? Math.min(1000, Math.max(0, dividirRedondeando(juntado * 1000, m.monto))) : 1000,
    meses,
    porMes: meses ? dividirRedondeando(falta, meses) : null,
  }
}

// --- Tendencias ---------------------------------------------------------------------

/** Resúmenes de los `cantidad` meses que terminan en `hasta`, del más viejo al más nuevo. */
export const ultimosMeses = (d: Datos, hasta: Mes, cantidad: number): ResumenMes[] =>
  mesesEntre(sumarMeses(hasta, 1 - cantidad), hasta).map((m) => resumenMes(d, m))

export interface Comparacion {
  categoriaId: string
  /** Montos en centavos de `moneda`, cada mes con su propio dólar. */
  este: number
  anterior: number
  /** Variación en milésimas (100 = +10 %), o null si el mes anterior no hubo gastos en la categoría. */
  variacion: number | null
}

/** Gastos por categoría de un mes contra el anterior, en `moneda`. Primero las que más cambiaron. */
export function compararConAnterior(d: Datos, mes: Mes, moneda: 'ARS' | 'USD'): Comparacion[] {
  const montos = (r: ResumenMes) =>
    new Map(r.porCategoria.map((x) => [x.categoriaId, convertir(x.monto, r.moneda, moneda, r.cambio)]))
  const este = montos(resumenMes(d, mes))
  const anterior = montos(resumenMes(d, sumarMeses(mes, -1)))
  return [...new Set([...este.keys(), ...anterior.keys()])]
    .map((categoriaId) => {
      const a = este.get(categoriaId) ?? 0
      const b = anterior.get(categoriaId) ?? 0
      return { categoriaId, este: a, anterior: b, variacion: b > 0 ? dividirRedondeando((a - b) * 1000, b) : null }
    })
    .sort((x, y) => Math.abs(y.este - y.anterior) - Math.abs(x.este - x.anterior))
}

// --- Búsqueda -------------------------------------------------------------------------

export interface Filtro {
  texto: string
  categoriaId: string | null
  desde: Fecha
  hasta: Fecha
}

/** Gastos anotados que coinciden con el filtro, del más nuevo al más viejo. Busca por la fecha de la compra. */
export function buscarGastos(d: Datos, f: Filtro): GastoPuntual[] {
  const palabras = normalizar(f.texto).split(' ').filter(Boolean)
  return d.puntuales
    .filter((p) => p.fecha >= f.desde && p.fecha <= f.hasta)
    .filter((p) => !f.categoriaId || p.categoriaId === f.categoriaId)
    .filter((p) => {
      if (!palabras.length) return true
      const texto = normalizar(`${p.nombre} ${d.categorias.find((c) => c.id === p.categoriaId)?.nombre ?? ''}`)
      return palabras.every((w) => texto.includes(w))
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado)
}
