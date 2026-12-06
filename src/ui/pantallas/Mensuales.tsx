import { useState } from 'react'
import {
  aumentables, aumentar, aumentarMensuales, cambiarDesdeEsteMes, cambiarEstado, cambiarMontoSoloEsteMes, crearGastoMensual,
  deshacerAumento,
} from '../../dominio/acciones.ts'
import { activas } from '../../dominio/categorias.ts'
import { formatear, montoParaEditar } from '../../dominio/dinero.ts'
import { esMes, nombreMes } from '../../dominio/fechas.ts'
import { resumenMes } from '../../dominio/resumen.ts'
import type { GastoMensual, VersionGasto } from '../../dominio/tipos.ts'
import { clavesPosteriores, cuotasDelMes, cuotasTerminadas, estadoDe, versionDe } from '../../dominio/vigencia.ts'
import type { CuotaDelMes } from '../../dominio/vigencia.ts'
import { Alerta, Campo, Icono, CampoMonto, dineroDe, Formulario, SelectorCategoria, SelectorMes, Total, useConfirmar, Ventana } from '../componentes.tsx'
import type { ValorMonto } from '../componentes.tsx'
import { useApp } from '../contexto.tsx'
import { ListaCuotas } from '../ListaCuotas.tsx'

export function Mensuales() {
  const { datos, mes } = useApp()
  const [abierto, setAbierto] = useState<CuotaDelMes | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const [aumento, setAumento] = useState(false)
  const r = resumenMes(datos, mes)
  const cuotas = cuotasDelMes(datos, mes)
  const inactivos = datos.gastosMensuales.filter(
    (g) => versionDe(g, mes) && !cuotasTerminadas(g, mes) && !cuotas.some((c) => c.gastoId === g.id),
  )
  const futuros = datos.gastosMensuales.filter((g) => g.mesInicio > mes && estadoDe(g, g.mesInicio) === 'activo')

  return (
    <>
      <h1>Gastos mensuales</h1>
      <SelectorMes />
      <section className="tarjeta">
        <div className="encabezado">
          <div><h2>Separar este mes</h2><p className="total"><Total monto={r.gastosMensuales} en={r} /></p></div>
          <div className="derecha"><h2>Falta pagar</h2><p className="total"><Total monto={r.pendienteDePago} en={r} /></p></div>
        </div>
        {cuotas.length > 0 && <p className="texto">Tocá el círculo cuando pagues uno: se descuenta de lo disponible.</p>}
        {cuotas.length === 0 ? (
          <p className="vacio">No hay gastos mensuales en {nombreMes(mes)}. Agregá uno y va a aparecer solo todos los meses.</p>
        ) : (
          <ListaCuotas cuotas={cuotas} alElegir={setAbierto} />
        )}
        <button type="button" className="boton" onClick={() => setNuevo(true)}>Agregar gasto mensual</button>
        {aumentables(datos, mes).length > 1 && (
          <button type="button" className="enlace ver-todos" onClick={() => setAumento(true)}>Aumentar varios en un porcentaje</button>
        )}
      </section>

      {inactivos.length > 0 && <Grupo titulo="Pausados y dados de baja" lista={inactivos} />}
      {futuros.length > 0 && (
        <section className="tarjeta">
          <h2>Empiezan más adelante</h2>
          <ul className="lista">
            {futuros.map((g) => {
              const v = versionDe(g, g.mesInicio)!
              return (
                <li key={g.id}>
                  <span className="fila"><span className="nombre">{v.nombre}<small>{g.totalCuotas ? `${g.totalCuotas} cuotas ` : ''}desde {nombreMes(g.mesInicio)}</small></span>
                    <span className="monto">{formatear(v.monto, v.moneda)}</span></span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {nuevo && <NuevoMensual alCerrar={() => setNuevo(false)} />}
      {aumento && <AumentarVarios alCerrar={() => setAumento(false)} />}
      {abierto && <EditarMensual c={abierto} alCerrar={() => setAbierto(null)} />}
    </>
  )
}

function Grupo({ titulo, lista }: { titulo: string; lista: GastoMensual[] }) {
  const { mes, hacer } = useApp()
  return (
    <section className="tarjeta">
      <h2>{titulo}</h2>
      <ul className="lista">
        {lista.map((g) => {
          const v = versionDe(g, mes)!
          return (
            <li key={g.id}>
              <span className="fila">
                <span className="nombre">{v.nombre}<small>{estadoDe(g, mes) === 'pausado' ? 'Pausado' : 'Dado de baja'}</small></span>
                <span className="monto">{formatear(v.monto, v.moneda)}</span>
              </span>
              <button type="button" className="enlace"
                onClick={() => hacer(cambiarEstado(g, mes, 'activo'), `${v.nombre} vuelve desde ${nombreMes(mes)}`)}>
                Reactivar
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

interface Borrador {
  nombre: string
  monto: ValorMonto
  categoriaId: string
  dia: string
}

function leerBorrador(b: Borrador): VersionGasto | string {
  const dinero = dineroDe(b.monto)
  if (!b.nombre.trim()) return 'Escribí un nombre.'
  if (!dinero) return 'Revisá el monto.'
  const dia = b.dia.trim() === '' ? null : Number(b.dia)
  if (dia !== null && !(Number.isInteger(dia) && dia >= 1 && dia <= 31)) return 'El día de pago va del 1 al 31.'
  return { nombre: b.nombre.trim(), categoriaId: b.categoriaId, diaPago: dia, ...dinero }
}

function CamposMensual({ b, setB, foco }: { b: Borrador; setB(b: Borrador): void; foco?: boolean }) {
  return (
    <>
      <Campo etiqueta="Nombre">
        {(id) => <input id={id} type="text" autoFocus={foco} value={b.nombre} maxLength={120} autoComplete="off"
          placeholder="Internet, Spotify, alquiler…" onChange={(e) => setB({ ...b, nombre: e.target.value })} />}
      </Campo>
      <CampoMonto etiqueta="Monto por mes" valor={b.monto} alCambiar={(monto) => setB({ ...b, monto })} />
      <SelectorCategoria valor={b.categoriaId} alCambiar={(categoriaId) => setB({ ...b, categoriaId })} />
      <Campo etiqueta="Día de pago (opcional)">
        {(id) => <input id={id} type="text" inputMode="numeric" maxLength={2} value={b.dia} placeholder="Del 1 al 31"
          onChange={(e) => setB({ ...b, dia: e.target.value })} />}
      </Campo>
    </>
  )
}

function NuevoMensual({ alCerrar }: { alCerrar(): void }) {
  const { datos, mes, mesActual, hacer } = useApp()
  const [b, setB] = useState<Borrador>({
    nombre: '', monto: { texto: '', moneda: datos.monedaPrincipal ?? 'ARS' }, categoriaId: activas(datos)[0]?.id ?? 'otros', dia: '',
  })
  const [inicio, setInicio] = useState(mes)
  const [error, setError] = useState('')
  function guardar() {
    const v = leerBorrador(b)
    if (typeof v === 'string') return setError(v)
    if (!esMes(inicio)) return setError('Elegí el mes de inicio, por ejemplo 2026-11.')
    hacer(crearGastoMensual(datos, v, inicio, mesActual), `${v.nombre} agregado`)
    alCerrar()
  }
  return (
    <Ventana titulo="Nuevo gasto mensual" alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <CamposMensual b={b} setB={setB} foco />
        <Campo etiqueta="Mes de inicio" ayuda="Aparece solo en ese mes y en todos los siguientes.">
          {(id) => <input id={id} type="month" value={inicio} placeholder="AAAA-MM" onChange={(e) => setInicio(e.target.value)} />}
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

function EditarMensual({ c, alCerrar }: { c: CuotaDelMes; alCerrar(): void }) {
  const { datos, mes, hacer } = useApp()
  const g = datos.gastosMensuales.find((x) => x.id === c.gastoId)
  const [alcance, setAlcance] = useState<'mes' | 'adelante'>('mes')
  const [b, setB] = useState<Borrador>({
    nombre: c.nombre, monto: { texto: montoParaEditar(c.monto), moneda: c.moneda },
    categoriaId: c.categoriaId, dia: c.diaPago ? String(c.diaPago) : '',
  })
  const [error, setError] = useState('')
  const [confirmacion, confirmar] = useConfirmar()
  if (!g) return null
  const posteriores = clavesPosteriores(g.versiones, mes)
  const estado = estadoDe(g, mes)

  function guardar() {
    if (!g) return
    if (alcance === 'mes') {
      const dinero = dineroDe(b.monto, true)
      if (!dinero) return setError('Revisá el monto.')
      hacer(cambiarMontoSoloEsteMes(g.id, mes, dinero), `Cambiado solo en ${nombreMes(mes)}`)
    } else {
      const v = leerBorrador(b)
      if (typeof v === 'string') return setError(v)
      hacer(cambiarDesdeEsteMes(g, mes, v), `Cambiado desde ${nombreMes(mes)}`)
    }
    alCerrar()
  }

  const darDeBaja = () =>
    confirmar({
      titulo: `¿Dar de baja ${c.nombre}?`,
      texto: c.pagado
        ? `El pago de ${nombreMes(mes)} y los meses anteriores quedan guardados. Deja de aparecer desde el mes siguiente.`
        : `Deja de aparecer desde ${nombreMes(mes)}. Los meses anteriores quedan guardados.`,
      accion: 'Dar de baja',
      alAceptar: () => { hacer(cambiarEstado(g, mes, 'baja'), `${c.nombre} dado de baja`); alCerrar() },
    })

  return (
    <Ventana titulo={c.nombre} alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <fieldset className="campo fichas">
          <legend>¿Qué querés cambiar?</legend>
          <div>
            <label className="ficha"><input type="radio" name="alcance" checked={alcance === 'mes'} onChange={() => setAlcance('mes')} />
              <span>Solo este mes</span></label>
            <label className="ficha"><input type="radio" name="alcance" checked={alcance === 'adelante'} onChange={() => setAlcance('adelante')} />
              <span>Desde {nombreMes(mes)} en adelante</span></label>
          </div>
        </fieldset>
        {alcance === 'mes' ? (
          <CampoMonto etiqueta={`Monto de ${nombreMes(mes)}`} valor={b.monto} permiteCero cambio={c.cambio}
            alCambiar={(monto) => setB({ ...b, monto })} />
        ) : (
          <CamposMensual b={b} setB={setB} />
        )}
        {alcance === 'adelante' && posteriores.length > 0 && (
          <Alerta>Reemplaza también el cambio que ya tenías cargado desde {nombreMes(posteriores[0]!)}.</Alerta>
        )}
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <button type="submit" className="boton">Guardar cambio</button>
        {estado === 'activo' && (
          <div className="acciones">
            {!g.totalCuotas && (
              <button type="button" className="boton secundario"
                onClick={() => { hacer(cambiarEstado(g, mes, 'pausado'), `${c.nombre} pausado desde ${nombreMes(mes)}`); alCerrar() }}>
                Pausar
              </button>
            )}
            <button type="button" className="boton peligro" onClick={darDeBaja}>
              {g.totalCuotas ? 'Cancelar las cuotas que faltan' : 'Dar de baja'}
            </button>
          </div>
        )}
        {estado !== 'activo' && (
          <button type="button" className="boton secundario"
            onClick={() => { hacer(cambiarEstado(g, mes, 'activo'), `${c.nombre} reactivado`); alCerrar() }}>
            Reactivar ({estado === 'pausado' ? 'está pausado' : 'está dado de baja'})
          </button>
        )}
      </Formulario>
      {confirmacion}
    </Ventana>
  )
}

/** Lee "4,5" o "4.5" como décimas de porcentaje (45). Acepta de -50 % a +300 %. */
function leerPorcentaje(texto: string): number | null {
  const t = texto.replace(/[\s%+]/g, '').replace(',', '.')
  if (!/^-?\d{1,3}(\.\d)?$/.test(t)) return null
  const decimas = Math.round(Number(t) * 10)
  return decimas !== 0 && decimas >= -500 && decimas <= 3000 ? decimas : null
}

function AumentarVarios({ alCerrar }: { alCerrar(): void }) {
  const { datos, mes, hacer } = useApp()
  const lista = aumentables(datos, mes)
  const [texto, setTexto] = useState('')
  const [elegidos, setElegidos] = useState(() => new Set(lista.map((g) => g.id)))
  const [error, setError] = useState('')
  const decimas = leerPorcentaje(texto)
  const mal = texto.trim() !== '' && decimas === null

  function guardar() {
    if (decimas === null) return setError('Escribí el porcentaje, por ejemplo 4,5.')
    const ids = [...elegidos]
    if (!ids.length) return setError('Elegí al menos un gasto.')
    hacer(aumentarMensuales(datos, mes, decimas, ids),
      `${ids.length === 1 ? 'Aumentado 1 gasto' : `Aumentados ${ids.length} gastos`} desde ${nombreMes(mes)}`,
      deshacerAumento(datos, mes, ids))
    alCerrar()
  }

  return (
    <Ventana titulo="Aumentar varios gastos" alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <Campo etiqueta="Porcentaje de aumento" ayuda={`Cambia el monto desde ${nombreMes(mes)} en adelante. Los pesos se redondean.`}>
          {(id) => (
            <div className="fila-monto">
              <input id={id} type="text" inputMode="decimal" autoFocus autoComplete="off" placeholder="4,5" value={texto}
                aria-invalid={mal} onChange={(e) => setTexto(e.target.value)} />
              <span className="sufijo">%</span>
            </div>
          )}
        </Campo>
        <fieldset className="campo">
          <legend>Gastos a aumentar</legend>
          <ul className="lista">
            {lista.map((g) => {
              const v = versionDe(g, mes)!
              const nuevoMonto = decimas !== null ? aumentar(v, decimas) : null
              return (
                <li key={g.id}>
                  <label className="marca">
                    <input type="checkbox" checked={elegidos.has(g.id)} aria-label={`Aumentar ${v.nombre}`} onChange={(e) => {
                      const s = new Set(elegidos)
                      if (e.target.checked) s.add(g.id)
                      else s.delete(g.id)
                      setElegidos(s)
                    }} />
                    <span><Icono n="listo" tam={18} /></span>
                  </label>
                  <span className="fila">
                    <span className="nombre">{v.nombre}</span>
                    <span className="monto-doble">
                      <span className="monto">{formatear(nuevoMonto !== null && elegidos.has(g.id) ? nuevoMonto : v.monto, v.moneda)}</span>
                      {nuevoMonto !== null && elegidos.has(g.id) && <span className="equivale">antes {formatear(v.monto, v.moneda)}</span>}
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        </fieldset>
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <div className="acciones">
          <button type="button" className="boton secundario" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="boton">Aumentar</button>
        </div>
      </Formulario>
    </Ventana>
  )
}
