// Cifrado de la sincronización entre la PC y los celulares (lado PC, con node:crypto).
// src/datos/cifrado.ts hace lo mismo en el celular con WebCrypto; pruebas/unidad/cifrado.test.ts comprueba que se entiendan.
//
// - El código de vinculación (10 caracteres) se estira con PBKDF2 a una clave AES-256: no viaja nunca.
// - El identificador sí viaja sin cifrar en cada pedido, así que también sale de PBKDF2: con un hash rápido,
//   quien lo viera en la red podría probar todos los códigos posibles en pocas horas y sacar la clave.
// - Cada mensaje va cifrado con AES-256-GCM, que además lo firma: uno modificado o con otra clave se rechaza.
// - El dato adicional (AAD) ata cada mensaje a su dispositivo y a su sentido (pedido o respuesta).
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes, randomInt } from 'node:crypto'

/** Sin letras ni números que se confundan al copiarlos a mano (0/O, 1/I/L). */
export const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const ITERACIONES = 200_000

export const nuevoCodigo = () => Array.from({ length: 10 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('')
/** Acepta el código con o sin guiones ni espacios, en minúsculas o mayúsculas. */
export const normalizarCodigo = (c) => String(c).toUpperCase().replace(/[^0-9A-Z]/g, '')
export const mostrarCodigo = (c) => `${c.slice(0, 5)}-${c.slice(5)}`

const b64 = (b) => Buffer.from(b).toString('base64url')
const deB64 = (s) => Buffer.from(String(s), 'base64url')

/** El identificador del dispositivo sale del código, así el celular no tiene que escribir nada más. */
export const idDeCodigo = (codigo) =>
  b64(pbkdf2Sync(normalizarCodigo(codigo), 'finanzlock-id:2', ITERACIONES, 16, 'sha256'))
export const claveDeCodigo = (codigo) =>
  b64(pbkdf2Sync(normalizarCodigo(codigo), `finanzlock-clave:${idDeCodigo(codigo)}`, ITERACIONES, 32, 'sha256'))

const aad = (id, sentido) => Buffer.from(`finanzlock:1:${id}:${sentido}`)

export function cifrar(clave, id, sentido, datos) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', deB64(clave), iv)
  c.setAAD(aad(id, sentido))
  const cuerpo = Buffer.concat([c.update(JSON.stringify(datos), 'utf8'), c.final(), c.getAuthTag()])
  return { iv: b64(iv), c: b64(cuerpo) }
}

export function descifrar(clave, id, sentido, { iv, c }) {
  const cuerpo = deB64(c)
  if (cuerpo.length < 17) throw new Error('Mensaje inválido')
  const d = createDecipheriv('aes-256-gcm', deB64(clave), deB64(iv))
  d.setAAD(aad(id, sentido))
  d.setAuthTag(cuerpo.subarray(-16))
  return JSON.parse(Buffer.concat([d.update(cuerpo.subarray(0, -16)), d.final()]).toString('utf8'))
}
