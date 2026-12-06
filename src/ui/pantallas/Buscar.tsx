import { useDeferredValue, useEffect, useState } from 'react'
import { buscarGastos } from '../../dominio/analisis.ts'
import type { Filtro } from '../../dominio/analisis.ts'
import { nombreCategoria, ordenadas } from '../../dominio/categorias.ts'
import { convertir, formatear } from '../../dominio/dinero.ts'
import { esFecha, mesDe, nombreFecha, sumarMeses } from '../../dominio/fechas.ts'
import type { GastoPuntual } from '../../dominio/tipos.ts'
import { Campo, formatearTotal } from '../componentes.tsx'
import { useApp } from '../contexto.tsx'
import { EditarPuntual } from './Anotar.tsx'

/** Cuántos resultados se dibujan como máximo; el total suma todos. */
const MOSTRAR = 200

export function Buscar() {
  const { datos, hoy, principal, repo } = useApp()
  const [filtro, setFiltro] = useState<Filtro>({
    texto: '', categoriaId: null, desde: `${sumarMeses(mesDe(hoy), -2)}-01`, hasta: hoy,
  })
  const [editando, setEditando] = useState<GastoPuntual | null>(null)
  const texto = useDeferredValue(filtro.texto)
  const valido = esFecha(filtro.desde) && esFecha(filtro.hasta)
  // Para buscar más atrás hay que traer esos meses.
  useEffect(() => { if (esFecha(filtro.desde)) repo.verDesde(mesDe(filtro.desde)) }, [repo, filtro.desde])

  const resultados = valido ? buscarGastos(datos, { ...filtro, texto }) : []
  const total = resultados.reduce((t, p) => t + convertir(p.monto, p.moneda, principal, p.cambio), 0)
  const cambiar = (x: Partial<Filtro>) => setFiltro({ ...filtro, ...x })

  return (
    <>
      <h1>Buscar gastos</h1>
      <section className="tarjeta">
        <form className="filtros" role="search" onSubmit={(e) => e.preventDefault()}>
          <Campo etiqueta="Qué buscás">
            {(id) => <input id={id} type="search" autoFocus value={filtro.texto} autoComplete="off" placeholder="Café, regalo, nafta…"
              onChange={(e) => cambiar({ texto: e.target.value })} />}
          </Campo>
          <div className="acciones">
            <Campo etiqueta="Desde">
              {(id) => <input id={id} type="date" value={filtro.desde} max={filtro.hasta} onChange={(e) => cambiar({ desde: e.target.value })} />}
            </Campo>
            <Campo etiqueta="Hasta">
              {(id) => <input id={id} type="date" value={filtro.hasta} min={filtro.desde} onChange={(e) => cambiar({ hasta: e.target.value })} />}
            </Campo>
          </div>
          <fieldset className="campo fichas">
            <legend>Categoría</legend>
            <div>
              {[null, ...ordenadas(datos.categorias).filter((c) => !c.archivada).map((c) => c.id)].map((id) => (
                <label key={id ?? 'todas'} className="ficha">
                  <input type="radio" name="categoria" checked={filtro.categoriaId === id} onChange={() => cambiar({ categoriaId: id })} />
                  <span>{id ? nombreCategoria(datos, id) : 'Todas'}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </form>
      </section>
      <section className="tarjeta">
        <div className="encabezado">
          <h2>{resultados.length === 1 ? '1 gasto' : `${resultados.length} gastos`}</h2>
          <span className="monto">{formatearTotal(total, principal)}</span>
        </div>
        {!valido && <p className="ayuda error">Revisá las fechas.</p>}
        {valido && resultados.length === 0 && <p className="vacio">No hay gastos anotados que coincidan.</p>}
        {resultados.length > 0 && (
          <ul className="lista">
            {resultados.slice(0, MOSTRAR).map((p) => (
              <li key={p.id}>
                <button type="button" className="fila" onClick={() => setEditando(p)}>
                  <span className="nombre">
                    {p.nombre || nombreCategoria(datos, p.categoriaId)}
                    <small>{nombreCategoria(datos, p.categoriaId)} · {nombreFecha(p.fecha)} {p.fecha.slice(0, 4)}</small>
                  </span>
                  <span className="monto">{formatear(p.monto, p.moneda)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {resultados.length > MOSTRAR && <p className="ayuda">Se muestran los {MOSTRAR} más nuevos. El total incluye todos.</p>}
      </section>
      {editando && <EditarPuntual p={editando} alCerrar={() => setEditando(null)} />}
    </>
  )
}
