import { describe, expect, it } from 'vitest'
import { aARS, aUSD, dividirRedondeando, formatear, formatearPesos, leerMonto, MONTO_MAXIMO, montoParaEditar, porcentaje } from '../../src/dominio/dinero.ts'
import { esFecha, fechaLocal, mesesEntre, nombreMes, sumarMeses, ultimoDia } from '../../src/dominio/fechas.ts'

const limpio = (t: string) => t.replaceAll(' ', ' ')

describe('leerMonto', () => {
  it.each([
    ['3000', 300000], ['3.000', 300000], ['3.000,50', 300050], ['3000,5', 300050], ['12,5', 1250],
    ['12.50', 1250], ['1.234.567', 123456700], ['0,01', 1], ['0', 0], [' $ 1.500 ', 150000], ['0.5', 50],
  ])('%s', (t, c) => expect(leerMonto(t)).toBe(c))

  it.each(['', 'abc', '-5', '1,500', '1.2345', '0.500', '1.50,2', '12,345', '1e5', '99999999999999', '1..5', ','])(
    'rechaza "%s"', (t) => expect(leerMonto(t)).toBeNull(),
  )

  it('lo que se muestra para editar se vuelve a leer igual', () => {
    for (const c of [0, 1, 99, 100, 1250, 300000, 123456789]) expect(leerMonto(montoParaEditar(c))).toBe(c)
  })
})

describe('conversión', () => {
  it('3.000 pesos a 1.500 por dólar son 2 USD', () => {
    expect(aUSD({ monto: 300000, moneda: 'ARS' }, 150000)).toBe(200)
    expect(aARS({ monto: 200, moneda: 'USD' }, 150000)).toBe(300000)
  })
  it('siempre da enteros', () => {
    for (let i = 1; i < 2000; i += 7) expect(Number.isInteger(aUSD({ monto: i, moneda: 'ARS' }, 133333))).toBe(true)
  })
  it('redondea mitades hacia afuera y no pierde precisión con montos grandes', () => {
    expect(dividirRedondeando(5, 2)).toBe(3)
    expect(dividirRedondeando(-5, 2)).toBe(-3)
    expect(aUSD({ monto: MONTO_MAXIMO, moneda: 'ARS' }, 100)).toBe(MONTO_MAXIMO)
  })
  it('sin tipo de cambio no divide por cero', () => expect(aUSD({ monto: 100, moneda: 'ARS' }, 0)).toBe(0))
})

describe('formato', () => {
  it('muestra miles con punto y centavos con coma', () => {
    expect(limpio(formatear(123456789, 'USD'))).toBe('US$ 1.234.567,89')
    expect(limpio(formatear(300000, 'ARS'))).toBe('$ 3.000')
    expect(limpio(formatear(-5050, 'USD'))).toBe('−US$ 50,50')
    expect(limpio(formatearPesos(150049))).toBe('$ 1.500')
  })
  it('porcentajes', () => {
    expect(limpio(porcentaje(20000, 80000))).toBe('25 %')
    expect(limpio(porcentaje(1, 3))).toBe('33,3 %')
    expect(porcentaje(1, 0)).toBe('—')
  })
})

describe('fechas', () => {
  it('suma y lista meses cruzando el año', () => {
    expect(sumarMeses('2026-12', 1)).toBe('2027-01')
    expect(sumarMeses('2026-01', -1)).toBe('2025-12')
    expect(mesesEntre('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
    expect(mesesEntre('2026-11', '2026-10')).toEqual([])
  })
  it('usa la fecha local, incluso de noche', () => expect(fechaLocal(new Date(2026, 10, 30, 23, 59))).toBe('2026-11-30'))
  it('valida fechas reales', () => {
    expect(esFecha('2028-02-29')).toBe(true)
    expect(esFecha('2026-02-29')).toBe(false)
    expect(esFecha('2026-13-01')).toBe(false)
    expect(ultimoDia('2026-02')).toBe(28)
    expect(nombreMes('2026-11')).toBe('noviembre 2026')
  })
})
