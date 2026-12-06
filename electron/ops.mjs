// Aplica operaciones en el proceso principal. Es la misma lógica que aplicarOps de src/dominio/documentos.ts,
// pero sobre operaciones en JSON (src/dominio/transporte.ts): { $quitar: 1 } quita el campo.
// pruebas/unidad/transporte.test.ts comprueba que las dos den lo mismo.

export const COLECCIONES = [
  'config', 'categorias', 'gastosMensuales', 'cuotas', 'puntuales',
  'ingresos', 'sueldos', 'cambios', 'planes', 'meses', 'depositos',
]

const esObjeto = (x) => typeof x === 'object' && x !== null && !Array.isArray(x)
const esMarca = (v) => esObjeto(v) && Object.keys(v).length === 1 && v.$quitar === 1
const esId = (x) => typeof x === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(x)

function combinar(base, cambios) {
  const salida = { ...base }
  for (const [k, v] of Object.entries(cambios)) {
    if (esMarca(v)) delete salida[k]
    else if (esObjeto(v)) salida[k] = combinar(esObjeto(salida[k]) ? salida[k] : {}, v)
    else salida[k] = v
  }
  return salida
}

/** En `guardar` la marca no tiene sentido (el documento se reemplaza entero): se quitan esos campos. */
const sinMarcas = (x) =>
  Object.fromEntries(Object.entries(x).filter(([, v]) => !esMarca(v)).map(([k, v]) => [k, esObjeto(v) ? sinMarcas(v) : v]))

/** Revisa que cada operación tenga la forma esperada. Lanza un error si alguna no la tiene. */
export function validarOps(ops) {
  if (!Array.isArray(ops)) throw new Error('Operaciones inválidas')
  for (const op of ops) {
    const ok = esObjeto(op) && COLECCIONES.includes(op.col) && esId(op.id)
      && (op.tipo === 'borrar' || ((op.tipo === 'guardar' || op.tipo === 'combinar') && esObjeto(op.datos)))
    if (!ok) throw new Error('Operación inválida')
  }
  return ops
}

export function aplicarOps(estado, ops) {
  const nuevo = { ...estado }
  for (const op of ops) {
    const col = { ...(nuevo[op.col] ?? {}) }
    if (op.tipo === 'borrar') delete col[op.id]
    else if (op.tipo === 'guardar') col[op.id] = sinMarcas(op.datos)
    else col[op.id] = combinar(col[op.id] ?? {}, op.datos)
    nuevo[op.col] = col
  }
  return nuevo
}
