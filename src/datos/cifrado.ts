// Cifrado de la sincronización, lado celular (WebCrypto). Es el mismo esquema que electron/cifrado.mjs:
// PBKDF2 del código de vinculación a una clave AES-256-GCM y cada mensaje atado a su dispositivo y sentido.

export const ITERACIONES = 200_000
const texto = new TextEncoder()

export const normalizarCodigo = (c: string) => c.toUpperCase().replace(/[^0-9A-Z]/g, '')

function b64(datos: ArrayBuffer | Uint8Array): string {
  const bytes = datos instanceof Uint8Array ? datos : new Uint8Array(datos)
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
function deB64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replaceAll('-', '+').replaceAll('_', '/'))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

async function pbkdf2(codigo: string, sal: string, bits: number): Promise<string> {
  const base = await crypto.subtle.importKey('raw', texto.encode(normalizarCodigo(codigo)), 'PBKDF2', false, ['deriveBits'])
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: texto.encode(sal), iterations: ITERACIONES }, base, bits))
}

/** Viaja sin cifrar en cada pedido: sale de PBKDF2 para que no sirva para adivinar el código. */
export const idDeCodigo = (codigo: string): Promise<string> => pbkdf2(codigo, 'finanzlock-id:2', 128)

/** La clave en base64url, para guardarla. */
export async function claveDeCodigo(codigo: string): Promise<string> {
  return pbkdf2(codigo, `finanzlock-clave:${await idDeCodigo(codigo)}`, 256)
}

const aad = (id: string, sentido: string) => texto.encode(`finanzlock:1:${id}:${sentido}`)
const importar = (clave: string) => crypto.subtle.importKey('raw', deB64(clave), 'AES-GCM', false, ['encrypt', 'decrypt'])

export interface Sobre {
  iv: string
  c: string
}

export async function cifrar(clave: string, id: string, sentido: string, datos: unknown): Promise<Sobre> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const c = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(id, sentido) }, await importar(clave), texto.encode(JSON.stringify(datos)))
  return { iv: b64(iv), c: b64(c) }
}

export async function descifrar<T>(clave: string, id: string, sentido: string, sobre: Sobre): Promise<T> {
  const plano = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: deB64(sobre.iv), additionalData: aad(id, sentido) }, await importar(clave), deB64(sobre.c))
  return JSON.parse(new TextDecoder().decode(plano)) as T
}

/** Un número al azar para que cada pedido sea distinto (la PC rechaza los repetidos). */
export const nonce = () => b64(crypto.getRandomValues(new Uint8Array(12)))
