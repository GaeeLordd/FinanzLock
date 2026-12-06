import type { Categoria, Datos } from './tipos.ts'

/** IDs fijos: si dos dispositivos crean las iniciales a la vez, son las mismas. */
export const CATEGORIAS_INICIALES: Categoria[] = [
  ['suscripciones', 'Suscripciones'],
  ['internet-telefono', 'Internet y teléfono'],
  ['casa', 'Casa'],
  ['comida', 'Comida'],
  ['transporte', 'Transporte'],
  ['regalos', 'Regalos'],
  ['salud', 'Salud'],
  ['ocio', 'Ocio'],
  ['otros', 'Otros'],
].map(([id, nombre], orden) => ({ id: id!, nombre: nombre!, archivada: false, orden }))

export const OCIO = 'ocio'

/** Colores que se pueden elegir para una categoría. Se ven bien en claro y en oscuro. */
export const COLORES_CATEGORIA = ['#3987e5', '#d95926', '#199e70', '#c98500', '#8a5cd1', '#d0508a', '#4a9fb5', '#7a7f87'] as const
export const esColorCategoria = (x: unknown): x is string => COLORES_CATEGORIA.includes(x as never)

/** Clave para reconocer la misma descripción escrita distinto: "  MONSTER " = "Mónster". */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ')
}

/** Clave segura para usar como campo en la base (solo letras, números y espacios). */
export const claveMemoria = (texto: string) =>
  normalizar(normalizar(texto).replace(/[^\p{L}\p{N} ]/gu, ' ')).slice(0, 80)

export function ordenadas(lista: Categoria[]): Categoria[] {
  return [...lista].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'))
}

export const activas = (d: Datos) => ordenadas(d.categorias.filter((c) => !c.archivada))

export function categoriaPorDefecto(d: Datos): string {
  const lista = activas(d)
  return (lista.find((c) => c.id === OCIO) ?? lista[0])?.id ?? OCIO
}

export function categoriaSugerida(d: Datos, descripcion: string): string | null {
  const clave = claveMemoria(descripcion)
  const id = Object.hasOwn(d.memoria, clave) ? d.memoria[clave] : undefined
  return id && d.categorias.some((c) => c.id === id && !c.archivada) ? id : null
}

export const nombreCategoria = (d: Datos, id: string) =>
  d.categorias.find((c) => c.id === id)?.nombre ?? 'Sin categoría'
