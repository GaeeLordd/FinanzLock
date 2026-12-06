import { useState } from 'react'
import {
  anotarIngreso, borrarIngreso, borrarIngresoFijo, cambiarIngresoFijo, cambiarSueldo, crearIngresoFijo, darDeBajaIngresoFijo,
  editarIngreso, elegirAguinaldo, restaurar, restaurarIngresoFijo,
} from '../../dominio/acciones.ts'
import { formatear, montoParaEditar } from '../../dominio/dinero.ts'
import { esFecha, nombreFecha, nombreMes } from '../../dominio/fechas.ts'
import { fijosDelMes, resumenMes } from '../../dominio/resumen.ts'
import type { IngresoExtra, IngresoFijo } from '../../dominio/tipos.ts'
import { vigente, vigenteEn } from '../../dominio/vigencia.ts'
import { Alerta, Campo, CampoMonto, dineroDe, Formulario, Monto, SelectorMes, Total, useConfirmar, Ventana } from '../componentes.tsx'
import type { ValorMonto } from '../componentes.tsx'
import { useApp } from '../contexto.tsx'

export function Ingresos() {
  const { datos, mes, hacer } = useApp()
  const r = resumenMes(datos, mes)
  const sueldo = vigenteEn(datos.sueldos, mes)
  const [ventana, setVentana] = useState<'sueldo' | 'nuevo' | IngresoExtra | null>(null)
  const [fijo, setFijo] = useState<IngresoFijo | 'nuevo' | null>(null)
  const extras = datos.ingresos.filter((i) => i.mes === mes).sort((a, b) => b.fecha.localeCompare(a.fecha))
  const fijos = fijosDelMes(datos, mes)

  return (
    <>
      <h1>Ingresos</h1>
      <SelectorMes />
      <section className="tarjeta">
        <div className="encabezado">
          <div><h2>Total del mes</h2><p className="total"><Total monto={r.ingresos} en={r} /></p></div>
        </div>
        <ul className="lista">
          <li>
            <button type="button" className="fila" onClick={() => setVentana('sueldo')}>
              <span className="nombre">Sueldo<small>{sueldo ? `Desde ${nombreMes(sueldo.mes)}` : 'Sin sueldo cargado en este mes'}</small></span>
              {sueldo && <Monto d={sueldo} cambio={r.cambio} />}
            </button>
          </li>
          {fijos.map((f) => (
            <li key={f.id}>
              <button type="button" className="fila" onClick={() => setFijo(datos.fijos.find((x) => x.id === f.id) ?? null)}>
                <span className="nombre">{f.nombre}<small>Fijo, todos los meses</small></span>
                <Monto d={f} cambio={r.cambio} />
              </button>
            </li>
          ))}
          {(r.aguinaldo ?? 0) > 0 && (
            <li>
              <span className="fila">
                <span className="nombre">Aguinaldo<small>Medio sueldo, el más alto del semestre</small></span>
                <Monto d={{ monto: r.aguinaldo ?? 0, moneda: r.moneda }} cambio={r.cambio} />
              </span>
            </li>
          )}
          {extras.map((i) => (
            <li key={i.id}>
              <button type="button" className="fila" onClick={() => setVentana(i)}>
                <span className="nombre">{i.nombre}<small>Extra · {nombreFecha(i.fecha)}</small></span>
                <Monto d={i} cambio={i.cambio} />
              </button>
              <button type="button" className="enlace" aria-label={`Borrar ${i.nombre}`}
                onClick={() => hacer(borrarIngreso(i.id), `Borrado: ${i.nombre}`, restaurar('ingresos', i))}>Borrar</button>
            </li>
          ))}
        </ul>
        <div className="acciones">
          <button type="button" className="boton secundario" onClick={() => setVentana('sueldo')}>Cambiar sueldo</button>
          <button type="button" className="boton" onClick={() => setVentana('nuevo')}>Agregar ingreso extra</button>
        </div>
      </section>
      <IngresosFijos alElegir={setFijo} />
      <Aguinaldo />
      <section className="tarjeta">
        <h2>Historial del sueldo</h2>
        <ul className="lista">
          {[...datos.sueldos].sort((a, b) => b.mes.localeCompare(a.mes)).map((s) => (
            <li key={s.mes}><span className="fila"><span className="nombre">Desde {nombreMes(s.mes)}</span>
              <span className="monto">{formatear(s.monto, s.moneda)}</span></span></li>
          ))}
        </ul>
      </section>
      {ventana === 'sueldo' && <EditarSueldo alCerrar={() => setVentana(null)} />}
      {ventana === 'nuevo' && <EditarIngreso alCerrar={() => setVentana(null)} />}
      {ventana && typeof ventana === 'object' && <EditarIngreso i={ventana} alCerrar={() => setVentana(null)} />}
      {fijo && <EditarFijo f={fijo === 'nuevo' ? null : fijo} alCerrar={() => setFijo(null)} />}
    </>
  )
}

function IngresosFijos({ alElegir }: { alElegir(f: IngresoFijo | 'nuevo'): void }) {
  const { datos, mes } = useApp()
  return (
    <section className="tarjeta">
      <h2>Ingresos fijos</h2>
      <p className="texto">Lo que cobrás todos los meses además del sueldo: un alquiler, una jubilación, un trabajo aparte.</p>
      {datos.fijos.length > 0 && (
        <ul className="lista">
          {datos.fijos.map((f) => {
            const v = vigente(f.versiones, mes) ?? Object.entries(f.versiones).sort(([a], [b]) => a.localeCompare(b))[0]?.[1]
            const desde = Object.keys(f.versiones).sort()[0]
            return (
              <li key={f.id}>
                <button type="button" className="fila" onClick={() => alElegir(f)}>
                  <span className="nombre">
                    {f.nombre}
                    <small>{f.baja ? `Hasta ${nombreMes(f.baja)} (sin incluir)` : desde && desde > mes ? `Desde ${nombreMes(desde)}` : 'Todos los meses'}</small>
                  </span>
                  {v && <span className="monto">{formatear(v.monto, v.moneda)}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <button type="button" className="boton secundario" onClick={() => alElegir('nuevo')}>Agregar ingreso fijo</button>
    </section>
  )
}

function Aguinaldo() {
  const { datos, hacer } = useApp()
  return (
    <section className="tarjeta">
      <fieldset className="campo fichas">
        <legend>Aguinaldo</legend>
        <div>
          {([[true, 'Sumarlo'], [false, 'No sumarlo']] as const).map(([activo, texto]) => (
            <label key={texto} className="ficha">
              <input type="radio" name="aguinaldo" checked={datos.aguinaldo === activo}
                onChange={() => hacer(elegirAguinaldo(activo), activo ? 'Aguinaldo: se suma en junio y diciembre' : 'Aguinaldo: no se suma')} />
              <span>{texto}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="ayuda">En junio y diciembre se suma la mitad del sueldo más alto de los últimos seis meses.</p>
    </section>
  )
}

function EditarFijo({ f, alCerrar }: { f: IngresoFijo | null; alCerrar(): void }) {
  const { mes, principal, hacer } = useApp()
  const actual = f && (vigente(f.versiones, mes) ?? Object.values(f.versiones)[0])
  const [nombre, setNombre] = useState(f?.nombre ?? '')
  const [monto, setMonto] = useState<ValorMonto>({ texto: actual ? montoParaEditar(actual.monto) : '', moneda: actual?.moneda ?? principal })
  const [error, setError] = useState('')
  const [confirmacion, confirmar] = useConfirmar()
  function guardar() {
    const d = dineroDe(monto)
    if (!nombre.trim()) return setError('Escribí de qué es el ingreso.')
    if (!d) return setError('Revisá el monto.')
    hacer(f ? cambiarIngresoFijo(f, mes, nombre, d) : crearIngresoFijo(nombre, mes, d), f ? `Cambiado desde ${nombreMes(mes)}` : 'Ingreso fijo agregado')
    alCerrar()
  }
  const borrar = () =>
    f && confirmar({
      titulo: `¿Borrar ${f.nombre}?`,
      texto: 'Deja de sumarse en todos los meses, también en los anteriores. Si dejaste de cobrarlo, mejor usá "Dejar de cobrarlo".',
      accion: 'Borrar',
      alAceptar: () => { hacer(borrarIngresoFijo(f.id), `Borrado: ${f.nombre}`, restaurarIngresoFijo(f)); alCerrar() },
    })
  return (
    <Ventana titulo={f ? f.nombre : 'Nuevo ingreso fijo'} alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <Campo etiqueta="Nombre">
          {(id) => <input id={id} type="text" autoFocus={!f} value={nombre} maxLength={60} autoComplete="off"
            placeholder="Alquiler, jubilación…" onChange={(e) => setNombre(e.target.value)} />}
        </Campo>
        <CampoMonto etiqueta={`Monto por mes desde ${nombreMes(mes)}`} valor={monto} alCambiar={setMonto} />
        <p className="ayuda">Los meses anteriores a {nombreMes(mes)} no cambian.</p>
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <button type="submit" className="boton">Guardar</button>
        {f && (
          <div className="acciones">
            {f.baja ? (
              <button type="button" className="boton secundario"
                onClick={() => { hacer(darDeBajaIngresoFijo(f, null), `${f.nombre} vuelve a sumarse`); alCerrar() }}>Volver a cobrarlo</button>
            ) : (
              <button type="button" className="boton secundario"
                onClick={() => { hacer(darDeBajaIngresoFijo(f, mes), `${f.nombre} deja de sumarse desde ${nombreMes(mes)}`, darDeBajaIngresoFijo(f, null)); alCerrar() }}>
                Dejar de cobrarlo desde {nombreMes(mes)}
              </button>
            )}
            <button type="button" className="boton peligro" onClick={borrar}>Borrar</button>
          </div>
        )}
      </Formulario>
      {confirmacion}
    </Ventana>
  )
}

function EditarSueldo({ alCerrar }: { alCerrar(): void }) {
  const { datos, mes, hacer } = useApp()
  const actual = vigenteEn(datos.sueldos, mes)
  const [monto, setMonto] = useState<ValorMonto>({
    texto: montoParaEditar(actual?.monto ?? 80000), moneda: actual?.moneda ?? 'USD',
  })
  const posterior = datos.sueldos.map((s) => s.mes).filter((m) => m > mes).sort()[0]
  const [error, setError] = useState('')
  function guardar() {
    const d = dineroDe(monto, true)
    if (!d) return setError('Revisá el monto.')
    hacer(cambiarSueldo(datos, mes, d), `Sueldo cambiado desde ${nombreMes(mes)}`)
    alCerrar()
  }
  return (
    <Ventana titulo={`Sueldo desde ${nombreMes(mes)}`} alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <CampoMonto etiqueta="Sueldo mensual" valor={monto} alCambiar={setMonto} permiteCero foco />
        <p className="texto">Los meses anteriores a {nombreMes(mes)} no cambian.</p>
        {posterior && <Alerta>Reemplaza también el sueldo que ya tenías cargado desde {nombreMes(posterior)}.</Alerta>}
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <button type="submit" className="boton">Guardar</button>
      </Formulario>
    </Ventana>
  )
}

function EditarIngreso({ i, alCerrar }: { i?: IngresoExtra; alCerrar(): void }) {
  const { mes, hoy, mesActual, cambio, principal, hacer } = useApp()
  const [nombre, setNombre] = useState(i?.nombre ?? '')
  const [monto, setMonto] = useState<ValorMonto>({ texto: i ? montoParaEditar(i.monto) : '', moneda: i?.moneda ?? principal })
  const [fecha, setFecha] = useState(i?.fecha ?? (mes === mesActual ? hoy : `${mes}-01`))
  const [error, setError] = useState('')
  function guardar() {
    const d = dineroDe(monto)
    if (!nombre.trim()) return setError('Escribí de qué es el ingreso.')
    if (!d) return setError('Revisá el monto.')
    if (!esFecha(fecha)) return setError('Revisá la fecha.')
    const x = { nombre, fecha, ...d }
    hacer(i ? editarIngreso(i, x) : anotarIngreso(x, cambio, Date.now()), 'Ingreso guardado')
    alCerrar()
  }
  return (
    <Ventana titulo={i ? 'Editar ingreso' : 'Ingreso extra'} alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <Campo etiqueta="Nombre">
          {(id) => <input id={id} type="text" autoFocus value={nombre} maxLength={120} autoComplete="off"
            placeholder="Venta, trabajo extra, un regalo…" onChange={(e) => setNombre(e.target.value)} />}
        </Campo>
        <CampoMonto etiqueta="Monto" valor={monto} alCambiar={setMonto} cambio={i?.cambio} />
        <Campo etiqueta="Fecha">
          {(id) => <input id={id} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />}
        </Campo>
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <div className="acciones">
          <button type="button" className="boton secundario" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="boton">Guardar</button>
        </div>
      </Formulario>
    </Ventana>
  )
}
