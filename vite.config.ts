import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// La app se compila a dist/ y la abre Electron (electron/main.mjs) desde ahí, sin servidor.
export default defineConfig({
  plugins: [react()],
  build: {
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
})
