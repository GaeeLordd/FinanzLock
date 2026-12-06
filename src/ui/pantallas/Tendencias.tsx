import { useEffect, useState } from 'react'
import { compararConAnterior, ultimosMeses } from '../../dominio/analisis.ts'
import { nombreCategoria } from '../../dominio/categorias.ts'
import { convertir } from '../../dominio/dinero.ts'
import { nombreMes, sumarMeses } from '../../dominio/fechas.ts'
import { formatearTotal, SelectorMes } from '../componentes.tsx'
import { useApp } from '../contexto.tsx'

const CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export function Tendencias() {
  const { datos, mes, principal, repo } = useApp()
  const [cantidad, setCantidad] = useState(6)
  // Los meses viejos no están cargados de entrada: se traen al abrir esta pantalla.
  useEffect(() => repo.verDesde(sumarMeses(mes, -cantidad)), [repo, mes, cantidad])

  const meses = ultimosMeses(datos, mes, cantidad).map((r) => {
    const en = (n: number) => convertir(n, r.moneda, principal, r.cambio)
    return { mes: r.mes, gastos: en(r.totalGastos), ingresos: en(r.ingresos) }
  })
  const mayor = Math.max(1, ...meses.map((m) => Math.max(m.gastos, m.ingresos)))
  const ver = (n: number) => formatearTotal(n, principal)
  // Los meses de antes de empezar a usar la app (sin ingresos ni gastos) no cuentan para el promedio.
  const conDatos = meses.filter((m) => m.gastos > 0 || m.ingresos > 0)
  const promedio = conDatos.length ? Math.round(conDatos.reduce((t, m) => t + m.gastos, 0) / conDatos.length) : 0
  const comparacion = compararConAnterior(datos, mes, principal)
  const variacion = (v: number | null) =>
    v === null ? 'nuevo' : `${v > 0 ? '+' : ''}${String(Math.round(v / 10)).replace('.', ',')} %`

  return (
    <>
      <h1>Tendencias</h1>
      <SelectorMes />
      <section className="tarjeta">
        <div className="encabezado">
          <h2>Gastos de los últimos meses</h2>
          <div className="segmentos" role="group" aria-label="Cantidad de meses">
            {[6, 12].map((n) => (
              <button key={n} type="button" aria-pressed={cantidad === n} onClick={() => setCantidad(n)}>{n} meses</button>
            ))}
          </div>
        </div>
        <div className="columnas-mes" aria-hidden="true">
          {meses.map((m) => (
            <div key={m.mes} className={m.mes === mes ? 'actual' : undefined} title={`${nombreMes(m.mes)}: ${ver(m.gastos)}`}>
              <span className="pilas">
                <span className="ingreso" style={{ height: `${(m.ingresos / mayor) * 100}%` }} />
                <span className="gasto" style={{ height: `${(m.gastos / mayor) * 100}%` }} />
              </span>
              <small>{CORTO[Number(m.mes.slice(5)) - 1]}</small>
            </div>
          ))}
        </div>
        <p className="leyenda-mini" aria-hidden="true"><i className="gasto" />Gastos <i className="ingreso" />Ingresos</p>
        <table className="leyenda">
          <caption className="oculto">Gastos e ingresos por mes</caption>
          <thead className="oculto"><tr><th>Mes</th><th>Gastos</th><th>Ingresos</th></tr></thead>
          <tbody>
            {[...meses].reverse().map((m) => (
              <tr key={m.mes}>
                <th scope="row" className="nombre">{nombreMes(m.mes)}</th>
                <td>{ver(m.gastos)}</td>
                <td className="equivale">{ver(m.ingresos)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {conDatos.length > 1 && (
          <p className="texto">Promedio de gastos: <strong>{ver(promedio)}</strong> por mes ({conDatos.length} meses con datos).</p>
        )}
      </section>
      <section className="tarjeta">
        <h2 className="nombre">{nombreMes(mes)} contra {nombreMes(sumarMeses(mes, -1))}</h2>
        {comparacion.length === 0 ? <p className="vacio">No hay gastos en ninguno de los dos meses.</p> : (
          <table className="leyenda comparacion">
            <thead>
              <tr><th>Categoría</th><td>Este mes</td><td>Anterior</td><td>Cambio</td></tr>
            </thead>
            <tbody>
              {comparacion.map((c) => (
                <tr key={c.categoriaId}>
                  <th scope="row">{nombreCategoria(datos, c.categoriaId)}</th>
                  <td>{ver(c.este)}</td>
                  <td>{ver(c.anterior)}</td>
                  <td className={c.variacion !== null && c.variacion > 0 ? 'sube' : 'baja'}>{variacion(c.variacion)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}
