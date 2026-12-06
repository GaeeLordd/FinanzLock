import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import type { Estado, Op } from '../dominio/documentos.ts'
import { COLECCIONES, estadoVacio } from '../dominio/documentos.ts'
import type { OpJSON } from '../dominio/transporte.ts'
import { codificarOps, decodificarOps } from '../dominio/transporte.ts'
import { aplicarOps } from '../dominio/documentos.ts'
import type { Sobre } from './cifrado.ts'
import { cifrar, claveDeCodigo, descifrar, idDeCodigo, nonce, normalizarCodigo } from './cifrado.ts'
import type { EstadoVinculo, IntentoPin, Novedad, Plataforma } from './plataforma.ts'
import type { Sincro } from './repositorio.ts'

// FinanzLock en Android. Los datos quedan en el almacenamiento privado de la app (otras apps no lo pueden leer).
// Si el celular está vinculado a una PC, sus cambios se guardan como pendientes y se mandan cuando están en
// la misma red de wifi; la PC devuelve los datos completos y manda sobre los del celular.

const REPO = 'GaeeLordd/FinanzLock'
const PUERTO = 47390
/** Cada cuánto se sincroniza con la app abierta, y cuánto se espera después de un cambio. */
const CADA = 30_000
const DESPUES_DE_CAMBIAR = 1500
/** Con la app en segundo plano más que esto, al volver pide el PIN. */
const BLOQUEO_EN_SEGUNDO_PLANO = 60_000
const INTENTOS_LIBRES = 5
const ESPERA_INICIAL = 30_000
const ESPERA_MAXIMA = 15 * 60_000
const ITERACIONES_PIN = 200_000

interface Lote {
  id: string
  ops: OpJSON[]
}
interface DatosVinculo {
  pc: string
  ips: string[]
  puerto: number
  id: string
  clave: string
  /** La marca de los datos de la PC que ya tiene este celular (null: todavía no los bajó). */
  marca: string | null
  ultima: number | null
}
interface DatosPin {
  sal: string
  huella: string
  fallos: number
  hasta: number
}

/** Plugin propio (android/app/.../RedLocalPlugin.java): desde Android 17 hablar con la PC del wifi pide permiso. */
const RedLocal = registerPlugin<{
  estado(): Promise<{ concedido: boolean }>
  pedir(): Promise<{ concedido: boolean }>
}>('RedLocal')
const NO_ENCONTRADA = 'No se encontró la PC en este wifi. Fijate que FinanzLock esté abierto en la PC y que los dos '
  + 'estén en la misma red.'
const SIN_RED_LOCAL = 'Android no le dio a FinanzLock permiso para usar la red local. Tocá «Sincronizar ahora» para '
  + 'pedirlo, o habilitalo en Ajustes de Android > Apps > FinanzLock > Permisos.'

/** Con preguntar: si falta el permiso, Android se lo pregunta a la persona (solo tras un toque suyo). */
async function redLocal(preguntar: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  const { concedido } = await (preguntar ? RedLocal.pedir() : RedLocal.estado())
  if (!concedido) throw new Error(SIN_RED_LOCAL)
}

// --- Archivos ---------------------------------------------------------------------------------------

async function leerJSON<T>(archivo: string): Promise<T | null> {
  try {
    const r = await Filesystem.readFile({ path: archivo, directory: Directory.Data, encoding: Encoding.UTF8 })
    return JSON.parse(String(r.data)) as T
  } catch {
    return null
  }
}
async function escribirJSON(archivo: string, datos: unknown) {
  // Primero aparte y después se reemplaza, como en la PC.
  await Filesystem.writeFile({ path: `${archivo}.nuevo`, data: JSON.stringify(datos), directory: Directory.Data, encoding: Encoding.UTF8 })
  await Filesystem.rename({ from: `${archivo}.nuevo`, to: archivo, directory: Directory.Data, toDirectory: Directory.Data })
}
async function borrar(archivo: string) {
  await Filesystem.deleteFile({ path: archivo, directory: Directory.Data }).catch(() => {})
}

/** Una cosa a la vez: dos escrituras al mismo tiempo podrían pisarse. */
let cola: Promise<unknown> = Promise.resolve()
function enOrden<T>(f: () => Promise<T>): Promise<T> {
  const r = cola.then(f, f)
  cola = r.catch(() => {})
  return r
}

// --- PIN ------------------------------------------------------------------------------------------

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const deHex = (s: string) => new Uint8Array(s.match(/../g)!.map((x) => parseInt(x, 16)))
const pinValido = (pin: string) => /^\d{4,8}$/.test(pin)

async function huellaPin(pin: string, sal: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: ITERACIONES_PIN }, base, 256))
}
async function guardarPin(pin: string) {
  if (!pinValido(pin)) throw new Error('El PIN tiene que tener de 4 a 8 números.')
  const sal = crypto.getRandomValues(new Uint8Array(16))
  await escribirJSON('pin.json', { sal: hex(sal), huella: await huellaPin(pin, sal), fallos: 0, hasta: 0 } satisfies DatosPin)
}
async function probarPin(pin: string): Promise<IntentoPin> {
  const datos = await leerJSON<DatosPin>('pin.json')
  if (!datos) return { ok: false }
  const ahora = Date.now()
  if (datos.hasta > ahora) return { ok: false, esperar: Math.ceil((datos.hasta - ahora) / 1000) }
  if (pinValido(pin) && (await huellaPin(pin, deHex(datos.sal))) === datos.huella) {
    if (datos.fallos) await escribirJSON('pin.json', { ...datos, fallos: 0, hasta: 0 })
    return { ok: true }
  }
  const fallos = datos.fallos + 1
  const extra = fallos - INTENTOS_LIBRES
  const hasta = extra >= 0 ? ahora + Math.min(ESPERA_INICIAL * 2 ** extra, ESPERA_MAXIMA) : 0
  await escribirJSON('pin.json', { ...datos, fallos, hasta })
  return hasta ? { ok: false, esperar: Math.ceil((hasta - ahora) / 1000) } : { ok: false, quedan: INTENTOS_LIBRES - fallos }
}

// --- Código de vinculación ----------------------------------------------------------------------

/** Lo que trae el QR de la PC: FINANZLOCK1:<base64url de { pc, ips, puerto, codigo }>. */
function leerQR(texto: string) {
  const m = /^FINANZLOCK1:([A-Za-z0-9_-]+)$/.exec(texto.trim())
  if (!m) throw new Error('Ese código no es de FinanzLock.')
  const datos = JSON.parse(atob(m[1].replaceAll('-', '+').replaceAll('_', '/'))) as { pc?: unknown; ips?: unknown; puerto?: unknown; codigo?: unknown }
  if (typeof datos.codigo !== 'string' || !Array.isArray(datos.ips)) throw new Error('El código QR está incompleto.')
  return {
    pc: typeof datos.pc === 'string' ? datos.pc : 'PC',
    ips: datos.ips.filter((x): x is string => typeof x === 'string'),
    puerto: typeof datos.puerto === 'number' ? datos.puerto : PUERTO,
    codigo: datos.codigo,
  }
}

/** El modelo del celular, para que la PC lo muestre en su lista. */
function nombreDelCelular() {
  const m = /Android [\d.]+; ([^;)]+)/.exec(navigator.userAgent)
  return m ? m[1].trim().slice(0, 60) : 'Celular Android'
}

const nuevoId = () => hex(crypto.getRandomValues(new Uint8Array(12)))
const tieneDatos = (e: Partial<Estado>) => Object.values(e).some((c) => c && Object.keys(c).length > 0)

// --- La plataforma ------------------------------------------------------------------------------

export function crearAndroid(): Plataforma {
  /** Lo último que dio la PC (o, sin PC, los datos del celular). */
  let base: Partial<Estado> = {}
  let pendientes: Lote[] = []
  let vinculo: DatosVinculo | null = null
  let errorSincro = ''
  let cargado = false
  let sincronizando: Promise<void> | null = null
  let espera: ReturnType<typeof setTimeout> | undefined
  const oyentes = new Set<(n: Novedad) => void>()

  const vista = (): Partial<Estado> =>
    pendientes.reduce((e, l) => aplicarOps({ ...estadoVacio(), ...e } as Estado, decodificarOps(l.ops)), base)
  const textoSincro = (): Sincro | undefined => {
    if (!vinculo) return undefined
    const n = pendientes.length
    const cambios = n === 1 ? '1 cambio pendiente' : `${n} cambios pendientes`
    if (errorSincro) return { clase: 'espera', texto: n ? `Sin la PC · ${cambios}` : 'Sin la PC' }
    if (n) return { clase: 'espera', texto: `Enviando · ${cambios}` }
    return { clase: 'bien', texto: `Sincronizado con ${vinculo.pc}` }
  }
  const avisar = (conDatos: boolean) => {
    const n: Novedad = { pendientes: pendientes.length, sincro: textoSincro(), ...(conDatos ? { estado: vista() } : {}) }
    for (const f of oyentes) f(n)
  }

  async function cargar() {
    if (cargado) return
    base = (await leerJSON<Partial<Estado>>('finanzas.json')) ?? {}
    pendientes = (await leerJSON<Lote[]>('pendientes.json')) ?? []
    vinculo = await leerJSON<DatosVinculo>('vinculo.json')
    cargado = true
  }

  /** Manda un pedido cifrado a la PC, probando sus direcciones (primero la que anduvo la última vez). */
  async function pedir(v: DatosVinculo, pedido: object, preguntar = false): Promise<Record<string, unknown>> {
    await redLocal(preguntar)
    const sobre = await cifrar(v.clave, v.id, 'pedido', { ...pedido, t: Date.now(), n: nonce(), nombre: nombreDelCelular() })
    let ultimoError: unknown = new Error('La PC no tiene direcciones')
    for (const ip of v.ips) {
      try {
        const r = await CapacitorHttp.post({
          url: `http://${ip}:${v.puerto}/v1/sincro`, headers: { 'Content-Type': 'application/json' }, data: { d: v.id, ...sobre },
          connectTimeout: 4000, readTimeout: 20_000,
        })
        if (r.status === 403) throw new Error('La PC no reconoce este celular: volvé a vincularlo.')
        if (r.status !== 200) throw new Error(`La PC respondió ${r.status}`)
        const datos = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
        const respuesta = await descifrar<Record<string, unknown>>(v.clave, v.id, 'respuesta', datos as Sobre)
        if (typeof respuesta.error === 'string') throw new Error(`La PC dijo: ${respuesta.error}`)
        // La dirección que anduvo va primera para la próxima.
        if (v.ips[0] !== ip) v.ips = [ip, ...v.ips.filter((x) => x !== ip)]
        return respuesta
      } catch (e) {
        const propio = e instanceof Error && e.message.startsWith('La PC')
        ultimoError = propio ? e : new Error(NO_ENCONTRADA)
        if (propio && e.message.startsWith('La PC no reconoce')) break
      }
    }
    throw ultimoError
  }

  async function sincronizarUnaVez(preguntar: boolean) {
    await cargar()
    const v = vinculo
    if (!v) return
    const enviados = pendientes.map((l) => l.id)
    const primeraVez = v.marca === null
    try {
      const r = await pedir(v, { desde: v.marca, lotes: pendientes }, preguntar)
      // Los lotes que la PC rechazó (mal formados) tampoco se vuelven a mandar: si no, quedarían trabados para siempre.
      const listos = (x: unknown) => (Array.isArray(x) ? (x as string[]) : [])
      const aplicados = new Set([...listos(r.aplicados), ...listos(r.rechazados)])
      await enOrden(async () => {
        const delCelular = vista()
        pendientes = pendientes.filter((l) => !aplicados.has(l.id) || !enviados.includes(l.id))
        if (r.estado && typeof r.estado === 'object') base = r.estado as Partial<Estado>
        v.marca = typeof r.marca === 'string' ? r.marca : null
        v.ultima = Date.now()
        // Primera vez, con la PC sin datos y el celular con datos: se le mandan los del celular en vez de borrarlos.
        if (primeraVez && !tieneDatos(base) && tieneDatos(delCelular)) {
          const ops: Op[] = COLECCIONES.flatMap((col) =>
            Object.entries(delCelular[col] ?? {}).map(([id, datos]) => ({ tipo: 'guardar' as const, col, id, datos })))
          pendientes.push({ id: nuevoId(), ops: codificarOps(ops) })
        }
        await escribirJSON('finanzas.json', base)
        await escribirJSON('pendientes.json', pendientes)
        await escribirJSON('vinculo.json', v)
      })
      errorSincro = ''
      avisar(true)
      if (pendientes.length && pendientes.some((l) => !enviados.includes(l.id))) programar(0)
    } catch (e) {
      errorSincro = e instanceof Error ? e.message : 'No se pudo sincronizar'
      avisar(false)
    }
  }

  /** Preguntar: lo pidió la persona con un toque, así que se puede pedir el permiso de red local. */
  function sincronizar(preguntar = false): Promise<void> {
    sincronizando ??= sincronizarUnaVez(preguntar).finally(() => { sincronizando = null })
    return sincronizando
  }
  function programar(ms = DESPUES_DE_CAMBIAR) {
    clearTimeout(espera)
    espera = setTimeout(() => void sincronizar(), ms)
  }

  // Sincroniza cada tanto con la app abierta y al volver a ella; bloquea si estuvo un rato en segundo plano.
  let enPausaDesde = 0
  let desbloqueado = false
  setInterval(() => { if (desbloqueado && vinculo && document.visibilityState === 'visible') void sincronizar() }, CADA)
  if (Capacitor.isNativePlatform()) {
    void App.addListener('pause', () => { enPausaDesde = Date.now() })
    void App.addListener('resume', () => {
      if (desbloqueado && enPausaDesde && Date.now() - enPausaDesde > BLOQUEO_EN_SEGUNDO_PLANO) location.reload()
      else if (desbloqueado) void sincronizar()
    })
  }

  return {
    tipo: 'android',
    async inicio() {
      desbloqueado = false
      await cargar()
      const compilacion = import.meta.env.VITE_COMPILACION ?? 'dev'
      return {
        pin: (await leerJSON('pin.json')) ? 'pedir' : 'crear',
        version: { hash: `android-${compilacion}`, fecha: import.meta.env.VITE_FECHA ?? new Date().toISOString() },
        carpeta: 'este celular',
      }
    },
    async crearPin(pin) {
      if (await leerJSON('pin.json')) throw new Error('Ya hay un PIN')
      await guardarPin(pin)
      desbloqueado = true
    },
    async probarPin(pin) {
      const r = await probarPin(pin)
      if (r.ok) desbloqueado = true
      return r
    },
    async cambiarPin(actual, nuevo) {
      if (!pinValido(nuevo)) return { ok: false, error: 'El PIN nuevo tiene que tener de 4 a 8 números.' }
      const r = await probarPin(actual)
      if (!r.ok) return { ok: false, error: r.esperar ? `Demasiados intentos. Esperá ${r.esperar} segundos.` : 'El PIN actual no es correcto.' }
      await guardarPin(nuevo)
      return { ok: true }
    },
    async bloquear() {
      desbloqueado = false
      location.reload()
    },
    async leerDatos() {
      if (!desbloqueado) throw new Error('FinanzLock está bloqueado')
      await cargar()
      if (vinculo) void sincronizar()
      return vista()
    },
    escribir(ops) {
      return enOrden(async () => {
        if (vinculo) {
          pendientes.push({ id: nuevoId(), ops: codificarOps(ops) })
          await escribirJSON('pendientes.json', pendientes)
          avisar(false)
          programar()
        } else {
          base = aplicarOps({ ...estadoVacio(), ...base } as Estado, ops)
          await escribirJSON('finanzas.json', base)
        }
      })
    },
    alCambiar(f) {
      oyentes.add(f)
      f({ pendientes: pendientes.length, sincro: textoSincro() })
      return () => void oyentes.delete(f)
    },
    async buscarActualizacion() {
      try {
        const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } })
        if (!r.ok) return { estado: 'sin-conexion' }
        const ultima = Number(/^android-(\d+)$/.exec(((await r.json()) as { tag_name?: string }).tag_name ?? '')?.[1])
        const esta = Number(import.meta.env.VITE_COMPILACION)
        return ultima && esta && ultima > esta ? { estado: 'hay', cuantos: ultima - esta } : { estado: 'al-dia' }
      } catch {
        return { estado: 'sin-conexion' }
      }
    },
    async actualizar() {
      // Android no deja que una app se reemplace sola: se abre la descarga y Android pregunta si instalarla.
      await Browser.open({ url: `https://github.com/${REPO}/releases/latest/download/FinanzLock.apk` })
      return { ok: true, descarga: true }
    },
    async entregarArchivo(nombre, contenido) {
      const { uri } = await Filesystem.writeFile({ path: nombre, data: contenido, directory: Directory.Cache, encoding: Encoding.UTF8 })
      try {
        await Share.share({ title: nombre, files: [uri] })
        return true
      } catch {
        return false
      }
    },
    celular: {
      async vincular(datos) {
        const leido = 'qr' in datos
          ? leerQR(datos.qr)
          : { pc: 'PC', ips: [datos.direccion.trim()], puerto: PUERTO, codigo: normalizarCodigo(datos.codigo) }
        if (normalizarCodigo(leido.codigo).length !== 10) throw new Error('El código tiene 10 letras y números.')
        if (!leido.ips.length || leido.ips.some((ip) => !/^[\d.]+$|^[a-z0-9.-]+$/i.test(ip))) throw new Error('La dirección no es válida.')
        const nuevo: DatosVinculo = {
          pc: leido.pc, ips: leido.ips, puerto: leido.puerto,
          id: await idDeCodigo(leido.codigo), clave: await claveDeCodigo(leido.codigo), marca: null, ultima: null,
        }
        // Se prueba antes de guardar: si la PC no lo acepta, no queda nada a medias.
        const prueba = await pedir(nuevo, { desde: null, lotes: [] }, true).catch((e: Error) => {
          throw e.message.startsWith('La PC no reconoce')
            ? new Error('La PC no aceptó el código: puede que haya vencido. Pedí uno nuevo en la PC.')
            : e
        })
        // Escribiendo el código a mano no se sabe el nombre de la PC: lo dice ella.
        if (typeof prueba.pc === 'string' && prueba.pc.trim()) nuevo.pc = prueba.pc.trim().slice(0, 60)
        await enOrden(async () => {
          vinculo = nuevo
          await escribirJSON('vinculo.json', vinculo)
        })
        await sincronizar()
        if (errorSincro) throw new Error(errorSincro)
      },
      async desvincular() {
        await enOrden(async () => {
          // Los datos quedan en el celular tal como se ven (con lo pendiente incluido).
          base = vista()
          pendientes = []
          vinculo = null
          errorSincro = ''
          await escribirJSON('finanzas.json', base)
          await borrar('pendientes.json')
          await borrar('vinculo.json')
        })
        avisar(true)
      },
      async vinculo(): Promise<EstadoVinculo | null> {
        await cargar()
        return vinculo && { pc: vinculo.pc, ips: vinculo.ips, ultima: vinculo.ultima, error: errorSincro }
      },
      sincronizar: () => sincronizar(true),
      async escanear() {
        if (!Capacitor.isNativePlatform()) return null
        const { BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning')
        const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()
        if (!available) {
          await BarcodeScanner.installGoogleBarcodeScannerModule()
          throw new Error('Se está instalando el lector de códigos de Google. Probá de nuevo en un minuto.')
        }
        const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.QrCode] })
        return barcodes[0]?.rawValue ?? null
      },
    },
  }
}
