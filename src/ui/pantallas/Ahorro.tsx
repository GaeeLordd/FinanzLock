import { useState } from 'react'
import {
  ajustarAhorro, borrarDeposito, borrarMeta, cambiarPlan, depositar, editarDeposito, guardarMeta, nuevoId, registrarAhorro, restaurar,
  retirar,
} from '../../dominio/acciones.ts'
import { avanceMeta } from '../../dominio/analisis.ts'
import { convertir, formatear, leerMonto, montoParaEditar } from '../../dominio/dinero.ts'
import { esFecha, esMes, mesDe, nombreFecha, nombreMes } from '../../dominio/fechas.ts'
import { resumenMes } from '../../dominio/resumen.ts'
import type { Deposito, Dinero, Mes, Meta } from '../../dominio/tipos.ts'
import { vigenteEn } from '../../dominio/vigencia.ts'
import {
  Alerta, Campo, CampoMonto, dineroDe, Formulario, formatearTotal, Monto, SelectorMes, Total, useConfirmar, useVer, Ventana,
} from '../componentes.tsx'
import type { ValorMonto } from '../componentes.tsx'
import { useApp } from '../contexto.tsx'
import { Alertas } from '../Alertas.tsx'

export function Ahorro() {
  const { datos, mes, hacer } = useApp()
  const r = resumenMes(datos, mes)
  const ver = useVer(r)
  const plan = vigenteEn(datos.planes, mes)
  const { ARS: pesos, USD: dolares } = r.ahorroPorMoneda
  const [ventana, setVentana] = useState<'ajustar' | 'guardar' | 'sacar' | 'plan' | Deposito | null>(null)
  const cerrar = () => setVentana(null)
  const historial: (Dinero & { id: string; mes: Mes; fecha: string; cambio: number; deposito: Deposito | null })[] = [
    ...datos.depositos.map((x) => ({ ...x, deposito: x })),
    // Los registros de un monto por mes de la versión anterior.
    ...datos.meses.flatMap((m) =>
      m.ahorroReal ? [{ ...m.ahorroReal, id: m.mes, mes: m.mes, fecha: `${m.mes}-00`, deposito: null }] : []),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha))

  return (
    <>
      <h1>Ahorro</h1>
      <SelectorMes />
      <div className="columnas">
        <section className="tarjeta">
          <div className="encabezado">
            <div><h2>Total ahorrado</h2><p className="total"><Total monto={r.ahorroAcumulado} en={r} /></p></div>
            <div className="derecha"><h2>En {nombreMes(mes)}</h2><p className="total"><Total monto={r.ahorrado} en={r} /></p></div>
          </div>
          {pesos !== 0 && dolares !== 0 && (
            <dl className="detalle">
              <div><dt>En pesos</dt><dd>{formatearTotal(pesos, 'ARS')}</dd></div>
              <div><dt>En dólares</dt><dd>{formatearTotal(dolares, 'USD')}</dd></div>
            </dl>
          )}
          <div className="acciones">
            <button type="button" className="boton secundario" onClick={() => setVentana('sacar')} disabled={r.ahorroAcumulado <= 0}>
              Sacar del ahorro
            </button>
            <button type="button" className="boton" onClick={() => setVentana('guardar')}>Guardar en el ahorro</button>
          </div>
          {historial.length === 0 ? <p className="vacio">Todavía no guardaste nada.</p> : (
            <ul className="lista">
              {historial.map((x) => (
                <li key={x.id}>
                  {x.deposito ? (
                    <button type="button" className="fila" onClick={() => setVentana(x.deposito)}>
                      <span className="nombre">
                        {x.deposito.retiro ? (x.deposito.nombre ? `Sacado: ${x.deposito.nombre}` : 'Sacado') : 'Guardado'}
                        <small>
                          {nombreFecha(x.fecha)}
                          {x.moneda === 'USD' && ` · a ${formatear(x.cambio, 'ARS')}`}
                          {x.deposito.metaId && ` · ${datos.metas.find((m) => m.id === x.deposito!.metaId)?.nombre ?? 'Meta borrada'}`}
                        </small>
                      </span>
                      <Monto d={x.deposito.retiro ? { ...x, monto: -x.monto } : x} cambio={x.cambio} />
                    </button>
                  ) : (
                    <span className="fila"><span className="nombre">Ahorro de {nombreMes(x.mes)}</span><Monto d={x} cambio={x.cambio} /></span>
                  )}
                  <button type="button" className="enlace" aria-label={`Borrar ${formatear(x.monto, x.moneda)}`}
                    onClick={() => hacer(
                      x.deposito ? borrarDeposito(x.id) : registrarAhorro(x.mes, null, x.cambio),
                      x.deposito?.retiro ? `Borrado: sacaste ${formatear(x.monto, x.moneda)}` : `Borrado: guardaste ${formatear(x.monto, x.moneda)}`,
                      x.deposito ? restaurar('depositos', x.deposito) : registrarAhorro(x.mes, { monto: x.monto, moneda: x.moneda }, x.cambio),
                    )}>Borrar</button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Metas />

        <section className="tarjeta">
          <h2>Separar este mes</h2>
          <p className="total"><Total monto={r.ahorro} en={r} /></p>
          <dl className="detalle">
            <div><dt>Disponible después de los gastos mensuales</dt><dd>{ver.principal(r.disponible)}</dd></div>
            <div><dt>Ahorro sugerido</dt><dd>{ver.principal(r.ahorroSugerido)}</dd></div>
            <div><dt>Libre</dt><dd>{ver.principal(r.libre)}</dd></div>
            <div><dt>Libre restante</dt><dd>{ver.principal(r.libreRestante)}</dd></div>
          </dl>
          <Alertas r={r} />
          {r.ahorroAjustado !== null && <p className="texto">Lo ajustaste a mano en este mes.</p>}
          <div className="acciones">
            {r.ahorroAjustado !== null && (
              <button type="button" className="boton secundario" onClick={() => hacer(ajustarAhorro(mes, null), 'Volvió al ahorro sugerido')}>
                Volver al sugerido
              </button>
            )}
            <button type="button" className="boton" onClick={() => setVentana('ajustar')}>Ajustar este mes</button>
          </div>
        </section>

        <section className="tarjeta">
          <h2>Mi plan</h2>
          <dl className="detalle">
            <div><dt>Mínimo por mes</dt><dd>{plan ? <Monto d={{ monto: plan.minimo, moneda: plan.moneda }} cambio={r.cambio} /> : '—'}</dd></div>
            <div><dt>Meta ideal</dt><dd>{plan ? <Monto d={{ monto: plan.meta, moneda: plan.moneda }} cambio={r.cambio} /> : '—'}</dd></div>
          </dl>
          {plan && plan.moneda !== r.moneda && (
            <p className="texto">
              {plan.moneda === 'ARS' ? 'En pesos: cada mes se pasa a dólares' : 'En dólares: cada mes se pasa a pesos'} con el dólar de ese mes.
            </p>
          )}
          <button type="button" className="boton secundario" onClick={() => setVentana('plan')}>Cambiar mínimo y meta</button>
        </section>
      </div>
      {ventana === 'ajustar' && <Ajustar alCerrar={cerrar} />}
      {ventana === 'guardar' && <Depositar alCerrar={cerrar} />}
      {ventana === 'sacar' && <Depositar sacar alCerrar={cerrar} />}
      {ventana && typeof ventana === 'object' && <Depositar x={ventana} sacar={ventana.retiro} alCerrar={cerrar} />}
      {ventana === 'plan' && <EditarPlan alCerrar={cerrar} />}
    </>
  )
}

function Metas() {
  const { datos, mesActual, cambio } = useApp()
  const [ventana, setVentana] = useState<Meta | 'nueva' | null>(null)
  return (
    <section className="tarjeta">
      <h2>Metas</h2>
      {datos.metas.length === 0 ? (
        <p className="texto">Ponele nombre a lo que querés juntar (un viaje, el auto) y elegí la meta al guardar en el ahorro.</p>
      ) : (
        <ul className="metas">
          {datos.metas.map((m) => {
            const a = avanceMeta(datos, m, mesActual, cambio)
            return (
              <li key={m.id}>
                <button type="button" className="fila" onClick={() => setVentana(m)}>
                  <span className="nombre">
                    {m.nombre}
                    <small>
                      {formatear(a.juntado, m.moneda)} de {formatear(m.monto, m.moneda)}
                      {a.avance >= 1000 ? ' · ¡Llegaste!' : m.hasta ? ` · para ${nombreMes(m.hasta)}` : ''}
                    </small>
                  </span>
                  <span className="monto">{String(a.avance / 10).replace('.', ',')} %</span>
                </button>
                <span className="progreso" role="progressbar" aria-label={`Avance de ${m.nombre}`}
                  aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(a.avance / 10)}>
                  <span style={{ width: `${a.avance / 10}%` }} />
                </span>
                {a.falta > 0 && a.porMes !== null && (
                  <p className="ayuda">
                    Faltan {formatear(a.falta, m.moneda)}: {a.meses === 1 ? 'todo este mes' : `${formatear(a.porMes, m.moneda)} por mes durante ${a.meses} meses`}.
                  </p>
                )}
                {a.falta > 0 && m.hasta && a.meses === null && (
                  <p className="ayuda error">Pasó {nombreMes(m.hasta)} y faltan {formatear(a.falta, m.moneda)}.</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <button type="button" className="boton secundario" onClick={() => setVentana('nueva')}>Nueva meta</button>
      {ventana && <EditarMeta m={ventana === 'nueva' ? null : ventana} alCerrar={() => setVentana(null)} />}
    </section>
  )
}

function EditarMeta({ m, alCerrar }: { m: Meta | null; alCerrar(): void }) {
  const { datos, mes, hacer } = useApp()
  const [nombre, setNombre] = useState(m?.nombre ?? '')
  const [monto, setMonto] = useState<ValorMonto>({
    texto: m ? montoParaEditar(m.monto) : '', moneda: m?.moneda ?? vigenteEn(datos.planes, mes)?.moneda ?? 'USD',
  })
  const [hasta, setHasta] = useState(m?.hasta ?? '')
  const [error, setError] = useState('')
  const [confirmacion, confirmar] = useConfirmar()
  function guardar() {
    const d = dineroDe(monto)
    if (!nombre.trim()) return setError('Escribí un nombre, por ejemplo Viaje.')
    if (!d) return setError('Revisá el monto.')
    if (hasta && !esMes(hasta)) return setError('Revisá el mes, o dejalo vacío.')
    hacer(guardarMeta({ id: m?.id ?? nuevoId(), nombre, ...d, hasta: hasta || null, creado: m?.creado ?? Date.now() }),
      m ? 'Meta guardada' : 'Meta creada')
    alCerrar()
  }
  const borrar = () =>
    m && confirmar({
      titulo: `¿Borrar la meta ${m.nombre}?`,
      texto: 'La plata que guardaste para esta meta sigue en el ahorro.',
      accion: 'Borrar',
      alAceptar: () => { hacer(borrarMeta(m.id), `Meta borrada: ${m.nombre}`, guardarMeta(m)); alCerrar() },
    })
  return (
    <Ventana titulo={m ? m.nombre : 'Nueva meta'} alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <Campo etiqueta="Nombre">
          {(id) => <input id={id} type="text" autoFocus={!m} value={nombre} maxLength={60} autoComplete="off"
            placeholder="Viaje, auto, fondo de emergencia…" onChange={(e) => setNombre(e.target.value)} />}
        </Campo>
        <CampoMonto etiqueta="Cuánto querés juntar" valor={monto} alCambiar={setMonto} />
        <Campo etiqueta="Para cuándo (opcional)" ayuda="Con un mes, te dice cuánto guardar por mes para llegar.">
          {(id) => <input id={id} type="month" value={hasta} placeholder="AAAA-MM" onChange={(e) => setHasta(e.target.value)} />}
        </Campo>
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <button type="submit" className="boton">Guardar</button>
        {m && <button type="button" className="boton peligro" onClick={borrar}>Borrar meta</button>}
      </Formulario>
      {confirmacion}
    </Ventana>
  )
}

/** Pesos sin centavos, para no proponer montos como 152.347,82. */
const redondearPesos = (centavos: number) => Math.round(centavos / 100) * 100

function Ajustar({ alCerrar }: { alCerrar(): void }) {
  const { datos, mes, hacer } = useApp()
  const r = resumenMes(datos, mes)
  const ver = useVer(r)
  const previo = datos.meses.find((m) => m.mes === mes)?.ahorroAjustado
  const moneda = previo?.moneda ?? vigenteEn(datos.planes, mes)?.moneda ?? r.moneda
  const sugerido = convertir(r.ahorro, r.moneda, moneda, r.cambio)
  const [monto, setMonto] = useState<ValorMonto>({
    texto: montoParaEditar(previo?.monto ?? (moneda === 'ARS' && r.moneda !== 'ARS' ? redondearPesos(sugerido) : sugerido)),
    moneda,
  })
  const [error, setError] = useState('')
  function guardar() {
    const d = dineroDe(monto, true)
    if (!d) return setError('Revisá el monto.')
    hacer(ajustarAhorro(mes, d), 'Ahorro del mes ajustado')
    alCerrar()
  }
  return (
    <Ventana titulo={`Ahorro de ${nombreMes(mes)}`} alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <CampoMonto etiqueta="Cuánto separar" valor={monto} alCambiar={setMonto} permiteCero foco cambio={r.cambio} />
        <p className="texto">
          El sugerido es {ver.principal(r.ahorroSugerido)} ({ver.otra(r.ahorroSugerido)}).
          El ajuste vale solo para este mes.
        </p>
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <button type="submit" className="boton">Guardar</button>
      </Formulario>
    </Ventana>
  )
}

function Depositar({ x, sacar, alCerrar }: { x?: Deposito; sacar?: boolean; alCerrar(): void }) {
  const { datos, mes, hoy, mesActual, cambio, hacer } = useApp()
  const [monto, setMonto] = useState<ValorMonto>({
    texto: x ? montoParaEditar(x.monto) : '', moneda: x?.moneda ?? vigenteEn(datos.planes, mes)?.moneda ?? 'USD',
  })
  // El dólar al que de verdad se compró o vendió: por defecto el de la app, pero puede ser otro (MEP de un broker, blue).
  const [precio, setPrecio] = useState(montoParaEditar(x?.cambio ?? cambio))
  const precioLeido = leerMonto(precio)
  const precioValido = precioLeido !== null && precioLeido > 0 ? precioLeido : null
  // Solo importa cuando hay que pasar de una moneda a la otra.
  const conDolar = monto.moneda === 'USD' || resumenMes(datos, mes).moneda === 'USD'
  const [motivo, setMotivo] = useState(x?.nombre ?? '')
  const [fecha, setFecha] = useState(x?.fecha ?? (mes === mesActual ? hoy : `${mes}-01`))
  const [metaId, setMetaId] = useState<string | null>(x?.metaId ?? null)
  const [error, setError] = useState('')
  function guardar() {
    const d = dineroDe(monto)
    if (!d) return setError('Revisá el monto.')
    if (!esFecha(fecha)) return setError('Revisá la fecha.')
    if (conDolar && !precioValido) return setError('Revisá el precio del dólar.')
    const valor = conDolar && precioValido ? precioValido : (x?.cambio ?? cambio)
    if (sacar) {
      // Lo que había ahorrado en esa moneda ese mes, sin contar este mismo retiro si se está editando.
      const hay = resumenMes(datos, mesDe(fecha)).ahorroPorMoneda[d.moneda] + (x?.moneda === d.moneda ? x.monto : 0)
      if (d.monto > hay) {
        const enPesos = d.moneda === 'ARS'
        return setError(
          `No podés sacar más de lo que tenías ahorrado ${enPesos ? 'en pesos' : 'en dólares'} en esa fecha (${formatear(Math.max(0, hay), d.moneda)}).` +
          (enPesos ? ' Si vendiste dólares, anotalo en dólares.' : ' Si compraste dólares con pesos ahorrados, anotalo en pesos.'),
        )
      }
      const datosRetiro = { fecha, nombre: motivo, metaId, ...d }
      hacer(x ? editarDeposito(x, datosRetiro, valor) : retirar(datosRetiro, valor, Date.now()), `Sacaste ${formatear(d.monto, d.moneda)} del ahorro`)
    } else {
      hacer(x ? editarDeposito(x, { fecha, metaId, ...d }, valor) : depositar({ fecha, metaId, ...d }, valor, Date.now()), 'Guardado en el ahorro')
    }
    alCerrar()
  }
  return (
    <Ventana titulo={sacar ? (x ? 'Editar lo que sacaste' : 'Sacar del ahorro') : x ? 'Editar ahorro' : 'Guardar en el ahorro'} alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <CampoMonto etiqueta={sacar ? 'Cuánto sacaste' : 'Cuánto guardaste'} valor={monto} alCambiar={setMonto} foco
          cambio={(conDolar && precioValido) || (x?.cambio ?? cambio)} />
        {conDolar && (
          <Campo
            etiqueta={monto.moneda === 'USD' ? (sacar ? '¿A cuánto vendiste cada dólar?' : '¿A cuánto compraste cada dólar?') : 'Precio del dólar'}
            ayuda={x
              ? `Se anotó con ${formatear(x.cambio, 'ARS')}. El dólar de hoy en la app es ${formatear(cambio, 'ARS')}.`
              : monto.moneda === 'USD'
                ? `Es el dólar de la app. Si ${sacar ? 'los vendiste' : 'los compraste'} a otro precio, cambialo.`
                : 'Es el dólar de la app. Cambialo si usaste otro.'}>
            {(id) => (
              <div className="fila-monto">
                <input id={id} type="text" inputMode="decimal" autoComplete="off" value={precio} required
                  aria-invalid={precio.trim() !== '' && !precioValido} onChange={(e) => setPrecio(e.target.value)} />
                <span className="sufijo">ARS</span>
              </div>
            )}
          </Campo>
        )}
        {sacar && (
          <Campo etiqueta="Para qué (opcional)">
            {(id) => <input id={id} type="text" value={motivo} maxLength={120} autoComplete="off" placeholder="Regalo, arreglo del auto…"
              onChange={(e) => setMotivo(e.target.value)} />}
          </Campo>
        )}
        <Campo etiqueta="Fecha">
          {(id) => <input id={id} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />}
        </Campo>
        {datos.metas.length > 0 && (
          <fieldset className="campo fichas">
            <legend>{sacar ? 'Sale de una meta' : 'Es para una meta'}</legend>
            <div>
              {[null, ...datos.metas].map((m) => (
                <label key={m?.id ?? 'ninguna'} className="ficha">
                  <input type="radio" name="meta" checked={metaId === (m?.id ?? null)} onChange={() => setMetaId(m?.id ?? null)} />
                  <span>{m ? m.nombre : 'No'}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <p className="texto">
          {sacar ? 'Se resta del total ahorrado y se suma a lo disponible del mes.' : 'Se suma al total ahorrado y se descuenta de lo disponible del mes.'}
        </p>
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <div className="acciones">
          <button type="button" className="boton secundario" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="boton">Guardar</button>
        </div>
      </Formulario>
    </Ventana>
  )
}

function EditarPlan({ alCerrar }: { alCerrar(): void }) {
  const { datos, mes, hacer } = useApp()
  const plan = vigenteEn(datos.planes, mes)
  const moneda = plan?.moneda ?? 'USD'
  const [minimo, setMinimo] = useState<ValorMonto>({ texto: montoParaEditar(plan?.minimo ?? 10000), moneda })
  const [meta, setMeta] = useState<ValorMonto>({ texto: montoParaEditar(plan?.meta ?? 20000), moneda })
  const posterior = datos.planes.map((p) => p.mes).filter((m) => m > mes).sort()[0]
  const [error, setError] = useState('')
  const ponerMoneda = (v: ValorMonto) => {
    // Las dos cifras van siempre en la misma moneda.
    setMinimo((x) => ({ ...x, moneda: v.moneda }))
    setMeta((x) => ({ ...x, moneda: v.moneda }))
  }
  function guardar() {
    const a = dineroDe(minimo, true)
    const b = dineroDe(meta, true)
    if (!a || !b) return setError('Revisá los montos.')
    if (a.monto > b.monto) return setError('La meta tiene que ser igual o mayor que el mínimo.')
    hacer(cambiarPlan(datos, mes, { minimo: a.monto, meta: b.monto, moneda: a.moneda }), `Plan cambiado desde ${nombreMes(mes)}`)
    alCerrar()
  }
  return (
    <Ventana titulo={`Plan desde ${nombreMes(mes)}`} alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <CampoMonto etiqueta="Mínimo por mes" valor={minimo} permiteCero foco alCambiar={(v) => { ponerMoneda(v); setMinimo(v) }} />
        <CampoMonto etiqueta="Meta ideal" valor={meta} permiteCero alCambiar={(v) => { ponerMoneda(v); setMeta(v) }} />
        <p className="texto">Los meses anteriores a {nombreMes(mes)} no cambian.</p>
        {posterior && <Alerta>Reemplaza también el plan que ya tenías cargado desde {nombreMes(posterior)}.</Alerta>}
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <button type="submit" className="boton">Guardar</button>
      </Formulario>
    </Ventana>
  )
}
