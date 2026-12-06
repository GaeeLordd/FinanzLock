import type { Estado } from '../dominio/documentos.ts'
import { aplicarOps, estadoVacio } from '../dominio/documentos.ts'
import type { Instantanea, Repositorio } from './repositorio.ts'

const CLAVE = 'finanzas-local'

/** Guarda todo en este navegador. Se usa al probar la interfaz con `npm run dev`, fuera de la app de escritorio. */
export function crearRepositorioLocal(almacen: Storage = localStorage): Repositorio {
  const oyentes = new Set<(i: Instantanea) => void>()
  let fallar: (m: string) => void = () => {}

  const leer = (): Estado => {
    const texto = almacen.getItem(CLAVE)
    return { ...estadoVacio(), ...(texto ? (JSON.parse(texto) as Partial<Estado>) : {}) }
  }
  const instantanea = (estado: Estado): Instantanea => ({ estado, listo: true, confirmado: true, pendientes: 0 })
  const alCambiarOtraPestana = (e: StorageEvent) => {
    if (e.key === CLAVE) for (const f of oyentes) f(instantanea(leer()))
  }

  return {
    local: true,
    suscribir(alCambiar, alFallar) {
      fallar = alFallar
      oyentes.add(alCambiar)
      addEventListener('storage', alCambiarOtraPestana)
      alCambiar(instantanea(leer()))
      return () => {
        oyentes.delete(alCambiar)
        if (!oyentes.size) removeEventListener('storage', alCambiarOtraPestana)
      }
    },
    escribir(ops) {
      const estado = aplicarOps(leer(), ops)
      try {
        almacen.setItem(CLAVE, JSON.stringify(estado))
      } catch {
        fallar('No hay espacio para guardar en este navegador.')
        return
      }
      for (const f of oyentes) f(instantanea(estado))
    },
    verDesde() {},
    leerTodo: async () => ({ estado: leer(), completo: true }),
  }
}
