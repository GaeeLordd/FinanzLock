import type { ReactNode } from 'react'

// El mismo dibujo está copiado en index.html (la portada que se ve antes de que cargue la app): si se cambia uno, cambiar el otro.

/** Logo de la app: el anillo de tres partes, sin el cuadrado de fondo del ícono. */
export const LogoAnillo = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="70 70 372 372" fill="none" strokeWidth="62" aria-hidden="true">
    <path d="M256 106 A150 150 0 0 1 385.9 331" stroke="#c8e66b" />
    <path d="M374.2 348.3 A150 150 0 0 1 137.8 348.3" stroke="#7cc4ae" />
    <path d="M126.1 331 A150 150 0 0 1 235.1 107.5" stroke="#f3f7f1" />
  </svg>
)

const Fondo = () => (
  <svg className="portada-fondo" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path d="M0 640 C120 560 210 700 400 520 L400 800 L0 800 Z" fill="#1f8a5e" opacity="0.18" />
    <path d="M0 700 C140 620 250 760 400 640 L400 800 L0 800 Z" fill="#0d5a3d" opacity="0.35" />
    <path d="M0 470 C110 420 200 520 400 300" stroke="#7de0b0" strokeOpacity="0.22" fill="none" />
    <path d="M0 520 C150 470 230 560 400 360" stroke="#7de0b0" strokeOpacity="0.12" fill="none" />
    <g stroke="#a6ecce" strokeOpacity="0.12">
      <path d="M0 150 L230 0" /><path d="M0 190 L270 0" /><path d="M0 230 L310 0" />
      <path d="M80 270 V520" /><path d="M300 170 V520" /><path d="M330 70 V420" />
    </g>
    <g fill="#a6ecce">
      <circle cx="280" cy="230" r="1.6" opacity="0.5" /><circle cx="350" cy="250" r="1.2" opacity="0.4" />
      <circle cx="60" cy="560" r="1.4" opacity="0.4" /><circle cx="330" cy="560" r="1.6" opacity="0.5" />
      <circle cx="120" cy="620" r="1.2" opacity="0.35" /><circle cx="250" cy="150" r="1" opacity="0.4" />
    </g>
  </svg>
)

/**
 * Pantalla completa con la marca: se usa mientras carga la app, mientras se actualiza y cuando hay que actualizarla.
 * Con `estado` muestra la ruedita y ese texto abajo; con `children`, el contenido va debajo del nombre.
 * `anima` hace la entrada (para las que aparecen sobre la app, no para la que sigue a la de index.html).
 */
export function Portada({ estado, anima = false, children }: { estado?: string; anima?: boolean; children?: ReactNode }) {
  return (
    <main className={anima ? 'portada anima' : 'portada'}>
      <Fondo />
      <div className="portada-centro">
        <LogoAnillo className="portada-logo" />
        <h1 className="portada-nombre">FinanzLock</h1>
        <p className="portada-lema">Tu control financiero</p>
        {children}
      </div>
      <div className="portada-estado" role="status">
        {estado && <><div className="portada-giro" /><p>{estado}</p></>}
      </div>
    </main>
  )
}
