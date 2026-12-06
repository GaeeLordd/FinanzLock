import { lazy, Suspense, useEffect, useMemo } from 'react'
import { plataforma } from '../datos/plataforma.ts'
import { crearRepositorioLocal } from '../datos/local.ts'
import { VERSION_DATOS } from '../dominio/documentos.ts'
import {
  actualizarApp, AYUDA_SIN_PERMISO, buscarVersionNueva, useActualizando, useErrorActualizacion, useSinPermiso, useVersionNueva,
} from './actualizacion.ts'
import { ConPin } from './Bloqueo.tsx'
import { Falla } from './Falla.tsx'
import { Portada } from './Portada.tsx'
import { Icono } from './componentes.tsx'
import type { NombreIcono } from './componentes.tsx'
import { ir, ProveedorApp, useApp, useAvisos, useRuta } from './contexto.tsx'
import type { Ruta } from './contexto.tsx'
import { Ahorro } from './pantallas/Ahorro.tsx'
import { Anotar } from './pantallas/Anotar.tsx'
import { PrimerInicio } from './pantallas/Bienvenida.tsx'
import { Ingresos } from './pantallas/Ingresos.tsx'
import { Inicio } from './pantallas/Inicio.tsx'
import { Mensuales } from './pantallas/Mensuales.tsx'

export function App() {
  return <>{plataforma() ? <ConPlataforma /> : <SinCuenta />}<Actualizando /></>
}

/** Tapa la app mientras se baja la versión nueva y se recarga (no la desmonta: puede haber cambios por mandar). */
function Actualizando() {
  return useActualizando() ? <Portada estado="Actualizando…" anima /> : null
}

/** En el navegador (npm run dev): guarda en localStorage, para probar la interfaz. */
function SinCuenta() {
  const repo = useMemo(() => crearRepositorioLocal(), [])
  return <ProveedorApp repo={repo} usuario={null}><Principal /></ProveedorApp>
}

/** En la PC o en Android: los datos detrás del PIN. */
function ConPlataforma() {
  return <ConPin api={plataforma()!}>{(repo) => <ProveedorApp repo={repo} usuario={null}><Principal /></ProveedorApp>}</ConPin>
}

/** Portada de carga. Sin `texto` se ve igual que la de index.html, así el paso de una a otra no se nota. */
const Cargando = ({ texto = 'Cargando…', esperando = true }: { texto?: string; esperando?: boolean }) =>
  esperando ? <Portada estado={texto} /> : <Portada><p className="portada-texto">{texto}</p></Portada>

// Las pantallas que se abren poco se cargan al entrar (ya quedan guardadas para usar sin conexión).
const Categorias = lazy(() => import('./pantallas/Categorias.tsx').then((m) => ({ default: m.Categorias })))
const TipoDeCambio = lazy(() => import('./pantallas/TipoDeCambio.tsx').then((m) => ({ default: m.TipoDeCambio })))
const Respaldo = lazy(() => import('./pantallas/Respaldo.tsx').then((m) => ({ default: m.Respaldo })))
const Mas = lazy(() => import('./pantallas/Mas.tsx').then((m) => ({ default: m.Mas })))
const Tarjetas = lazy(() => import('./pantallas/Tarjetas.tsx').then((m) => ({ default: m.Tarjetas })))
const Tendencias = lazy(() => import('./pantallas/Tendencias.tsx').then((m) => ({ default: m.Tendencias })))
const Buscar = lazy(() => import('./pantallas/Buscar.tsx').then((m) => ({ default: m.Buscar })))

const PANTALLAS: Record<Ruta, React.ComponentType> = {
  inicio: Inicio, anotar: Anotar, mensuales: Mensuales, ahorro: Ahorro, ingresos: Ingresos,
  categorias: Categorias, moneda: TipoDeCambio, respaldo: Respaldo, mas: Mas,
  tarjetas: Tarjetas, tendencias: Tendencias, buscar: Buscar,
}

const MENU: { ruta: Ruta; icono: NombreIcono; nombre: string; solo?: 'pc' | 'celular' }[] = [
  { ruta: 'inicio', icono: 'inicio', nombre: 'Inicio' },
  { ruta: 'mensuales', icono: 'mensuales', nombre: 'Mensuales' },
  { ruta: 'anotar', icono: 'anotar', nombre: 'Anotar' },
  { ruta: 'ahorro', icono: 'ahorro', nombre: 'Ahorro' },
  { ruta: 'ingresos', icono: 'ingresos', nombre: 'Ingresos', solo: 'pc' },
  { ruta: 'tendencias', icono: 'tendencias', nombre: 'Tendencias', solo: 'pc' },
  { ruta: 'buscar', icono: 'buscar', nombre: 'Buscar', solo: 'pc' },
  { ruta: 'tarjetas', icono: 'tarjetas', nombre: 'Tarjetas', solo: 'pc' },
  { ruta: 'categorias', icono: 'categorias', nombre: 'Categorías', solo: 'pc' },
  { ruta: 'moneda', icono: 'moneda', nombre: 'Tipo de cambio', solo: 'pc' },
  { ruta: 'respaldo', icono: 'respaldo', nombre: 'Respaldo', solo: 'pc' },
  { ruta: 'mas', icono: 'mas', nombre: 'Más', solo: 'celular' },
  { ruta: 'mas', icono: 'mas', nombre: 'Ajustes', solo: 'pc' },
]
const DENTRO_DE_MAS: Ruta[] = ['ingresos', 'categorias', 'moneda', 'respaldo', 'mas', 'tarjetas', 'tendencias']

function Principal() {
  const { datos, instantanea, enLinea } = useApp()
  const ruta = useRuta()
  const Pantalla = PANTALLAS[ruta]

  // Otro dispositivo ya usa un formato de datos más nuevo: seguir acá podría leerlo o escribirlo mal.
  if (datos.versionMinima > VERSION_DATOS) return <Desactualizada />

  if (!datos.configurado) {
    // Hasta que el servidor no responda no se sabe si la cuenta es nueva: no hay que pisar nada.
    if (!instantanea.listo || !instantanea.confirmado)
      return <><Cargando texto={enLinea ? 'Buscando tus datos…' : 'La primera vez hace falta conexión a internet.'} esperando={enLinea} /><Avisos /></>
    return <><PrimerInicio /><Avisos /></>
  }

  return (
    <div className="app">
      <nav className="menu" aria-label="Secciones">
        <div className="marca-app"><img src="/icono.svg" alt="" width={32} height={32} /><strong>FinanzLock</strong></div>
        {MENU.map((m) => (
          <button key={m.ruta + m.nombre} type="button" onClick={() => ir(m.ruta)}
            className={`${m.solo ? `solo-${m.solo}` : ''} ${m.ruta === 'anotar' ? 'destacado' : ''}`}
            aria-current={ruta === m.ruta || (m.solo === 'celular' && DENTRO_DE_MAS.includes(ruta))
              || (m.ruta === 'anotar' && ruta === 'buscar' && !m.solo) ? 'page' : undefined}>
            <Icono n={m.icono} /><span>{m.nombre}</span>
          </button>
        ))}
      </nav>
      <div className="contenido">
        <Sincronizacion />
        <main key={ruta}>
          {instantanea.listo ? <Falla alVolver={() => ir('inicio')}><Suspense fallback={null}><Pantalla /></Suspense></Falla> : <p className="vacio">Cargando…</p>}
        </main>
      </div>
      <Avisos />
    </div>
  )
}

function Sincronizacion() {
  const { repo, instantanea, enLinea } = useApp()
  const n = instantanea.pendientes
  const cambios = n === 1 ? '1 cambio pendiente' : `${n} cambios pendientes`
  const [clase, texto] = instantanea.sincro
    ? [instantanea.sincro.clase, instantanea.sincro.texto]
    : repo.local
    ? ['neutro', 'Solo en este dispositivo']
    : !enLinea
      ? ['espera', n ? `Sin conexión · ${cambios}` : 'Sin conexión']
      : n
        ? ['espera', `Subiendo · ${cambios}`]
        : instantanea.confirmado
          ? ['bien', 'Sincronizado']
          : ['espera', 'Conectando…']
  return <p className={`sincro sincro-${clase}`} role="status">{texto}</p>
}

function Avisos() {
  const avisos = useAvisos()
  return (
    <div className="avisos" aria-live="polite">
      <Actualizacion />
      {avisos.map((a) => (
        <p key={a.id} className={a.error ? 'aviso error' : 'aviso'}>
          {a.texto}
          {a.accion && <>{' '}<button type="button" className="enlace" onClick={a.accion.hacer}>{a.accion.texto}</button></>}
        </p>
      ))}
    </div>
  )
}

function Actualizacion() {
  const hay = useVersionNueva()
  const error = useErrorActualizacion()
  const sinPermiso = useSinPermiso()
  if (error) return <p className="aviso error">No se pudo actualizar: {error}</p>
  if (sinPermiso) return <p className="aviso error">{AYUDA_SIN_PERMISO}</p>
  if (!hay) return null
  return (
    <p className="aviso">
      Hay una versión nueva.{' '}
      <button type="button" className="enlace" onClick={actualizarApp}>Actualizar</button>
    </p>
  )
}

/** Pantalla que bloquea la app hasta actualizarla. */
function Desactualizada() {
  const hay = useVersionNueva()
  const { enLinea } = useApp()
  useEffect(() => { if (!hay) buscarVersionNueva() }, [hay, enLinea])
  return (
    <Portada estado={hay ? undefined : enLinea ? 'Buscando la versión nueva…' : undefined} anima>
      <p className="portada-texto">
        <strong>Hay que actualizar la app.</strong> Tus datos vienen de una versión más nueva; para no mezclarlos,
        actualizá FinanzLock antes de seguir. No se perdió nada.
      </p>
      {!hay && !enLinea && <p className="portada-texto">Conectate a internet para bajar la versión nueva.</p>}
      <div className="portada-acciones">
        {hay
          ? <button type="button" className="portada-boton" onClick={actualizarApp}>Actualizar</button>
          : <button type="button" className="portada-boton secundario" onClick={() => location.reload()}>Recargar</button>}
      </div>
    </Portada>
  )
}
