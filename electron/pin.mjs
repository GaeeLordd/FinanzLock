// El PIN que pide FinanzLock al abrirse. Se guarda solo su huella (scrypt con sal), nunca el PIN.
// Es un candado de la app: no cifra el archivo de datos.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'

const PARAMETROS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
/** Después de estos intentos fallidos hay que esperar, cada vez el doble (hasta 15 minutos). */
const INTENTOS_LIBRES = 5
const ESPERA_INICIAL = 30_000
const ESPERA_MAXIMA = 15 * 60_000

export const pinValido = (pin) => typeof pin === 'string' && /^\d{4,8}$/.test(pin)

const huella = (pin, sal) => scryptSync(pin, sal, 32, PARAMETROS)

export function crearPin(archivo) {
  const leer = () => (existsSync(archivo) ? JSON.parse(readFileSync(archivo, 'utf8')) : null)
  const escribir = (datos) => {
    writeFileSync(`${archivo}.nuevo`, JSON.stringify(datos))
    renameSync(`${archivo}.nuevo`, archivo)
  }

  return {
    existe: () => !!leer(),

    guardar(pin) {
      if (!pinValido(pin)) throw new Error('El PIN tiene que tener de 4 a 8 números.')
      const sal = randomBytes(16)
      escribir({ version: 1, sal: sal.toString('hex'), huella: huella(pin, sal).toString('hex'), fallos: 0, hasta: 0 })
    },

    /** { ok } o, si hay que esperar por demasiados intentos, { ok: false, esperar } en segundos. */
    probar(pin) {
      const datos = leer()
      if (!datos) return { ok: false }
      const ahora = Date.now()
      if (datos.hasta > ahora) return { ok: false, esperar: Math.ceil((datos.hasta - ahora) / 1000) }
      const esperada = Buffer.from(datos.huella, 'hex')
      const ok = pinValido(pin) && timingSafeEqual(huella(pin, Buffer.from(datos.sal, 'hex')), esperada)
      if (ok) {
        if (datos.fallos) escribir({ ...datos, fallos: 0, hasta: 0 })
        return { ok: true }
      }
      const fallos = (datos.fallos ?? 0) + 1
      const extra = fallos - INTENTOS_LIBRES
      const hasta = extra >= 0 ? ahora + Math.min(ESPERA_INICIAL * 2 ** extra, ESPERA_MAXIMA) : 0
      escribir({ ...datos, fallos, hasta })
      return hasta ? { ok: false, esperar: Math.ceil((hasta - ahora) / 1000) } : { ok: false, quedan: INTENTOS_LIBRES - fallos }
    },
  }
}
