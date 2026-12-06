import type { CasaDolar, ValorDolar } from './dolar.ts'

/** Todos los montos son enteros en centavos. Los tipos de cambio son centavos de peso por cada dólar. */
export type Moneda = 'ARS' | 'USD'
/** 'AAAA-MM' */
export type Mes = string
/** 'AAAA-MM-DD' */
export type Fecha = string

export interface Dinero {
  monto: number
  moneda: Moneda
}

export interface Categoria {
  id: string
  nombre: string
  archivada: boolean
  orden: number
  /** Presupuesto: cuánto se quiere gastar como mucho por mes en esta categoría. */
  tope?: Dinero | null
  /** Uno de COLORES_CATEGORIA. */
  color?: string | null
}

export type EstadoGasto = 'activo' | 'pausado' | 'baja'

export interface VersionGasto extends Dinero {
  nombre: string
  categoriaId: string
  diaPago: number | null
}

/**
 * Cada cambio queda guardado bajo el mes desde el que rige. Un mes usa siempre el
 * último cambio anterior o igual a él, por eso cambiar diciembre no toca noviembre.
 */
export interface GastoMensual {
  id: string
  mesInicio: Mes
  versiones: Record<Mes, VersionGasto>
  estados: Record<Mes, EstadoGasto>
  generadoHasta?: Mes
  /** Compra en cuotas: deja de aparecer sola después de esta cantidad de meses. */
  totalCuotas?: number
}

/** Gasto mensual generado. Su ID es siempre `${gastoId}_${mes}`. */
export interface Cuota {
  id: string
  gastoId: string
  mes: Mes
  pagado?: boolean
  /** Monto "solo este mes". */
  ajuste?: Dinero | null
}

interface Movimiento extends Dinero {
  id: string
  nombre: string
  fecha: Fecha
  mes: Mes
  /** Tipo de cambio del momento en que se anotó (en el ahorro, el precio al que se compraron o vendieron los dólares). */
  cambio: number
  creado: number
}

export interface GastoPuntual extends Movimiento {
  categoriaId: string
  /** Pagado con tarjeta: `mes` es el mes en que se paga el resumen, no el de la compra. */
  tarjetaId?: string
}

export type IngresoExtra = Movimiento

/** Plata que entra o sale del ahorro. Puede haber varios en un mes. */
export interface Deposito extends Movimiento {
  /** Plata que se sacó del ahorro: vuelve a lo disponible. */
  retiro?: boolean
  /** Meta de ahorro a la que va esta plata. */
  metaId?: string
}

export interface Tarjeta {
  id: string
  nombre: string
  /** Día del mes en que cierra el resumen. */
  cierre: number
  /** Día del mes en que vence el pago. */
  vencimiento: number
}

/** Un objetivo de ahorro, por ejemplo "Viaje: US$ 1.500 para marzo". */
export interface Meta extends Dinero {
  id: string
  nombre: string
  /** Mes para el que se quiere juntar la plata, o null si no hay apuro. */
  hasta: Mes | null
  creado: number
}

/** Un ingreso que se repite todos los meses, además del sueldo (un segundo trabajo, un alquiler que se cobra). */
export interface IngresoFijo {
  id: string
  nombre: string
  /** Monto desde cada mes, como los gastos mensuales. */
  versiones: Record<Mes, Dinero>
  /** Primer mes en que ya no se cobra, o null si sigue. */
  baja: Mes | null
}

export interface Sueldo extends Dinero {
  mes: Mes
}

export interface TipoCambio {
  mes: Mes
  valor: number
}

export interface PlanAhorro {
  mes: Mes
  minimo: number
  meta: number
  moneda: Moneda
}

/** Lo que sobró (o faltó, si es negativo) del mes anterior. Monto 0: se eligió no pasar nada. */
export interface Arrastre extends Dinero {
  cambio: number
  negativo?: boolean
}

export interface DatosMes {
  mes: Mes
  ahorroAjustado?: Dinero | null
  /** Registro único del mes, de antes de que existieran los depósitos. Se sigue sumando. */
  ahorroReal?: (Dinero & { cambio: number }) | null
  /** Saldo traído del mes anterior. */
  arrastre?: Arrastre | null
}

export interface Datos {
  configurado: boolean
  /** Cotización que se actualiza sola, o null si el tipo de cambio se carga a mano. */
  dolar: CasaDolar | null
  /** Qué valor de esa cotización se usa. */
  valorDolar: ValorDolar
  /** Moneda en la que se muestran los totales y se proponen los montos. null: la del sueldo. */
  monedaPrincipal: Moneda | null
  /** Sumar el aguinaldo (medio sueldo) en junio y diciembre. */
  aguinaldo: boolean
  tarjetas: Tarjeta[]
  metas: Meta[]
  fijos: IngresoFijo[]
  categorias: Categoria[]
  gastosMensuales: GastoMensual[]
  cuotas: Cuota[]
  puntuales: GastoPuntual[]
  ingresos: IngresoExtra[]
  depositos: Deposito[]
  sueldos: Sueldo[]
  cambios: TipoCambio[]
  planes: PlanAhorro[]
  meses: DatosMes[]
  /** descripción normalizada -> categoría usada la última vez */
  memoria: Record<string, string>
  /** Cuándo se exportó la última copia de seguridad (milisegundos), o null si nunca. */
  ultimaCopia: number | null
  /** La versión de datos más nueva que usó esta cuenta en algún dispositivo (0 si ninguna lo anotó). */
  versionMinima: number
  /** Documentos que esta versión no entiende: no se cuentan, pero siguen guardados. */
  ilegibles: number
}

export const DATOS_VACIOS: Datos = {
  configurado: false,
  dolar: null,
  valorDolar: 'venta',
  monedaPrincipal: null,
  aguinaldo: false,
  tarjetas: [],
  metas: [],
  fijos: [],
  categorias: [],
  gastosMensuales: [],
  cuotas: [],
  puntuales: [],
  ingresos: [],
  depositos: [],
  sueldos: [],
  cambios: [],
  planes: [],
  meses: [],
  memoria: {},
  ultimaCopia: null,
  versionMinima: 0,
  ilegibles: 0,
}

/** Mes usado para valores que rigen "desde siempre". Ordena antes que cualquier mes real. */
export const MES_BASE: Mes = '0000-00'
