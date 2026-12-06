import { describe, expect, it } from 'vitest'
// @ts-expect-error: módulo de Electron en JavaScript, sin tipos.
import { clasificarFalla } from '../../electron/actualizar.mjs'

const falla = (detalle: string) => clasificarFalla(Object.assign(new Error('Command failed: git fetch'), { detalle }))

describe('por qué no se pudo consultar GitHub', () => {
  it('sin acceso al repositorio privado o con la sesión vencida', () => {
    expect(falla("remote: Repository not found.\nfatal: repository 'https://github.com/GaeeLordd/FinanzLock.git/' not found")).toBe('sin-permiso')
    expect(falla("fatal: Authentication failed for 'https://github.com/GaeeLordd/FinanzLock.git/'")).toBe('sin-permiso')
    expect(falla("fatal: could not read Username for 'https://github.com': terminal prompts disabled")).toBe('sin-permiso')
    expect(falla('The requested URL returned error: 403')).toBe('sin-permiso')
  })
  it('sin internet o con GitHub caído', () => {
    expect(falla("fatal: unable to access 'https://github.com/GaeeLordd/FinanzLock.git/': Could not resolve host: github.com")).toBe('sin-conexion')
    expect(falla('The requested URL returned error: 502')).toBe('sin-conexion')
    expect(clasificarFalla(Object.assign(new Error('Command failed'), { killed: true, signal: 'SIGTERM' }))).toBe('sin-conexion')
  })
})
