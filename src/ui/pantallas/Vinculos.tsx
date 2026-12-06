import { useCallback, useEffect, useState } from 'react'
import type { Dispositivo, EstadoVinculo, LadoCelular, LadoPC, Opciones, Vinculo } from '../../datos/plataforma.ts'
import { Alerta, Campo, Formulario, Ventana } from '../componentes.tsx'
import { useApp } from '../contexto.tsx'

// Sincronizar por wifi: la PC atiende a los celulares vinculados y el celular se vincula a una PC.

const hace = (ms: number | null) => {
  if (!ms) return 'todavía no se conectó'
  const min = Math.round((Date.now() - ms) / 60_000)
  if (min < 1) return 'hace un momento'
  if (min < 60) return `hace ${min} min`
  if (min < 24 * 60) return `hace ${Math.round(min / 60)} h`
  return `el ${new Date(ms).toLocaleDateString('es-AR')}`
}

/** En la PC: los celulares vinculados, vincular uno nuevo y qué hacer con la ventana cerrada. */
export function SeccionCelulares({ pc }: { pc: LadoPC }) {
  const { avisar } = useApp()
  const [lista, setLista] = useState<Awaited<ReturnType<LadoPC['listarDispositivos']>> | null>(null)
  const [opciones, setOpciones] = useState<Opciones | null>(null)
  const [vinculo, setVinculo] = useState<Vinculo | null>(null)

  const actualizar = useCallback(() => void pc.listarDispositivos().then(setLista), [pc])
  useEffect(() => {
    actualizar()
    void pc.leerOpciones().then(setOpciones)
    return pc.alCambiarDispositivos(actualizar)
  }, [pc, actualizar])

  // Cuando el celular nuevo aparece en la lista, se cierra el código.
  const cantidad = lista?.dispositivos.length ?? 0
  const [cantidadAlEmpezar, setCantidadAlEmpezar] = useState(0)
  useEffect(() => {
    if (vinculo && cantidad > cantidadAlEmpezar) {
      setVinculo(null)
      avisar('Celular vinculado')
    }
  }, [vinculo, cantidad, cantidadAlEmpezar, avisar])

  async function empezar() {
    setCantidadAlEmpezar(cantidad)
    setVinculo(await pc.iniciarVinculo())
  }
  function cancelar() {
    setVinculo(null)
    void pc.cancelarVinculo()
  }
  async function quitar(d: Dispositivo) {
    await pc.quitarDispositivo(d.id)
    avisar(`${d.nombre} desvinculado`)
  }
  const cambiar = async (o: Partial<Opciones>) => setOpciones(await pc.cambiarOpciones(o))

  return (
    <section className="tarjeta">
      <h2>Celulares</h2>
      <p className="texto">
        Tus celulares con FinanzLock se sincronizan con esta PC cuando están en la misma red de wifi. Todo viaja cifrado y
        solo entran los celulares que vinculaste.
      </p>
      {lista?.error && <Alerta tipo="grave">No se puede atender a los celulares: {lista.error}</Alerta>}
      {cantidad > 0 && (
        <ul className="lista">
          {lista!.dispositivos.map((d) => (
            <li key={d.id}>
              <span className="fila">
                <span className="nombre">{d.nombre}<small>Última sincronización: {hace(d.visto)}</small></span>
                <button type="button" className="enlace" onClick={() => void quitar(d)}>Desvincular</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="acciones">
        <button type="button" className="boton" onClick={() => void empezar()}>Vincular un celular</button>
      </div>
      {opciones && cantidad > 0 && (
        <>
          <label className="opcion">
            <input type="checkbox" checked={opciones.segundoPlano} onChange={(e) => void cambiar({ segundoPlano: e.target.checked })} />
            <span>Al cerrar la ventana, seguir atendiendo a los celulares<small>Queda un ícono junto al reloj; desde ahí se sale.</small></span>
          </label>
          <label className="opcion">
            <input type="checkbox" checked={opciones.conWindows} onChange={(e) => void cambiar({ conWindows: e.target.checked })} />
            <span>Abrir con Windows, sin ventana<small>Así los celulares sincronizan aunque no abras FinanzLock.</small></span>
          </label>
        </>
      )}
      {vinculo && (
        <Ventana titulo="Vincular un celular" alCerrar={cancelar}>
          <ol className="pasos">
            <li>En el celular, abrí FinanzLock y andá a <strong>Más &gt; Sincronizar con la PC</strong>.</li>
            <li>Tocá <strong>Escanear el código</strong> y apuntá a este:</li>
          </ol>
          <img className="codigo-qr" alt="Código QR para vincular" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(vinculo.qr)}`} />
          <p className="texto">
            O tocá <strong>Escribir el código</strong> y poné la dirección <code>{vinculo.ips[0] ?? '(sin red)'}</code>
            {vinculo.ips.length > 1 && <> (o {vinculo.ips.slice(1).map((ip) => <code key={ip}>{ip}</code>)})</>} y el código{' '}
            <code className="codigo-grande">{vinculo.codigo}</code>
          </p>
          <p className="ayuda">
            El código vale 10 minutos. Si Windows pregunta por el firewall, permití el acceso en redes <strong>privadas</strong>.
          </p>
          <div className="acciones">
            <button type="button" className="boton secundario" onClick={cancelar}>Cancelar</button>
          </div>
        </Ventana>
      )}
    </section>
  )
}

/** En el celular: vincularse a una PC y ver cómo va la sincronización. */
export function SeccionPC({ celular }: { celular: LadoCelular }) {
  const { avisar } = useApp()
  const [estado, setEstado] = useState<EstadoVinculo | null | undefined>(undefined)
  const [manual, setManual] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [confirmar, setConfirmar] = useState<(() => Promise<void>) | null>(null)

  const leer = useCallback(() => void celular.vinculo().then(setEstado), [celular])
  useEffect(leer, [leer])

  async function vincularCon(datos: Parameters<LadoCelular['vincular']>[0]) {
    setOcupado(true)
    setError('')
    try {
      await celular.vincular(datos)
      setManual(false)
      avisar('Vinculado con la PC')
      leer()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo vincular.')
    } finally {
      setOcupado(false)
    }
  }
  async function escanear() {
    setError('')
    try {
      const texto = await celular.escanear()
      if (texto) await vincularCon({ qr: texto })
      else setManual(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo usar la cámara.')
    }
  }
  async function sincronizar() {
    setOcupado(true)
    await celular.sincronizar()
    setOcupado(false)
    leer()
  }

  if (estado === undefined) return null
  return (
    <section className="tarjeta">
      <h2>Sincronizar con la PC</h2>
      {estado ? (
        <>
          <p className="texto">
            Vinculado con <strong>{estado.pc}</strong>. Se sincroniza cuando el celular y la PC están en la misma red de wifi
            y FinanzLock está abierto en la PC. Última vez: {hace(estado.ultima)}.
          </p>
          {estado.error && <Alerta>{estado.error}</Alerta>}
          <div className="acciones">
            <button type="button" className="boton" disabled={ocupado} onClick={() => void sincronizar()}>
              {ocupado ? 'Sincronizando…' : 'Sincronizar ahora'}
            </button>
            <button type="button" className="boton secundario" onClick={() => setConfirmar(() => async () => {
              await celular.desvincular()
              avisar('Desvinculado de la PC')
              leer()
            })}>Desvincular</button>
            <button type="button" className="boton secundario" onClick={() => setManual(true)}>Cambió la dirección de la PC</button>
          </div>
        </>
      ) : (
        <>
          <p className="texto">
            Vinculá este celular con FinanzLock en tu PC para ver y anotar lo mismo en los dos. En la PC, andá a{' '}
            <strong>Ajustes &gt; Celulares &gt; Vincular un celular</strong>. Los datos de la PC reemplazan a los de este
            celular (si la PC no tiene datos, se le mandan los de acá).
          </p>
          <div className="acciones">
            <button type="button" className="boton" disabled={ocupado} onClick={() => void escanear()}>Escanear el código</button>
            <button type="button" className="boton secundario" disabled={ocupado} onClick={() => setManual(true)}>Escribir el código</button>
          </div>
        </>
      )}
      {error && !manual && <p className="ayuda error" role="alert">{error}</p>}
      {manual && (
        <CodigoManual ocupado={ocupado} error={error} alCerrar={() => { setManual(false); setError('') }}
          alEnviar={(direccion, codigo) => void vincularCon({ direccion, codigo })} />
      )}
      {confirmar && (
        <Ventana titulo="¿Desvincular de la PC?" alCerrar={() => setConfirmar(null)}>
          <p className="texto">Los datos quedan en este celular tal como están, pero dejan de sincronizarse con la PC.</p>
          <div className="acciones">
            <button type="button" className="boton secundario" onClick={() => setConfirmar(null)}>Cancelar</button>
            <button type="button" className="boton peligro" onClick={() => { void confirmar(); setConfirmar(null) }}>Desvincular</button>
          </div>
        </Ventana>
      )}
    </section>
  )
}

function CodigoManual({ ocupado, error, alCerrar, alEnviar }: {
  ocupado: boolean
  error: string
  alCerrar(): void
  alEnviar(direccion: string, codigo: string): void
}) {
  const [direccion, setDireccion] = useState('')
  const [codigo, setCodigo] = useState('')
  return (
    <Ventana titulo="Escribir el código" alCerrar={ocupado ? () => {} : alCerrar}>
      <Formulario alEnviar={() => alEnviar(direccion, codigo)}>
        <p className="texto">En la PC: <strong>Ajustes &gt; Celulares &gt; Vincular un celular</strong>. Copiá lo que muestra.</p>
        <Campo etiqueta="Dirección de la PC">
          {(id) => <input id={id} name="direccion" inputMode="decimal" autoComplete="off" placeholder="192.168.0.10"
            value={direccion} disabled={ocupado} onChange={(e) => setDireccion(e.target.value)} />}
        </Campo>
        <Campo etiqueta="Código">
          {(id) => <input id={id} name="codigo" autoComplete="off" autoCapitalize="characters" placeholder="ABCDE-23456"
            value={codigo} disabled={ocupado} onChange={(e) => setCodigo(e.target.value.toUpperCase())} />}
        </Campo>
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <div className="acciones">
          <button type="button" className="boton secundario" onClick={alCerrar} disabled={ocupado}>Cancelar</button>
          <button type="submit" className="boton" disabled={ocupado || !direccion || codigo.replace(/[^0-9A-Z]/gi, '').length !== 10}>
            {ocupado ? 'Vinculando…' : 'Vincular'}
          </button>
        </div>
      </Formulario>
    </Ventana>
  )
}
