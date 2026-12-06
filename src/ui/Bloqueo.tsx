import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Plataforma } from '../datos/plataforma.ts'
import { crearRepositorioPlataforma, iniciar } from '../datos/plataforma.ts'
import type { Repositorio } from '../datos/repositorio.ts'
import { revisarAlAbrir, useErrorActualizacion } from './actualizacion.ts'
import { Portada } from './Portada.tsx'

type Fase =
  | { f: 'buscando' }
  | { f: 'pin'; crear: boolean }
  | { f: 'abriendo' }
  | { f: 'listo'; repo: Repositorio }
  | { f: 'error'; texto: string }

/** Al abrir: busca actualizaciones, pide el PIN (o lo crea la primera vez) y recién ahí carga los datos. */
export function ConPin({ api, children }: { api: Plataforma; children: (repo: Repositorio) => ReactNode }) {
  const [fase, setFase] = useState<Fase>({ f: 'buscando' })
  const empezado = useRef(false)

  useEffect(() => {
    if (empezado.current) return
    empezado.current = true
    void (async () => {
      await revisarAlAbrir()
      const { pin } = await iniciar(api)
      setFase({ f: 'pin', crear: pin === 'crear' })
    })().catch(() => setFase({ f: 'error', texto: 'No se pudo abrir FinanzLock. Cerrala y volvé a abrirla.' }))
  }, [api])

  async function abrir() {
    setFase({ f: 'abriendo' })
    try {
      setFase({ f: 'listo', repo: crearRepositorioPlataforma(api, await api.leerDatos()) })
    } catch {
      setFase({ f: 'error', texto: 'No se pudieron leer tus datos. Revisá el archivo finanzas.json en la carpeta de datos.' })
    }
  }

  if (fase.f === 'buscando') return <Portada estado="Buscando actualizaciones…" />
  if (fase.f === 'abriendo') return <Portada estado="Abriendo tus datos…" />
  if (fase.f === 'error') return <Portada><p className="portada-texto" role="alert">{fase.texto}</p></Portada>
  if (fase.f === 'pin') return <PedirPin api={api} crear={fase.crear} alEntrar={() => void abrir()} />
  return children(fase.repo)
}

const soloNumeros = (s: string) => s.replace(/\D/g, '').slice(0, 8)

function PedirPin({ api, crear, alEntrar }: { api: Plataforma; crear: boolean; alEntrar(): void }) {
  const [pin, setPin] = useState('')
  const [repetido, setRepetido] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [esperar, setEsperar] = useState(0)
  const errorActualizacion = useErrorActualizacion()
  const campo = useRef<HTMLInputElement>(null)

  // Cuenta regresiva después de demasiados intentos.
  useEffect(() => {
    if (!esperar) return
    const t = setTimeout(() => setEsperar(esperar - 1), 1000)
    return () => clearTimeout(t)
  }, [esperar])

  async function enviar() {
    if (pin.length < 4) return setMensaje('El PIN tiene de 4 a 8 números.')
    if (crear && pin !== repetido) return setMensaje('Los dos PIN no coinciden.')
    setOcupado(true)
    setMensaje('')
    try {
      if (crear) {
        await api.crearPin(pin)
        return alEntrar()
      }
      const r = await api.probarPin(pin)
      if (r.ok) return alEntrar()
      setPin('')
      if (r.esperar) setEsperar(r.esperar)
      setMensaje(r.esperar ? 'Demasiados intentos.' : r.quedan === 1 ? 'PIN incorrecto. Queda 1 intento antes de tener que esperar.' : 'PIN incorrecto.')
      campo.current?.focus()
    } catch {
      setMensaje('No se pudo comprobar el PIN. Probá de nuevo.')
    } finally {
      setOcupado(false)
    }
  }

  const bloqueado = ocupado || esperar > 0
  return (
    <Portada>
      <form className="portada-pin" onSubmit={(e) => { e.preventDefault(); void enviar() }}>
        <p className="portada-texto">
          {crear ? 'Elegí un PIN de 4 a 8 números. Lo vas a usar cada vez que abras FinanzLock.' : 'Ingresá tu PIN'}
        </p>
        <label className="oculto" htmlFor="pin">PIN</label>
        <input id="pin" ref={campo} type="password" inputMode="numeric" autoComplete="off" autoFocus
          value={pin} disabled={bloqueado} onChange={(e) => setPin(soloNumeros(e.target.value))} />
        {crear && (
          <>
            <label className="portada-etiqueta" htmlFor="pin2">Repetilo</label>
            <input id="pin2" type="password" inputMode="numeric" autoComplete="off"
              value={repetido} disabled={bloqueado} onChange={(e) => setRepetido(soloNumeros(e.target.value))} />
          </>
        )}
        <p className="portada-error" role="alert">
          {esperar ? `Demasiados intentos. Esperá ${esperar} s.` : mensaje}
        </p>
        <div className="portada-acciones">
          <button type="submit" className="portada-boton" disabled={bloqueado || pin.length < 4 || (crear && !repetido)}>
            {crear ? 'Crear PIN' : 'Entrar'}
          </button>
        </div>
        {crear && <p className="portada-nota">Si lo olvidás, tus datos no se pierden: ver «Olvidé el PIN» en el README.</p>}
        {errorActualizacion && <p className="portada-nota">No se pudo actualizar ({errorActualizacion}). Se abrió la versión anterior.</p>}
      </form>
    </Portada>
  )
}
