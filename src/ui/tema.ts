import { useState } from 'react'

/** Temas de color. Los colores de la app están en estilos.css; acá van solo los de la muestra y la barra del navegador. */
export const TEMAS = [
  { id: 'verde', nombre: 'Verde', principal: '#124e43', destaque: '#c8e66b', fondo: ['#f1f3f0', '#121c19'] },
  { id: 'azul', nombre: 'Azul', principal: '#1d3f73', destaque: '#9fd0ff', fondo: ['#eff2f6', '#12161c'] },
  { id: 'violeta', nombre: 'Violeta', principal: '#4a2577', destaque: '#d9b8ff', fondo: ['#f3f1f7', '#17121c'] },
  { id: 'rosa', nombre: 'Rosa', principal: '#7e1d48', destaque: '#ffb8d4', fondo: ['#f7f1f3', '#1c1217'] },
  { id: 'naranja', nombre: 'Naranja', principal: '#7f3210', destaque: '#ffc46b', fondo: ['#f6f2ee', '#1c1612'] },
  { id: 'grafito', nombre: 'Grafito', principal: '#26282d', destaque: '#ffffff', fondo: ['#f1f1f2', '#161718'] },
  { id: 'amiga', nombre: 'Amiga', principal: '#0055aa', destaque: '#ff8800', fondo: ['#959595', '#0055aa'] },
] as const

export type IdTema = (typeof TEMAS)[number]['id']

// Mismas claves que usa public/tema.js para pintar el tema antes de que cargue la app.
const CLAVE_TEMA = 'finanzas-tema'
const CLAVE_MODO = 'finanzas-modo'

export const MODOS = [
  { id: 'auto', nombre: 'Como el sistema' },
  { id: 'claro', nombre: 'Claro' },
  { id: 'oscuro', nombre: 'Oscuro' },
] as const
export type Modo = (typeof MODOS)[number]['id']

function leerModo(): Modo {
  try {
    const m = localStorage.getItem(CLAVE_MODO)
    return MODOS.find((x) => x.id === m)?.id ?? 'auto'
  } catch {
    return 'auto'
  }
}

const guardarClave = (clave: string, valor: string) => {
  try {
    localStorage.setItem(clave, valor)
  } catch {
    // Sin almacenamiento (modo privado viejo): dura hasta cerrar la app.
  }
}

function leerTema(): IdTema {
  try {
    const t = localStorage.getItem(CLAVE_TEMA)
    return TEMAS.find((x) => x.id === t)?.id ?? 'verde'
  } catch {
    return 'verde'
  }
}

export function aplicarTema(id: IdTema = leerTema(), modo: Modo = leerModo()) {
  const tema = TEMAS.find((x) => x.id === id) ?? TEMAS[0]
  const html = document.documentElement
  if (tema.id === 'verde') delete html.dataset.tema
  else html.dataset.tema = tema.id
  if (modo === 'auto') delete html.dataset.modo
  else html.dataset.modo = modo
  // Color de la barra del navegador (Android, Safari): una etiqueta para claro y otra para oscuro.
  document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]').forEach((m) => {
    const oscuro = modo === 'oscuro' || (modo === 'auto' && m.media.includes('dark'))
    m.content = oscuro ? tema.fondo[1] : tema.fondo[0]
  })
}

export function useTema(): [IdTema, (id: IdTema) => void] {
  const [tema, setTema] = useState(leerTema)
  const elegir = (id: IdTema) => {
    guardarClave(CLAVE_TEMA, id)
    aplicarTema(id)
    setTema(id)
  }
  return [tema, elegir]
}

export function useModo(): [Modo, (m: Modo) => void] {
  const [modo, setModo] = useState(leerModo)
  const elegir = (m: Modo) => {
    guardarClave(CLAVE_MODO, m)
    aplicarTema(undefined, m)
    setModo(m)
  }
  return [modo, elegir]
}
