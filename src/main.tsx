import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App.tsx'
import { Falla } from './ui/Falla.tsx'
import './ui/estilos.css'
import { aplicarTema } from './ui/tema.ts'

aplicarTema()

// Pide al navegador que no borre los datos guardados para usar sin conexión.
void navigator.storage?.persist?.()

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <Falla>
      <App />
    </Falla>
  </StrictMode>,
)
