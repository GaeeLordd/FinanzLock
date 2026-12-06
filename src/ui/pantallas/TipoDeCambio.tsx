import { useEffect, useState } from 'react'
import { pedirCotizaciones } from '../../datos/dolar.ts'
import { actualizarCambio, elegirDolar } from '../../dominio/acciones.ts'
import { formatear, leerMonto, montoParaEditar } from '../../dominio/dinero.ts'
import type { Cotizacion, ValorDolar } from '../../dominio/dolar.ts'
import { fuenteDe, NOMBRES_DOLAR, valorDe } from '../../dominio/dolar.ts'
import { nombreMes } from '../../dominio/fechas.ts'
import { MES_BASE } from '../../dominio/tipos.ts'
import { Alerta, Campo, Formulario } from '../componentes.tsx'
import { useApp } from '../contexto.tsx'

export function TipoDeCambio() {
  const { datos, cambio } = useApp()
  return (
    <>
      <h1>Tipo de cambio</h1>
      <DolarAutomatico />
      <CambioManual key={cambio} />
      <section className="tarjeta">
        <h2>Último valor de cada mes</h2>
        <ul className="lista">
          {datos.cambios.filter((c) => c.mes !== MES_BASE).sort((a, b) => b.mes.localeCompare(a.mes)).map((c) => (
            <li key={c.mes}><span className="fila"><span className="nombre">{nombreMes(c.mes)}</span>
              <span className="monto">{formatear(c.valor, 'ARS')}</span></span></li>
          ))}
        </ul>
      </section>
    </>
  )
}

function DolarAutomatico() {
  const { datos, mesActual, hacer, enLinea } = useApp()
  const [lista, setLista] = useState<Cotizacion[] | null>(null)
  const [falla, setFalla] = useState(false)
  useEffect(() => {
    let activo = true
    pedirCotizaciones().then(
      (x) => { if (activo) { setLista(x); setFalla(false) } },
      () => { if (activo) setFalla(true) },
    )
    return () => { activo = false }
  }, [enLinea])
  const elegida = lista?.find((c) => c.casa === datos.dolar)
  const valor = datos.valorDolar
  const elegir = (c: Cotizacion) =>
    hacer([...elegirDolar(c.casa, valor), ...actualizarCambio(mesActual, valorDe(c, valor))], `Dólar ${NOMBRES_DOLAR[c.casa]} automático`)
  const elegirValor = (v: ValorDolar) =>
    hacer(
      [...elegirDolar(datos.dolar, v), ...(elegida ? actualizarCambio(mesActual, valorDe(elegida, v)) : [])],
      v === 'promedio' ? 'Se usa el promedio entre compra y venta' : 'Se usa el valor de venta',
    )

  return (
    <section className="tarjeta">
      <h2>Actualizar solo</h2>
      <p className="texto">
        Elegí qué dólar usar. La app toma el valor de DolarApi (el MEP AL30, de CriptoYa) cuando la abrís y mientras la usás.
      </p>
      <fieldset className="campo fichas">
        <legend>Dólar</legend>
        <div>
          <label className="ficha">
            <input type="radio" name="dolar" checked={!datos.dolar} onChange={() => hacer(elegirDolar(null, valor), 'Tipo de cambio manual')} />
            <span>A mano</span>
          </label>
          {lista?.map((c) => (
            <label className="ficha" key={c.casa}>
              <input type="radio" name="dolar" checked={datos.dolar === c.casa} onChange={() => elegir(c)} />
              <span>{NOMBRES_DOLAR[c.casa]} · {formatear(valorDe(c, valor), 'ARS')}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="campo fichas">
        <legend>Qué valor usar</legend>
        <div>
          {([['venta', 'Venta'], ['promedio', 'Promedio entre compra y venta']] as const).map(([v, nombre]) => (
            <label className="ficha" key={v}>
              <input type="radio" name="valor-dolar" checked={valor === v} onChange={() => elegirValor(v)} />
              <span>{nombre}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="ayuda">
        {elegida?.compra != null
          ? `Hoy el ${NOMBRES_DOLAR[elegida.casa]} se compra a ${formatear(elegida.compra, 'ARS')} y se vende a ${formatear(elegida.venta, 'ARS')}: el promedio es ${formatear(valorDe(elegida, 'promedio'), 'ARS')}. `
          : ''}
        Venta es lo que cuesta comprar dólares; el promedio sirve si también vendés los tuyos.
      </p>
      {datos.dolar === 'mepal30' && (
        <p className="ayuda">
          El MEP AL30 es el que usan brokers como Cocos: se calcula con el precio del bono AL30 en pesos y en dólares. Es un solo
          precio, sin compra y venta, y cada broker le suma su margen, así que en tu cuenta puede variar unos pesos.
        </p>
      )}
      {!lista && !falla && <p className="texto">Consultando valores…</p>}
      {falla && (
        <Alerta>
          No se pudieron consultar los valores del dólar. {datos.dolar && `Sigue el último valor del dólar ${NOMBRES_DOLAR[datos.dolar]}.`}
        </Alerta>
      )}
      {lista && datos.dolar && !elegida && (
        <Alerta>
          {fuenteDe(datos.dolar)} no dio el dólar {NOMBRES_DOLAR[datos.dolar]} ahora. Sigue el último valor; se vuelve a probar solo.
        </Alerta>
      )}
      {elegida && !Number.isNaN(Date.parse(elegida.fecha)) && (
        <p className="texto">
          Valor del {new Date(elegida.fecha).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', hour12: false })}
        </p>
      )}
    </section>
  )
}

function CambioManual() {
  const { datos, cambio, mesActual, hacer } = useApp()
  const [texto, setTexto] = useState(montoParaEditar(cambio))
  const [error, setError] = useState('')
  function guardar() {
    const v = leerMonto(texto)
    if (!v) return setError('Escribí cuántos pesos cuesta un dólar, por ejemplo 1500.')
    setError('')
    // Si se carga a mano, deja de actualizarse solo: si no, se pisaría enseguida.
    hacer([...actualizarCambio(mesActual, v), ...(datos.dolar ? elegirDolar(null) : [])], 'Tipo de cambio actualizado')
  }
  return (
    <Formulario className="tarjeta" alEnviar={guardar}>
      <Campo etiqueta="Pesos por dólar">
        {(id) => <input id={id} type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off" value={texto}
          onChange={(e) => setTexto(e.target.value)} />}
      </Campo>
      <p className="texto">
        Se usa en los gastos que anotes desde ahora y en los gastos mensuales de {nombreMes(mesActual)}. Los gastos puntuales ya
        anotados y los meses anteriores no se recalculan.{datos.dolar && ' Si lo cambiás a mano, deja de actualizarse solo.'}
      </p>
      {error && <p className="ayuda error" role="alert">{error}</p>}
      <button type="submit" className="boton">Actualizar</button>
    </Formulario>
  )
}

// --- Respaldo ---------------------------------------------------------------------
