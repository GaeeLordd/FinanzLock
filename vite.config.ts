import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// La app se compila a dist/ y la abre Electron (electron/main.mjs) desde ahí, sin servidor.
// Con --mode android se compila a dist-android/, que Capacitor copia adentro de la app de Android.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  build: {
    outDir: mode === 'android' ? 'dist-android' : 'dist',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'react', test: /node_modules[\/](react|react-dom|scheduler)[\/]/ }],
        },
      },
    },
  },
  test: {
    projects: [{ test: { name: 'unidad', include: ['pruebas/unidad/**/*.test.ts'] } }],
  },
}))
