import { MONTO_MAXIMO } from './dinero.ts'
import type { Datos, Mes } from './tipos.ts'
import { cambioDelMes } from './vigencia.ts'

/** Cotizaciones que se pueden elegir, en el orden en que se muestran. Todas salen de dolarapi.com salvo el MEP AL30. */
export const NOMBRES_DOLAR = {
  oficial: 'Oficial',
  blue: 'Blue',
  bolsa: 'MEP',
  /** MEP con el bono AL30, el que usan brokers como Cocos. Sale de criptoya.com. */
  mepal30: 'MEP AL30',
  contadoconliqui: 'CCL',
  mayorista: 'Mayorista',
  cripto: 'Cripto',
  tarjeta: 'Tarjeta',
} as const
export type CasaDolar = keyof typeof NOMBRES_DOLAR

export const esCasa = (x: unknown): x is CasaDolar => typeof x === 'string' && Object.hasOwn(NOMBRES_DOLAR, x)

/** De dónde sale cada cotización, para nombrarlo en los avisos. */
export const fuenteDe = (casa: CasaDolar) => (casa === 'mepal30' ? 'CriptoYa' : 'DolarApi')

/** Qué valor tomar: el de venta (lo que cuesta comprar dólares) o el punto medio entre compra y venta. */
export type ValorDolar = 'venta' | 'promedio'
export const esValorDolar = (x: unknown): x is ValorDolar => x === 'venta' || x === 'promedio'

export interface Cotizacion {
  casa: CasaDolar
  /** Centavos de peso por dólar; null si el servicio no lo informa. */
  compra: number | null
  /** Centavos de peso por dólar. */
  venta: number
  fecha: string
}

/** El valor de la cotización que se usa. Sin valor de compra, el promedio es la venta. */
export const valorDe = (c: Cotizacion, valor: ValorDolar): number =>
  valor === 'promedio' && c.compra !== null ? Math.round((c.compra + c.venta) / 2) : c.venta

const centavos = (x: unknown): number | null => {
  if (typeof x !== 'number') return null
  const n = Math.round(x * 100)
  return n > 0 && n <= MONTO_MAXIMO ? n : null
}

/** Lo que llega de internet se revisa entero: lo que no se entiende se descarta. */
export function leerCotizaciones(x: unknown): Cotizacion[] {
  if (!Array.isArray(x)) return []
  return x.flatMap((c: Record<string, unknown> | null) => {
    if (c?.moneda !== 'USD' || !esCasa(c.casa) || c.casa === 'mepal30') return []
    const venta = centavos(c.venta)
    if (venta === null) return []
    // Una compra mayor que la venta no tiene sentido: se ignora y se usa la venta.
    const compra = centavos(c.compra)
    return [{
      casa: c.casa, compra: compra !== null && compra <= venta ? compra : null, venta,
      fecha: typeof c.fechaActualizacion === 'string' ? c.fechaActualizacion : '',
    }]
  })
}

/** Un precio de CriptoYa más viejo que esto se descarta: el bono dejó de operarse o el dato quedó colgado. */
const ANTIGUEDAD_MAXIMA = 10 * 24 * 60 * 60_000

/**
 * El MEP AL30 de criptoya.com/api/dolar: `mep.al30.ci.price` (contado inmediato, el que se opera en el día),
 * o el de 24 horas si no hay. Es un solo precio, sin compra y venta.
 */
export function leerCriptoYa(x: unknown, ahora: number): Cotizacion[] {
  const al30 = (x as { mep?: { al30?: Record<string, { price?: unknown; timestamp?: unknown } | undefined> } } | null)?.mep?.al30
  for (const plazo of ['ci', '24hs']) {
    const c = al30?.[plazo]
    const venta = centavos(c?.price)
    const al = typeof c?.timestamp === 'number' ? c.timestamp * 1000 : NaN
    if (venta !== null && al > ahora - ANTIGUEDAD_MAXIMA && al < ahora + 60 * 60_000)
      return [{ casa: 'mepal30', compra: null, venta, fecha: new Date(al).toISOString() }]
  }
  return []
}

/** Junta las cotizaciones de los dos servicios en el orden de NOMBRES_DOLAR. */
export const unirCotizaciones = (...listas: Cotizacion[][]): Cotizacion[] => {
  const orden = Object.keys(NOMBRES_DOLAR)
  return listas.flat().sort((a, b) => orden.indexOf(a.casa) - orden.indexOf(b.casa))
}

/** El valor nuevo que hay que guardar, o null si no corresponde cambiar nada. */
const elegida = (d: Datos, cotizaciones: Cotizacion[]): number | undefined => {
  const c = cotizaciones.find((x) => x.casa === d.dolar)
  return c && valorDe(c, d.valorDolar)
}

export function cambioAutomatico(d: Datos, mesActual: Mes, cotizaciones: Cotizacion[]): number | null {
  const nueva = elegida(d, cotizaciones)
  const actual = cambioDelMes(d, mesActual)
  if (!d.dolar || !nueva || nueva === actual) return null
  // Un salto de más del doble parece un error del servicio: no se aplica solo.
  if (esSalto(nueva, actual)) return null
  return nueva
}

const esSalto = (nueva: number, actual: number) => actual > 0 && (nueva > actual * 2 || nueva < actual / 2)

/**
 * El valor que no se aplicó solo por ser un salto de más del doble, para preguntarle al usuario.
 * Puede ser un error del servicio o una devaluación real si la app estuvo meses sin abrirse.
 */
export function saltoDolar(d: Datos, mesActual: Mes, cotizaciones: Cotizacion[]): number | null {
  const nueva = elegida(d, cotizaciones)
  if (!d.dolar || !nueva) return null
  return esSalto(nueva, cambioDelMes(d, mesActual)) ? nueva : null
}
