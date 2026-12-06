import type { Arrastre, Datos, Dinero, Mes, Moneda } from './tipos.ts'
import { convertir, dividirRedondeando, otraMoneda } from './dinero.ts'
import { sumarMeses } from './fechas.ts'
import { cambioDelMes, cuotasDelMes, vigente, vigenteEn } from './vigencia.ts'

/**
 * Moneda en la que se lleva la cuenta de un mes: la del sueldo, que es la plata que se tiene. Así, con sueldo
 * en pesos, lo libre y lo disponible no se mueven cuando cambia el dólar. Sin sueldo cargado, en dólares.
 */
export const monedaDeCuenta = (d: Datos, mes: Mes): Moneda => vigenteEn(d.sueldos, mes)?.moneda ?? 'USD'

/** Plan del mes, todo en centavos de la moneda de la cuenta. */
export interface EntradaPlan {
  sueldo: number
  /** Otros ingresos que se repiten todos los meses. */
  fijos?: number
  /** Medio sueldo en junio y diciembre, si se eligió sumarlo. */
  aguinaldo?: number
  extras: number
  /** Lo que sobró (o faltó) del mes anterior. */
  arrastre?: number
  gastosMensuales: number
  gastosPuntuales: number
  minimo: number
  meta: number
  ahorroAjustado: number | null
}

export interface ResultadoPlan {
  ingresos: number
  disponible: number
  ahorroSugerido: number
  /** El ajustado por el usuario o, si no hay, el sugerido. */
  ahorro: number
  libre: number
  libreRestante: number
  /** Ingresos menos todos los gastos, antes de separar el ahorro. */
  quedaEnTotal: number
  /** Cuánto falta para el mínimo de ahorro (0 si se llega). */
  faltaParaMinimo: number
  /** Cuánto se pasó (0 si el libre restante no es negativo). */
  exceso: number
  /** Parte del exceso que sale del ahorro. */
  afectaAhorro: number
  /** Lo que se puede ahorrar de verdad después del exceso. */
  ahorroPosible: number
  /** Gastos que ni siquiera el ahorro alcanza a cubrir. */
  deficit: number
}

export function calcularPlan(e: EntradaPlan): ResultadoPlan {
  const ingresos = e.sueldo + (e.fijos ?? 0) + (e.aguinaldo ?? 0) + e.extras + (e.arrastre ?? 0)
  const disponible = ingresos - e.gastosMensuales
  const ahorroSugerido = Math.max(0, Math.min(e.meta, disponible))
  const ahorro = e.ahorroAjustado ?? ahorroSugerido
  const libre = disponible - ahorro
  const libreRestante = libre - e.gastosPuntuales
  const exceso = Math.max(0, -libreRestante)
  const afectaAhorro = Math.min(exceso, ahorro)
  return {
    ingresos,
    disponible,
    ahorroSugerido,
    ahorro,
    libre,
    libreRestante,
    quedaEnTotal: disponible - e.gastosPuntuales,
    faltaParaMinimo: Math.max(0, e.minimo - ahorro),
    exceso,
    afectaAhorro,
    ahorroPosible: ahorro - afectaAhorro,
    deficit: exceso - afectaAhorro,
  }
}

export interface GastoCategoria {
  categoriaId: string
  monto: number
}

/** Plata guardada en cada moneda, tal como se guardó. */
export type PorMoneda = Record<Moneda, number>

/** Todos los montos van en centavos de `moneda`, la moneda de la cuenta del mes. */
export interface ResumenMes extends EntradaPlan, ResultadoPlan {
  mes: Mes
  moneda: Moneda
  cambio: number
  porCategoria: GastoCategoria[]
  totalGastos: number
  /** Lo que se guardó en el ahorro este mes (con el dólar del día de cada depósito). */
  ahorrado: number
  /** Lo que hay en el ahorro hasta este mes, en cada moneda. Los pesos ahorrados no crecen con el dólar. */
  ahorroPorMoneda: PorMoneda
  /** Todo lo ahorrado hasta este mes, en la moneda de la cuenta: la otra moneda se valúa con el dólar del mes. */
  ahorroAcumulado: number
  pendienteDePago: number
  /** Ingresos menos lo que ya salió: gastos anotados, mensuales pagados y lo guardado en el ahorro. */
  disponibleAhora: number
  /** Lo mismo, cuando se paguen también los mensuales que faltan. */
  quedaTrasPagar: number
  /** Lo que se pasó al mes siguiente (negativo si se pasó un faltante). */
  pasadoAlSiguiente: number
}

const suma = <T>(lista: T[], f: (x: T) => number) => lista.reduce((t, x) => t + f(x), 0)

/** Ingresos fijos que se cobran en `mes`, con el monto que rige ese mes. */
export const fijosDelMes = (d: Datos, mes: Mes) =>
  d.fijos.flatMap((f) => {
    const v = vigente(f.versiones, mes)
    return v && (f.baja === null || mes < f.baja) ? [{ ...v, id: f.id, nombre: f.nombre }] : []
  })

/**
 * Aguinaldo de `mes`, en la moneda de la cuenta: en junio y diciembre, la mitad del sueldo más alto del semestre.
 * Cada sueldo se pasa con el dólar de su mes.
 */
export function aguinaldoDelMes(d: Datos, mes: Mes, moneda: Moneda): number {
  const numero = mes.slice(5)
  if (!d.aguinaldo || (numero !== '06' && numero !== '12')) return 0
  let mayor = 0
  for (let i = 0; i < 6; i++) {
    const m = sumarMeses(mes, -i)
    const s = vigenteEn(d.sueldos, m)
    if (s) mayor = Math.max(mayor, convertir(s.monto, s.moneda, moneda, cambioDelMes(d, m)))
  }
  return dividirRedondeando(mayor, 2)
}
const signo = (x: { negativo?: boolean; retiro?: boolean }) => (x.negativo || x.retiro ? -1 : 1)

/** Lo que hay en el ahorro hasta `mes` incluido, en cada moneda. */
export function ahorroPorMoneda(d: Datos, mes: Mes): PorMoneda {
  const saldo: PorMoneda = { ARS: 0, USD: 0 }
  for (const x of d.depositos) if (x.mes <= mes) saldo[x.moneda] += signo(x) * x.monto
  for (const m of d.meses) if (m.ahorroReal && m.mes <= mes) saldo[m.ahorroReal.moneda] += m.ahorroReal.monto
  return saldo
}

/** Cada pantalla pide el resumen del mismo mes varias veces: se calcula una vez por versión de los datos. */
const calculados = new WeakMap<Datos, Map<Mes, ResumenMes>>()

export function resumenMes(d: Datos, mes: Mes): ResumenMes {
  let porMes = calculados.get(d)
  if (!porMes) calculados.set(d, (porMes = new Map()))
  let r = porMes.get(mes)
  if (!r) porMes.set(mes, (r = calcularResumen(d, mes)))
  return r
}

function calcularResumen(d: Datos, mes: Mes): ResumenMes {
  const moneda = monedaDeCuenta(d, mes)
  const cambio = cambioDelMes(d, mes)
  // Cada movimiento se pasa con el dólar del día en que se anotó; lo que rige todo el mes, con el del mes.
  const en = (x: Dinero, c: number) => convertir(x.monto, x.moneda, moneda, c)
  const sueldo = vigenteEn(d.sueldos, mes)
  const plan = vigenteEn(d.planes, mes)
  const datosMes = d.meses.find((m) => m.mes === mes)
  const traido = datosMes?.arrastre
  const pasado = d.meses.find((m) => m.mes === sumarMeses(mes, 1))?.arrastre
  const cuotas = cuotasDelMes(d, mes)
  const puntuales = d.puntuales.filter((p) => p.mes === mes)

  const entrada: EntradaPlan = {
    sueldo: sueldo ? en(sueldo, cambio) : 0,
    fijos: suma(fijosDelMes(d, mes), (f) => en(f, cambio)),
    aguinaldo: aguinaldoDelMes(d, mes, moneda),
    extras: suma(d.ingresos.filter((i) => i.mes === mes), (i) => en(i, i.cambio)),
    arrastre: traido ? signo(traido) * en(traido, traido.cambio) : 0,
    gastosMensuales: suma(cuotas, (c) => en(c, c.cambio)),
    gastosPuntuales: suma(puntuales, (p) => en(p, p.cambio)),
    minimo: plan ? en({ monto: plan.minimo, moneda: plan.moneda }, cambio) : 0,
    meta: plan ? en({ monto: plan.meta, moneda: plan.moneda }, cambio) : 0,
    ahorroAjustado: datosMes?.ahorroAjustado ? en(datosMes.ahorroAjustado, cambio) : null,
  }

  const acumulado = new Map<string, number>()
  for (const g of [...cuotas, ...puntuales])
    acumulado.set(g.categoriaId, (acumulado.get(g.categoriaId) ?? 0) + en(g, g.cambio))

  const resultado = calcularPlan(entrada)
  const ahorrado =
    suma(d.depositos.filter((x) => x.mes === mes), (x) => signo(x) * en(x, x.cambio)) +
    (datosMes?.ahorroReal ? en(datosMes.ahorroReal, datosMes.ahorroReal.cambio) : 0)
  const guardado = ahorroPorMoneda(d, mes)
  const otra = otraMoneda(moneda)
  const pasadoAlSiguiente = pasado ? signo(pasado) * en(pasado, pasado.cambio) : 0
  const pendienteDePago = suma(cuotas.filter((c) => !c.pagado), (c) => en(c, c.cambio))
  const disponibleAhora = resultado.quedaEnTotal + pendienteDePago - ahorrado - pasadoAlSiguiente

  return {
    ...entrada,
    ...resultado,
    mes,
    moneda,
    cambio,
    porCategoria: [...acumulado]
      .map(([categoriaId, monto]) => ({ categoriaId, monto }))
      .filter((x) => x.monto > 0)
      .sort((a, b) => b.monto - a.monto),
    totalGastos: entrada.gastosMensuales + entrada.gastosPuntuales,
    ahorrado,
    ahorroPorMoneda: guardado,
    ahorroAcumulado: guardado[moneda] + convertir(guardado[otra], otra, moneda, cambio),
    pendienteDePago,
    disponibleAhora,
    quedaTrasPagar: disponibleAhora - pendienteDePago,
    pasadoAlSiguiente,
  }
}

/**
 * Lo que sobró (o faltó) en el mes anterior a `mes`, para pasarlo a `mes`. Va en la moneda de la cuenta de ese
 * mes, como si ya se hubieran pagado los mensuales que quedaron sin tildar. null si no hay nada que decidir.
 */
export function saldoParaPasar(d: Datos, mes: Mes): Arrastre | null {
  const anterior = sumarMeses(mes, -1)
  const primero = d.sueldos.map((s) => s.mes).sort()[0]
  if (!primero || anterior < primero) return null
  if (d.meses.find((m) => m.mes === mes)?.arrastre) return null
  const r = resumenMes(d, anterior)
  const saldo = r.quedaTrasPagar
  // Menos de un peso o un dólar es redondeo, no plata que sobró.
  if (Math.abs(saldo) < 100) return null
  return { monto: Math.abs(saldo), moneda: r.moneda, cambio: r.cambio, ...(saldo < 0 ? { negativo: true } : {}) }
}

/**
 * Con qué plata del ahorro se cubre el faltante `a` del mes anterior a `mes`: en su moneda si alcanza y, si no,
 * en la otra (por ejemplo, vendiendo dólares para cubrir pesos). null si el ahorro no alcanza.
 */
export function retiroParaCubrir(d: Datos, mes: Mes, a: Arrastre): Dinero | null {
  const saldo = ahorroPorMoneda(d, sumarMeses(mes, -1))
  if (saldo[a.moneda] >= a.monto) return { monto: a.monto, moneda: a.moneda }
  const otra = otraMoneda(a.moneda)
  const monto = convertir(a.monto, a.moneda, otra, a.cambio)
  return monto > 0 && saldo[otra] >= monto ? { monto, moneda: otra } : null
}

export type ClavePorcion = 'mensuales' | 'puntuales' | 'ahorro' | 'libre'
export interface Porcion {
  clave: ClavePorcion
  monto: number
}

/** Porciones de la dona. Nunca hay negativas: el déficit se muestra como aviso aparte. */
export function porcionesDona(r: ResumenMes): Porcion[] {
  return [
    { clave: 'mensuales', monto: r.gastosMensuales },
    { clave: 'puntuales', monto: r.gastosPuntuales },
    { clave: 'ahorro', monto: r.ahorroPosible },
    { clave: 'libre', monto: Math.max(0, r.libreRestante) },
  ]
}
