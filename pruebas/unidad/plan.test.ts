import { beforeEach, describe, expect, it } from 'vitest'
import * as A from '../../src/dominio/acciones.ts'
import { avanceMeta, buscarGastos, compararConAnterior, presupuestos, ultimosMeses } from '../../src/dominio/analisis.ts'
import { categoriaPorDefecto, categoriaSugerida, ordenadas } from '../../src/dominio/categorias.ts'
import { mesDePago } from '../../src/dominio/tarjetas.ts'
import type { Estado, Op } from '../../src/dominio/documentos.ts'
import { aplicarOps, armarDatos, esDocValido, estadoVacio, VERSION_DATOS } from '../../src/dominio/documentos.ts'
import { cambioAutomatico, leerCotizaciones, leerCriptoYa, saltoDolar, unirCotizaciones, valorDe } from '../../src/dominio/dolar.ts'
import { exportarCopia, exportarCSV, leerCopia, opsDeshacerImportar, opsImportar, tocaCopia } from '../../src/dominio/respaldo.ts'
import { ahorroPorMoneda, calcularPlan, porcionesDona, resumenMes, retiroParaCubrir, saldoParaPasar } from '../../src/dominio/resumen.ts'
import type { Moneda, VersionGasto } from '../../src/dominio/tipos.ts'
import { cuotasDelMes, estadoDe, versionDe } from '../../src/dominio/vigencia.ts'

const NOV = '2026-11'
const DIC = '2026-12'
const ENE = '2027-01'

let estado: Estado
const datos = () => armarDatos(estado)
const hacer = (ops: Op[]) => void (estado = aplicarOps(estado, ops))
const usd = (n: number) => ({ monto: n * 100, moneda: 'USD' as Moneda })
const ars = (n: number) => ({ monto: n * 100, moneda: 'ARS' as Moneda })
const version = (n: number, moneda: Moneda = 'USD'): VersionGasto => ({
  nombre: 'Internet', categoriaId: 'internet-telefono', monto: n * 100, moneda, diaPago: 10,
})
const mensual = (n: number, id = 'g1', mes = NOV, moneda: Moneda = 'USD') =>
  hacer(A.crearGastoMensual(datos(), version(n, moneda), mes, NOV, id))
const gasto = (id = 'g1') => datos().gastosMensuales.find((g) => g.id === id)!
const puntual = (x: { monto: number; moneda: Moneda }, id = 'p1', fecha = '2026-11-15', cambio = 150000) =>
  hacer(A.anotarPuntual({ nombre: 'Monster', categoriaId: 'ocio', fecha, ...x }, cambio, 1, id))
const r = (mes = NOV) => resumenMes(datos(), mes)

beforeEach(() => {
  estado = estadoVacio()
  hacer(A.configurar(NOV, { sueldo: usd(800), cambio: 150000, minimo: 10000, meta: 20000, monedaPlan: 'USD' }))
})

describe('criterios de terminado', () => {
  it('ingresos 800, mensuales 150, meta 200: ahorro 200 y libre 450', () => {
    mensual(150)
    expect(r()).toMatchObject({ ingresos: 80000, disponible: 65000, ahorro: 20000, libre: 45000, faltaParaMinimo: 0 })
  })
  it('con un puntual de 300: libre restante 150', () => {
    mensual(150)
    puntual(usd(300))
    expect(r().libreRestante).toBe(15000)
  })
  it('mensuales 750: ahorro sugerido 50, libre 0, faltan 50 para el mínimo', () => {
    mensual(750)
    expect(r()).toMatchObject({ ahorroSugerido: 5000, libre: 0, faltaParaMinimo: 5000, exceso: 0 })
  })
  it('a 1.500 por dólar, 3.000 pesos en Ocio descuentan 2 USD', () => {
    const antes = r().libreRestante
    puntual(ars(3000))
    expect(antes - r().libreRestante).toBe(200)
    expect(r().porCategoria).toEqual([{ categoriaId: 'ocio', monto: 200 }])
  })
  it('cambiar un monto desde diciembre no altera noviembre', () => {
    mensual(150)
    const antes = r(NOV)
    hacer(A.cambiarDesdeEsteMes(gasto(), DIC, version(180)))
    expect(r(NOV)).toEqual(antes)
    expect(r(DIC).gastosMensuales).toBe(18000)
    expect(r(ENE).gastosMensuales).toBe(18000)
  })
  it('abrir varias veces, o en dos dispositivos, no duplica', () => {
    mensual(150)
    const pc = A.generarFaltantes(datos(), ENE)
    const iphone = A.generarFaltantes(datos(), ENE)
    expect(pc.filter((o) => o.col === 'cuotas').map((o) => o.id)).toEqual(['g1_2026-12', 'g1_2027-01'])
    hacer(pc)
    const despues = estado
    hacer(iphone)
    expect(estado).toEqual(despues)
    expect(Object.keys(estado.cuotas)).toEqual(['g1_2026-11', 'g1_2026-12', 'g1_2027-01'])
    expect(A.generarFaltantes(datos(), ENE)).toEqual([])
    expect(r(DIC).gastosMensuales).toBe(15000)
  })
})

describe('dólar automático', () => {
  const api = (venta: unknown, casa = 'blue') => ({ moneda: 'USD', casa, nombre: 'x', compra: 1, venta, fechaActualizacion: '2026-11-30T20:56:00.000Z' })
  it('lee el valor de venta en centavos y descarta lo que no entiende', () => {
    expect(leerCotizaciones([api(1668.4, 'bolsa'), api('1680'), api(-1), api(0), api(NaN), api(1, 'otra'), api(1, 'toString'), null, 5]))
      .toEqual([{ casa: 'bolsa', compra: 100, venta: 166840, fecha: '2026-11-30T20:56:00.000Z' }])
    for (const x of [null, {}, 'x', undefined]) expect(leerCotizaciones(x)).toEqual([])
  })
  it('el MEP AL30 sale de CriptoYa: contado inmediato, o 24 horas si no hay, y nunca un precio viejo', () => {
    const ahora = Date.parse('2026-12-04T21:00:00.000Z')
    const al = (s: number) => ahora / 1000 - s
    const cripto = (al30: unknown) => leerCriptoYa({ blue: { ask: 1 }, mep: { al30 } }, ahora)
    expect(cripto({ ci: { price: 1654.9, timestamp: al(3600) }, '24hs': { price: 1660, timestamp: al(60) } }))
      .toEqual([{ casa: 'mepal30', compra: null, venta: 165490, fecha: '2026-12-04T20:00:00.000Z' }])
    expect(cripto({ ci: { price: 'x', timestamp: al(60) }, '24hs': { price: 1660, timestamp: al(60) } })[0]?.venta).toBe(166000)
    // Fin de semana largo sí; un precio de hace un mes, no.
    expect(cripto({ ci: { price: 1654.9, timestamp: al(4 * 86400) } })).toHaveLength(1)
    expect(cripto({ ci: { price: 1654.9, timestamp: al(30 * 86400) } })).toEqual([])
    expect(cripto({ ci: { price: -1, timestamp: al(60) } })).toEqual([])
    for (const x of [null, {}, 'x', { mep: null }, { mep: { al30: 5 } }]) expect(leerCriptoYa(x, ahora)).toEqual([])
    // DolarApi no puede hacerse pasar por CriptoYa.
    expect(leerCotizaciones([api(1700, 'mepal30')])).toEqual([])
    // Se muestran en orden: el AL30 queda al lado del MEP.
    const juntas = unirCotizaciones(leerCotizaciones([api(1700, 'cripto'), api(1660, 'bolsa'), api(1640, 'oficial')]),
      cripto({ ci: { price: 1654.9, timestamp: al(60) } }))
    expect(juntas.map((c) => c.casa)).toEqual(['oficial', 'bolsa', 'mepal30', 'cripto'])
    hacer(A.elegirDolar('mepal30'))
    expect(esDocValido('config', 'dolar', { casa: 'mepal30' })).toBe(true)
    expect(cambioAutomatico(datos(), NOV, juntas)).toBe(165490)
  })
  it('solo cambia si se eligió un dólar, el valor es otro y no es un salto absurdo', () => {
    const pedir = (venta: number) => cambioAutomatico(datos(), NOV, leerCotizaciones([api(venta)]))
    expect(pedir(1680)).toBeNull()
    hacer(A.elegirDolar('blue'))
    expect(pedir(1680)).toBe(168000)
    expect(pedir(1500)).toBeNull()
    expect(pedir(15)).toBeNull()
    expect(pedir(3001)).toBeNull()
    expect(cambioAutomatico(datos(), NOV, leerCotizaciones([api(1680, 'oficial')]))).toBeNull()
    hacer(A.elegirDolar(null))
    expect(pedir(1680)).toBeNull()
  })
  it('un salto de más del doble no se aplica solo, pero se ofrece para preguntar', () => {
    const salto = (venta: number) => saltoDolar(datos(), NOV, leerCotizaciones([api(venta)]))
    expect(salto(15)).toBeNull()
    hacer(A.elegirDolar('blue'))
    // El cambio guardado es 1500.
    expect(salto(4500)).toBe(450000)
    expect(salto(500)).toBe(50000)
    expect(salto(2000)).toBeNull()
    expect(saltoDolar(datos(), NOV, leerCotizaciones([api(4500, 'oficial')]))).toBeNull()
  })
  it('lo que ya gastaste en pesos no se mueve cuando cambia el dólar', () => {
    hacer(A.cambiarSueldo(datos(), NOV, ars(800000)))
    mensual(150)
    hacer(A.cambiarDesdeEsteMes(gasto(), NOV, { ...version(0), ...ars(75000) }))
    puntual(ars(571000))
    expect(r()).toMatchObject({ moneda: 'ARS', disponibleAhora: 22900000, pendienteDePago: 7500000 })
    hacer(A.marcarPagado('g1', NOV, true))
    expect(r()).toMatchObject({ disponibleAhora: 15400000, pendienteDePago: 0 })
    hacer(A.actualizarCambio(NOV, 180000))
    expect(r()).toMatchObject({ disponibleAhora: 15400000, gastosPuntuales: 57100000, sueldo: 80000000 })
    hacer(A.depositar({ fecha: '2026-11-20', ...ars(50000) }, 180000, 1, 'a1'))
    expect(r().disponibleAhora).toBe(10400000)
  })
  it('la cuenta se lleva en la moneda del sueldo, y en dólares si no hay sueldo', () => {
    mensual(150)
    hacer(A.marcarPagado('g1', NOV, true))
    puntual(ars(300000))
    puntual(usd(30), 'p2')
    hacer(A.depositar({ fecha: '2026-11-20', ...usd(50) }, 150000, 1, 'a1'))
    expect(r()).toMatchObject({ moneda: 'USD', gastosPuntuales: 23000 })
    expect(resumenMes(armarDatos(estadoVacio()), NOV).moneda).toBe('USD')
    for (const sueldo of [ars(1200000), ars(100000)]) {
      hacer(A.cambiarSueldo(datos(), NOV, sueldo))
      for (const valor of [150000, 168000, 211900]) {
        hacer(A.actualizarCambio(NOV, valor))
        const x = r()
        // Lo anotado queda con el dólar del día en que se anotó: 300.000 pesos y 30 dólares a 1.500.
        expect(x).toMatchObject({ moneda: 'ARS', sueldo: sueldo.monto, gastosPuntuales: 34500000 })
        expect(x.quedaTrasPagar).toBe(x.disponibleAhora - x.pendienteDePago)
      }
    }
  })
  it('puede usar el promedio entre compra y venta', () => {
    const blue = { moneda: 'USD', casa: 'blue', compra: 1630, venta: 1670, fechaActualizacion: 'x' }
    const [c] = leerCotizaciones([blue])
    expect(c).toMatchObject({ compra: 163000, venta: 167000 })
    expect([valorDe(c!, 'venta'), valorDe(c!, 'promedio')]).toEqual([167000, 165000])
    // Sin compra, o con una compra absurda, el promedio es la venta.
    for (const compra of [null, 'x', 0, 1700]) expect(valorDe(leerCotizaciones([{ ...blue, compra }])[0]!, 'promedio')).toBe(167000)
    expect(datos().valorDolar).toBe('venta')
    hacer(A.elegirDolar('blue', 'promedio'))
    expect(datos().valorDolar).toBe('promedio')
    expect(cambioAutomatico(datos(), NOV, [c!])).toBe(165000)
    hacer(A.elegirDolar('blue'))
    expect(cambioAutomatico(datos(), NOV, [c!])).toBe(167000)
    // Las cuentas guardadas antes de esta opción no tienen el campo: siguen con la venta.
    expect(esDocValido('config', 'dolar', { casa: 'blue' })).toBe(true)
    expect(esDocValido('config', 'dolar', { casa: 'blue', valor: 'compra' })).toBe(false)
  })
  it('el dólar elegido entra en la copia de seguridad', () => {
    hacer(A.elegirDolar('blue'))
    const copia = leerCopia(exportarCopia(estado, new Date()))
    expect(copia.ok && armarDatos(copia.estado).dolar).toBe('blue')
    expect(esDocValido('config', 'dolar', { casa: 'otra' })).toBe(false)
  })
  it('la moneda principal se guarda, entra en la copia y se puede volver a la del sueldo', () => {
    expect(datos().monedaPrincipal).toBeNull()
    hacer(A.elegirMonedaPrincipal('ARS'))
    expect(datos().monedaPrincipal).toBe('ARS')
    const copia = leerCopia(exportarCopia(estado, new Date()))
    expect(copia.ok && armarDatos(copia.estado).monedaPrincipal).toBe('ARS')
    hacer(A.elegirMonedaPrincipal(null))
    expect(datos().monedaPrincipal).toBeNull()
    expect(esDocValido('config', 'preferencias', { moneda: 'EUR' })).toBe(false)
    expect(esDocValido('config', 'preferencias', { moneda: null })).toBe(true)
  })
})

describe('plan de ahorro', () => {
  const base = { sueldo: 80000, extras: 0, gastosMensuales: 0, gastosPuntuales: 0, minimo: 10000, meta: 20000, ahorroAjustado: null }
  it('si los gastos superan los ingresos, el ahorro es 0 y hay déficit', () =>
    expect(calcularPlan({ ...base, gastosMensuales: 90000 })).toMatchObject({
      ahorroSugerido: 0, libre: -10000, exceso: 10000, afectaAhorro: 0, deficit: 10000, faltaParaMinimo: 10000,
    }))
  it('el exceso sale primero del ahorro', () =>
    expect(calcularPlan({ ...base, gastosPuntuales: 65000 })).toMatchObject({
      libreRestante: -5000, exceso: 5000, afectaAhorro: 5000, ahorroPosible: 15000, deficit: 0,
    }))
  it('si el exceso supera el ahorro, el resto es déficit', () =>
    expect(calcularPlan({ ...base, gastosPuntuales: 85000 })).toMatchObject({
      exceso: 25000, afectaAhorro: 20000, ahorroPosible: 0, deficit: 5000,
    }))
  it('respeta el ahorro ajustado, incluso 0', () => {
    expect(calcularPlan({ ...base, ahorroAjustado: 0 })).toMatchObject({ ahorro: 0, libre: 80000, faltaParaMinimo: 10000 })
    expect(calcularPlan({ ...base, ahorroAjustado: 30000 })).toMatchObject({ ahorro: 30000, libre: 50000 })
  })
  it('lo que queda en total son los ingresos menos todos los gastos, sin contar el ahorro', () => {
    // Un mes con un regalo grande: no se llega a la meta, pero queda plata.
    const mes = { ...base, sueldo: 47337, gastosMensuales: 4438, gastosPuntuales: 33787 }
    expect(calcularPlan(mes)).toMatchObject({ quedaEnTotal: 9112, libreRestante: -10888, ahorroPosible: 9112 })
    expect(calcularPlan({ ...mes, ahorroAjustado: 0 })).toMatchObject({ quedaEnTotal: 9112, libreRestante: 9112 })
    expect(calcularPlan({ ...mes, gastosPuntuales: 50000 }).quedaEnTotal).toBe(-7101)
    mensual(150)
    puntual(usd(300))
    expect(r().quedaEnTotal).toBe(35000)
  })
  it('se puede ajustar un mes y volver al sugerido', () => {
    hacer(A.ajustarAhorro(NOV, usd(120)))
    expect(r().ahorro).toBe(12000)
    expect(r(DIC).ahorro).toBe(20000)
    hacer(A.ajustarAhorro(NOV, null))
    expect(r().ahorro).toBe(20000)
  })
  it('acumula lo ahorrado de verdad', () => {
    hacer(A.registrarAhorro(NOV, usd(180), 150000))
    hacer(A.registrarAhorro(DIC, ars(150000), 150000))
    expect([r(NOV).ahorroAcumulado, r(DIC).ahorroAcumulado]).toEqual([18000, 28000])
    hacer(A.registrarAhorro(NOV, null, 150000))
    expect(r(DIC).ahorroAcumulado).toBe(10000)
  })
  it('suma varios depósitos al ahorro, con su propio cambio, y también el registro viejo', () => {
    hacer(A.registrarAhorro(NOV, usd(10), 150000))
    hacer(A.depositar({ fecha: '2026-11-05', ...usd(50) }, 150000, 1, 'a1'))
    hacer(A.depositar({ fecha: '2026-11-20', ...ars(30000) }, 150000, 2, 'a2'))
    hacer(A.depositar({ fecha: '2026-12-02', ...usd(30) }, 160000, 3, 'a3'))
    hacer(A.actualizarCambio(NOV, 300000))
    // Lo guardado este mes va con el dólar de cada depósito; el total vale los pesos con el dólar de hoy.
    expect([r(NOV).ahorrado, r(NOV).ahorroAcumulado]).toEqual([8000, 7000])
    expect([r(DIC).ahorrado, r(DIC).ahorroAcumulado]).toEqual([3000, 10000])
    expect(ahorroPorMoneda(datos(), DIC)).toEqual({ USD: 9000, ARS: 3000000 })
    hacer(A.editarDeposito(datos().depositos.find((x) => x.id === 'a1')!, { fecha: '2026-11-05', ...usd(40) }))
    hacer(A.borrarDeposito('a2'))
    expect(r(DIC).ahorroAcumulado).toBe(8000)
  })
  it('lo disponible ahora baja al gastar, al pagar un mensual y al guardar en el ahorro', () => {
    mensual(150)
    expect(r()).toMatchObject({ disponibleAhora: 80000, pendienteDePago: 15000, quedaTrasPagar: 65000 })
    puntual(usd(300))
    expect(r()).toMatchObject({ disponibleAhora: 50000, quedaTrasPagar: 35000 })
    hacer(A.marcarPagado('g1', NOV, true))
    expect(r()).toMatchObject({ disponibleAhora: 35000, pendienteDePago: 0, quedaTrasPagar: 35000 })
    hacer(A.depositar({ fecha: '2026-11-20', ...usd(100) }, 150000, 1, 'a1'))
    expect(r()).toMatchObject({ disponibleAhora: 25000, quedaTrasPagar: 25000, libreRestante: 15000 })
    hacer(A.marcarPagado('g1', NOV, false))
    expect(r()).toMatchObject({ disponibleAhora: 40000, quedaTrasPagar: 25000 })
    hacer(A.borrarDeposito('a1'))
    expect(r().disponibleAhora).toBe(50000)
    expect(r(DIC).disponibleAhora).toBe(80000)
  })
  it('cambiar la meta desde diciembre no toca noviembre ni los anteriores', () => {
    hacer(A.cambiarPlan(datos(), DIC, { minimo: 5000, meta: 30000, moneda: 'USD' }))
    expect([r('2026-10').meta, r(NOV).meta, r(DIC).meta]).toEqual([20000, 20000, 30000])
  })
})

describe('sueldo e ingresos', () => {
  it('cambia desde un mes en adelante', () => {
    hacer(A.cambiarSueldo(datos(), DIC, usd(900)))
    expect([r('2026-10').ingresos, r(NOV).ingresos, r(DIC).ingresos, r(ENE).ingresos]).toEqual([0, 80000, 90000, 90000])
  })
  it('un cambio anterior reemplaza los posteriores', () => {
    hacer(A.cambiarSueldo(datos(), ENE, usd(1000)))
    hacer(A.cambiarSueldo(datos(), DIC, usd(900)))
    expect(r(ENE).ingresos).toBe(90000)
  })
  it('los extras cuentan solo en su mes', () => {
    hacer(A.anotarIngreso({ nombre: 'Venta', fecha: '2026-11-20', ...ars(75000) }, 150000, 1, 'i1'))
    expect([r(NOV).ingresos, r(DIC).ingresos]).toEqual([85000, 80000])
    hacer(A.editarIngreso(datos().ingresos[0]!, { nombre: 'Venta', fecha: '2026-12-01', ...usd(10) }))
    expect([r(NOV).ingresos, r(DIC).ingresos]).toEqual([80000, 81000])
    hacer(A.borrarIngreso('i1'))
    expect(r(DIC).ingresos).toBe(80000)
  })
})

describe('gastos mensuales', () => {
  it('"solo este mes" no toca los demás', () => {
    mensual(150)
    hacer(A.cambiarMontoSoloEsteMes('g1', DIC, usd(170)))
    expect([NOV, DIC, ENE].map((m) => r(m).gastosMensuales)).toEqual([15000, 17000, 15000])
  })
  it('"desde este mes" anula el ajuste de ese mes y los cambios posteriores', () => {
    mensual(150)
    hacer(A.cambiarDesdeEsteMes(gasto(), ENE, version(300)))
    hacer(A.cambiarMontoSoloEsteMes('g1', DIC, usd(170)))
    hacer(A.cambiarDesdeEsteMes(gasto(), DIC, version(200)))
    expect([NOV, DIC, ENE].map((m) => r(m).gastosMensuales)).toEqual([15000, 20000, 20000])
  })
  it('cambiar nombre o categoría no reescribe los meses anteriores', () => {
    mensual(150)
    hacer(A.cambiarDesdeEsteMes(gasto(), DIC, { ...version(150), nombre: 'Fibra', categoriaId: 'casa' }))
    expect(cuotasDelMes(datos(), NOV)[0]).toMatchObject({ nombre: 'Internet', categoriaId: 'internet-telefono' })
    expect(cuotasDelMes(datos(), DIC)[0]).toMatchObject({ nombre: 'Fibra', categoriaId: 'casa' })
  })
  it('no aparece antes de su mes de inicio y completa los meses faltantes', () => {
    mensual(50, 'viejo', '2026-08')
    expect(Object.keys(estado.cuotas)).toHaveLength(4)
    expect(cuotasDelMes(datos(), '2026-07')).toEqual([])
    expect(cuotasDelMes(datos(), '2026-08')).toHaveLength(1)
  })
  it('un gasto que empieza más adelante se genera recién entonces', () => {
    mensual(50, 'futuro', ENE)
    expect(Object.keys(estado.cuotas)).toEqual([])
    expect(A.generarFaltantes(datos(), DIC)).toEqual([])
    hacer(A.generarFaltantes(datos(), ENE))
    expect(Object.keys(estado.cuotas)).toEqual(['futuro_2027-01'])
  })
  it('pausar, reactivar y dar de baja conservan el historial', () => {
    mensual(150)
    hacer(A.cambiarEstado(gasto(), DIC, 'pausado'))
    expect([NOV, DIC, ENE].map((m) => r(m).gastosMensuales)).toEqual([15000, 0, 0])
    hacer(A.generarFaltantes(datos(), DIC))
    expect(Object.keys(estado.cuotas)).toEqual(['g1_2026-11'])
    hacer(A.cambiarEstado(gasto(), ENE, 'activo'))
    expect([NOV, DIC, ENE].map((m) => r(m).gastosMensuales)).toEqual([15000, 0, 15000])
    hacer(A.cambiarEstado(gasto(), ENE, 'baja'))
    expect([NOV, DIC, ENE].map((m) => r(m).gastosMensuales)).toEqual([15000, 0, 0])
    expect(estadoDe(gasto(), NOV)).toBe('activo')
  })
  it('lo ya pagado sigue contando si se da de baja ese mismo mes', () => {
    mensual(150)
    hacer(A.marcarPagado('g1', NOV, true))
    expect(r().pendienteDePago).toBe(0)
    hacer(A.cambiarEstado(gasto(), NOV, 'baja'))
    expect([NOV, DIC].map((m) => r(m).gastosMensuales)).toEqual([15000, 0])
  })
  it('generar no pisa pagado ni ajustes hechos en otro dispositivo', () => {
    mensual(150)
    const viejo = A.generarFaltantes(datos(), DIC)
    hacer(A.marcarPagado('g1', DIC, true))
    hacer(A.cambiarMontoSoloEsteMes('g1', DIC, usd(99)))
    hacer(viejo)
    expect(cuotasDelMes(datos(), DIC)[0]).toMatchObject({ pagado: true, monto: 9900 })
  })
})

describe('tipo de cambio', () => {
  it('cambiarlo no recalcula meses anteriores ni puntuales ya anotados', () => {
    mensual(150000, 'g1', '2026-10', 'ARS')
    puntual(ars(3000))
    hacer(A.actualizarCambio(DIC, 300000))
    expect([r('2026-10').gastosMensuales, r(NOV).gastosMensuales, r(DIC).gastosMensuales]).toEqual([10000, 10000, 5000])
    expect(r(NOV).gastosPuntuales).toBe(200)
  })
  it('actualizarlo en el primer mes no mueve los meses previos', () => {
    mensual(150000, 'g1', '2026-10', 'ARS')
    hacer(A.actualizarCambio(NOV, 300000))
    expect([r('2026-10').gastosMensuales, r(NOV).gastosMensuales]).toEqual([10000, 5000])
  })
  it('si la app estuvo cerrada, los meses salteados usan el último cambio conocido', () => {
    mensual(150000, 'g1', NOV, 'ARS')
    hacer(A.actualizarCambio(ENE, 300000))
    expect(r(DIC).gastosMensuales).toBe(10000)
  })
  it('editar un puntual conserva su cambio', () => {
    puntual(ars(3000))
    hacer(A.actualizarCambio(NOV, 300000))
    hacer(A.editarPuntual(datos().puntuales[0]!, { ...datos().puntuales[0]!, ...ars(6000) }))
    expect(r().gastosPuntuales).toBe(400)
  })
})

describe('categorías', () => {
  it('Ocio por defecto; si se archiva, la primera activa', () => {
    expect(categoriaPorDefecto(datos())).toBe('ocio')
    hacer(A.editarCategoria(datos().categorias.find((c) => c.id === 'ocio')!, { archivada: true }))
    expect(categoriaPorDefecto(datos())).toBe('suscripciones')
  })
  it('recuerda la categoría de cada descripción', () => {
    hacer(A.anotarPuntual({ nombre: 'Café del bar', categoriaId: 'comida', fecha: '2026-11-01', ...ars(1) }, 150000, 1, 'a'))
    expect(categoriaSugerida(datos(), '  CAFE del  bar')).toBe('comida')
    hacer(A.editarPuntual(datos().puntuales[0]!, { ...datos().puntuales[0]!, categoriaId: 'ocio' }))
    expect(categoriaSugerida(datos(), 'café del bar')).toBe('ocio')
    expect(categoriaSugerida(datos(), 'otra cosa')).toBeNull()
    expect(categoriaSugerida(datos(), 'constructor')).toBeNull()
  })
  it('crea y renombra', () => {
    hacer(A.crearCategoria(datos(), ' Gimnasio ', 'gim'))
    hacer(A.editarCategoria(datos().categorias.find((c) => c.id === 'gim')!, { nombre: 'Gym ' }))
    expect(datos().categorias.find((c) => c.id === 'gim')).toMatchObject({ nombre: 'Gym', orden: 9, archivada: false })
  })
})

describe('dona', () => {
  it('suma los ingresos cuando no hay déficit', () => {
    mensual(150)
    puntual(usd(300))
    expect(porcionesDona(r()).map((p) => p.monto)).toEqual([15000, 30000, 20000, 15000])
  })
  it('nunca tiene porciones negativas', () => {
    mensual(150)
    puntual(usd(1000))
    expect(porcionesDona(r()).map((p) => p.monto)).toEqual([15000, 100000, 0, 0])
    expect(r()).toMatchObject({ exceso: 55000, deficit: 35000 })
  })
})

describe('recordatorio de copia', () => {
  const dia = (fecha: string) => Date.parse(`${fecha}T12:00:00`)
  it('sin copias, recuerda al mes de haber empezado (desde el primer sueldo)', () => {
    expect(tocaCopia(datos(), dia('2026-11-20'))).toBe(false)
    expect(tocaCopia(datos(), dia('2026-12-01'))).toBe(true)
  })
  it('después de exportar, recuerda a los 30 días', () => {
    hacer(A.marcarCopia(dia('2026-12-05')))
    expect(datos().ultimaCopia).toBe(dia('2026-12-05'))
    expect(tocaCopia(datos(), dia('2027-01-03'))).toBe(false)
    expect(tocaCopia(datos(), dia('2027-01-04'))).toBe(true)
  })
  it('la fecha viaja en la copia y una dañada se ignora', () => {
    hacer(A.marcarCopia(dia('2026-12-05')))
    const copia = leerCopia(exportarCopia(estado, new Date()))
    expect(copia.ok && armarDatos(copia.estado).ultimaCopia).toBe(dia('2026-12-05'))
    expect(esDocValido('config', 'respaldo', { ultima: 'ayer' })).toBe(false)
    hacer([{ tipo: 'guardar', col: 'config', id: 'respaldo', datos: { ultima: -1 } }])
    expect(datos().ultimaCopia).toBeNull()
  })
  it('sin configurar no recuerda nada', () => {
    estado = estadoVacio()
    expect(tocaCopia(datos(), dia('2030-01-01'))).toBe(false)
  })
})

describe('respaldo', () => {
  beforeEach(() => {
    mensual(150)
    puntual(ars(3000))
  })
  it('exportar e importar deja todo igual', () => {
    const copia = leerCopia(exportarCopia(estado, new Date()))
    if (!copia.ok) throw new Error(copia.error)
    const original = estado
    puntual(usd(5), 'nuevo')
    const sumado = aplicarOps(estado, opsImportar(estado, copia.estado, false))
    expect(Object.keys(sumado.puntuales).sort()).toEqual(['nuevo', 'p1'])
    expect(aplicarOps(estado, opsImportar(estado, copia.estado, true))).toEqual(original)
    expect(aplicarOps(estadoVacio(), opsImportar(estadoVacio(), copia.estado, true))).toEqual(original)
  })
  it('acepta copias de antes de los depósitos y exporta los nuevos', () => {
    const vieja = JSON.parse(exportarCopia(estado, new Date()))
    delete vieja.datos.depositos
    expect(leerCopia(JSON.stringify(vieja)).ok).toBe(true)
    hacer(A.depositar({ fecha: '2026-11-20', ...usd(50) }, 150000, 1, 'a1'))
    const nueva = leerCopia(exportarCopia(estado, new Date()))
    expect(nueva.ok && nueva.estado.depositos.a1?.monto).toBe(5000)
    expect(exportarCSV(datos(), NOV)).toContain('2026-11-20;2026-11;Ahorro;Guardado en el ahorro;;50;USD;1500;50;')
  })
  it('rechaza archivos ajenos o dañados', () => {
    expect(leerCopia('hola').ok).toBe(false)
    expect(leerCopia('{"formato":"otro"}').ok).toBe(false)
    const roto = JSON.parse(exportarCopia(estado, new Date()))
    roto.datos.puntuales.p1.monto = 1.5
    expect(leerCopia(JSON.stringify(roto)).ok).toBe(false)
  })
  it('CSV legible y sin fórmulas', () => {
    hacer(A.anotarPuntual({ nombre: '=1+1; "x"', categoriaId: 'ocio', fecha: '2026-11-16', ...usd(1) }, 150000, 2, 'p2'))
    const lineas = exportarCSV(datos(), NOV).trim().split('\r\n')
    expect(lineas).toHaveLength(5)
    expect(lineas[1]).toBe('2026-11-01;2026-11;Sueldo;Sueldo;;800;USD;1500;800;')
    expect(lineas[2]).toBe('2026-11-10;2026-11;Gasto mensual;Internet;Internet y teléfono;150;USD;1500;150;No')
    expect(lineas[3]).toBe('2026-11-15;2026-11;Gasto puntual;Monster;Ocio;3000;ARS;1500;2;')
    expect(lineas[4]).toContain(`"'=1+1; ""x"""`)
  })
})

describe('sacar del ahorro', () => {
  it('resta del total ahorrado y vuelve a lo disponible', () => {
    hacer(A.depositar({ fecha: '2026-11-05', ...usd(100) }, 150000, 1, 'a1'))
    expect(r()).toMatchObject({ ahorrado: 10000, ahorroAcumulado: 10000, disponibleAhora: 70000 })
    hacer(A.retirar({ fecha: '2026-12-03', nombre: 'Regalo', ...usd(30) }, 150000, 2, 'a2'))
    expect(r(DIC)).toMatchObject({ ahorrado: -3000, ahorroAcumulado: 7000, disponibleAhora: 83000 })
    expect(r(NOV).ahorroAcumulado).toBe(10000)
    hacer(A.editarDeposito(datos().depositos.find((x) => x.id === 'a2')!, { fecha: '2026-12-03', ...usd(20) }))
    expect(datos().depositos.find((x) => x.id === 'a2')).toMatchObject({ retiro: true, nombre: 'Regalo', monto: 2000 })
    expect(r(DIC).ahorroAcumulado).toBe(8000)
    expect(exportarCSV(datos(), DIC)).toContain('Sacado del ahorro: Regalo')
  })
  it('los dólares que se sacan entran a lo disponible al precio al que se vendieron', () => {
    hacer(A.cambiarSueldo(datos(), NOV, ars(1200000)))
    hacer(A.depositar({ fecha: '2026-11-05', ...usd(100) }, 150000, 1, 'a1'))
    // El dólar de la app es 1.500, pero se vendieron a 1.450.
    hacer(A.retirar({ fecha: '2026-11-20', ...usd(100) }, 145000, 2, 'a2'))
    expect(r()).toMatchObject({ ahorrado: 500000, ahorroAcumulado: 0 })
    // Corregido después: en realidad fueron 1.480. El monto y la fecha no cambian.
    hacer(A.editarDeposito(datos().depositos.find((x) => x.id === 'a2')!, { fecha: '2026-11-20', ...usd(100) }, 148000))
    expect(datos().depositos.find((x) => x.id === 'a2')).toMatchObject({ retiro: true, cambio: 148000, monto: 10000 })
    expect(r().ahorrado).toBe(200000)
  })
  it('con sueldo en pesos, lo que se saca se suma en pesos', () => {
    hacer(A.cambiarSueldo(datos(), NOV, ars(1200000)))
    hacer(A.retirar({ fecha: '2026-11-03', ...ars(30000) }, 150000, 1, 'a1'))
    expect(r()).toMatchObject({ moneda: 'ARS', disponibleAhora: 123000000 })
  })
  it('los pesos ahorrados no crecen cuando sube el dólar', () => {
    hacer(A.cambiarSueldo(datos(), NOV, ars(1200000)))
    hacer(A.depositar({ fecha: '2026-11-05', ...ars(300000) }, 150000, 1, 'a1'))
    hacer(A.depositar({ fecha: '2026-11-06', ...usd(100) }, 150000, 2, 'a2'))
    expect(r()).toMatchObject({ ahorroPorMoneda: { ARS: 30000000, USD: 10000 }, ahorroAcumulado: 45000000 })
    hacer(A.actualizarCambio(NOV, 300000))
    // Los pesos siguen siendo 300.000; los 100 dólares ahora valen 300.000 pesos.
    expect(r()).toMatchObject({ ahorroPorMoneda: { ARS: 30000000, USD: 10000 }, ahorroAcumulado: 60000000 })
    expect(r().ahorrado).toBe(45000000)
  })
})

describe('lo que sobra pasa al mes siguiente', () => {
  it('ofrece lo que sobró, contando como pagados los mensuales sin tildar', () => {
    mensual(150)
    puntual(usd(300))
    expect(saldoParaPasar(datos(), NOV)).toBeNull()
    const s = saldoParaPasar(datos(), DIC)!
    expect(s).toEqual({ monto: 35000, moneda: 'USD', cambio: 150000 })
    hacer(A.pasarSaldo(DIC, s))
    expect(saldoParaPasar(datos(), DIC)).toBeNull()
    expect(r(NOV)).toMatchObject({ quedaTrasPagar: 0, pasadoAlSiguiente: 35000 })
    expect(r(DIC)).toMatchObject({ ingresos: 115000, disponibleAhora: 115000, quedaTrasPagar: 100000 })
    hacer(A.pasarSaldo(DIC, null))
    expect(saldoParaPasar(datos(), DIC)).toEqual(s)
    expect(r(NOV).pasadoAlSiguiente).toBe(0)
    hacer(A.pasarSaldo(DIC, { ...s, monto: 0 }))
    expect(saldoParaPasar(datos(), DIC)).toBeNull()
    expect(r(DIC).ingresos).toBe(80000)
  })
  it('un faltante se descuenta del mes siguiente, en pesos si el sueldo es en pesos', () => {
    hacer(A.cambiarSueldo(datos(), NOV, ars(1200000)))
    puntual(ars(1500000))
    const s = saldoParaPasar(datos(), DIC)!
    expect(s).toEqual({ monto: 30000000, moneda: 'ARS', cambio: 150000, negativo: true })
    hacer(A.pasarSaldo(DIC, s))
    expect(r(NOV).disponibleAhora).toBe(0)
    expect(r(DIC)).toMatchObject({ moneda: 'ARS', disponibleAhora: 90000000 })
    expect(esDocValido('meses', DIC, estado.meses[DIC])).toBe(true)
  })
  it('un faltante se puede cubrir con el ahorro', () => {
    hacer(A.depositar({ fecha: '2026-11-05', ...usd(100) }, 150000, 1, 'a1'))
    puntual(usd(750))
    expect(saldoParaPasar(datos(), DIC)).toEqual({ monto: 5000, moneda: 'USD', cambio: 150000, negativo: true })
    hacer(A.retirar({ fecha: '2026-11-30', ...usd(50) }, 150000, 2, 'a2'))
    expect(saldoParaPasar(datos(), DIC)).toBeNull()
    expect(r(DIC).ahorroAcumulado).toBe(5000)
  })
  it('para cubrir un faltante usa la misma moneda si alcanza y, si no, la otra', () => {
    const falta = { monto: 30000000, moneda: 'ARS' as Moneda, cambio: 150000, negativo: true }
    expect(retiroParaCubrir(datos(), DIC, falta)).toBeNull()
    hacer(A.depositar({ fecha: '2026-11-05', ...usd(300) }, 150000, 1, 'a1'))
    expect(retiroParaCubrir(datos(), DIC, falta)).toEqual({ monto: 20000, moneda: 'USD' })
    hacer(A.depositar({ fecha: '2026-11-06', ...ars(300000) }, 150000, 2, 'a2'))
    expect(retiroParaCubrir(datos(), DIC, falta)).toEqual({ monto: 30000000, moneda: 'ARS' })
    // Lo que se guarda en diciembre no sirve para cubrir noviembre.
    expect(retiroParaCubrir(datos(), NOV, falta)).toBeNull()
  })
})

describe('compras en cuotas', () => {
  const heladera = (cuotas: number) =>
    hacer(A.crearGastoMensual(datos(), { ...version(100), nombre: 'Heladera' }, DIC, NOV, 'h1', cuotas))
  it('aparece la cantidad de meses elegida, numerada, y termina sola', () => {
    heladera(3)
    expect(cuotasDelMes(datos(), NOV)).toEqual([])
    expect(cuotasDelMes(datos(), DIC)[0]).toMatchObject({ nombre: 'Heladera', monto: 10000, plazo: { numero: 1, total: 3 } })
    expect(cuotasDelMes(datos(), '2027-02')[0]!.plazo).toEqual({ numero: 3, total: 3 })
    expect(cuotasDelMes(datos(), '2027-03')).toEqual([])
    expect(estadoDe(gasto('h1'), '2027-03')).toBe('baja')
    hacer(A.generarFaltantes(datos(), '2027-05'))
    expect(datos().cuotas.filter((c) => c.gastoId === 'h1').map((c) => c.mes).sort()).toEqual([DIC, ENE, '2027-02'])
    expect(r(ENE)).toMatchObject({ gastosMensuales: 10000, pendienteDePago: 10000 })
  })
  it('se puede cancelar antes y lo ya pagado sigue contando', () => {
    heladera(6)
    hacer(A.marcarPagado('h1', ENE, true))
    hacer(A.cambiarEstado(gasto('h1'), ENE, 'baja'))
    expect(cuotasDelMes(datos(), ENE)).toHaveLength(1)
    expect(cuotasDelMes(datos(), '2027-02')).toEqual([])
  })
  it('valida la cantidad de cuotas', () => {
    heladera(3)
    const doc = estado.gastosMensuales.h1!
    expect(doc.totalCuotas).toBe(3)
    expect(esDocValido('gastosMensuales', 'h1', doc)).toBe(true)
    for (const n of [1, 2.5, 121, '3']) expect(esDocValido('gastosMensuales', 'h1', { ...doc, totalCuotas: n })).toBe(false)
  })
})

describe('validación de documentos', () => {
  const p = { nombre: 'x', monto: 100, moneda: 'ARS', fecha: '2026-11-01', mes: NOV, cambio: 1, creado: 1, categoriaId: 'ocio' }
  it('acepta lo correcto y rechaza decimales, negativos y cruces', () => {
    expect(esDocValido('puntuales', 'a', p)).toBe(true)
    expect(esDocValido('puntuales', 'a', { ...p, monto: 1.5 })).toBe(false)
    expect(esDocValido('puntuales', 'a', { ...p, monto: -1 })).toBe(false)
    expect(esDocValido('puntuales', 'a', { ...p, mes: DIC })).toBe(false)
    expect(esDocValido('puntuales', 'a', { ...p, cambio: 0 })).toBe(false)
    expect(esDocValido('cuotas', 'g_2026-11', { gastoId: 'g', mes: DIC })).toBe(false)
  })
  it('un documento dañado no rompe el resto', () => {
    estado.puntuales.malo = { monto: 'x' }
    expect(() => r()).not.toThrow()
  })
})

describe('versión de los datos', () => {
  it('se anota en la cuenta y una dañada cuenta como ninguna', () => {
    expect(datos().versionMinima).toBe(0)
    hacer(A.anunciarVersion(VERSION_DATOS))
    expect(datos().versionMinima).toBe(VERSION_DATOS)
    hacer([{ tipo: 'guardar', col: 'config', id: 'app', datos: { minima: 'nueva' } }])
    expect(datos().versionMinima).toBe(0)
  })
  it('importar una copia nunca la toca, ni al sumar ni al reemplazar', () => {
    const copia = leerCopia(exportarCopia(estado, new Date()))
    if (!copia.ok) throw new Error(copia.error)
    hacer(A.anunciarVersion(5))
    for (const reemplazar of [false, true]) {
      const ops = [...opsImportar(estado, copia.estado, reemplazar), ...opsDeshacerImportar(estado, copia.estado, reemplazar)]
      expect(ops.some((o) => o.col === 'config' && o.id === 'app')).toBe(false)
    }
    const conVersion = leerCopia(exportarCopia(estado, new Date()))
    if (!conVersion.ok) throw new Error(conVersion.error)
    hacer([{ tipo: 'borrar', col: 'config', id: 'app' }])
    hacer(opsImportar(estado, conVersion.estado, true))
    expect(datos().versionMinima).toBe(0)
  })
})

describe('registros que no se pueden leer', () => {
  it('se cuentan sin romper nada', () => {
    expect(datos().ilegibles).toBe(0)
    puntual(usd(5))
    estado.puntuales.malo = { monto: 'x' }
    estado.gastosMensuales.raro = { mesInicio: NOV, versiones: { [NOV]: { nombre: 'x' } } }
    expect(datos().ilegibles).toBe(2)
    expect(datos().puntuales.map((p) => p.id)).toEqual(['p1'])
  })
})

describe('deshacer', () => {
  it('un borrado vuelve exactamente como estaba', () => {
    puntual(ars(3000))
    hacer(A.anotarIngreso({ nombre: 'Venta', fecha: '2026-11-20', ...usd(40) }, 150000, 7, 'i1'))
    hacer(A.retirar({ fecha: '2026-11-21', nombre: 'Regalo', ...usd(10) }, 150000, 8, 'a1'))
    const antes = estado
    const d = datos()
    hacer([...A.borrarPuntual('p1'), ...A.borrarIngreso('i1'), ...A.borrarDeposito('a1')])
    expect(datos().puntuales).toHaveLength(0)
    hacer([
      ...A.restaurar('puntuales', d.puntuales[0]!),
      ...A.restaurar('ingresos', d.ingresos[0]!),
      ...A.restaurar('depositos', d.depositos[0]!),
    ])
    expect(estado).toEqual(antes)
  })
  it('importar una copia se puede deshacer, al sumar y al reemplazar', () => {
    mensual(150)
    puntual(ars(3000))
    const copia = leerCopia(exportarCopia(estado, new Date()))
    if (!copia.ok) throw new Error(copia.error)
    hacer(A.borrarPuntual('p1'))
    puntual(usd(5), 'nuevo')
    hacer(A.marcarPagado('g1', NOV, true))
    const antes = estado
    for (const reemplazar of [false, true]) {
      hacer(opsImportar(estado, copia.estado, reemplazar))
      expect(estado).not.toEqual(antes)
      hacer(opsDeshacerImportar(antes, copia.estado, reemplazar))
      expect(estado).toEqual(antes)
    }
  })
})

describe('presupuesto por categoría', () => {
  it('compara lo gastado con el tope, en la moneda de la cuenta', () => {
    const ocio = () => datos().categorias.find((c) => c.id === 'ocio')!
    expect(presupuestos(datos(), r())).toEqual([])
    hacer(A.editarCategoria(ocio(), { tope: ars(30000) }))
    puntual(ars(24000))
    expect(presupuestos(datos(), r())).toEqual([{ categoriaId: 'ocio', nombre: 'Ocio', gastado: 1600, tope: 2000, uso: 800 }])
    puntual(ars(9000), 'p2')
    expect(presupuestos(datos(), r())[0]).toMatchObject({ gastado: 2200, uso: 1100 })
    hacer(A.editarCategoria(ocio(), { tope: null }))
    expect(presupuestos(datos(), r())).toEqual([])
    expect(esDocValido('categorias', 'ocio', { nombre: 'x', archivada: false, orden: 1, color: 'rojo' })).toBe(false)
    expect(esDocValido('categorias', 'ocio', { nombre: 'x', archivada: false, orden: 1, color: '#3987e5' })).toBe(true)
  })
  it('reordena escribiendo solo lo que cambió de lugar', () => {
    const ids = ordenadas(datos().categorias).map((c) => c.id)
    const nuevo = [ids[1]!, ids[0]!, ...ids.slice(2)]
    const ops = A.ordenarCategorias(datos(), nuevo)
    expect(ops.map((o) => o.id)).toEqual([ids[1], ids[0]])
    hacer(ops)
    expect(ordenadas(datos().categorias).map((c) => c.id)).toEqual(nuevo)
  })
})

describe('aumento masivo de mensuales', () => {
  it('sube los elegidos desde ese mes y redondea los pesos', () => {
    mensual(150)
    mensual(0, 'g2', NOV, 'ARS')
    hacer(A.cambiarDesdeEsteMes(gasto('g2'), NOV, { ...version(0), ...ars(33333) }))
    hacer(A.crearGastoMensual(datos(), version(10), NOV, NOV, 'h1', 3))
    expect(A.aumentables(datos(), DIC).map((g) => g.id).sort()).toEqual(['g1', 'g2'])
    hacer(A.aumentarMensuales(datos(), DIC, 45, ['g1', 'g2', 'h1']))
    expect(versionDe(gasto('g1'), NOV)!.monto).toBe(15000)
    expect(versionDe(gasto('g1'), DIC)!.monto).toBe(15675)
    expect(versionDe(gasto('g2'), DIC)!.monto).toBe(3483300)
    expect(A.aumentar(usd(100), -100)).toBe(9000)
  })
})

describe('tarjeta de crédito', () => {
  const visa = { id: 'visa', nombre: 'Visa', cierre: 25, vencimiento: 5 }
  it('lo comprado cuenta en el mes en que se paga el resumen', () => {
    expect(mesDePago(visa, '2026-11-25')).toBe(DIC)
    expect(mesDePago(visa, '2026-11-26')).toBe(ENE)
    expect(mesDePago({ cierre: 5, vencimiento: 15 }, '2026-11-03')).toBe(NOV)
    expect(mesDePago({ cierre: 5, vencimiento: 15 }, '2026-11-06')).toBe(DIC)
    hacer(A.guardarTarjeta(visa))
    expect(datos().tarjetas).toEqual([visa])
    hacer(A.anotarPuntual({ nombre: 'Zapatillas', categoriaId: 'ocio', fecha: '2026-11-20', ...usd(60), tarjeta: visa }, 150000, 1, 't1'))
    expect(datos().puntuales[0]).toMatchObject({ mes: DIC, tarjetaId: 'visa', fecha: '2026-11-20' })
    expect([r(NOV).gastosPuntuales, r(DIC).gastosPuntuales]).toEqual([0, 6000])
    hacer(A.editarPuntual(datos().puntuales[0]!, { nombre: 'Zapatillas', categoriaId: 'ocio', fecha: '2026-11-20', ...usd(60) }))
    expect(datos().puntuales[0]!.mes).toBe(NOV)
    hacer(A.borrarTarjeta('visa'))
    expect(datos().tarjetas).toEqual([])
  })
  it('solo acepta pagos hasta dos meses después de la compra', () => {
    const p = { nombre: 'x', monto: 100, moneda: 'ARS', fecha: '2026-11-01', cambio: 1, creado: 1, categoriaId: 'ocio', tarjetaId: 'visa' }
    expect(esDocValido('puntuales', 'p', { ...p, mes: ENE })).toBe(true)
    expect(esDocValido('puntuales', 'p', { ...p, mes: '2027-02' })).toBe(false)
    expect(esDocValido('puntuales', 'p', { ...p, mes: '2026-10' })).toBe(false)
    const { tarjetaId: _, ...sin } = p
    expect(esDocValido('puntuales', 'p', { ...sin, mes: DIC })).toBe(false)
  })
})

describe('ingresos fijos y aguinaldo', () => {
  it('suma los ingresos fijos vigentes y respeta la baja', () => {
    hacer(A.crearIngresoFijo('Alquiler', NOV, ars(150000), 'f1'))
    expect(r().fijos).toBe(10000)
    expect(r().ingresos).toBe(90000)
    hacer(A.cambiarIngresoFijo(datos().fijos[0]!, ENE, 'Alquiler', ars(300000)))
    expect([r(DIC).fijos, r(ENE).fijos]).toEqual([10000, 20000])
    hacer(A.darDeBajaIngresoFijo(datos().fijos[0]!, ENE))
    expect([r(DIC).fijos, r(ENE).fijos]).toEqual([10000, 0])
    hacer(A.borrarIngresoFijo('f1'))
    expect(datos().fijos).toEqual([])
  })
  it('el aguinaldo es medio sueldo, el más alto del semestre, en junio y diciembre', () => {
    hacer(A.cambiarSueldo(datos(), '2026-09', usd(700)))
    hacer(A.cambiarSueldo(datos(), DIC, usd(1000)))
    expect(r(DIC).aguinaldo).toBe(0)
    hacer(A.elegirAguinaldo(true))
    expect(r(DIC)).toMatchObject({ aguinaldo: 50000, ingresos: 150000 })
    expect([r(NOV).aguinaldo, r('2027-06').aguinaldo]).toEqual([0, 50000])
  })
})

describe('metas de ahorro', () => {
  it('cuenta lo guardado para la meta y cuánto falta por mes', () => {
    const viaje = { id: 'm1', nombre: 'Viaje', ...usd(1500), hasta: '2027-02', creado: 1 }
    hacer(A.guardarMeta(viaje))
    hacer(A.depositar({ fecha: '2026-11-05', ...usd(300), metaId: 'm1' }, 150000, 1, 'a1'))
    hacer(A.depositar({ fecha: '2026-11-06', ...ars(150000), metaId: 'm1' }, 150000, 2, 'a2'))
    hacer(A.depositar({ fecha: '2026-11-07', ...usd(999) }, 150000, 3, 'a3'))
    hacer(A.retirar({ fecha: '2026-11-08', ...usd(100), metaId: 'm1' }, 150000, 4, 'a4'))
    expect(avanceMeta(datos(), datos().metas[0]!, NOV, 150000)).toEqual({ juntado: 30000, falta: 120000, avance: 200, meses: 4, porMes: 30000 })
    hacer(A.editarDeposito(datos().depositos.find((x) => x.id === 'a1')!, { fecha: '2026-11-05', ...usd(300) }))
    expect(datos().depositos.find((x) => x.id === 'a1')!.metaId).toBe('m1')
    hacer(A.editarDeposito(datos().depositos.find((x) => x.id === 'a1')!, { fecha: '2026-11-05', ...usd(300), metaId: null }))
    expect(datos().depositos.find((x) => x.id === 'a1')!.metaId).toBeUndefined()
    expect(avanceMeta(datos(), datos().metas[0]!, '2027-03', 150000)).toMatchObject({ meses: null, porMes: null })
    hacer(A.borrarMeta('m1'))
    expect(datos().metas).toEqual([])
  })
})

describe('tendencias y búsqueda', () => {
  it('compara cada categoría con el mes anterior', () => {
    puntual(usd(100))
    puntual(usd(150), 'p2', '2026-12-03')
    expect(ultimosMeses(datos(), DIC, 3).map((x) => [x.mes, x.totalGastos])).toEqual([['2026-10', 0], [NOV, 10000], [DIC, 15000]])
    expect(compararConAnterior(datos(), DIC, 'USD')).toEqual([{ categoriaId: 'ocio', este: 15000, anterior: 10000, variacion: 500 }])
  })
  it('busca por texto, categoría y fechas', () => {
    hacer(A.anotarPuntual({ nombre: 'Café del bar', categoriaId: 'comida', fecha: '2026-11-03', ...ars(3000) }, 150000, 1, 'b1'))
    hacer(A.anotarPuntual({ nombre: 'Cine', categoriaId: 'ocio', fecha: '2026-11-10', ...ars(9000) }, 150000, 2, 'b2'))
    hacer(A.anotarPuntual({ nombre: 'CAFE', categoriaId: 'comida', fecha: '2026-12-01', ...ars(3000) }, 150000, 3, 'b3'))
    const f = { texto: '', categoriaId: null as string | null, desde: '2026-11-01', hasta: '2026-12-31' }
    const ids = (x: Partial<typeof f>) => buscarGastos(datos(), { ...f, ...x }).map((p) => p.id)
    expect(ids({})).toEqual(['b3', 'b2', 'b1'])
    expect(ids({ texto: 'cafe' })).toEqual(['b3', 'b1'])
    expect(ids({ texto: 'comida bar' })).toEqual(['b1'])
    expect(ids({ categoriaId: 'ocio' })).toEqual(['b2'])
    expect(ids({ hasta: '2026-11-30' })).toEqual(['b2', 'b1'])
  })
})
