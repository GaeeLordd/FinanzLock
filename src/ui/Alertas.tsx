import { AVISO_PRESUPUESTO, presupuestos } from '../dominio/analisis.ts'
import { convertir, porcentaje } from '../dominio/dinero.ts'
import type { ResumenMes } from '../dominio/resumen.ts'
import { vigenteEn } from '../dominio/vigencia.ts'
import { Alerta, formatearTotal } from './componentes.tsx'
import { useApp } from './contexto.tsx'

/** Avisos del mes: exceso de gastos y ahorro por debajo del mínimo (Inicio y Ahorro) y topes por categoría (solo Inicio). */
export function Alertas({ r, conTopes = false }: { r: ResumenMes; conTopes?: boolean }) {
  const { datos, principal } = useApp()
  // Los avisos van en la moneda del plan de ahorro: es la cifra que la persona tiene en la cabeza.
  const en = vigenteEn(datos.planes, r.mes)?.moneda ?? principal
  const ver = (n: number) => formatearTotal(convertir(n, r.moneda, en, r.cambio), en)
  const topes = conTopes ? presupuestos(datos, r) : []
  const pasadas = topes.filter((p) => p.uso >= 1000)
  const cerca = topes.filter((p) => p.uso >= AVISO_PRESUPUESTO && p.uso < 1000)
  const detalle = (p: (typeof topes)[number]) => `${p.nombre} (${ver(p.gastado)} de ${ver(p.tope)})`
  return (
    <>
      {r.exceso > 0 && (
        <Alerta tipo="grave">
          <strong>Te pasaste {ver(r.exceso)}.</strong>{' '}
          {r.ahorro > 0 && `El ahorro baja ${ver(r.afectaAhorro)}: de ${ver(r.ahorro)} a ${ver(r.ahorroPosible)}. `}
          {r.deficit > 0 && `Faltan ${ver(r.deficit)} para cubrir los gastos.`}
        </Alerta>
      )}
      {r.faltaParaMinimo > 0 && (
        <Alerta>
          Faltan <strong>{ver(r.faltaParaMinimo)}</strong> para llegar al ahorro mínimo de {ver(r.minimo)}.
        </Alerta>
      )}
      {r.faltaParaMinimo === 0 && r.ahorroPosible < r.minimo && (
        <Alerta>
          Con este exceso quedás <strong>{ver(r.minimo - r.ahorroPosible)}</strong> por debajo del ahorro mínimo de {ver(r.minimo)}.
        </Alerta>
      )}
      {pasadas.length > 0 && (
        <Alerta tipo="grave">
          <strong>Pasaste el tope de {pasadas.length === 1 ? 'una categoría' : `${pasadas.length} categorías`}:</strong>{' '}
          {pasadas.map(detalle).join(', ')}.
        </Alerta>
      )}
      {cerca.length > 0 && (
        <Alerta>
          Cerca del tope: {cerca.map((p) => `${detalle(p)}, ${porcentaje(p.gastado, p.tope)}`).join('; ')}.
        </Alerta>
      )}
    </>
  )
}
