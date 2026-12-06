import { useState } from 'react'
import { plataforma } from '../datos/plataforma.ts'
import { marcarCopia } from '../dominio/acciones.ts'
import type { Estado } from '../dominio/documentos.ts'
import { exportarCopia } from '../dominio/respaldo.ts'
import { useApp } from './contexto.tsx'

/** En el iPhone abre "Compartir" (Archivos, correo…); en la PC descarga. false si se canceló. */
export async function entregar(nombre: string, contenido: string, tipo: string): Promise<boolean> {
  // En Android el WebView no descarga archivos: la plataforma lo guarda y abre «Compartir».
  const p = plataforma()
  if (p?.entregarArchivo) return p.entregarArchivo(nombre, contenido, tipo)
  const archivo = new File([contenido], nombre, { type: tipo })
  const esCelular = matchMedia('(pointer: coarse)').matches
  if (esCelular && navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo] })
      return true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
    }
  }
  const url = URL.createObjectURL(archivo)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}

/** Lee todos los datos y exporta la copia de seguridad. Lo usan Respaldo y el recordatorio de Inicio. */
export function useCopia() {
  const { repo, hoy, hacer, avisar } = useApp()
  const [ocupado, setOcupado] = useState(false)

  async function conDatos(f: (estado: Estado, completo: boolean) => void | Promise<void>, exigirCompleto = false) {
    setOcupado(true)
    try {
      const { estado, completo } = await repo.leerTodo()
      if (!completo && exigirCompleto) return avisar('Para esto hace falta conexión a internet.', true)
      if (!completo) avisar('Sin conexión: se exportó solo lo guardado en este dispositivo.', true)
      await f(estado, completo)
    } catch {
      avisar('No se pudo completar. Probá de nuevo.', true)
    } finally {
      setOcupado(false)
    }
  }

  // Solo cuenta como copia hecha si tiene todo (con conexión) y no se canceló al compartir.
  const exportar = () =>
    conDatos(async (e, completo) => {
      const entregada = await entregar(`finanzas-copia-${hoy}.json`, exportarCopia(e, new Date()), 'application/json')
      if (entregada && completo) hacer(marcarCopia(Date.now()), 'Copia guardada')
    })

  return { ocupado, conDatos, exportar }
}
