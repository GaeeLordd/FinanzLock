import { useState } from 'react'
import type { Plataforma } from '../../datos/plataforma.ts'
import { datosDeInicio, plataforma } from '../../datos/plataforma.ts'
import { elegirMonedaPrincipal } from '../../dominio/acciones.ts'
import type { Moneda } from '../../dominio/tipos.ts'
import { monedaDeCuenta } from '../../dominio/resumen.ts'
import { actualizarApp, AYUDA_SIN_PERMISO, buscarVersionNueva } from '../actualizacion.ts'
import { Campo, Formulario, Icono, Ventana } from '../componentes.tsx'
import type { NombreIcono } from '../componentes.tsx'
import { ir, useApp } from '../contexto.tsx'
import type { Ruta } from '../contexto.tsx'
import { MODOS, TEMAS, useModo, useTema } from '../tema.ts'
import { SeccionCelulares, SeccionPC } from './Vinculos.tsx'

export function Mas() {
  const items: [Ruta, NombreIcono, string, string][] = [
    ['ingresos', 'ingresos', 'Ingresos', 'Sueldo, ingresos fijos, extra y aguinaldo'],
    ['tendencias', 'tendencias', 'Tendencias', 'Cómo vienen tus gastos mes a mes'],
    ['tarjetas', 'tarjetas', 'Tarjetas de crédito', 'Cierre, vencimiento y lo que falta pagar'],
    ['categorias', 'categorias', 'Categorías', 'Topes por mes, colores y orden'],
    ['moneda', 'moneda', 'Tipo de cambio', 'Pesos por dólar'],
    ['respaldo', 'respaldo', 'Respaldo', 'Copia de seguridad y CSV'],
  ]
  return (
    <>
      <h1>Ajustes</h1>
      <section className="tarjeta">
        <ul className="lista">
          {items.map(([ruta, icono, titulo, detalle]) => (
            <li key={ruta}>
              <button type="button" className="fila" onClick={() => ir(ruta)}>
                <Icono n={icono} />
                <span className="nombre">{titulo}<small>{detalle}</small></span>
                <Icono n="derecha" tam={18} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <ElegirMoneda />
      <ElegirTema />
      {plataforma()?.pc && <SeccionCelulares pc={plataforma()!.pc!} />}
      {plataforma()?.celular && <SeccionPC celular={plataforma()!.celular!} />}
      {plataforma() ? <Seguridad api={plataforma()!} /> : (
        <section className="tarjeta">
          <h2>Tus datos</h2>
          <p className="texto">Estás usando la interfaz en el navegador: los datos se guardan solo acá. Abrí FinanzLock para usarla de verdad.</p>
        </section>
      )}
    </>
  )
}

const NOMBRE_MONEDA: Record<Moneda, string> = { ARS: 'Pesos', USD: 'Dólares' }

function ElegirMoneda() {
  const { datos, mesActual, hacer } = useApp()
  const delSueldo = monedaDeCuenta(datos, mesActual)
  const opciones: [Moneda | null, string][] = [
    [null, `Como el sueldo (${NOMBRE_MONEDA[delSueldo].toLowerCase()})`],
    ['ARS', NOMBRE_MONEDA.ARS],
    ['USD', NOMBRE_MONEDA.USD],
  ]
  return (
    <section className="tarjeta">
      <fieldset className="campo fichas moneda-principal">
        <legend>Mostrar los totales en</legend>
        <div>
          {opciones.map(([m, nombre]) => (
            <label className="ficha" key={m ?? 'sueldo'}>
              <input type="radio" name="principal" checked={datos.monedaPrincipal === m}
                onChange={() => hacer(elegirMonedaPrincipal(m), m ? `Totales en ${nombre.toLowerCase()}` : 'Totales como el sueldo')} />
              <span>{nombre}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="ayuda">Debajo de cada total se ve también en la otra moneda.</p>
    </section>
  )
}

function ElegirTema() {
  const [tema, elegir] = useTema()
  const [modo, elegirModo] = useModo()
  return (
    <section className="tarjeta">
      <fieldset className="campo temas">
        <legend>Color de la app</legend>
        <div>
          {TEMAS.map((t) => (
            <label key={t.id} className="tema">
              <input type="radio" name="tema" checked={tema === t.id} onChange={() => elegir(t.id)} />
              <span className="muestra" style={{ background: t.principal, color: t.destaque }} aria-hidden="true" />
              <span>{t.nombre}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="campo fichas">
        <legend>Claro u oscuro</legend>
        <div>
          {MODOS.map((m) => (
            <label key={m.id} className="ficha">
              <input type="radio" name="modo" checked={modo === m.id} onChange={() => elegirModo(m.id)} />
              <span>{m.nombre}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="ayuda">Se guarda en esta PC.</p>
    </section>
  )
}

const MOTIVOS: Record<string, string> = {
  'al-dia': 'Ya tenés la última versión.',
  'sin-conexion': 'No se pudo consultar GitHub. Revisá la conexión a internet.',
  'sin-permiso': AYUDA_SIN_PERMISO,
  'sin-git': 'Esta carpeta no es un clon de GitHub: no se puede actualizar sola.',
  'otra-rama': 'La carpeta no está en la rama main: no se actualiza sola.',
  distinto: 'Esta copia tiene cambios propios guardados en git: actualizala a mano.',
  'cambios-locales': 'Hay archivos de la app modificados a mano: actualizala a mano.',
}

/** Datos guardados en esta PC, PIN y actualizaciones. */
function Seguridad({ api }: { api: Plataforma }) {
  const { avisar } = useApp()
  const info = datosDeInicio()
  const [cambiando, setCambiando] = useState(false)
  const [buscando, setBuscando] = useState(false)

  async function buscar() {
    setBuscando(true)
    const r = await buscarVersionNueva()
    setBuscando(false)
    if (r?.estado === 'hay') return void actualizarApp()
    avisar(MOTIVOS[r?.estado ?? 'sin-conexion'], r?.estado !== 'al-dia')
  }

  const fecha = info?.version && new Date(info.version.fecha).toLocaleDateString('es-AR')
  return (
    <section className="tarjeta">
      <h2>Seguridad y datos</h2>
      {api.tipo === 'escritorio' ? (
        <p className="texto">
          Tus datos se guardan en esta PC{info ? <>, en <code>{info.carpeta}</code></> : ''}. Cada día se guarda una copia
          automática en la carpeta <code>respaldos</code> (las últimas 30). Igual conviene exportar una copia en Respaldo y
          guardarla en otro lado.
        </p>
      ) : (
        <p className="texto">
          Tus datos se guardan en este celular, donde otras apps no pueden leerlos. Si la app queda más de un minuto en
          segundo plano, al volver pide el PIN.
        </p>
      )}
      <div className="acciones">
        <button type="button" className="boton" onClick={() => void api.bloquear()}>Bloquear ahora</button>
        <button type="button" className="boton secundario" onClick={() => setCambiando(true)}>Cambiar el PIN</button>
        {api.abrirCarpeta && (
          <button type="button" className="boton secundario" onClick={() => void api.abrirCarpeta?.()}>Abrir la carpeta de datos</button>
        )}
      </div>
      <h2>Versión</h2>
      <p className="texto">
        {info?.version ? <>Versión <code>{info.version.hash}</code> del {fecha}. </> : null}
        {api.tipo === 'escritorio'
          ? 'Al abrirse, FinanzLock busca versiones nuevas en GitHub y se actualiza sola.'
          : 'Al abrirse, FinanzLock busca versiones nuevas en GitHub y te avisa: la descarga la instala Android.'}
      </p>
      <div className="acciones">
        <button type="button" className="boton secundario" disabled={buscando} onClick={() => void buscar()}>
          {buscando ? 'Buscando…' : 'Buscar actualizaciones'}
        </button>
      </div>
      {api.desinstalar && (
        <>
          <h2>Desinstalar</h2>
          <p className="texto">
            Borra FinanzLock de esta PC. Antes pregunta si querés conservar tus datos. También se puede desde
            Configuración de Windows &gt; Aplicaciones.
          </p>
          <div className="acciones">
            <button type="button" className="boton peligro" onClick={() => void api.desinstalar?.()}>Desinstalar FinanzLock</button>
          </div>
        </>
      )}
      {cambiando && <CambiarPin api={api} alCerrar={() => setCambiando(false)} />}
    </section>
  )
}

const soloNumeros = (s: string) => s.replace(/\D/g, '').slice(0, 8)

function CambiarPin({ api, alCerrar }: { api: Plataforma; alCerrar(): void }) {
  const { avisar } = useApp()
  const [actual, setActual] = useState('')
  const [nuevo, setNuevo] = useState('')
  const [repetido, setRepetido] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  async function cambiar() {
    if (nuevo !== repetido) return setError('Los dos PIN nuevos no coinciden.')
    setOcupado(true)
    setError('')
    const r = await api.cambiarPin(actual, nuevo).catch(() => ({ ok: false, error: 'No se pudo cambiar el PIN.' }))
    setOcupado(false)
    if (!r.ok) return setError(r.error ?? 'No se pudo cambiar el PIN.')
    avisar('PIN cambiado')
    alCerrar()
  }
  const pin = (valor: string, cambiar: (v: string) => void) => (id: string) => (
    <input id={id} type="password" inputMode="numeric" autoComplete="off" value={valor} disabled={ocupado}
      onChange={(e) => cambiar(soloNumeros(e.target.value))} />
  )
  return (
    <Ventana titulo="Cambiar el PIN" alCerrar={ocupado ? () => {} : alCerrar}>
      <Formulario alEnviar={() => void cambiar()}>
        <Campo etiqueta="PIN actual">{pin(actual, setActual)}</Campo>
        <Campo etiqueta="PIN nuevo (4 a 8 números)">{pin(nuevo, setNuevo)}</Campo>
        <Campo etiqueta="Repetí el PIN nuevo">{pin(repetido, setRepetido)}</Campo>
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <div className="acciones">
          <button type="button" className="boton secundario" onClick={alCerrar} disabled={ocupado}>Cancelar</button>
          <button type="submit" className="boton" disabled={ocupado || actual.length < 4 || nuevo.length < 4 || !repetido}>Cambiar</button>
        </div>
      </Formulario>
    </Ventana>
  )
}
