import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { Instantanea, Repositorio, Usuario } from '../datos/repositorio.ts'
import { pedirCotizaciones, ultimaConsulta } from '../datos/dolar.ts'
import { actualizarCambio, anunciarVersion, generarFaltantes } from '../dominio/acciones.ts'
import { cambioAutomatico, saltoDolar } from '../dominio/dolar.ts'
import type { Op } from '../dominio/documentos.ts'
import { armarDatos, estadoVacio, VERSION_DATOS } from '../dominio/documentos.ts'
import { fechaLocal, mesDe, sumarMeses } from '../dominio/fechas.ts'
import type { Datos, Fecha, Mes, Moneda } from '../dominio/tipos.ts'
import { monedaDeCuenta } from '../dominio/resumen.ts'
import { cambioDelMes } from '../dominio/vigencia.ts'

export interface AccionAviso {
  texto: string
  hacer(): void
}

export interface Aviso {
  id: number
  texto: string
  error: boolean
  accion?: AccionAviso
}

interface Contexto {
  repo: Repositorio
  usuario: Usuario | null
  datos: Datos
  instantanea: Instantanea
  hoy: Fecha
  mesActual: Mes
  /** Mes que se está mirando. */
  mes: Mes
  verMes(mes: Mes): void
  /** Tipo de cambio de hoy. */
  cambio: number
  /** Moneda en la que se muestran los totales del mes que se mira y se proponen los montos. */
  principal: Moneda
  enLinea: boolean
  /** Con `deshacer`, el aviso ofrece volver atrás durante unos segundos. */
  hacer(ops: Op[], mensaje?: string, deshacer?: Op[]): void
  avisar(texto: string, error?: boolean, accion?: AccionAviso): void
  /** Estado del dólar automático en este dispositivo. */
  dolar: {
    /** Valor nuevo que no se aplicó solo por ser un salto de más del doble. */
    salto: number | null
    /** Última consulta exitosa a DolarApi (null si nunca). */
    consultado: number | null
    usarSalto(): void
    ignorarSalto(): void
  }
}

const Ctx = createContext<Contexto | null>(null)
// Los avisos van aparte: si no, cada aviso que aparece o se va vuelve a dibujar toda la app.
const CtxAvisos = createContext<Aviso[]>([])
export const useAvisos = () => useContext(CtxAvisos)

export function useApp(): Contexto {
  const c = useContext(Ctx)
  if (!c) throw new Error('Falta ProveedorApp')
  return c
}

/** La app puede quedar abierta días en el celular: la fecha se revisa al volver y cada minuto. */
export function useHoy(): Fecha {
  const [hoy, setHoy] = useState(() => fechaLocal(new Date()))
  useEffect(() => {
    const revisar = () => setHoy(fechaLocal(new Date()))
    const reloj = setInterval(revisar, 60_000)
    document.addEventListener('visibilitychange', revisar)
    return () => {
      clearInterval(reloj)
      document.removeEventListener('visibilitychange', revisar)
    }
  }, [])
  return hoy
}

function useEnLinea() {
  return useSyncExternalStore(
    (f) => {
      addEventListener('online', f)
      addEventListener('offline', f)
      return () => {
        removeEventListener('online', f)
        removeEventListener('offline', f)
      }
    },
    () => navigator.onLine,
  )
}

export function ProveedorApp({ repo, usuario, children }: { repo: Repositorio; usuario: Usuario | null; children: ReactNode }) {
  const [instantanea, setInstantanea] = useState<Instantanea>({
    estado: estadoVacio(), listo: false, confirmado: false, pendientes: 0,
  })
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const hoy = useHoy()
  const mesActual = mesDe(hoy)
  const [mesElegido, setMesElegido] = useState<Mes | null>(null)
  const mes = mesElegido ?? mesActual
  const enLinea = useEnLinea()

  const avisar = useCallback((texto: string, error = false, accion?: AccionAviso) => {
    const id = Math.random()
    const quitar = () => setAvisos((a) => a.filter((x) => x.id !== id))
    // Al tocar la acción, el aviso se va.
    const conAccion = accion && { texto: accion.texto, hacer: () => { quitar(); accion.hacer() } }
    // Solo el último, salvo los errores: esos no se pisan.
    setAvisos((a) => [...a.filter((x) => x.error).slice(-2), { id, texto, error, accion: conAccion }])
    setTimeout(quitar, error ? 7000 : accion ? 8000 : 2500)
  }, [])

  useEffect(() => repo.suscribir(setInstantanea, (m) => avisar(m, true)), [repo, avisar])

  const datos = useMemo(() => armarDatos(instantanea.estado), [instantanea.estado])
  const hacer = useCallback(
    (ops: Op[], mensaje?: string, deshacer?: Op[]) => {
      repo.escribir(ops)
      if (!mensaje) return
      avisar(mensaje, false, deshacer && {
        texto: 'Deshacer',
        hacer: () => { repo.escribir(deshacer); avisar('Deshecho') },
      })
    },
    [repo, avisar],
  )

  // Anota que esta cuenta ya usa esta versión de los datos, así las versiones viejas de la app se bloquean.
  // Se decide una sola vez por apertura, con la configuración confirmada por el servidor (con la copia local se
  // podría querer bajarla) y la cuenta configurada. Después no se reacciona: si el documento desaparece es porque
  // se está borrando la cuenta desde otro dispositivo, y no hay que volver a escribir nada.
  const revisada = useRef(false)
  useEffect(() => {
    if (!instantanea.listo || !instantanea.confirmado || !datos.configurado || revisada.current) return
    revisada.current = true
    if (datos.versionMinima < VERSION_DATOS) repo.escribir(anunciarVersion(VERSION_DATOS))
  }, [datos.configurado, datos.versionMinima, instantanea.listo, instantanea.confirmado, repo])

  const verMes = useCallback(
    (m: Mes) => {
      // También el mes anterior: lo que sobró de ese mes se ofrece al mirar este.
      repo.verDesde(sumarMeses(m, -1))
      setMesElegido(m === mesActual ? null : m)
    },
    [repo, mesActual],
  )

  // Genera los gastos mensuales que falten, también si la app estuvo cerrada varios meses.
  const generado = useRef('')
  useEffect(() => {
    if (!instantanea.listo || !datos.configurado) return
    const ops = generarFaltantes(datos, mesActual)
    const firma = ops.map((o) => `${o.col}/${o.id}`).join()
    if (!ops.length || generado.current === firma) return
    generado.current = firma
    repo.escribir(ops)
  }, [datos, instantanea.listo, mesActual, repo])

  // Dólar automático: al abrir, al volver a la app y cada media hora. Sin internet queda el último valor.
  const ultimos = useRef({ datos, mesActual })
  useEffect(() => { ultimos.current = { datos, mesActual } }, [datos, mesActual])
  const automatico = instantanea.listo && instantanea.confirmado && datos.configurado ? datos.dolar : null
  const [salto, setSalto] = useState<number | null>(null)
  const ignorado = useRef<number | null>(null)
  const [consultado, setConsultado] = useState(ultimaConsulta)
  useEffect(() => {
    if (!automatico || !enLinea) return
    let activo = true
    const revisar = async () => {
      if (document.visibilityState !== 'visible') return
      const cotizaciones = await pedirCotizaciones().catch(() => null)
      if (!activo || !cotizaciones) return
      setConsultado(ultimaConsulta())
      const { datos: d, mesActual: m } = ultimos.current
      const nuevo = cambioAutomatico(d, m, cotizaciones)
      if (nuevo) repo.escribir(actualizarCambio(m, nuevo))
      const s = saltoDolar(d, m, cotizaciones)
      setSalto(s !== null && s !== ignorado.current ? s : null)
    }
    void revisar()
    const reloj = setInterval(() => void revisar(), 30 * 60_000)
    const alVolver = () => void revisar()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      activo = false
      clearInterval(reloj)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [automatico, enLinea, repo])

  const saltoVisible = automatico && salto !== cambioDelMes(datos, mesActual) ? salto : null
  const dolar = useMemo(
    () => ({
      salto: saltoVisible,
      consultado,
      usarSalto() {
        if (saltoVisible === null) return
        hacer(actualizarCambio(mesActual, saltoVisible), 'Tipo de cambio actualizado')
        setSalto(null)
      },
      ignorarSalto() {
        ignorado.current = saltoVisible
        setSalto(null)
      },
    }),
    [saltoVisible, consultado, hacer, mesActual],
  )

  const valor = useMemo(
    () => ({
      repo, usuario, datos, instantanea, hoy, mesActual, mes, verMes,
      cambio: cambioDelMes(datos, mesActual), principal: datos.monedaPrincipal ?? monedaDeCuenta(datos, mes),
      enLinea, hacer, avisar, dolar,
    }),
    [repo, usuario, datos, instantanea, hoy, mesActual, mes, verMes, enLinea, hacer, avisar, dolar],
  )
  return <Ctx value={valor}><CtxAvisos value={avisos}>{children}</CtxAvisos></Ctx>
}

// --- Navegación ---------------------------------------------------------------

export const RUTAS = [
  'inicio', 'anotar', 'mensuales', 'ahorro', 'ingresos', 'categorias', 'moneda', 'respaldo', 'mas', 'tarjetas', 'tendencias', 'buscar',
] as const
export type Ruta = (typeof RUTAS)[number]

const leerRuta = (): Ruta => {
  const r = location.hash.replace(/^#\/?/, '') as Ruta
  return RUTAS.includes(r) ? r : 'inicio'
}

const oyentesRuta = new Set<() => void>()
addEventListener('popstate', () => oyentesRuta.forEach((f) => f()))
addEventListener('hashchange', () => oyentesRuta.forEach((f) => f()))

export function ir(ruta: Ruta) {
  if (leerRuta() !== ruta) history.pushState(null, '', `#/${ruta}`)
  oyentesRuta.forEach((f) => f())
  scrollTo(0, 0)
}

export function useRuta(): Ruta {
  return useSyncExternalStore((f) => {
    oyentesRuta.add(f)
    return () => oyentesRuta.delete(f)
  }, leerRuta)
}
