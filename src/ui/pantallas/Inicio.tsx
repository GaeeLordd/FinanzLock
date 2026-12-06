import { useState } from 'react'
import { borrarDeposito, depositar, nuevoId, pasarSaldo, retirar } from '../../dominio/acciones.ts'
import { esMes, fechaLocal, nombreMes, sumarMeses, ultimoDia } from '../../dominio/fechas.ts'
import type { Arrastre } from '../../dominio/tipos.ts'
import { aARS, aUSD, formatear, formatearPesos } from '../../dominio/dinero.ts'
import { fuenteDe, NOMBRES_DOLAR } from '../../dominio/dolar.ts'
import { tocaCopia } from '../../dominio/respaldo.ts'
import { resumenMes, retiroParaCubrir, saldoParaPasar } from '../../dominio/resumen.ts'
import { cuotasDelMes } from '../../dominio/vigencia.ts'
import type { CuotaDelMes } from '../../dominio/vigencia.ts'
import { Alerta, Icono, SelectorMes, Total, useVer } from '../componentes.tsx'
import { ir, useApp } from '../contexto.tsx'
import { Graficos } from '../Graficos.tsx'
import { ListaCuotas } from '../ListaCuotas.tsx'
import { useCopia } from '../copia.ts'
import { Alertas } from '../Alertas.tsx'

/** Avisa si el dólar automático dio un salto raro o si hace días que no se puede actualizar. */
function AvisoDolar() {
  const { datos, cambio, hoy, dolar } = useApp()
  if (!datos.dolar) return null
  const casa = NOMBRES_DOLAR[datos.dolar]
  if (dolar.salto !== null)
    return (
      <Alerta>
        <div>
          <p>
            Según {fuenteDe(datos.dolar)}, el dólar {casa} pasó de {formatear(cambio, 'ARS')} a <strong>{formatear(dolar.salto, 'ARS')}</strong>, más del
            doble de golpe. Puede ser un error del servicio o un cambio real si hace mucho que no abrías la app.
          </p>
          <div className="acciones">
            <button type="button" className="boton" onClick={dolar.usarSalto}>Usar {formatear(dolar.salto, 'ARS')}</button>
            <button type="button" className="enlace" onClick={dolar.ignorarSalto}>Dejar {formatear(cambio, 'ARS')}</button>
          </div>
        </div>
      </Alerta>
    )
  const DOS_DIAS = 2 * 24 * 60 * 60_000
  if (dolar.consultado !== null && fechaLocal(new Date(dolar.consultado + DOS_DIAS)) <= hoy)
    return (
      <Alerta>
        No se pudo actualizar el dólar {casa} desde el{' '}
        {new Date(dolar.consultado).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}. Se sigue usando{' '}
        {formatear(cambio, 'ARS')}; podés cargarlo a mano en <button type="button" className="enlace en-linea" onClick={() => ir('moneda')}>Tipo de cambio</button>.
      </Alerta>
    )
  return null
}

const CLAVE_POSPUESTA = 'finanzas-copia-pospuesta'
const POSPONER = 7 * 24 * 60 * 60_000

function leerPospuesta(): number {
  try {
    return Number(localStorage.getItem(CLAVE_POSPUESTA)) || 0
  } catch {
    return 0
  }
}

/** Una vez por mes recuerda exportar la copia de seguridad: FinanzLock guarda copias diarias, pero en la misma PC. */
function AvisoCopia() {
  const { datos } = useApp()
  const { ocupado, exportar } = useCopia()
  const [ahora] = useState(() => Date.now())
  const [pospuesta, setPospuesta] = useState(leerPospuesta)
  if (!tocaCopia(datos, ahora) || ahora - pospuesta < POSPONER) return null
  const posponer = () => {
    try {
      localStorage.setItem(CLAVE_POSPUESTA, String(ahora))
    } catch {
      // Sin espacio: se vuelve a mostrar la próxima vez.
    }
    setPospuesta(ahora)
  }
  const ultima = datos.ultimaCopia && new Date(datos.ultimaCopia).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })
  return (
    <Alerta>
      <div>
        <p>
          {ultima ? `Hace más de un mes que no guardás una copia de tus datos (la última fue el ${ultima}).` : 'Todavía no guardaste ninguna copia de tus datos.'}{' '}
          Si algo se borra por error, solo se recupera con una copia.
        </p>
        <div className="acciones">
          <button type="button" className="boton" disabled={ocupado} onClick={() => void exportar()}>Guardar una copia</button>
          <button type="button" className="enlace" onClick={posponer}>En otro momento</button>
        </div>
      </div>
    </Alerta>
  )
}

/** Al empezar un mes: qué hacer con lo que sobró (o faltó) del anterior. */
function SaldoAnterior({ a }: { a: Arrastre }) {
  const { datos, mes, hacer } = useApp()
  const anterior = sumarMeses(mes, -1)
  const fin = `${anterior}-${String(ultimoDia(anterior)).padStart(2, '0')}`
  const texto = `${formatear(a.monto, a.moneda)} (${a.moneda === 'USD' ? formatearPesos(aARS(a, a.cambio)) : formatear(aUSD(a, a.cambio), 'USD')})`
  const dinero = { monto: a.monto, moneda: a.moneda }
  const resuelto = pasarSaldo(mes, { ...dinero, monto: 0, cambio: a.cambio })
  const nada = () => hacer(resuelto, 'Listo')
  // Si los ahorros están en la otra moneda, se cubre con esa (por ejemplo, vendiendo dólares).
  const retiro = a.negativo ? retiroParaCubrir(datos, mes, a) : null
  if (a.negativo)
    return (
      <Alerta tipo="grave">
        <div>
          <p>En {nombreMes(anterior)} gastaste <strong>{texto}</strong> más de lo que tenías.</p>
          <div className="acciones">
            <button type="button" className="boton" onClick={() => hacer(pasarSaldo(mes, a), `Descontado de ${nombreMes(mes)}`)}>
              Descontarlo de este mes
            </button>
            {retiro && (
              <button type="button" className="boton secundario"
                onClick={() => {
                  const id = nuevoId()
                  hacer(
                    [...retirar({ ...retiro, fecha: fin, nombre: `Faltante de ${nombreMes(anterior)}` }, a.cambio, Date.now(), id), ...resuelto],
                    `Cubierto con ${formatear(retiro.monto, retiro.moneda)} del ahorro`,
                    [...borrarDeposito(id), ...pasarSaldo(mes, null)],
                  )
                }}>
                Cubrirlo con el ahorro
              </button>
            )}
            <button type="button" className="enlace" onClick={nada}>Ya lo resolví</button>
          </div>
        </div>
      </Alerta>
    )
  return (
    <Alerta tipo="bien">
      <div>
        <p>En {nombreMes(anterior)} te sobraron <strong>{texto}</strong>. ¿Qué hacés con eso?</p>
        <div className="acciones">
          <button type="button" className="boton" onClick={() => hacer(pasarSaldo(mes, a), `Sumado a ${nombreMes(mes)}`)}>
            Sumarlo a este mes
          </button>
          <button type="button" className="boton secundario"
            onClick={() => hacer(depositar({ ...dinero, fecha: fin }, a.cambio, Date.now()), 'Guardado en el ahorro')}>
            Guardarlo en el ahorro
          </button>
          <button type="button" className="enlace" onClick={nada}>Ya lo gasté</button>
        </div>
      </div>
    </Alerta>
  )
}

/**
 * En Inicio solo van los gastos mensuales que faltan pagar; la lista completa está en Mensuales.
 * Se muestran los próximos por fecha de pago. El que se tilda acá sigue a la vista, para poder destildarlo si fue sin querer.
 */
const POR_PAGAR_A_LA_VISTA = 5

function MensualesPorPagar({ cuotas }: { cuotas: CuotaDelMes[] }) {
  const [recien, setRecien] = useState<ReadonlySet<string>>(() => new Set())
  let mostrados = 0
  const visibles = cuotas.filter((c) => recien.has(c.id) || (!c.pagado && mostrados++ < POR_PAGAR_A_LA_VISTA))
  const ocultos = cuotas.filter((c) => !c.pagado).length - visibles.filter((c) => !c.pagado).length
  const pagados = cuotas.filter((c) => c.pagado).length
  return (
    <section className="tarjeta ancha">
      <h2>Gastos mensuales por pagar</h2>
      {visibles.length > 0 ? (
        <>
          <p className="texto">Tocá el círculo cuando pagues uno: se descuenta de lo disponible.</p>
          <ListaCuotas cuotas={visibles} alElegir={() => ir('mensuales')}
            alMarcar={(c) => setRecien((s) => new Set(s).add(c.id))} />
        </>
      ) : (
        <p className="texto">Ya pagaste todos los gastos mensuales de este mes.</p>
      )}
      <button type="button" className="enlace ver-todos" onClick={() => ir('mensuales')}>
        {cuotas.length === 1 ? 'Ver el gasto mensual' : `Ver los ${cuotas.length} gastos mensuales`}
        {ocultos > 0 ? ` · ${ocultos} más por pagar` : pagados > 0 && ` (${pagados} ${pagados === 1 ? 'pagado' : 'pagados'})`}
      </button>
    </section>
  )
}

export function Inicio() {
  const { datos, mes, mesActual, hacer } = useApp()
  const r = resumenMes(datos, mes)
  const saldo = mes <= mesActual ? saldoParaPasar(datos, mes) : null
  const traido = datos.meses.find((m) => m.mes === mes)?.arrastre
  const anterior = sumarMeses(mes, -1)
  const cuotas = cuotasDelMes(datos, mes)
  const ver = useVer(r)
  // En el celular, las cifras de detalle se muestran al pedirlas; en la PC entran todas.
  const [verCifras, setVerCifras] = useState(false)
  return (
    <>
      <h1 className="oculto">Resumen del mes</h1>
      <div className="barra-mes">
        <SelectorMes />
        <button type="button" className="chip" onClick={() => ir('moneda')}>
          1 USD = {formatear(r.cambio, 'ARS')}{mes === mesActual && datos.dolar && ` · ${NOMBRES_DOLAR[datos.dolar]}`}
        </button>
      </div>
      {datos.ilegibles > 0 && (
        <Alerta tipo="grave">
          {datos.ilegibles === 1 ? 'Hay 1 registro que esta versión de la app no puede leer' : `Hay ${datos.ilegibles} registros que esta versión de la app no puede leer`}
          , así que no entran en las cuentas. Siguen guardados: no se borró nada. Suele pasar si tus dispositivos tienen versiones
          distintas de la app; actualizala en todos.
        </Alerta>
      )}
      {mes === mesActual && <AvisoDolar />}
      {mes === mesActual && <AvisoCopia />}
      {saldo && <SaldoAnterior a={saldo} />}
      <div className={verCifras ? 'cifras abiertas' : 'cifras'} id="cifras">
        <div className={r.disponibleAhora < 0 ? 'cifra principal negativa' : 'cifra principal'}>
          <span className="rotulo">{mes === mesActual ? 'Disponible ahora' : 'Disponible en el mes'}</span>
          <Total monto={r.disponibleAhora} en={r} />
          <dl className="nota">
            <div><dt>Falta pagar de mensuales</dt><dd>{ver.principal(r.pendienteDePago)}<small>{ver.otra(r.pendienteDePago)}</small></dd></div>
            {r.pasadoAlSiguiente !== 0 && esMes(sumarMeses(mes, 1)) && (
              <div><dt>Pasado a {nombreMes(sumarMeses(mes, 1))}</dt><dd>{ver.principal(-r.pasadoAlSiguiente)}</dd></div>
            )}
            <div className="fuerte"><dt>Te queda al pagar todo</dt><dd>{ver.principal(r.quedaTrasPagar)}<small>{ver.otra(r.quedaTrasPagar)}</small></dd></div>
          </dl>
        </div>
        <button type="button" className={r.libreRestante < 0 ? 'cifra negativa' : 'cifra'} onClick={() => ir('ahorro')}>
          <span className="rotulo">Libre restante</span>
          <Total monto={r.libreRestante} en={r} />
        </button>
        <button type="button" className="cifra" onClick={() => ir('ahorro')}>
          <span className="rotulo">Total ahorrado</span>
          <Total monto={r.ahorroAcumulado} en={r} />
        </button>
        <button type="button" className="cifra extra" onClick={() => ir('ingresos')}>
          <span className="rotulo">Ingresos</span>
          <Total monto={r.ingresos} en={r} />
        </button>
        <button type="button" className="cifra extra" onClick={() => ir('mensuales')}>
          <span className="rotulo">Separar para gastos mensuales</span>
          <Total monto={r.gastosMensuales} en={r} />
        </button>
        <button type="button" className="cifra extra" onClick={() => ir('ahorro')}>
          <span className="rotulo">Separar para ahorro</span>
          <Total monto={r.ahorro} en={r} />
        </button>
        <button type="button" className="cifra extra" onClick={() => ir('anotar')}>
          <span className="rotulo">Gastos anotados</span>
          <Total monto={r.gastosPuntuales} en={r} />
        </button>
      </div>
      <button type="button" className="enlace ver-cifras" aria-expanded={verCifras} aria-controls="cifras"
        onClick={() => setVerCifras(!verCifras)}>
        {verCifras ? 'Ver menos' : 'Ver ingresos, lo separado y lo gastado'}
      </button>
      {traido && traido.monto > 0 && (
        <p className="texto traido">
          {traido.negativo ? `Se descontó lo que faltó en ${nombreMes(anterior)}: ` : `Incluye lo que sobró de ${nombreMes(anterior)}: `}
          {formatear(traido.monto, traido.moneda)}.{' '}
          <button type="button" className="enlace" onClick={() => hacer(pasarSaldo(mes, null), 'Deshecho')}>Deshacer</button>
        </p>
      )}
      <Alertas r={r} conTopes />
      {r.quedaTrasPagar < 0 && r.deficit === 0 && (
        <Alerta>No alcanza para todo lo que falta pagar: faltan <strong>{ver.principal(-r.quedaTrasPagar)}</strong>.</Alerta>
      )}
      <button type="button" className="boton boton-anotar" onClick={() => ir('anotar')}>
        <Icono n="anotar" /> Anotar un gasto
      </button>
      <div className="columnas">
        {cuotas.length > 0 && <MensualesPorPagar cuotas={cuotas} />}
        <Graficos r={r} />
      </div>
    </>
  )
}
