import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode, SubmitEvent } from 'react'
import { ordenadas } from '../dominio/categorias.ts'
import { aARS, aUSD, convertir, formatear, formatearPesos, leerMonto, otraMoneda } from '../dominio/dinero.ts'
import { nombreMes, sumarMeses } from '../dominio/fechas.ts'
import type { Dinero, Moneda } from '../dominio/tipos.ts'
import { useApp } from './contexto.tsx'

const TRAZOS = {
  inicio: 'M3 11.5 12 4l9 7.5M5.5 9.8V20h13V9.8',
  mensuales: 'M4 6.5h16V20H4zM4 10.5h16M8 3.5v5M16 3.5v5M8.5 15l2.3 2.3 4.7-4.6',
  anotar: 'M12 5v14M5 12h14',
  ahorro: 'M12 3.5v17M16.5 7.5c-.8-1.4-2.4-2-4.5-2-2.6 0-4.4 1.2-4.4 3.1 0 4.5 9.2 2 9.2 6.6 0 2-1.9 3.3-4.8 3.3-2.4 0-4.2-.8-5-2.4',
  mas: 'M5 12h.01M12 12h.01M19 12h.01',
  ingresos: 'M12 4v12M6.5 11 12 16.5 17.5 11M4 20.5h16',
  categorias: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  moneda: 'M4 8h14l-3.5-3.5M20 16H6l3.5 3.5',
  respaldo: 'M12 15.5V4M7.5 8.5 12 4l4.5 4.5M4 15v5h16v-5',
  izquierda: 'M15 5l-7 7 7 7',
  derecha: 'M9 5l7 7-7 7',
  cerrar: 'M6 6l12 12M18 6 6 18',
  alerta: 'M12 4 2.8 20h18.4zM12 10v4.5M12 17.3h.01',
  listo: 'M5 12.5l4.5 4.5L19 7.5',
  tarjetas: 'M3 6h18v12H3zM3 10h18M7 14.5h4',
  tendencias: 'M4 4v16h16M8 15l3.5-4 3 3L20 7',
  buscar: 'M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4.5-4.5',
} as const
export type NombreIcono = keyof typeof TRAZOS

export function Icono({ n, tam = 22 }: { n: NombreIcono; tam?: number }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === 'mas' ? 3 : 1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={TRAZOS[n]} />
    </svg>
  )
}

export function SelectorMes() {
  const { mes, mesActual, verMes } = useApp()
  return (
    <div className="selector-mes">
      <button type="button" className="boton-icono" aria-label="Mes anterior" onClick={() => verMes(sumarMeses(mes, -1))}>
        <Icono n="izquierda" />
      </button>
      <strong aria-live="polite">{nombreMes(mes)}</strong>
      <button type="button" className="boton-icono" aria-label="Mes siguiente" onClick={() => verMes(sumarMeses(mes, 1))}>
        <Icono n="derecha" />
      </button>
      {mes !== mesActual && (
        <button type="button" className="enlace" onClick={() => verMes(mesActual)}>Ir a este mes</button>
      )}
    </div>
  )
}

/** Para totales: los pesos sin centavos. */
export const formatearTotal = (centavos: number, moneda: Moneda) =>
  moneda === 'ARS' ? formatearPesos(centavos) : formatear(centavos, 'USD')

/** En qué moneda están los montos y con qué dólar pasarlos a la otra (por ejemplo, un resumen del mes). */
export interface Base {
  moneda: Moneda
  cambio: number
}

/** Formatea montos de `base` en la moneda principal y en la otra. */
export function useVer(base: Base) {
  const { principal } = useApp()
  const otra = otraMoneda(principal)
  return {
    principal: (n: number) => formatearTotal(convertir(n, base.moneda, principal, base.cambio), principal),
    otra: (n: number) => formatearTotal(convertir(n, base.moneda, otra, base.cambio), otra),
  }
}

/** Total en la moneda principal con su equivalente en la otra. */
export function Total({ monto, en }: { monto: number; en: Base }) {
  const ver = useVer(en)
  return (
    <>
      <span className="monto">{ver.principal(monto)}</span>
      <span className="equivale">{ver.otra(monto)}</span>
    </>
  )
}

/** Monto en su moneda original y, debajo, en la otra. */
export function Monto({ d, cambio }: { d: Dinero; cambio: number }) {
  return (
    <span className="monto-doble">
      <span className="monto">{formatear(d.monto, d.moneda)}</span>
      <span className="equivale">
        {d.moneda === 'ARS' ? formatear(aUSD(d, cambio), 'USD') : formatearPesos(aARS(d, cambio))}
      </span>
    </span>
  )
}

export function Alerta({ tipo = 'aviso', children }: { tipo?: 'aviso' | 'grave' | 'bien'; children: ReactNode }) {
  return (
    <div className={`alerta alerta-${tipo}`} role="status">
      <Icono n={tipo === 'bien' ? 'listo' : 'alerta'} />
      <div>{children}</div>
    </div>
  )
}

// --- Campos -------------------------------------------------------------------

export interface ValorMonto {
  texto: string
  moneda: Moneda
}

interface PropsMonto {
  etiqueta: string
  valor: ValorMonto
  alCambiar(v: ValorMonto): void
  fijo?: boolean
  foco?: boolean
  grande?: boolean
  permiteCero?: boolean
  cambio?: number
}

/** Lee el campo y devuelve el dinero, o null si está vacío, mal escrito o en cero sin permitirlo. */
export function dineroDe(v: ValorMonto, permiteCero = false): Dinero | null {
  const monto = leerMonto(v.texto)
  return monto === null || (monto === 0 && !permiteCero) ? null : { monto, moneda: v.moneda }
}

export function CampoMonto({ etiqueta, valor, alCambiar, fijo, foco, grande, permiteCero, cambio }: PropsMonto) {
  const id = useId()
  const app = useApp()
  const usado = cambio ?? app.cambio
  const dinero = dineroDe(valor, permiteCero)
  const mal = valor.texto.trim() !== '' && !dinero
  return (
    <div className={`campo campo-monto${grande ? ' grande' : ''}`}>
      <label htmlFor={id}>{etiqueta}</label>
      <div className="fila-monto">
        <input
          id={id} name="monto" type="text" inputMode="decimal" autoComplete="off" enterKeyHint="done" placeholder="0" required
          autoFocus={foco} value={valor.texto} aria-invalid={mal} aria-describedby={`${id}-ayuda`}
          onChange={(e) => alCambiar({ ...valor, texto: e.target.value })}
        />
        {fijo ? (
          <span className="sufijo">{valor.moneda}</span>
        ) : (
          <div className="segmentos" role="group" aria-label="Moneda">
            {(['ARS', 'USD'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={valor.moneda === m} aria-label={m === 'ARS' ? 'Pesos' : 'Dólares'}
                onClick={() => alCambiar({ ...valor, moneda: m })}>
                {m === 'ARS' ? 'Pesos' : 'USD'}
              </button>
            ))}
          </div>
        )}
      </div>
      <p id={`${id}-ayuda`} className={mal ? 'ayuda error' : 'ayuda'}>
        {mal
          ? 'Escribí el monto así: 3000 o 12,50'
          : dinero && usado > 0
            ? `${formatear(dinero.monto, dinero.moneda)} = ${
                dinero.moneda === 'ARS' ? formatear(aUSD(dinero, usado), 'USD') : formatearPesos(aARS(dinero, usado))
              }`
            : ' '}
      </p>
    </div>
  )
}

export function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      {children(id)}
      {ayuda && <p className="ayuda">{ayuda}</p>}
    </div>
  )
}

export function SelectorCategoria({ valor, alCambiar }: { valor: string; alCambiar(id: string): void }) {
  const { datos } = useApp()
  const nombre = useId()
  // La categoría ya usada se ofrece aunque después se haya archivado.
  const lista = ordenadas(datos.categorias.filter((c) => !c.archivada || c.id === valor))
  return (
    <fieldset className="campo fichas">
      <legend>Categoría</legend>
      <div>
        {lista.map((c) => (
          <label key={c.id} className="ficha">
            <input type="radio" name={nombre} value={c.id} checked={valor === c.id} onChange={() => alCambiar(c.id)} />
            <span>{c.nombre}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// --- Ventanas -----------------------------------------------------------------

export function Ventana({ titulo, alCerrar, children }: { titulo: string; alCerrar(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  // Si ya se escribió o eligió algo, tocar fuera no la cierra: en el celular pasa sin querer y se pierde lo cargado.
  const conCambios = useRef(false)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={alCerrar} onInput={() => { conCambios.current = true }}
      onMouseDown={(e) => e.target === e.currentTarget && !conCambios.current && e.currentTarget.close()}>
      <div className="ventana">
        <header>
          <h2 id={id}>{titulo}</h2>
          <button type="button" className="boton-icono" aria-label="Cerrar" onClick={() => ref.current?.close()}>
            <Icono n="cerrar" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

interface Confirmacion {
  titulo: string
  texto: ReactNode
  accion: string
  alAceptar(): void
}

/** Pregunta antes de hacer algo que no se puede deshacer. */
export function useConfirmar(): [ReactNode, (c: Confirmacion) => void] {
  const [c, setC] = useState<Confirmacion | null>(null)
  const nodo = c && (
    <Ventana titulo={c.titulo} alCerrar={() => setC(null)}>
      <div className="texto">{c.texto}</div>
      <div className="acciones">
        <button type="button" className="boton secundario" autoFocus onClick={() => setC(null)}>Cancelar</button>
        <button type="button" className="boton peligro" onClick={() => { setC(null); c.alAceptar() }}>{c.accion}</button>
      </div>
    </Ventana>
  )
  return [nodo, setC]
}

export function Formulario({ alEnviar, children, className }: { alEnviar(): void; children: ReactNode; className?: string }) {
  return (
    <form className={className} noValidate
      onSubmit={(e: SubmitEvent<HTMLFormElement>) => { e.preventDefault(); e.stopPropagation(); alEnviar() }}>
      {children}
    </form>
  )
}
