import { useMemo, useState } from 'react'
import { anotarPuntual, borrarPuntual, crearGastoMensual, editarPuntual, nuevoId, restaurar } from '../../dominio/acciones.ts'
import { categoriaPorDefecto, categoriaSugerida, nombreCategoria, normalizar } from '../../dominio/categorias.ts'
import { aARS, aUSD, convertir, formatear, formatearPesos, montoParaEditar, otraMoneda } from '../../dominio/dinero.ts'
import { esFecha, nombreFecha, nombreMes, sumarMeses } from '../../dominio/fechas.ts'
import type { GastoPuntual, Moneda } from '../../dominio/tipos.ts'
import { mesDePago } from '../../dominio/tarjetas.ts'
import { SelectorPago, tarjetaDe } from '../Pago.tsx'
import { Campo, CampoMonto, dineroDe, Formulario, formatearTotal, SelectorCategoria, SelectorMes, Ventana } from '../componentes.tsx'
import type { ValorMonto } from '../componentes.tsx'
import { ir, useApp } from '../contexto.tsx'

export function Anotar() {
  const { datos, hoy, mes } = useApp()
  const [editando, setEditando] = useState<GastoPuntual | null>(null)
  const recientes = useMemo(
    () => [...datos.puntuales].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado),
    [datos.puntuales],
  )
  return (
    <>
      <div className="encabezado">
        <h1>Anotar gasto</h1>
        <button type="button" className="enlace" onClick={() => ir('buscar')}>Buscar gastos</button>
      </div>
      <div className="columnas">
        <AnotarRapido />
        <div>
          <Lista titulo="Hoy" lista={recientes.filter((p) => p.fecha === hoy)} vacio="Todavía no anotaste nada hoy."
            alElegir={setEditando} />
          <section className="tarjeta">
            <SelectorMes />
            <Lista titulo="Total del mes" lista={recientes.filter((p) => p.mes === mes)} vacio="No hay gastos anotados en este mes."
              alElegir={setEditando} conFecha plana />
          </section>
        </div>
      </div>
      {editando && <EditarPuntual p={editando} alCerrar={() => setEditando(null)} />}
    </>
  )
}

function AnotarRapido() {
  const { datos, hoy, cambio, mesActual, hacer } = useApp()
  /** null: se paga de una vez. */
  const [cuotas, setCuotas] = useState<{ cantidad: string; desde: string } | null>(null)
  // Los gastos del día suelen ser en pesos: se propone otra moneda solo si se la eligió como principal.
  const [monto, setMonto] = useState<ValorMonto>({ texto: '', moneda: datos.monedaPrincipal ?? 'ARS' })
  const [elegida, setElegida] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [fecha, setFecha] = useState<string | null>(null)
  const [tarjetaId, setTarjetaId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const tarjeta = tarjetaDe(datos.tarjetas, tarjetaId)
  const categoria = elegida ?? categoriaSugerida(datos, nombre) ?? categoriaPorDefecto(datos)
  const usadas = useMemo(() => {
    const vistas = new Map(datos.puntuales.filter((p) => p.nombre).map((p) => [normalizar(p.nombre), p.nombre]))
    return [...vistas.values()].slice(-60)
  }, [datos.puntuales])

  const cantidad = cuotas ? Number(cuotas.cantidad) : 0
  const cantidadValida = Number.isInteger(cantidad) && cantidad >= 2 && cantidad <= 120
  const valorCuota = dineroDe(monto)

  function guardar() {
    const dinero = dineroDe(monto)
    const dia = fecha ?? hoy
    if (!dinero) return setError(cuotas ? 'Escribí cuánto es cada cuota.' : 'Escribí cuánto gastaste.')
    if (cuotas) {
      if (!cantidadValida) return setError('La cantidad de cuotas va de 2 a 120.')
      const v = { nombre: nombre.trim() || nombreCategoria(datos, categoria), categoriaId: categoria, diaPago: null, ...dinero }
      // Con tarjeta, la primera cuota viene en el resumen que corresponde a la compra de hoy.
      const desde = tarjeta ? mesDePago(tarjeta, hoy) : cuotas.desde
      hacer(
        crearGastoMensual(datos, v, desde, mesActual, nuevoId(), cantidad),
        `${v.nombre}: ${cantidad} cuotas de ${formatear(dinero.monto, dinero.moneda)} desde ${nombreMes(desde)}`,
      )
    } else {
      if (!esFecha(dia)) return setError('Revisá la fecha.')
      hacer(
        anotarPuntual({ nombre, categoriaId: categoria, fecha: dia, ...dinero, tarjeta }, cambio, Date.now()),
        `Anotado: ${formatear(dinero.monto, dinero.moneda)} en ${nombreCategoria(datos, categoria)}`
          + (tarjeta ? ` · se paga en ${nombreMes(mesDePago(tarjeta, dia))}` : ''),
      )
    }
    setCuotas(null)
    setMonto({ texto: '', moneda: datos.monedaPrincipal ?? 'ARS' })
    setElegida(null)
    setNombre('')
    setFecha(null)
    setTarjetaId(null)
    setError('')
    document.querySelector<HTMLInputElement>('.rapido input[name=monto]')?.focus()
  }

  return (
    <Formulario className="tarjeta rapido" alEnviar={guardar}>
      <CampoMonto etiqueta={cuotas ? '¿Cuánto es cada cuota?' : '¿Cuánto?'} valor={monto} alCambiar={(v) => { setMonto(v); setError('') }} foco grande />
      {cuotas && (
        <>
          <Campo etiqueta="Cantidad de cuotas">
            {(id) => <input id={id} type="text" inputMode="numeric" maxLength={3} value={cuotas.cantidad}
              onChange={(e) => setCuotas({ ...cuotas, cantidad: e.target.value })} />}
          </Campo>
          {!tarjeta && <fieldset className="campo fichas">
            <legend>Primera cuota</legend>
            <div>
              {[mesActual, sumarMeses(mesActual, 1)].map((m, i) => (
                <label key={m} className="ficha">
                  <input type="radio" name="desde" checked={cuotas.desde === m} onChange={() => setCuotas({ ...cuotas, desde: m })} />
                  <span>{i === 0 ? 'Este mes' : 'El mes que viene'} ({nombreMes(m)})</span>
                </label>
              ))}
            </div>
          </fieldset>}
          {valorCuota && cantidadValida && (
            <p className="texto">
              Total de la compra: {formatear(valorCuota.monto * cantidad, valorCuota.moneda)}. Aparece en Gastos mensuales hasta{' '}
              {nombreMes(sumarMeses(tarjeta ? mesDePago(tarjeta, hoy) : cuotas.desde, cantidad - 1))} y después termina sola.
            </p>
          )}
        </>
      )}
      <SelectorCategoria valor={categoria} alCambiar={setElegida} />
      <SelectorPago valor={tarjetaId} fecha={cuotas ? hoy : fecha ?? hoy} alCambiar={setTarjetaId} cuotas={!!cuotas} />
      <Campo etiqueta="Descripción (opcional)">
        {(id) => (
          <input id={id} name="descripcion" type="text" value={nombre} maxLength={120} autoComplete="off" list="descripciones"
            enterKeyHint="done" placeholder="Monster, regalo para mamá…" onChange={(e) => setNombre(e.target.value)} />
        )}
      </Campo>
      <datalist id="descripciones">{usadas.map((n) => <option key={n} value={n} />)}</datalist>
      {fecha !== null && !cuotas && (
        <Campo etiqueta="Fecha">
          {(id) => <input id={id} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />}
        </Campo>
      )}
      {error && <p className="ayuda error" role="alert">{error}</p>}
      <button className="boton" type="submit">{cuotas ? 'Guardar compra en cuotas' : 'Guardar gasto'}</button>
      <div className="enlaces">
        {fecha === null && !cuotas && (
          <button className="enlace" type="button" onClick={() => setFecha(hoy)}>Es de otro día</button>
        )}
        <button className="enlace" type="button" onClick={() => { setCuotas(cuotas ? null : { cantidad: '3', desde: sumarMeses(mesActual, 1) }); setError('') }}>
          {cuotas ? 'Es en un solo pago' : 'Es en cuotas'}
        </button>
      </div>
    </Formulario>
  )
}

interface PropsLista {
  titulo: string
  lista: GastoPuntual[]
  vacio: string
  conFecha?: boolean
  plana?: boolean
  alElegir(p: GastoPuntual): void
}

function Lista({ titulo, lista, vacio, conFecha, plana, alElegir }: PropsLista) {
  const { datos, principal, hacer } = useApp()
  // Cada gasto con el dólar del día en que se anotó.
  const total = (m: Moneda) => formatearTotal(lista.reduce((t, p) => t + convertir(p.monto, p.moneda, m, p.cambio), 0), m)
  const borrar = (p: GastoPuntual) =>
    hacer(borrarPuntual(p.id), `Borrado: ${formatear(p.monto, p.moneda)}`, restaurar('puntuales', p))
  return (
    <section className={plana ? '' : 'tarjeta'}>
      <div className="encabezado">
        <h2>{titulo}</h2>
        <span className="monto-doble">
          <span className="monto">{total(principal)}</span>
          <span className="equivale">{total(otraMoneda(principal))}</span>
        </span>
      </div>
      {lista.length === 0 ? <p className="vacio">{vacio}</p> : (
        <ul className="lista">
          {lista.map((p) => (
            <li key={p.id}>
              <button type="button" className="fila" onClick={() => alElegir(p)}>
                <span className="nombre">
                  {p.nombre || nombreCategoria(datos, p.categoriaId)}
                  <small>
                    {nombreCategoria(datos, p.categoriaId)}
                    {conFecha && ` · ${nombreFecha(p.fecha)}`}
                    {p.tarjetaId && ` · ${tarjetaDe(datos.tarjetas, p.tarjetaId)?.nombre ?? 'Tarjeta'}`}
                    {p.tarjetaId && p.mes !== p.fecha.slice(0, 7) && ` (se paga en ${nombreMes(p.mes)})`}
                  </small>
                </span>
                <span className="monto-doble">
                  <span className="monto">{formatear(p.monto, p.moneda)}</span>
                  <span className="equivale">{p.moneda === 'ARS' ? formatear(aUSD(p, p.cambio), 'USD') : formatearPesos(aARS(p, p.cambio))}</span>
                </span>
              </button>
              <button type="button" className="enlace" onClick={() => borrar(p)}
                aria-label={`Borrar ${p.nombre || nombreCategoria(datos, p.categoriaId)}`}>Borrar</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function EditarPuntual({ p, alCerrar }: { p: GastoPuntual; alCerrar(): void }) {
  const { datos, hacer } = useApp()
  const [monto, setMonto] = useState<ValorMonto>({ texto: montoParaEditar(p.monto), moneda: p.moneda })
  const [categoriaId, setCategoria] = useState(p.categoriaId)
  const [nombre, setNombre] = useState(p.nombre)
  const [fecha, setFecha] = useState(p.fecha)
  const [tarjetaId, setTarjetaId] = useState(p.tarjetaId ?? null)
  const [error, setError] = useState('')

  function guardar() {
    const dinero = dineroDe(monto)
    if (!dinero) return setError('Revisá el monto.')
    if (!esFecha(fecha)) return setError('Revisá la fecha.')
    hacer(editarPuntual(p, { nombre, categoriaId, fecha, ...dinero, tarjeta: tarjetaDe(datos.tarjetas, tarjetaId) }), 'Gasto actualizado')
    alCerrar()
  }

  return (
    <Ventana titulo="Editar gasto" alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <CampoMonto etiqueta="Monto" valor={monto} alCambiar={setMonto} cambio={p.cambio} />
        <SelectorCategoria valor={categoriaId} alCambiar={setCategoria} />
        <Campo etiqueta="Descripción">
          {(id) => <input id={id} type="text" value={nombre} maxLength={120} autoComplete="off" onChange={(e) => setNombre(e.target.value)} />}
        </Campo>
        <Campo etiqueta="Fecha" ayuda={`Se anotó con el dólar a ${formatear(p.cambio, 'ARS')} y se mantiene.`}>
          {(id) => <input id={id} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />}
        </Campo>
        <SelectorPago valor={tarjetaId} fecha={esFecha(fecha) ? fecha : p.fecha} alCambiar={setTarjetaId} />
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <div className="acciones">
          <button type="button" className="boton secundario" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="boton">Guardar</button>
        </div>
      </Formulario>
    </Ventana>
  )
}
