import type { Dinero, Moneda } from './tipos.ts'

/** Tope por monto (100.000 millones, en centavos). */
export const MONTO_MAXIMO = 10_000_000_000_000

/** a * b / c con enteros exactos y redondeo al más cercano (mitades alejándose de cero). */
function multiplicarDividir(a: number, b: number, c: number): number {
  const signo = a < 0 ? -1n : 1n
  const x = BigInt(Math.abs(a)) * BigInt(b)
  const y = BigInt(c)
  return Number(signo * ((x * 2n + y) / (y * 2n)))
}

export const dividirRedondeando = (a: number, b: number) => multiplicarDividir(a, 1, b)

/** Pasa a centavos de dólar. `cambio`: centavos de peso por dólar. */
export function aUSD({ monto, moneda }: Dinero, cambio: number): number {
  if (moneda === 'USD') return monto
  if (cambio <= 0) return 0
  return multiplicarDividir(monto, 100, cambio)
}

/** Pasa a centavos de peso. */
export function aARS({ monto, moneda }: Dinero, cambio: number): number {
  return moneda === 'ARS' ? monto : multiplicarDividir(monto, cambio, 100)
}

export const otraMoneda = (m: Moneda): Moneda => (m === 'ARS' ? 'USD' : 'ARS')

/** Pasa centavos de una moneda a la otra (o los deja igual si es la misma). */
export function convertir(monto: number, de: Moneda, a: Moneda, cambio: number): number {
  if (de === a) return monto
  return a === 'USD' ? aUSD({ monto, moneda: de }, cambio) : aARS({ monto, moneda: de }, cambio)
}

/**
 * Lee un monto escrito a mano y devuelve centavos, o null si no se entiende.
 * Acepta "3000", "3.000", "3.000,50", "12,5" y "12.5". Punto seguido de tres cifras = miles.
 */
export function leerMonto(texto: string): number | null {
  const t = texto.replace(/[\s$]/g, '')
  const r =
    /^(\d+)(?:,(\d{1,2}))?$/.exec(t) ??
    /^([1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(t) ??
    /^(\d+)\.(\d{1,2})$/.exec(t)
  if (!r) return null
  const entero = r[1]!.replaceAll('.', '')
  if (entero.length > 12) return null
  const centavos = Number(entero) * 100 + Number((r[2] ?? '').padEnd(2, '0'))
  return centavos <= MONTO_MAXIMO ? centavos : null
}

/** Texto para rellenar un campo editable: "3000" o "12,50". */
export function montoParaEditar(centavos: number): string {
  const entero = Math.trunc(centavos / 100)
  const resto = centavos % 100
  return resto ? `${entero},${String(resto).padStart(2, '0')}` : String(entero)
}

export function formatear(centavos: number, moneda: Moneda): string {
  const abs = Math.abs(centavos)
  const entero = String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+$)/g, '.')
  const resto = abs % 100
  const texto = resto ? `${entero},${String(resto).padStart(2, '0')}` : entero
  return `${centavos < 0 ? '−' : ''}${moneda === 'USD' ? 'US$' : '$'} ${texto}`
}

/** Pesos sin centavos, para equivalencias de totales. */
export function formatearPesos(centavos: number): string {
  return formatear(dividirRedondeando(centavos, 100) * 100, 'ARS')
}

export function porcentaje(parte: number, total: number): string {
  if (total <= 0) return '—'
  const decimas = dividirRedondeando(parte * 1000, total)
  return `${String(decimas / 10).replace('.', ',')} %`
}
