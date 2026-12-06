import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { crearCategoria, editarCategoria, ordenarCategorias } from '../../dominio/acciones.ts'
import { COLORES_CATEGORIA, normalizar, ordenadas } from '../../dominio/categorias.ts'
import { formatear } from '../../dominio/dinero.ts'
import type { Categoria } from '../../dominio/tipos.ts'
import { CampoMonto, Campo, dineroDe, Formulario, Ventana } from '../componentes.tsx'
import type { ValorMonto } from '../componentes.tsx'
import { useApp } from '../contexto.tsx'

export function Categorias() {
  const { datos, hacer } = useApp()
  const [ventana, setVentana] = useState<Categoria | 'nueva' | null>(null)
  const lista = ordenadas(datos.categorias)
  const activas = lista.filter((c) => !c.archivada)
  const archivadas = lista.filter((c) => c.archivada)
  // Mientras se arrastra, el orden se ve acá; se guarda al soltar.
  const [orden, setOrden] = useState<string[] | null>(null)
  const [arrastrada, setArrastrada] = useState<string | null>(null)
  const ul = useRef<HTMLUListElement>(null)
  const visibles = orden ? orden.map((id) => activas.find((c) => c.id === id)!).filter(Boolean) : activas

  function guardarOrden(ids: string[]) {
    // Las archivadas quedan al final, en su orden de siempre.
    const todas = [...ids, ...archivadas.map((c) => c.id)]
    const ops = ordenarCategorias(datos, todas)
    const despues = { ...datos, categorias: datos.categorias.map((c) => ({ ...c, orden: todas.indexOf(c.id) })) }
    if (ops.length) hacer(ops, 'Orden guardado', ordenarCategorias(despues, lista.map((c) => c.id)))
  }

  function empezar(e: PointerEvent<HTMLButtonElement>, id: string) {
    e.currentTarget.setPointerCapture(e.pointerId)
    setOrden(activas.map((c) => c.id))
    setArrastrada(id)
  }
  function mover(e: PointerEvent<HTMLButtonElement>, id: string) {
    if (!orden || !ul.current) return
    const filas = [...ul.current.children] as HTMLElement[]
    const destino = filas.findIndex((f) => {
      const r = f.getBoundingClientRect()
      return e.clientY >= r.top && e.clientY < r.bottom
    })
    const desde = orden.indexOf(id)
    if (destino < 0 || destino === desde) return
    const nuevo = orden.filter((x) => x !== id)
    nuevo.splice(destino, 0, id)
    setOrden(nuevo)
  }
  function soltar() {
    if (orden) guardarOrden(orden)
    setOrden(null)
    setArrastrada(null)
  }
  function conTeclado(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const paso = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    const j = i + paso
    if (!paso || j < 0 || j >= activas.length) return
    e.preventDefault()
    const ids = activas.map((c) => c.id)
    ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
    guardarOrden(ids)
  }

  return (
    <>
      <h1>Categorías</h1>
      <section className="tarjeta">
        <p className="texto">Tocá una para cambiarle el nombre, el color o ponerle un tope por mes. Arrastrá ⠿ para ordenarlas.</p>
        <ul className="lista categorias" ref={ul}>
          {visibles.map((c, i) => (
            <li key={c.id} className={c.id === arrastrada ? 'arrastrada' : undefined}>
              {visibles.length > 1 && (
                <button type="button" className="asa" aria-label={`Mover ${c.nombre} (flechas arriba y abajo)`}
                  onPointerDown={(e) => empezar(e, c.id)} onPointerMove={(e) => mover(e, c.id)} onPointerUp={soltar} onPointerCancel={soltar}
                  onKeyDown={(e) => conTeclado(e, i)}>⠿</button>
              )}
              <button type="button" className="fila" onClick={() => setVentana(c)}>
                <span className="nombre">
                  <i className="punto" style={{ background: c.color ?? 'var(--serie-1)' }} aria-hidden="true" />
                  {c.nombre}
                  {c.tope && <small>Tope: {formatear(c.tope.monto, c.tope.moneda)} por mes</small>}
                </span>
              </button>
              {activas.length > 1 && (
                <button type="button" className="enlace" aria-label={`Archivar ${c.nombre}`}
                  onClick={() => hacer(editarCategoria(c, { archivada: true }), `${c.nombre} archivada`)}>Archivar</button>
              )}
            </li>
          ))}
        </ul>
        <button type="button" className="boton" onClick={() => setVentana('nueva')}>Crear categoría</button>
      </section>
      {archivadas.length > 0 && (
        <section className="tarjeta">
          <h2>Archivadas</h2>
          <p className="texto">No se ofrecen al anotar, pero los gastos viejos las conservan.</p>
          <ul className="lista">
            {archivadas.map((c) => (
              <li key={c.id}>
                <span className="fila"><span className="nombre">{c.nombre}</span></span>
                <button type="button" className="enlace" aria-label={`Recuperar ${c.nombre}`}
                  onClick={() => hacer(editarCategoria(c, { archivada: false }), `${c.nombre} recuperada`)}>Recuperar</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {ventana && <EditarCategoria c={ventana === 'nueva' ? null : ventana} alCerrar={() => setVentana(null)} />}
    </>
  )
}

function EditarCategoria({ c, alCerrar }: { c: Categoria | null; alCerrar(): void }) {
  const { datos, hacer, principal } = useApp()
  const [nombre, setNombre] = useState(c?.nombre ?? '')
  const [tope, setTope] = useState<ValorMonto>({
    texto: c?.tope ? String(c.tope.monto / 100).replace('.', ',') : '',
    moneda: c?.tope?.moneda ?? principal,
  })
  const [color, setColor] = useState<string | null>(c?.color ?? null)
  const [error, setError] = useState('')
  function guardar() {
    const n = nombre.trim()
    if (!n) return setError('Escribí un nombre.')
    const repetida = datos.categorias.find((x) => x.id !== c?.id && normalizar(x.nombre) === normalizar(n))
    if (repetida) return setError(repetida.archivada ? 'Ya existe y está archivada: podés recuperarla.' : 'Ya existe una categoría con ese nombre.')
    const d = dineroDe(tope)
    if (tope.texto.trim() && !d) return setError('Revisá el tope: escribilo así, 30000 o 12,50, o dejalo vacío.')
    const cambios = { nombre: n, tope: d, color }
    hacer(c ? editarCategoria(c, cambios) : crearCategoria(datos, n, undefined, cambios), c ? 'Categoría guardada' : 'Categoría creada')
    alCerrar()
  }
  return (
    <Ventana titulo={c ? 'Editar categoría' : 'Nueva categoría'} alCerrar={alCerrar}>
      <Formulario alEnviar={guardar}>
        <Campo etiqueta="Nombre">
          {(id) => <input id={id} type="text" autoFocus={!c} maxLength={40} value={nombre} autoComplete="off" onChange={(e) => setNombre(e.target.value)} />}
        </Campo>
        <CampoMonto etiqueta="Tope por mes (opcional)" valor={tope} alCambiar={setTope} />
        <fieldset className="campo colores">
          <legend>Color en los gráficos</legend>
          <div>
            {[null, ...COLORES_CATEGORIA].map((x) => (
              <label key={x ?? 'ninguno'} className={x ? 'color' : 'color sin-color'}>
                <input type="radio" name="color" checked={color === x} onChange={() => setColor(x)} aria-label={x ? `Color ${x}` : 'Color de siempre'} />
                <span style={x ? { background: x } : undefined} />
              </label>
            ))}
          </div>
        </fieldset>
        {error && <p className="ayuda error" role="alert">{error}</p>}
        <button type="submit" className="boton">Guardar</button>
      </Formulario>
    </Ventana>
  )
}
