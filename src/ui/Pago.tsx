import { useId } from 'react'
import { nombreMes } from '../dominio/fechas.ts'
import { mesDePago } from '../dominio/tarjetas.ts'
import type { Fecha, Tarjeta } from '../dominio/tipos.ts'
import { useApp } from './contexto.tsx'

/** Cómo se pagó un gasto: en el momento o con una de las tarjetas. Si no hay tarjetas cargadas, no se muestra. */
export function SelectorPago({ valor, fecha, alCambiar, cuotas }: {
  valor: string | null
  fecha: Fecha
  alCambiar(id: string | null): void
  cuotas?: boolean
}) {
  const { datos } = useApp()
  const nombre = useId()
  if (!datos.tarjetas.length) return null
  const tarjeta = datos.tarjetas.find((t) => t.id === valor)
  const opciones: [string | null, string][] = [[null, 'Efectivo o débito'], ...datos.tarjetas.map((t): [string, string] => [t.id, t.nombre])]
  return (
    <fieldset className="campo fichas">
      <legend>Cómo lo pagaste</legend>
      <div>
        {opciones.map(([id, texto]) => (
          <label key={id ?? 'contado'} className="ficha">
            <input type="radio" name={nombre} checked={(valor ?? null) === id} onChange={() => alCambiar(id)} />
            <span>{texto}</span>
          </label>
        ))}
      </div>
      {tarjeta && (
        <p className="ayuda">
          {cuotas ? 'La primera cuota se paga' : 'Se paga'} con el resumen de {nombreMes(mesDePago(tarjeta, fecha))}
          {cuotas ? '.' : ': cuenta en ese mes.'}
        </p>
      )}
    </fieldset>
  )
}

export const tarjetaDe = (tarjetas: Tarjeta[], id: string | null | undefined) => tarjetas.find((t) => t.id === id) ?? null
