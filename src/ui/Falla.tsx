import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface Props {
  children: ReactNode
  /** En una sola pantalla se ofrece volver a Inicio; en la app entera, solo recargar. */
  alVolver?(): void
}

/** Si algo se rompe al dibujar, muestra un aviso en vez de dejar la pantalla en blanco. */
export class Falla extends Component<Props, { error: boolean }> {
  state = { error: false }

  static getDerivedStateFromError() {
    return { error: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Falla al dibujar', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    const { alVolver } = this.props
    return (
      <div className={alVolver ? 'tarjeta falla' : 'centrada falla'} role="alert">
        <h2>{alVolver ? 'Algo falló en esta pantalla' : 'Algo falló'}</h2>
        <p className="texto">Tus datos están guardados: no se perdió nada. Probá recargar la app.</p>
        <div className="acciones">
          {alVolver && (
            <button type="button" className="boton secundario" onClick={alVolver}>Ir a Inicio</button>
          )}
          <button type="button" className="boton" onClick={() => location.reload()}>Recargar</button>
        </div>
      </div>
    )
  }
}
