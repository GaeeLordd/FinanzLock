import { useEffect, useState } from 'react'
import { pedirCotizaciones } from '../../datos/dolar.ts'
import { configurar, elegirDolar } from '../../dominio/acciones.ts'
import { formatear, leerMonto, montoParaEditar } from '../../dominio/dinero.ts'
import type { CasaDolar, Cotizacion } from '../../dominio/dolar.ts'
import { NOMBRES_DOLAR } from '../../dominio/dolar.ts'
import type { Moneda } from '../../dominio/tipos.ts'
import { opsImportar, leerCopia } from '../../dominio/respaldo.ts'
import { Campo, CampoMonto, dineroDe, Formulario } from '../componentes.tsx'
import type { ValorMonto } from '../componentes.tsx'
import { useApp } from '../contexto.tsx'

/** Monto inicial de ahorro, en la moneda pedida: en pesos se redondea a miles. */
function sugerido(usd: number, moneda: Moneda, cambio: number): string {
  if (moneda === 'USD') return String(usd)
  const pesos = cambio > 0 ? Math.round((usd * cambio) / 100 / 1000) * 1000 : usd * 1000
  return montoParaEditar(pesos * 100)
}

/** Los dólares que se ofrecen al empezar; el resto se puede elegir después en Tipo de cambio. */
const SUGERIDOS: CasaDolar[] = ['oficial', 'blue', 'bolsa']

/** Primer inicio: pide el tipo de cambio y confirma sueldo y ahorro. */
export function PrimerInicio() {
  const { mesActual, hacer, repo, avisar } = useApp()
  const [cambio, setCambio] = useState('')
  const [hoy, setHoy] = useState<Cotizacion[]>([])
  // Si se elige un valor de internet, ese dólar queda actualizándose solo.
  const [casa, setCasa] = useState<CasaDolar | null>(null)
  useEffect(() => {
    let activo = true
    pedirCotizaciones().then(
      (x) => { if (activo) setHoy(SUGERIDOS.flatMap((c) => x.filter((y) => y.casa === c))) },
      () => {},
    )
    return () => { activo = false }
  }, [])
  const [sueldo, setSueldo] = useState<ValorMonto>({ texto: '800', moneda: 'USD' })
  const [minimo, setMinimo] = useState<ValorMonto>({ texto: '100', moneda: 'USD' })
  const [meta, setMeta] = useState<ValorMonto>({ texto: '200', moneda: 'USD' })
  // Hasta que se elija a mano, el ahorro va en la misma moneda que el sueldo.
  const [planElegido, setPlanElegido] = useState(false)
  const [error, setError] = useState('')
  const valorDolar = leerMonto(cambio) ?? 0

  /** Pasa mínimo y meta a otra moneda. Los montos que nadie tocó se convierten; los escritos a mano se dejan. */
  function monedaPlan(m: Moneda) {
    const pasar = (v: ValorMonto, usd: number): ValorMonto =>
      v.moneda === m ? v : { moneda: m, texto: v.texto === sugerido(usd, v.moneda, valorDolar) ? sugerido(usd, m, valorDolar) : v.texto }
    setMinimo((v) => pasar(v, 100))
    setMeta((v) => pasar(v, 200))
  }

  function guardar() {
    const c = leerMonto(cambio)
    const s = dineroDe(sueldo, true)
    const a = dineroDe(minimo, true)
    const b = dineroDe(meta, true)
    if (!c) return setError('Escribí cuántos pesos cuesta un dólar, por ejemplo 1500.')
    if (!s || !a || !b) return setError('Revisá los montos.')
    if (a.monto > b.monto) return setError('La meta tiene que ser igual o mayor que el mínimo.')
    hacer([
      ...configurar(mesActual, { cambio: c, sueldo: s, minimo: a.monto, meta: b.monto, monedaPlan: a.moneda }),
      ...(casa ? elegirDolar(casa) : []),
    ])
  }

  async function importar(archivo: File | undefined) {
    if (!archivo) return
    const l = leerCopia(await archivo.text())
    if (!l.ok) return avisar(l.error, true)
    const { estado } = await repo.leerTodo()
    hacer(opsImportar(estado, l.estado, false), 'Copia importada')
  }

  return (
    <main className="centrada">
      <h1>Para empezar</h1>
      <Formulario className="tarjeta" alEnviar={guardar}>
        <Campo etiqueta="¿A cuánto está el dólar hoy?" ayuda="En pesos. Lo podés actualizar cuando quieras.">
          {(id) => <input id={id} name="cambio" type="text" inputMode="decimal" autoComplete="off" placeholder="1500" autoFocus
            value={cambio} onChange={(e) => { setCambio(e.target.value); setCasa(null) }} />}
        </Campo>
        {hoy.length > 0 && (
          <fieldset className="campo fichas">
            <legend>O tocá el valor de hoy y se actualiza solo</legend>
            <div>
              {hoy.map((c) => (
                <label className="ficha" key={c.casa}>
                  <input type="radio" name="dolar-de-hoy" checked={casa === c.casa}
                    onChange={() => { setCasa(c.casa); setCambio(montoParaEditar(c.venta)) }} />
                  <span>{NOMBRES_DOLAR[c.casa]} · {formatear(c.venta, 'ARS')}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <CampoMonto etiqueta="Sueldo por mes" valor={sueldo} permiteCero cambio={valorDolar}
          alCambiar={(v) => { setSueldo(v); if (!planElegido) monedaPlan(v.moneda) }} />
        <CampoMonto etiqueta="Ahorro mínimo por mes" valor={minimo} permiteCero cambio={valorDolar}
          alCambiar={(v) => { if (v.moneda !== minimo.moneda) { setPlanElegido(true); monedaPlan(v.moneda) } else setMinimo(v) }} />
        <CampoMonto etiqueta="Meta ideal de ahorro" valor={meta} permiteCero cambio={valorDolar}
          alCambiar={(v) => { if (v.moneda !== meta.moneda) { setPlanElegido(true); monedaPlan(v.moneda) } else setMeta(v) }} />
        {minimo.moneda === 'ARS' && (
          <p className="texto">El ahorro en pesos se pasa a dólares con el dólar que elegiste arriba.</p>
        )}
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <button type="submit" className="boton">Empezar</button>
        <label className="enlace">
          Ya tengo una copia de seguridad
          <input type="file" accept=".json,application/json" hidden onChange={(e) => void importar(e.target.files?.[0])} />
        </label>
      </Formulario>
    </main>
  )
}
