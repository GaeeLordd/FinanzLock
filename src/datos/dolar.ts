import type { Cotizacion } from '../dominio/dolar.ts'
import { leerCotizaciones, leerCriptoYa, unirCotizaciones } from '../dominio/dolar.ts'

/** Una respuesta buena se reusa este tiempo: volver a la app muchas veces no repite la consulta. */
const VIGENCIA = 5 * 60_000
/** Después de una falla se espera esto antes de volver a probar (salvo que vuelva la conexión). */
const ESPERA_TRAS_FALLA = 60_000
const CLAVE_CONSULTA = 'finanzas-dolar-consultado'

let guardadas: { lista: Cotizacion[]; al: number } | null = null
let enCurso: Promise<Cotizacion[]> | null = null
let fallaAl = 0
addEventListener('online', () => { fallaAl = 0 })

/** `AbortSignal.timeout` no existe en iPhones con iOS 15 o anterior. */
function limite(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms)
  const c = new AbortController()
  setTimeout(() => c.abort(), ms)
  return c.signal
}

/** Consultas públicas y gratuitas, sin clave. No se manda ningún dato del usuario. */
async function pedirJSON(url: string): Promise<unknown> {
  const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: limite(10_000) })
  if (!r.ok) throw new Error(`${new URL(url).host} respondió ${r.status}`)
  return r.json()
}

/** DolarApi y CriptoYa (solo el MEP AL30) a la vez: si uno falla, se usa lo que dio el otro. */
async function consultar(): Promise<Cotizacion[]> {
  const [dolarApi, criptoYa] = await Promise.allSettled([
    pedirJSON('https://dolarapi.com/v1/dolares').then(leerCotizaciones),
    pedirJSON('https://criptoya.com/api/dolar').then((x) => leerCriptoYa(x, Date.now())),
  ])
  const lista = unirCotizaciones(
    dolarApi.status === 'fulfilled' ? dolarApi.value : [],
    criptoYa.status === 'fulfilled' ? criptoYa.value : [],
  )
  if (!lista.length) throw new Error('No se pudo consultar el dólar')
  return lista
}

export function pedirCotizaciones(): Promise<Cotizacion[]> {
  const ahora = Date.now()
  if (guardadas && ahora - guardadas.al < VIGENCIA) return Promise.resolve(guardadas.lista)
  if (enCurso) return enCurso
  if (ahora - fallaAl < ESPERA_TRAS_FALLA) return Promise.reject(new Error('La consulta del dólar falló hace poco'))
  enCurso = consultar()
    .then(
      (lista) => {
        guardadas = { lista, al: Date.now() }
        try {
          localStorage.setItem(CLAVE_CONSULTA, String(guardadas.al))
        } catch {
          // Sin espacio o en modo privado: solo se pierde el aviso de valor viejo.
        }
        return lista
      },
      (e: unknown) => {
        fallaAl = Date.now()
        throw e
      },
    )
    .finally(() => { enCurso = null })
  return enCurso
}

/** Cuándo se consultó el dólar con éxito por última vez en este dispositivo (null si nunca). */
export function ultimaConsulta(): number | null {
  try {
    const n = Number(localStorage.getItem(CLAVE_CONSULTA))
    return n > 0 ? n : null
  } catch {
    return null
  }
}
