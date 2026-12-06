import type { Fecha, Mes, Tarjeta } from './tipos.ts'
import { mesDe, sumarMeses } from './fechas.ts'

/**
 * Mes en que se paga una compra con tarjeta. Si se compra hasta el día de cierre, entra en el resumen de ese mes;
 * si no, en el del mes siguiente. El resumen se paga el mismo mes si vence después del cierre, y si no, el siguiente.
 */
export function mesDePago(t: Pick<Tarjeta, 'cierre' | 'vencimiento'>, fecha: Fecha): Mes {
  const dia = Number(fecha.slice(8, 10))
  const cierre = dia <= t.cierre ? mesDe(fecha) : sumarMeses(mesDe(fecha), 1)
  return t.vencimiento > t.cierre ? cierre : sumarMeses(cierre, 1)
}
