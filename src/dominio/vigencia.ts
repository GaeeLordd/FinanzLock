import type { Cuota, Datos, EstadoGasto, GastoMensual, Mes, VersionGasto } from './tipos.ts'
import { mesesEntre, sumarMeses } from './fechas.ts'

/** Valor que rige en `mes`: el último guardado en ese mes o antes. */
export function vigente<T>(porMes: Record<Mes, T>, mes: Mes): T | undefined {
  let mejor: Mes | undefined
  for (const m of Object.keys(porMes)) if (m <= mes && (!mejor || m > mejor)) mejor = m
  return mejor === undefined ? undefined : porMes[mejor]
}

/** Igual que `vigente`, para listas de documentos con campo `mes`. */
export function vigenteEn<T extends { mes: Mes }>(lista: T[], mes: Mes): T | undefined {
  let mejor: T | undefined
  for (const x of lista) if (x.mes <= mes && (!mejor || x.mes > mejor.mes)) mejor = x
  return mejor
}

export const cambioDelMes = (d: Datos, mes: Mes): number => vigenteEn(d.cambios, mes)?.valor ?? 0

export const idCuota = (gastoId: string, mes: Mes) => `${gastoId}_${mes}`

export function versionDe(g: GastoMensual, mes: Mes): VersionGasto | undefined {
  return mes < g.mesInicio ? undefined : vigente(g.versiones, mes)
}

/** Primer mes en que una compra en cuotas ya no aparece (null si no es en cuotas). */
export const finDeCuotas = (g: GastoMensual): Mes | null =>
  g.totalCuotas ? sumarMeses(g.mesInicio, g.totalCuotas) : null

export function cuotasTerminadas(g: GastoMensual, mes: Mes): boolean {
  const fin = finDeCuotas(g)
  return fin !== null && mes >= fin
}

export function estadoDe(g: GastoMensual, mes: Mes): EstadoGasto {
  if (cuotasTerminadas(g, mes)) return 'baja'
  return vigente(g.estados, mes) ?? 'activo'
}

export interface CuotaDelMes extends VersionGasto {
  id: string
  gastoId: string
  mes: Mes
  pagado: boolean
  ajustada: boolean
  cambio: number
  /** En una compra en cuotas: qué cuota es y de cuántas. */
  plazo: { numero: number; total: number } | null
}

/**
 * Gastos mensuales que corresponden a `mes`. Lo que ya se pagó sigue contando aunque
 * después se pause o se dé de baja ese mismo mes.
 */
export function cuotasDelMes(d: Datos, mes: Mes): CuotaDelMes[] {
  const guardadas = new Map<string, Cuota>(d.cuotas.map((c) => [c.id, c]))
  const cambio = cambioDelMes(d, mes)
  const salida: CuotaDelMes[] = []
  for (const g of d.gastosMensuales) {
    const version = versionDe(g, mes)
    if (!version) continue
    const id = idCuota(g.id, mes)
    const guardada = guardadas.get(id)
    const pagado = guardada?.pagado === true
    if (estadoDe(g, mes) !== 'activo' && !pagado) continue
    salida.push({
      ...version,
      ...(guardada?.ajuste ?? {}),
      id,
      gastoId: g.id,
      mes,
      pagado,
      ajustada: !!guardada?.ajuste,
      cambio,
      plazo: g.totalCuotas ? { numero: mesesEntre(g.mesInicio, mes).length, total: g.totalCuotas } : null,
    })
  }
  return salida.sort(
    (a, b) => (a.diaPago ?? 99) - (b.diaPago ?? 99) || a.nombre.localeCompare(b.nombre, 'es'),
  )
}

/**
 * Cuotas que faltan generar hasta `mesActual`. El ID es fijo y solo se escriben datos
 * constantes, así que repetirlo en cualquier dispositivo da el mismo resultado.
 */
export function cuotasFaltantes(d: Datos, mesActual: Mes): Cuota[] {
  const existentes = new Set(d.cuotas.map((c) => c.id))
  const salida: Cuota[] = []
  for (const g of d.gastosMensuales) {
    const desde = g.generadoHasta ? sumarMeses(g.generadoHasta, 1) : g.mesInicio
    for (const mes of mesesEntre(desde, mesActual)) {
      const id = idCuota(g.id, mes)
      if (estadoDe(g, mes) === 'activo' && !existentes.has(id)) salida.push({ id, gastoId: g.id, mes })
    }
  }
  return salida
}

/** Cambios guardados después de `mes`: los que "desde este mes en adelante" reemplaza. */
export function clavesPosteriores(porMes: Record<Mes, unknown>, mes: Mes): Mes[] {
  return Object.keys(porMes).filter((m) => m > mes).sort()
}
