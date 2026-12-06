// Guarda los datos en un archivo JSON de esta PC, con una copia automática por día.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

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

  /** La primera vez que se abre en el día, copia los datos como estaban. */
  function copiaDelDia() {
    if (!existsSync(archivo)) return
    const destino = join(respaldos, `finanzas-${hoy()}.json`)
    if (existsSync(destino)) return
    copyFileSync(archivo, destino)
    const viejas = readdirSync(respaldos).filter((n) => /^finanzas-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().slice(0, -COPIAS)
    for (const n of viejas) rmSync(join(respaldos, n), { force: true })
  }

  return {
    carpeta,
    /** null si todavía no hay datos guardados. */
    leer() {
      copiaDelDia()
      if (!existsSync(archivo)) return null
      return JSON.parse(readFileSync(archivo, 'utf8'))
    },
    /** Escribe primero en un archivo aparte y después lo renombra: si se corta la luz, queda el anterior entero. */
    guardar(estado) {
      if (!estado || typeof estado !== 'object' || Array.isArray(estado)) throw new Error('Datos inválidos')
      const temporal = `${archivo}.nuevo`
      writeFileSync(temporal, JSON.stringify(estado))
      renameSync(temporal, archivo)
    },
  }
}
