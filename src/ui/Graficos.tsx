import { nombreCategoria } from '../dominio/categorias.ts'
import { AVISO_PRESUPUESTO, presupuestos } from '../dominio/analisis.ts'
import { porcentaje } from '../dominio/dinero.ts'
import { porcionesDona } from '../dominio/resumen.ts'
import type { ClavePorcion, ResumenMes } from '../dominio/resumen.ts'
import { useVer } from './componentes.tsx'
import { useApp } from './contexto.tsx'

// Gráficos dibujados a mano con SVG y CSS: no hace falta una librería de 430 KB para una dona y unas barras.

const PORCIONES: Record<ClavePorcion, { nombre: string; color: string }> = {
  mensuales: { nombre: 'Gastos mensuales', color: 'var(--serie-1)' },
  puntuales: { nombre: 'Gastos puntuales', color: 'var(--serie-2)' },
  ahorro: { nombre: 'Ahorro', color: 'var(--serie-3)' },
  libre: { nombre: 'Libre', color: 'var(--serie-4)' },
}

/** Separación entre porciones, en centésimas de la vuelta. */
const HUECO = 0.8

/** Dona: un círculo por porción, cada uno con su tramo de trazo. La vuelta mide 100 (pathLength). */
function Dona({ porciones }: { porciones: { clave: ClavePorcion; monto: number; color: string; titulo: string }[] }) {
  const total = porciones.reduce((t, p) => t + p.monto, 0)
  const visibles = porciones.filter((p) => p.monto > 0)
  const hueco = visibles.length > 1 ? HUECO : 0
  let inicio = 0
  return (
    <svg viewBox="0 0 42 42" className="dona-svg">
      {visibles.map((p) => {
        const largo = (p.monto / total) * 100
        const desde = inicio
        inicio += largo
        return (
          <circle key={p.clave} className="porcion" cx="21" cy="21" r="17" pathLength={100}
            style={{ stroke: p.color }}
            strokeDasharray={`${Math.max(0.01, largo - hueco)} ${100 - Math.max(0.01, largo - hueco)}`}
            strokeDashoffset={-desde}>
            <title>{p.titulo}</title>
          </circle>
        )
      })}
    </svg>
  )
}

export function Graficos({ r }: { r: ResumenMes }) {
  const { datos } = useApp()
  const ver = useVer(r).principal
  const porciones = porcionesDona(r).map(({ clave, monto }) => {
    const parte = porcentaje(monto, r.ingresos)
    return { ...PORCIONES[clave], clave, monto, parte, titulo: `${PORCIONES[clave].nombre}: ${ver(monto)} · ${parte}` }
  })
  const topes = presupuestos(datos, r)
  const categorias = r.porCategoria.map(({ categoriaId, monto }) => ({
    id: categoriaId, nombre: nombreCategoria(datos, categoriaId), monto, parte: porcentaje(monto, r.totalGastos),
    color: datos.categorias.find((c) => c.id === categoriaId)?.color ?? 'var(--serie-1)',
    presupuesto: topes.find((p) => p.categoriaId === categoriaId),
  }))
  const hayDona = porciones.some((p) => p.monto > 0)
  // La escala llega hasta el gasto o el tope más grande, para que la marca del tope entre en la barra.
  const mayor = Math.max(categorias[0]?.monto ?? 0, ...categorias.map((c) => c.presupuesto?.tope ?? 0))
  const ancho = (n: number) => `${mayor > 0 ? (n / mayor) * 100 : 0}%`

  return (
    <>
      <section className="tarjeta">
        <h2>En qué se reparten los ingresos</h2>
        {!hayDona ? <p className="vacio">Todavía no hay ingresos ni gastos en este mes.</p> : (
          <div className="dona">
            <div className="dona-dibujo" aria-hidden="true">
              <Dona porciones={porciones} />
              <div className="dona-centro"><small>Ingresos</small><strong>{ver(r.ingresos)}</strong></div>
            </div>
            <table className="leyenda">
              <caption className="oculto">Reparto de los ingresos del mes</caption>
              <tbody>
                {porciones.map((p) => (
                  <tr key={p.clave}>
                    <th scope="row"><i style={{ background: p.color }} />{p.nombre}</th>
                    <td>{ver(p.monto)}</td>
                    <td>{p.parte}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="tarjeta">
        <h2>Gastos por categoría</h2>
        {categorias.length === 0 ? <p className="vacio">No hay gastos en este mes.</p> : (
          <ul className="barras">
            {categorias.map((c) => {
              const p = c.presupuesto
              const estado = !p ? '' : p.uso >= 1000 ? ' pasada' : p.uso >= AVISO_PRESUPUESTO ? ' cerca' : ''
              return (
                <li key={c.id} className={estado || undefined}>
                  <span className="barra-texto">
                    <span className="barra-nombre">{c.nombre}</span>
                    <span className="barra-valor">
                      {ver(c.monto)} · {p ? `${porcentaje(p.gastado, p.tope)} de ${ver(p.tope)}` : c.parte}
                    </span>
                  </span>
                  <span className="barra" aria-hidden="true">
                    <span style={{ width: ancho(c.monto), background: c.color }} />
                    {p && <i className="tope" style={{ left: ancho(p.tope) }} />}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}
