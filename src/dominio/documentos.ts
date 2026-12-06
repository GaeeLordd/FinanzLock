import type { Datos, Dinero, EstadoGasto, IngresoFijo, Meta, Moneda, Tarjeta, VersionGasto } from './tipos.ts'
import { esColorCategoria } from './categorias.ts'
import { DATOS_VACIOS, MES_BASE } from './tipos.ts'
import { MONTO_MAXIMO } from './dinero.ts'
import { esCasa, esValorDolar } from './dolar.ts'
import { esFecha, esMes, mesDe, sumarMeses } from './fechas.ts'

/**
 * Versión del formato de los datos. Subila al cambiar cómo se guarda algo de forma que una versión vieja
 * de la app lo entendería mal: los dispositivos con una versión anterior quedan obligados a actualizarse.
 */
export const VERSION_DATOS = 3

/** Documento de config que guarda la versión de datos. Es de cada cuenta: importar una copia no lo toca. */
export const ID_VERSION = 'app'

/** Los datos se guardan como documentos sueltos agrupados en colecciones. */
export const COLECCIONES = [
  'config', 'categorias', 'gastosMensuales', 'cuotas', 'puntuales',
  'ingresos', 'sueldos', 'cambios', 'planes', 'meses', 'depositos',
] as const
export type Coleccion = (typeof COLECCIONES)[number]
export type Doc = Record<string, unknown>
export type Estado = Record<Coleccion, Record<string, Doc>>

/** Marca para quitar un campo dentro de una operación `combinar`. */
export const QUITAR = Symbol('quitar')

export type Op =
  | { tipo: 'guardar'; col: Coleccion; id: string; datos: Doc }
  | { tipo: 'combinar'; col: Coleccion; id: string; datos: Doc }
  | { tipo: 'borrar'; col: Coleccion; id: string }

export const estadoVacio = (): Estado =>
  Object.fromEntries(COLECCIONES.map((c) => [c, {}])) as unknown as Estado

export const esObjeto = (x: unknown): x is Doc =>
  typeof x === 'object' && x !== null && !Array.isArray(x)

function combinar(base: Doc, cambios: Doc): Doc {
  const salida = { ...base }
  for (const [k, v] of Object.entries(cambios)) {
    if (v === QUITAR) delete salida[k]
    else if (esObjeto(v)) salida[k] = combinar(esObjeto(salida[k]) ? (salida[k] as Doc) : {}, v)
    else salida[k] = v
  }
  return salida
}

export function aplicarOps(estado: Estado, ops: Op[]): Estado {
  const nuevo = { ...estado }
  for (const op of ops) {
    const col = { ...nuevo[op.col] }
    if (op.tipo === 'borrar') delete col[op.id]
    else if (op.tipo === 'guardar') col[op.id] = op.datos
    else col[op.id] = combinar(col[op.id] ?? {}, op.datos)
    nuevo[op.col] = col
  }
  return nuevo
}

// --- Validación -----------------------------------------------------------

const esMonto = (x: unknown) => Number.isSafeInteger(x) && (x as number) >= 0 && (x as number) <= MONTO_MAXIMO
const esMoneda = (x: unknown) => x === 'ARS' || x === 'USD'
const esTexto = (x: unknown, max = 200) => typeof x === 'string' && x.length <= max
const esDinero = (x: unknown): boolean => esObjeto(x) && esMonto(x.monto) && esMoneda(x.moneda)
const esCambio = (x: unknown) => esMonto(x) && (x as number) > 0
const esMesOBase = (x: unknown) => esMes(x) || x === MES_BASE
const opcional = (x: unknown, f: (x: unknown) => boolean) => x === undefined || x === null || f(x)
/** Sin barras ni puntos especiales: sirve como nombre de documento. */
export const esId = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(x)
const esDia = (x: unknown) => Number.isInteger(x) && (x as number) >= 1 && (x as number) <= 31

const esVersion = (x: unknown): x is VersionGasto =>
  esObjeto(x) && esDinero(x) && esTexto(x.nombre) && esId(x.categoriaId) && (x.diaPago === null || esDia(x.diaPago))
const esEstadoGasto = (x: unknown): x is EstadoGasto => x === 'activo' || x === 'pausado' || x === 'baja'

const porMes = (x: unknown, f: (v: unknown) => boolean) =>
  esObjeto(x) && Object.entries(x).every(([m, v]) => esMes(m) && f(v))

const esMovimiento = (x: Doc) =>
  esDinero(x) && esTexto(x.nombre) && esFecha(x.fecha) && x.mes === mesDe(x.fecha) &&
  esCambio(x.cambio) && Number.isFinite(x.creado)

/** Con tarjeta, el gasto cuenta en el mes en que se paga el resumen: hasta dos meses después de la compra. */
const esPuntual = (x: Doc) => {
  if (x.tarjetaId === undefined) return esMovimiento(x)
  if (!esId(x.tarjetaId) || !esFecha(x.fecha) || !esMes(x.mes)) return false
  const compra = mesDe(x.fecha)
  return x.mes >= compra && x.mes <= sumarMeses(compra, 2) && esMovimiento({ ...x, mes: compra })
}

// Listas guardadas dentro de un documento de config: lo que no se entiende se descarta de a una.
const esTarjeta = (x: unknown): x is Omit<Tarjeta, 'id'> =>
  esObjeto(x) && esTexto(x.nombre, 40) && esDia(x.cierre) && esDia(x.vencimiento)
const esMeta = (x: unknown): x is Omit<Meta, 'id'> =>
  esObjeto(x) && esDinero(x) && esTexto(x.nombre, 60) && (x.hasta === null || esMes(x.hasta)) && Number.isFinite(x.creado)
const esFijo = (x: unknown): x is Omit<IngresoFijo, 'id'> =>
  esObjeto(x) && esTexto(x.nombre, 60) && porMes(x.versiones, esDinero) && Object.keys(x.versiones as Doc).length > 0 &&
  (x.baja === null || esMes(x.baja))
const MAXIMO_EN_LISTA = 50
const esLista = (x: Doc) => esObjeto(x.lista) && Object.keys(x.lista).length <= MAXIMO_EN_LISTA
function deLista<T>(doc: Doc | undefined, valido: (x: unknown) => boolean): T[] {
  if (!doc || !esLista(doc)) return []
  return Object.entries(doc.lista as Doc).filter(([id, x]) => esId(id) && valido(x)).map(([id, x]) => ({ ...(x as object), id }) as T)
}

const VALIDADORES: Record<Coleccion, (x: Doc, id: string) => boolean> = {
  config: (x, id) =>
    id === 'general' ? x.configurado === true
    : id === 'dolar' ? (x.casa === null || esCasa(x.casa)) && (x.valor === undefined || esValorDolar(x.valor))
    : id === 'preferencias' ? x.moneda === null || esMoneda(x.moneda)
    : id === 'aguinaldo' ? typeof x.activo === 'boolean'
    : id === 'tarjetas' || id === 'metas' || id === 'fijos' ? esLista(x)
    : id === 'respaldo' ? Number.isSafeInteger(x.ultima) && (x.ultima as number) > 0
    : id === ID_VERSION ? Number.isSafeInteger(x.minima) && (x.minima as number) >= 1
    : id === 'memoria' && esObjeto(x.categorias) && Object.values(x.categorias).every(esId),
  categorias: (x) =>
    esTexto(x.nombre, 60) && typeof x.archivada === 'boolean' && Number.isFinite(x.orden) &&
    opcional(x.tope, esDinero) && opcional(x.color, esColorCategoria),
  gastosMensuales: (x) =>
    esMes(x.mesInicio) &&
    porMes(x.versiones, esVersion) &&
    esObjeto(x.versiones) && x.mesInicio in x.versiones &&
    opcional(x.estados, (e) => porMes(e, esEstadoGasto)) &&
    opcional(x.generadoHasta, esMes) &&
    opcional(x.totalCuotas, (n) => Number.isInteger(n) && (n as number) >= 2 && (n as number) <= 120),
  cuotas: (x, id) =>
    esId(x.gastoId) && esMes(x.mes) && id === `${x.gastoId}_${x.mes}` &&
    opcional(x.pagado, (p) => typeof p === 'boolean') && opcional(x.ajuste, esDinero),
  puntuales: (x) => esPuntual(x) && esId(x.categoriaId),
  ingresos: esMovimiento,
  depositos: (x) =>
    esMovimiento(x) && opcional(x.retiro, (r) => typeof r === 'boolean') && (x.metaId === undefined || esId(x.metaId)),
  sueldos: (x, id) => x.mes === id && esMes(x.mes) && esDinero(x),
  cambios: (x, id) => x.mes === id && esMesOBase(x.mes) && esCambio(x.valor),
  planes: (x, id) => x.mes === id && esMesOBase(x.mes) && esMonto(x.minimo) && esMonto(x.meta) && esMoneda(x.moneda),
  meses: (x, id) =>
    x.mes === id && esMes(x.mes) && opcional(x.ahorroAjustado, esDinero) &&
    opcional(x.ahorroReal, (a) => esDinero(a) && esObjeto(a) && esCambio(a.cambio)) &&
    opcional(x.arrastre, (a) => esDinero(a) && esObjeto(a) && esCambio(a.cambio) && opcional(a.negativo, (n) => typeof n === 'boolean')),
}

export const esDocValido = (col: Coleccion, id: string, x: unknown): x is Doc =>
  esId(id) && esObjeto(x) && VALIDADORES[col](x, id)

/** Convierte los documentos en datos con tipos. Los documentos dañados no se usan, pero se cuentan. */
export function armarDatos(e: Estado): Datos {
  let ilegibles = 0
  for (const col of COLECCIONES)
    for (const [id, x] of Object.entries(e[col])) if (!esDocValido(col, id, x)) ilegibles++
  const lista = <T>(col: Coleccion): T[] =>
    Object.entries(e[col])
      .filter(([id, x]) => esDocValido(col, id, x))
      .map(([id, x]) => ({ ...x, id }) as T)
  const memoria = e.config.memoria
  const version = e.config[ID_VERSION]
  return {
    ...DATOS_VACIOS,
    configurado: e.config.general?.configurado === true,
    dolar: esCasa(e.config.dolar?.casa) ? e.config.dolar.casa : null,
    valorDolar: esValorDolar(e.config.dolar?.valor) ? e.config.dolar.valor : 'venta',
    monedaPrincipal: esMoneda(e.config.preferencias?.moneda) ? (e.config.preferencias.moneda as Moneda) : null,
    aguinaldo: e.config.aguinaldo?.activo === true,
    tarjetas: deLista<Tarjeta>(e.config.tarjetas, esTarjeta).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    metas: deLista<Meta>(e.config.metas, esMeta).sort((a, b) => a.creado - b.creado),
    fijos: deLista<IngresoFijo>(e.config.fijos, esFijo).map((f) => ({ ...f, versiones: f.versiones as Record<string, Dinero> })),
    categorias: lista('categorias'),
    gastosMensuales: lista<Datos['gastosMensuales'][number]>('gastosMensuales').map((g) => ({
      ...g,
      estados: g.estados ?? {},
    })),
    cuotas: lista('cuotas'),
    puntuales: lista('puntuales'),
    ingresos: lista('ingresos'),
    depositos: lista('depositos'),
    sueldos: lista('sueldos'),
    cambios: lista('cambios'),
    planes: lista('planes'),
    meses: lista('meses'),
    memoria: memoria && esDocValido('config', 'memoria', memoria) ? (memoria.categorias as Record<string, string>) : {},
    ultimaCopia: e.config.respaldo && esDocValido('config', 'respaldo', e.config.respaldo) ? (e.config.respaldo.ultima as number) : null,
    versionMinima: version && esDocValido('config', ID_VERSION, version) ? (version.minima as number) : 0,
    ilegibles,
  }
}

