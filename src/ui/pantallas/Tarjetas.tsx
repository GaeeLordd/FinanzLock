import { useState } from 'react'
import { borrarTarjeta, guardarTarjeta, nuevoId } from '../../dominio/acciones.ts'
import { convertir } from '../../dominio/dinero.ts'
import { nombreMes } from '../../dominio/fechas.ts'
import type { Tarjeta } from '../../dominio/tipos.ts'
import { Campo, Formulario, formatearTotal, useConfirmar, Ventana } from '../componentes.tsx'
import { useApp } from '../contexto.tsx'

export function Tarjetas() {
  const { datos, mesActual, principal } = useApp()
  const [ventana, setVentana] = useState<Tarjeta | 'nueva' | null>(null)
  // Lo que falta pagar de cada tarjeta, por mes de resumen. Cada gasto con el dólar del día en que se anotó.
  const aPagar = (t: Tarjeta) => {
    const meses = new Map<string, number>()
    for (const p of datos.puntuales)
      if (p.tarjetaId === t.id && p.mes >= mesActual)
        meses.set(p.mes, (meses.get(p.mes) ?? 0) + convertir(p.monto, p.moneda, principal, p.cambio))
    return [...meses].sort(([a], [b]) => a.localeCompare(b))
  }
  return (
    <>
      <h1>Tarjetas de crédito</h1>
      <section className="tarjeta">
        <p className="texto">
          Lo que compres con tarjeta cuenta en el mes en que pagás el resumen, no en el de la compra. Al anotar un gasto elegís con qué lo pagaste.
        </p>
        {datos.tarjetas.length === 0 ? <p className="vacio">Todavía no agregaste ninguna tarjeta.</p> : (
          <ul className="lista">
            {datos.tarjetas.map((t) => {
              const meses = aPagar(t)
              return (
                <li key={t.id}>
                  <button type="button" className="fila" onClick={() => setVentana(t)}>
                    <span className="nombre">
                      {t.nombre}
                      <small>Cierra el {t.cierre} · vence el {t.vencimiento}</small>
                      {meses.map(([m, total]) => (
                        <small key={m}>Resumen de {nombreMes(m)}: {formatearTotal(total, principal)}</small>
                      ))}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <button type="button" className="boton" onClick={() => setVentana('nueva')}>Agregar tarjeta</button>
      </section>
      {ventana && <EditarTarjeta t={ventana === 'nueva' ? null : ventana} alCerrar={() => setVentana(null)} />}
    </>
  )
}

const leerDia = (s: string) => {
  const n = Number(s.trim())
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null
}

function EditarTarjeta({ t, alCerrar }: { t: Tarjeta | null; alCerrar(): void }) {
  const { hacer } = useApp()
  const [nombre, setNombre] = useState(t?.nombre ?? '')
  const [cierre, setCierre] = useState(t ? String(t.cierre) : '')
  const [vencimiento, setVencimiento] = useState(t ? String(t.vencimiento) : '')
  const [error, setError] = useState('')
  const [confirmacion, confirmar] = useConfirmar()

  function guardar() {
    const n = nombre.trim()
    const c = leerDia(cierre)
    const v = leerDia(vencimiento)
    if (!n) return setError('Escribí un nombre, por ejemplo Visa.')
    if (!c || !v) return setError('Los días van del 1 al 31.')
    if (c === v) return setError('El cierre y el vencimiento no pueden ser el mismo día.')
    hacer(guardarTarjeta({ id: t?.id ?? nuevoId(), nombre: n, cierre: c, vencimiento: v }), t ? 'Tarjeta guardada' : `${n} agregada`)
    alCerrar()
  }

  const borrar = () =>
    t && confirmar({
      titulo: `¿Borrar ${t.nombre}?`,
      texto: 'Los gastos que ya anotaste con esta tarjeta quedan en el mes en que se pagan.',
      accion: 'Borrar',
      alAceptar: () => { hacer(borrarTarjeta(t.id), `${t.nombre} borrada`, guardarTarjeta(t)); alCerrar() },
    })

  return (
    <Ventana titulo={t ? t.nombre : 'Nueva tarjeta'} alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <Campo etiqueta="Nombre">
          {(id) => <input id={id} type="text" autoFocus={!t} maxLength={40} autoComplete="off" placeholder="Visa, Mastercard…"
            value={nombre} onChange={(e) => setNombre(e.target.value)} />}
        </Campo>
        <div className="acciones">
          <Campo etiqueta="Día de cierre">
            {(id) => <input id={id} type="text" inputMode="numeric" maxLength={2} placeholder="25" value={cierre}
              onChange={(e) => setCierre(e.target.value)} />}
          </Campo>
          <Campo etiqueta="Día de vencimiento">
            {(id) => <input id={id} type="text" inputMode="numeric" maxLength={2} placeholder="5" value={vencimiento}
              onChange={(e) => setVencimiento(e.target.value)} />}
          </Campo>
        </div>
        <p className="ayuda">Están en el resumen. Si vence antes del día de cierre, se entiende que es el mes siguiente.</p>
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <button type="submit" className="boton">Guardar</button>
        {t && <button type="button" className="boton peligro" onClick={borrar}>Borrar tarjeta</button>}
      </Formulario>
      {confirmacion}
    </Ventana>
  )
}
