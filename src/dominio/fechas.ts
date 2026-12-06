import type { Fecha, Mes } from './tipos.ts'

const dos = (n: number) => String(n).padStart(2, '0')

/** Fecha local (no UTC) de un instante. */
export function fechaLocal(d: Date): Fecha {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

export const mesDe = (fecha: Fecha): Mes => fecha.slice(0, 7)

export function sumarMeses(mes: Mes, n: number): Mes {
  const [a, m] = mes.split('-').map(Number) as [number, number]
  const total = a * 12 + (m - 1) + n
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${dos((total % 12) + 1)}`
}

export function mesesEntre(desde: Mes, hasta: Mes): Mes[] {
  const lista: Mes[] = []
  for (let m = desde; m <= hasta; m = sumarMeses(m, 1)) lista.push(m)
  return lista
}

export function ultimoDia(mes: Mes): number {
  const [a, m] = mes.split('-').map(Number) as [number, number]
  return new Date(a, m, 0).getDate()
}

export const esMes = (t: unknown): t is Mes =>
  typeof t === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(t)

export const esFecha = (t: unknown): t is Fecha =>
  typeof t === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(t) &&
  esMes(mesDe(t)) &&
  Number(t.slice(8)) >= 1 &&
  Number(t.slice(8)) <= ultimoDia(mesDe(t))

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

export function nombreMes(mes: Mes): string {
  const [a, m] = mes.split('-').map(Number) as [number, number]
  return `${MESES[m - 1]} ${a}`
}

export function nombreFecha(fecha: Fecha): string {
  return `${Number(fecha.slice(8))} de ${MESES[Number(fecha.slice(5, 7)) - 1]}`
}
