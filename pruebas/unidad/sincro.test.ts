import { describe, expect, it } from 'vitest'
// @ts-expect-error: módulos de Electron en JavaScript, sin tipos.
import * as pc from '../../electron/cifrado.mjs'
// @ts-expect-error: módulos de Electron en JavaScript, sin tipos.
import { aplicarOps as aplicarEnPC, validarOps } from '../../electron/ops.mjs'
import * as celular from '../../src/datos/cifrado.ts'
import type { Estado, Op } from '../../src/dominio/documentos.ts'
import { aplicarOps, estadoVacio, QUITAR } from '../../src/dominio/documentos.ts'
import { codificarOps, decodificarOps } from '../../src/dominio/transporte.ts'

const ops: Op[] = [
  { tipo: 'guardar', col: 'puntuales', id: 'g1', datos: { monto: 2500, moneda: 'ARS', descripcion: 'Café', etiquetas: ['a'] } },
  { tipo: 'guardar', col: 'gastosMensuales', id: 'm1', datos: { versiones: { '2026-11': { monto: 1 }, '2026-12': { monto: 2 } }, estados: { '2026-12': 'activo' } } },
  { tipo: 'combinar', col: 'gastosMensuales', id: 'm1', datos: { versiones: { '2026-12': QUITAR, '2027-01': { monto: 3 } } } },
  { tipo: 'combinar', col: 'config', id: 'general', datos: { tarjetas: { t1: { nombre: 'Visa' } } } },
  { tipo: 'combinar', col: 'config', id: 'general', datos: { tarjetas: { t1: QUITAR }, dolar: 'blue' } },
  { tipo: 'guardar', col: 'puntuales', id: 'g2', datos: { monto: 1 } },
  { tipo: 'borrar', col: 'puntuales', id: 'g2' },
]

describe('operaciones en JSON', () => {
  it('ida y vuelta sin perder QUITAR', () => {
    const json = JSON.parse(JSON.stringify(codificarOps(ops)))
    expect(decodificarOps(json)).toEqual(ops)
  })

  it('la PC llega a lo mismo que la app', () => {
    const enApp = aplicarOps(estadoVacio(), ops)
    const enPC = aplicarEnPC({}, JSON.parse(JSON.stringify(codificarOps(ops)))) as Partial<Estado>
    expect({ ...estadoVacio(), ...enPC }).toEqual(enApp)
    expect(enApp.gastosMensuales.m1).toEqual({ versiones: { '2026-11': { monto: 1 }, '2027-01': { monto: 3 } }, estados: { '2026-12': 'activo' } })
    expect(enApp.config.general).toEqual({ tarjetas: {}, dolar: 'blue' })
  })

  it('rechaza operaciones raras de afuera', () => {
    expect(() => decodificarOps([{ tipo: 'guardar', col: 'usuarios', id: 'x', datos: {} }])).toThrow()
    expect(() => decodificarOps([{ tipo: 'guardar', col: 'puntuales', id: '../x', datos: {} }])).toThrow()
    expect(() => validarOps([{ tipo: 'combinar', col: 'puntuales', id: 'x', datos: 'texto' }])).toThrow()
    expect(() => validarOps({})).toThrow()
  })
})

describe('cifrado entre la PC y el celular', () => {
  const codigo = 'ABCDE23456'

  it('los dos sacan el mismo identificador y la misma clave del código', async () => {
    expect(await celular.idDeCodigo(codigo)).toBe(pc.idDeCodigo(codigo))
    expect(await celular.idDeCodigo('abcde-23456')).toBe(pc.idDeCodigo(codigo))
    expect(await celular.claveDeCodigo(codigo)).toBe(pc.claveDeCodigo(codigo))
  })

  it('el identificador, que viaja sin cifrar, no es un hash rápido del código', async () => {
    const { createHash } = await import('node:crypto')
    const rapido = createHash('sha256').update(`finanzlock-id:${codigo}`).digest('base64url').slice(0, 22)
    expect(pc.idDeCodigo(codigo)).not.toBe(rapido)
    expect(pc.idDeCodigo(codigo)).toHaveLength(22)
  })

  it('lo que cifra uno lo descifra el otro', async () => {
    const id = pc.idDeCodigo(codigo)
    const clave = pc.claveDeCodigo(codigo)
    const pedido = { t: 1, n: 'x', lotes: [{ id: 'l', ops: codificarOps(ops) }] }
    expect(pc.descifrar(clave, id, 'pedido', await celular.cifrar(clave, id, 'pedido', pedido))).toEqual(JSON.parse(JSON.stringify(pedido)))
    const respuesta = { marca: 'm', estado: { puntuales: { g1: { monto: 1 } } } }
    expect(await celular.descifrar(clave, id, 'respuesta', pc.cifrar(clave, id, 'respuesta', respuesta))).toEqual(respuesta)
  })

  it('rechaza otra clave, otro sentido o un mensaje tocado', async () => {
    const id = pc.idDeCodigo(codigo)
    const clave = pc.claveDeCodigo(codigo)
    const sobre = await celular.cifrar(clave, id, 'pedido', { hola: 1 })
    expect(() => pc.descifrar(pc.claveDeCodigo('ZZZZZ99999'), id, 'pedido', sobre)).toThrow()
    expect(() => pc.descifrar(clave, id, 'respuesta', sobre)).toThrow()
    const tocado = { ...sobre, c: (sobre.c[0] === 'A' ? 'B' : 'A') + sobre.c.slice(1) }
    expect(() => pc.descifrar(clave, id, 'pedido', tocado)).toThrow()
  })

  it('los códigos nuevos tienen 10 caracteres sin letras confusas', () => {
    for (let i = 0; i < 50; i++) expect(pc.nuevoCodigo()).toMatch(/^[2-9A-HJ-NP-Z]{10}$/)
  })
})
