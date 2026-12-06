/** Cada acción del usuario se traduce en operaciones sobre documentos. Nada de esto toca la interfaz ni la red. */
import type {
  Arrastre, Categoria, Datos, Deposito, Dinero, EstadoGasto, Fecha, GastoMensual, GastoPuntual, IngresoExtra, IngresoFijo, Mes, Meta,
  Moneda, Tarjeta, VersionGasto,
} from './tipos.ts'
import { MES_BASE } from './tipos.ts'
import type { Doc, Op } from './documentos.ts'
import { ID_VERSION, QUITAR } from './documentos.ts'
import { CATEGORIAS_INICIALES, claveMemoria } from './categorias.ts'
import type { CasaDolar, ValorDolar } from './dolar.ts'
import { mesDe } from './fechas.ts'
import { mesDePago } from './tarjetas.ts'
import { clavesPosteriores, cuotasFaltantes, estadoDe, idCuota, versionDe } from './vigencia.ts'

export const nuevoId = (): string => crypto.randomUUID()

const guardar = (col: Op['col'], id: string, datos: object): Op => ({ tipo: 'guardar', col, id, datos: datos as Doc })
const combinar = (col: Op['col'], id: string, datos: object): Op => ({ tipo: 'combinar', col, id, datos: datos as Doc })
const borrar = (col: Op['col'], id: string): Op => ({ tipo: 'borrar', col, id })
const sinId = <T extends { id: string }>({ id: _, ...resto }: T) => resto

export interface Inicio {
  sueldo: Dinero
  cambio: number
  minimo: number
  meta: number
  monedaPlan: Moneda
}

export function configurar(mes: Mes, i: Inicio): Op[] {
  const plan = { minimo: i.minimo, meta: i.meta, moneda: i.monedaPlan }
  return [
    guardar('config', 'general', { configurado: true }),
    ...CATEGORIAS_INICIALES.map((c) => guardar('categorias', c.id, sinId(c))),
    guardar('sueldos', mes, { mes, ...i.sueldo }),
    // La base fija los meses anteriores: actualizar este mes ya no los cambia.
    guardar('cambios', MES_BASE, { mes: MES_BASE, valor: i.cambio }),
    guardar('cambios', mes, { mes, valor: i.cambio }),
    guardar('planes', MES_BASE, { mes: MES_BASE, ...plan }),
    guardar('planes', mes, { mes, ...plan }),
  ]
}

export const actualizarCambio = (mesActual: Mes, valor: number): Op[] => [
  guardar('cambios', mesActual, { mes: mesActual, valor }),
]

/** Anota que se exportó una copia de seguridad, para no volver a recordarla hasta dentro de un mes. */
export const marcarCopia = (ahora: number): Op[] => [guardar('config', 'respaldo', { ultima: ahora })]

/** Anota que esta cuenta ya usa la versión `version` de los datos: las versiones anteriores de la app se bloquean. */
export const anunciarVersion = (version: number): Op[] => [guardar('config', ID_VERSION, { minima: version })]

/** Vuelve a guardar un documento tal como estaba, para deshacer un borrado. */
export const restaurar = (col: Op['col'], x: { id: string }): Op[] => [guardar(col, x.id, sinId(x))]

/** null: se muestra todo en la moneda del sueldo. */
export const elegirMonedaPrincipal = (moneda: Moneda | null): Op[] => [guardar('config', 'preferencias', { moneda })]

/** null: el tipo de cambio se carga a mano. */
export const elegirDolar = (casa: CasaDolar | null, valor: ValorDolar = 'venta'): Op[] => [
  guardar('config', 'dolar', { casa, valor }),
]

/** "Desde este mes en adelante": reemplaza también los cambios guardados para meses posteriores. */
function desdeEsteMes(col: 'sueldos' | 'planes', lista: { mes: Mes }[], mes: Mes, datos: object): Op[] {
  return [
    ...lista.filter((x) => x.mes > mes).map((x) => borrar(col, x.mes)),
    guardar(col, mes, { mes, ...datos }),
  ]
}

export const cambiarSueldo = (d: Datos, mes: Mes, sueldo: Dinero) =>
  desdeEsteMes('sueldos', d.sueldos, mes, { monto: sueldo.monto, moneda: sueldo.moneda })

export const cambiarPlan = (d: Datos, mes: Mes, plan: { minimo: number; meta: number; moneda: Moneda }) =>
  desdeEsteMes('planes', d.planes, mes, plan)

// --- Gastos mensuales -------------------------------------------------------

/** Con `totalCuotas` es una compra en cuotas: aparece esa cantidad de meses y termina sola. */
export function crearGastoMensual(
  d: Datos, v: VersionGasto, mesInicio: Mes, mesActual: Mes, id = nuevoId(), totalCuotas?: number,
): Op[] {
  const plazo = totalCuotas ? { totalCuotas } : {}
  const g: GastoMensual = { id, mesInicio, versiones: { [mesInicio]: v }, estados: {}, ...plazo }
  return [
    guardar('gastosMensuales', id, { mesInicio, versiones: g.versiones, ...plazo }),
    ...generarFaltantes({ ...d, gastosMensuales: [g], cuotas: [] }, mesActual),
  ]
}

/** Crea las cuotas que falten hasta el mes actual. Se puede repetir sin duplicar. */
export function generarFaltantes(d: Datos, mesActual: Mes): Op[] {
  const atrasados = d.gastosMensuales.filter(
    (g) => g.mesInicio <= mesActual && (g.generadoHasta ?? '') < mesActual,
  )
  if (!atrasados.length) return []
  return [
    ...cuotasFaltantes({ ...d, gastosMensuales: atrasados }, mesActual).map((c) =>
      combinar('cuotas', c.id, { gastoId: c.gastoId, mes: c.mes }),
    ),
    ...atrasados.map((g) => combinar('gastosMensuales', g.id, { generadoHasta: mesActual })),
  ]
}

const cuota = (gastoId: string, mes: Mes, cambios: object) =>
  combinar('cuotas', idCuota(gastoId, mes), { gastoId, mes, ...cambios })

export const cambiarMontoSoloEsteMes = (gastoId: string, mes: Mes, d: Dinero): Op[] => [
  cuota(gastoId, mes, { ajuste: { monto: d.monto, moneda: d.moneda } }),
]

export function cambiarDesdeEsteMes(g: GastoMensual, mes: Mes, v: VersionGasto): Op[] {
  const { nombre, categoriaId, monto, moneda, diaPago } = v
  const versiones: Record<Mes, unknown> = { [mes]: { nombre, categoriaId, monto, moneda, diaPago } }
  for (const m of clavesPosteriores(g.versiones, mes)) versiones[m] = QUITAR
  return [
    combinar('gastosMensuales', g.id, { versiones }),
    cuota(g.id, mes, { ajuste: null }),
  ]
}

export function cambiarEstado(g: GastoMensual, mes: Mes, estado: EstadoGasto): Op[] {
  const estados: Record<Mes, unknown> = { [mes]: estado }
  for (const m of clavesPosteriores(g.estados, mes)) estados[m] = QUITAR
  return [combinar('gastosMensuales', g.id, { estados })]
}

export const marcarPagado = (gastoId: string, mes: Mes, pagado: boolean): Op[] => [cuota(gastoId, mes, { pagado })]

/** Los gastos mensuales que se pueden aumentar en `mes`: los activos que no son compras en cuotas. */
export const aumentables = (d: Datos, mes: Mes): GastoMensual[] =>
  d.gastosMensuales.filter((g) => !g.totalCuotas && versionDe(g, mes) && estadoDe(g, mes) === 'activo')

/** Monto aumentado en `decimas` de por ciento (45 = 4,5 %). Los pesos se redondean a pesos enteros. */
export function aumentar(d: Dinero, decimas: number): number {
  const x = (d.monto * (1000 + decimas)) / 1000
  return d.moneda === 'ARS' ? Math.round(x / 100) * 100 : Math.round(x)
}

/** Aumenta varios gastos mensuales desde `mes` en adelante, por ejemplo por la inflación. */
export function aumentarMensuales(d: Datos, mes: Mes, decimas: number, ids: string[]): Op[] {
  return aumentables(d, mes)
    .filter((g) => ids.includes(g.id))
    .flatMap((g) => {
      const v = versionDe(g, mes)!
      return cambiarDesdeEsteMes(g, mes, { ...v, monto: aumentar(v, decimas) })
    })
}

/** Lo que vuelve a dejar los gastos como estaban antes de `aumentarMensuales` (para el botón Deshacer). */
export function deshacerAumento(d: Datos, mes: Mes, ids: string[]): Op[] {
  return aumentables(d, mes)
    .filter((g) => ids.includes(g.id))
    .flatMap((g) => {
      const versiones: Record<Mes, unknown> = { [mes]: g.versiones[mes] ?? QUITAR }
      for (const m of clavesPosteriores(g.versiones, mes)) versiones[m] = g.versiones[m]
      const ajuste = d.cuotas.find((c) => c.gastoId === g.id && c.mes === mes)?.ajuste ?? null
      return [combinar('gastosMensuales', g.id, { versiones }), cuota(g.id, mes, { ajuste })]
    })
}

// --- Gastos puntuales e ingresos ---------------------------------------------

export interface DatosMovimiento extends Dinero {
  nombre: string
  fecha: Fecha
}

export interface DatosPuntual extends DatosMovimiento {
  categoriaId: string
  /** Pagado con tarjeta: cuenta en el mes en que se paga el resumen. */
  tarjeta?: Tarjeta | null
}

const movimiento = (x: DatosMovimiento, cambio: number, creado: number) => ({
  nombre: x.nombre.trim(),
  monto: x.monto,
  moneda: x.moneda,
  fecha: x.fecha,
  mes: mesDe(x.fecha),
  cambio,
  creado,
})

function recordar(nombre: string, categoriaId: string): Op[] {
  const clave = claveMemoria(nombre)
  return clave ? [combinar('config', 'memoria', { categorias: { [clave]: categoriaId } })] : []
}

const puntual = (x: DatosPuntual, cambio: number, creado: number) => ({
  ...movimiento(x, cambio, creado),
  categoriaId: x.categoriaId,
  ...(x.tarjeta ? { tarjetaId: x.tarjeta.id, mes: mesDePago(x.tarjeta, x.fecha) } : {}),
})

export function anotarPuntual(x: DatosPuntual, cambioActual: number, ahora: number, id = nuevoId()): Op[] {
  return [guardar('puntuales', id, puntual(x, cambioActual, ahora)), ...recordar(x.nombre, x.categoriaId)]
}

/** Al editar se conserva el tipo de cambio del momento en que se anotó. */
export function editarPuntual(p: GastoPuntual, x: DatosPuntual): Op[] {
  return [guardar('puntuales', p.id, puntual(x, p.cambio, p.creado)), ...recordar(x.nombre, x.categoriaId)]
}

export const borrarPuntual = (id: string): Op[] => [borrar('puntuales', id)]

export const anotarIngreso = (x: DatosMovimiento, cambioActual: number, ahora: number, id = nuevoId()): Op[] => [
  guardar('ingresos', id, movimiento(x, cambioActual, ahora)),
]

export const editarIngreso = (i: IngresoExtra, x: DatosMovimiento): Op[] => [
  guardar('ingresos', i.id, movimiento(x, i.cambio, i.creado)),
]

export const borrarIngreso = (id: string): Op[] => [borrar('ingresos', id)]

// --- Ahorro --------------------------------------------------------------------

export const ajustarAhorro = (mes: Mes, d: Dinero | null): Op[] => [
  combinar('meses', mes, { mes, ahorroAjustado: d && { monto: d.monto, moneda: d.moneda } }),
]

type DatosDeposito = Omit<DatosMovimiento, 'nombre'> & { nombre?: string; metaId?: string | null }

const deposito = (x: DatosDeposito, cambio: number, creado: number) => ({
  ...movimiento({ nombre: '', ...x }, cambio, creado),
  ...(x.metaId ? { metaId: x.metaId } : {}),
})

export const depositar = (x: DatosDeposito, cambioActual: number, ahora: number, id = nuevoId()): Op[] => [
  guardar('depositos', id, deposito(x, cambioActual, ahora)),
]

/** Sacar plata del ahorro. El nombre es el motivo, opcional. */
export const retirar = (x: DatosDeposito, cambioActual: number, ahora: number, id = nuevoId()): Op[] => [
  guardar('depositos', id, { ...deposito(x, cambioActual, ahora), retiro: true }),
]

/**
 * Sin `metaId` en los cambios, conserva la meta que tenía. Sin `cambio`, conserva el dólar con que se anotó;
 * con él, pasa a valer el precio al que de verdad se compraron o vendieron los dólares.
 */
export const editarDeposito = (p: Deposito, x: DatosDeposito, cambio = p.cambio): Op[] => [
  guardar('depositos', p.id, {
    ...deposito({ nombre: p.nombre, metaId: p.metaId, ...x }, cambio, p.creado),
    ...(p.retiro ? { retiro: true } : {}),
  }),
]

export const borrarDeposito = (id: string): Op[] => [borrar('depositos', id)]

/** Pasa a `mes` lo que sobró del mes anterior. null lo deshace y vuelve a preguntar. */
export const pasarSaldo = (mes: Mes, a: Arrastre | null): Op[] => [
  combinar('meses', mes, {
    mes,
    arrastre: a && { monto: a.monto, moneda: a.moneda, cambio: a.cambio, ...(a.negativo ? { negativo: true } : {}) },
  }),
]

export const registrarAhorro = (mes: Mes, d: Dinero | null, cambio: number): Op[] => [
  combinar('meses', mes, { mes, ahorroReal: d && { monto: d.monto, moneda: d.moneda, cambio } }),
]

// --- Categorías ------------------------------------------------------------------

export const crearCategoria = (
  d: Datos, nombre: string, id = nuevoId(), extra: Partial<Pick<Categoria, 'tope' | 'color'>> = {},
): Op[] => [
  guardar('categorias', id, {
    nombre: nombre.trim(),
    archivada: false,
    orden: Math.max(-1, ...d.categorias.map((c) => c.orden)) + 1,
    ...(extra.tope ? { tope: { monto: extra.tope.monto, moneda: extra.tope.moneda } } : {}),
    ...(extra.color ? { color: extra.color } : {}),
  }),
]

export const editarCategoria = (
  c: Categoria, cambios: Partial<Pick<Categoria, 'nombre' | 'archivada' | 'tope' | 'color'>>,
): Op[] => [
  combinar('categorias', c.id, {
    ...cambios,
    ...(cambios.nombre !== undefined ? { nombre: cambios.nombre.trim() } : {}),
    ...(cambios.tope ? { tope: { monto: cambios.tope.monto, moneda: cambios.tope.moneda } } : {}),
  }),
]

/** Guarda el orden nuevo: solo escribe las categorías que cambiaron de lugar. */
export function ordenarCategorias(d: Datos, ids: string[]): Op[] {
  return ids.flatMap((id, orden) => {
    const c = d.categorias.find((x) => x.id === id)
    return c && c.orden !== orden ? [combinar('categorias', id, { orden })] : []
  })
}

// --- Tarjetas, metas e ingresos fijos (listas dentro de config) -------------------

const enLista = (doc: 'tarjetas' | 'metas' | 'fijos', id: string, datos: unknown): Op =>
  combinar('config', doc, { lista: { [id]: datos } })

export const guardarTarjeta = ({ id, nombre, cierre, vencimiento }: Tarjeta): Op[] => [
  enLista('tarjetas', id, { nombre: nombre.trim(), cierre, vencimiento }),
]
/** Los gastos ya anotados con esa tarjeta se conservan. */
export const borrarTarjeta = (id: string): Op[] => [enLista('tarjetas', id, QUITAR)]

export const guardarMeta = ({ id, nombre, monto, moneda, hasta, creado }: Meta): Op[] => [
  enLista('metas', id, { nombre: nombre.trim(), monto, moneda, hasta, creado }),
]
/** La plata que se había guardado para la meta sigue en el ahorro. */
export const borrarMeta = (id: string): Op[] => [enLista('metas', id, QUITAR)]

export const crearIngresoFijo = (nombre: string, mes: Mes, d: Dinero, id = nuevoId()): Op[] => [
  enLista('fijos', id, { nombre: nombre.trim(), versiones: { [mes]: { monto: d.monto, moneda: d.moneda } }, baja: null }),
]

/** Cambia el nombre y el monto desde `mes` en adelante (reemplaza los cambios posteriores). */
export function cambiarIngresoFijo(f: IngresoFijo, mes: Mes, nombre: string, d: Dinero): Op[] {
  const versiones: Record<Mes, unknown> = { [mes]: { monto: d.monto, moneda: d.moneda } }
  for (const m of clavesPosteriores(f.versiones, mes)) versiones[m] = QUITAR
  return [enLista('fijos', f.id, { nombre: nombre.trim(), versiones })]
}

/** Deja de cobrarse desde `mes`. null lo vuelve a activar. */
export const darDeBajaIngresoFijo = (f: IngresoFijo, mes: Mes | null): Op[] => [enLista('fijos', f.id, { baja: mes })]
export const borrarIngresoFijo = (id: string): Op[] => [enLista('fijos', id, QUITAR)]
/** Vuelve a guardar un ingreso fijo tal como estaba (para deshacer un borrado). */
export const restaurarIngresoFijo = (f: IngresoFijo): Op[] => [
  enLista('fijos', f.id, { nombre: f.nombre, versiones: f.versiones, baja: f.baja }),
]

export const elegirAguinaldo = (activo: boolean): Op[] => [guardar('config', 'aguinaldo', { activo })]
