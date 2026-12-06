import { useRef, useState } from 'react'
import type { Estado } from '../../dominio/documentos.ts'
import { armarDatos } from '../../dominio/documentos.ts'
import { exportarCSV, leerCopia, opsDeshacerImportar, opsImportar } from '../../dominio/respaldo.ts'
import { Alerta, Ventana } from '../componentes.tsx'
import { useApp } from '../contexto.tsx'
import { entregar, useCopia } from '../copia.ts'

export function Respaldo() {
  const { datos, hoy, mesActual, hacer, avisar } = useApp()
  const { ocupado, conDatos, exportar } = useCopia()
  const [copia, setCopia] = useState<{ estado: Estado; total: number } | null>(null)
  const entrada = useRef<HTMLInputElement>(null)

  async function elegir(archivo: File | undefined) {
    if (!archivo) return
    const l = leerCopia(await archivo.text())
    if (l.ok) setCopia(l)
    else avisar(l.error, true)
    if (entrada.current) entrada.current.value = ''
  }

  const importar = (c: Estado, reemplazar: boolean) =>
    conDatos((actual) => {
      hacer(opsImportar(actual, c, reemplazar), 'Copia importada', opsDeshacerImportar(actual, c, reemplazar))
      setCopia(null)
    }, true)

  return (
    <>
      <h1>Respaldo</h1>
      <section className="tarjeta">
        <h2>Copia de seguridad</h2>
        <p className="texto">Guarda todos tus datos en un archivo que después podés volver a cargar.</p>
        <p className="texto">
          {datos.ultimaCopia
            ? `Última copia: ${new Date(datos.ultimaCopia).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })}.`
            : 'Todavía no guardaste ninguna copia.'}
        </p>
        <div className="acciones">
          <button type="button" className="boton secundario" disabled={ocupado} onClick={() => entrada.current?.click()}>Importar copia</button>
          <button type="button" className="boton" disabled={ocupado} onClick={() => void exportar()}>
            Exportar copia
          </button>
        </div>
        <input ref={entrada} type="file" accept=".json,application/json" hidden onChange={(e) => void elegir(e.target.files?.[0])} />
      </section>
      <section className="tarjeta">
        <h2>Movimientos en CSV</h2>
        <p className="texto">Para abrir en Excel: sueldo, ingresos extra, gastos mensuales, gastos puntuales y ahorro.</p>
        <button type="button" className="boton secundario" disabled={ocupado}
          onClick={() => conDatos(async (e) => { await entregar(`finanzas-movimientos-${hoy}.csv`, exportarCSV(armarDatos(e), mesActual), 'text/csv') })}>
          Exportar CSV
        </button>
      </section>
      {copia && (
        <Ventana titulo="Importar copia" alCerrar={() => setCopia(null)}>
          <p className="texto">La copia tiene {copia.total} registros. ¿Qué hacemos con los datos que ya tenés?</p>
          <button type="button" className="boton" disabled={ocupado} onClick={() => importar(copia.estado, false)}>Sumar la copia a lo que hay</button>
          <p className="ayuda">Si un mismo registro está en los dos lados, queda el de la copia.</p>
          <button type="button" className="boton peligro" disabled={ocupado} onClick={() => importar(copia.estado, true)}>Reemplazar todo</button>
          <Alerta tipo="grave">
            Reemplazar borra lo que no esté en la copia. Se puede deshacer solo durante unos segundos, con el botón del aviso que aparece.
          </Alerta>
        </Ventana>
      )}
    </>
  )
}
