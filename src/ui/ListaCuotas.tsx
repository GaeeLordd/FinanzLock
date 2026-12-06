import { marcarPagado } from '../dominio/acciones.ts'
import { nombreCategoria } from '../dominio/categorias.ts'
import { formatear } from '../dominio/dinero.ts'
import type { CuotaDelMes } from '../dominio/vigencia.ts'
import { Icono, Monto } from './componentes.tsx'
import { useApp } from './contexto.tsx'

/** Gastos mensuales con su tilde de pagado. Se usa en Inicio y en Mensuales. */
export function ListaCuotas({ cuotas, alElegir, alMarcar }: {
  cuotas: CuotaDelMes[]
  alElegir(c: CuotaDelMes): void
  alMarcar?(c: CuotaDelMes): void
}) {
  const { datos, mes, hacer } = useApp()
  const marcar = (c: CuotaDelMes, pagado: boolean) => {
    alMarcar?.(c)
    hacer(
      marcarPagado(c.gastoId, mes, pagado),
      pagado ? `${c.nombre} pagado: −${formatear(c.monto, c.moneda)}` : `${c.nombre} sin pagar`,
    )
  }
  return (
    <ul className="lista">
      {cuotas.map((c) => (
        <li key={c.id}>
          <label className="marca">
            <input type="checkbox" checked={c.pagado} aria-label={`${c.nombre} pagado`} onChange={(e) => marcar(c, e.target.checked)} />
            <span><Icono n="listo" tam={18} /></span>
          </label>
          <button type="button" className="fila" onClick={() => alElegir(c)}>
            <span className={c.pagado ? 'nombre pagado' : 'nombre'}>
              {c.nombre}
              <small>
                {nombreCategoria(datos, c.categoriaId)}
                {c.plazo && ` · cuota ${c.plazo.numero} de ${c.plazo.total}`}
                {c.diaPago && ` · día ${c.diaPago}`}
                {c.pagado && ' · pagado'}
                {c.ajustada && ' · monto solo de este mes'}
              </small>
            </span>
            <Monto d={c} cambio={c.cambio} />
          </button>
        </li>
      ))}
    </ul>
  )
}
