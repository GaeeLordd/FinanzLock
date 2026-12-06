// Guarda los datos en un archivo JSON de esta PC, con una copia automática por día.
// El proceso principal es el único que escribe: los cambios de la ventana y de los celulares llegan como
// operaciones y se aplican en orden, así nunca se pisan.
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { aplicarOps, validarOps } from './ops.mjs'

/** Cuántas copias diarias se conservan en la carpeta respaldos. */
const COPIAS = 30

const hoy = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function crearAlmacen(carpeta) {
  const archivo = join(carpeta, 'finanzas.json')
  const respaldos = join(carpeta, 'respaldos')
  mkdirSync(respaldos, { recursive: true })
  const oyentes = new Set()
  let estado
  /** Cambia con cada escritura: un celular que ya tiene esta marca no necesita bajar los datos de nuevo. */
  let marca = randomUUID()

  /** La primera vez que se abre en el día, copia los datos como estaban. */
  function copiaDelDia() {
    if (!existsSync(archivo)) return
    const destino = join(respaldos, `finanzas-${hoy()}.json`)
    if (existsSync(destino)) return
    copyFileSync(archivo, destino)
    const viejas = readdirSync(respaldos).filter((n) => /^finanzas-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().slice(0, -COPIAS)
    for (const n of viejas) rmSync(join(respaldos, n), { force: true })
  }

  function cargar() {
    if (estado) return estado
    copiaDelDia()
    estado = existsSync(archivo) ? JSON.parse(readFileSync(archivo, 'utf8')) : {}
    return estado
  }

  return {
    carpeta,
    get marca() {
      cargar()
      return marca
    },
    /** Los datos tal como están (un objeto vacío si todavía no hay nada guardado). */
    leer: cargar,
    /**
     * Aplica las operaciones (en JSON, ver src/dominio/transporte.ts) y guarda. `origen` dice quién las mandó,
     * para no devolverle su propio cambio. Escribe primero en un archivo aparte y después lo renombra:
     * si se corta la luz, queda el anterior entero.
     */
    escribir(ops, origen) {
      validarOps(ops)
      if (!ops.length) return
      const nuevo = aplicarOps(cargar(), ops)
      const temporal = `${archivo}.nuevo`
      writeFileSync(temporal, JSON.stringify(nuevo))
      renameSync(temporal, archivo)
      estado = nuevo
      marca = randomUUID()
      for (const f of oyentes) f(estado, origen)
    },
    alCambiar(f) {
      oyentes.add(f)
      return () => oyentes.delete(f)
    },
  }
}
