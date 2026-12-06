// La PC como centro de la sincronización: atiende a los celulares vinculados dentro de la red de wifi.
// Solo se enciende si hay celulares vinculados o se está vinculando uno (así Windows no pregunta por el
// firewall a quien no lo usa). Todo lo que viaja va cifrado (ver cifrado.mjs).
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { hostname, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import QRCode from 'qrcode'
import { claveDeCodigo, cifrar, descifrar, idDeCodigo, mostrarCodigo, nuevoCodigo } from './cifrado.mjs'

export const PUERTO = 47390
const MAXIMO_CUERPO = 8 * 1024 * 1024
/** Un pedido con la hora corrida más que esto (o repetido) se rechaza. */
const TOLERANCIA = 5 * 60_000
const VIGENCIA_CODIGO = 10 * 60_000
/** Cuántos lotes recientes se recuerdan por dispositivo para no aplicar dos veces uno reenviado. */
const LOTES_RECORDADOS = 500

/** Las direcciones de esta PC en la red local (las que puede usar el celular para encontrarla). */
export function direcciones() {
  return Object.values(networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
    .map((i) => i.address)
}

export function crearSincro({ carpeta, almacen, alCambiar = () => {} }) {
  const archivo = join(carpeta, 'dispositivos.json')
  let dispositivos = existsSync(archivo) ? JSON.parse(readFileSync(archivo, 'utf8')) : []
  let pendiente = null
  let servidor = null
  let error = ''
  const vistos = new Map()

  const guardar = () => {
    writeFileSync(`${archivo}.nuevo`, JSON.stringify(dispositivos, null, 2))
    renameSync(`${archivo}.nuevo`, archivo)
    alCambiar()
  }

  function responder(res, codigo, cuerpo) {
    res.writeHead(codigo, {
      'Content-Type': 'application/json',
      // El celular de prueba en el navegador viene de otro origen; lo que importa es el cifrado, no el origen.
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store',
    })
    res.end(cuerpo === undefined ? '' : JSON.stringify(cuerpo))
  }

  /** Atiende un pedido ya descifrado de un dispositivo. */
  function atender(dispositivo, pedido) {
    const ahora = Date.now()
    if (typeof pedido.t !== 'number' || Math.abs(ahora - pedido.t) > TOLERANCIA) throw new Error('Hora del celular muy distinta')
    if (typeof pedido.n !== 'string' || vistos.has(pedido.n)) throw new Error('Pedido repetido')
    vistos.set(pedido.n, ahora)
    for (const [n, t] of vistos) if (ahora - t > TOLERANCIA * 2) vistos.delete(n)

    const aplicados = []
    const rechazados = []
    const recordados = new Set(dispositivo.lotes ?? [])
    for (const lote of Array.isArray(pedido.lotes) ? pedido.lotes : []) {
      if (typeof lote?.id !== 'string') continue
      if (!recordados.has(lote.id)) {
        // Uno mal formado se descarta y se confirma igual: si no, ese celular quedaría trabado para siempre.
        try {
          almacen.escribir(lote.ops, dispositivo.id)
        } catch {
          rechazados.push(lote.id)
        }
        recordados.add(lote.id)
        dispositivo.lotes = [...recordados].slice(-LOTES_RECORDADOS)
      }
      aplicados.push(lote.id)
    }
    if (typeof pedido.nombre === 'string' && pedido.nombre.trim()) dispositivo.nombre = pedido.nombre.trim().slice(0, 60)
    dispositivo.visto = ahora
    guardar()
    const marca = almacen.marca
    return { pc: hostname(), marca, aplicados, rechazados, ...(pedido.desde === marca ? {} : { estado: almacen.leer() }) }
  }

  function alPedir(req, res) {
    if (req.method === 'OPTIONS') return responder(res, 204)
    if (req.method !== 'POST' || req.url !== '/v1/sincro') return responder(res, 404, { error: 'No existe' })
    const partes = []
    let largo = 0
    req.on('data', (d) => {
      largo += d.length
      if (largo > MAXIMO_CUERPO) req.destroy()
      else partes.push(d)
    })
    req.on('end', () => {
      let sobre
      try {
        sobre = JSON.parse(Buffer.concat(partes).toString('utf8'))
      } catch {
        return responder(res, 400, { error: 'Pedido inválido' })
      }
      // Un celular que se está vinculando se activa con su primer pedido válido.
      let dispositivo = dispositivos.find((d) => d.id === sobre?.d)
      const vinculando = !dispositivo && pendiente && pendiente.id === sobre?.d && Date.now() < pendiente.vence
      if (vinculando) dispositivo = { id: pendiente.id, clave: pendiente.clave, nombre: 'Celular', creado: Date.now(), lotes: [] }
      if (!dispositivo) return responder(res, 403, { error: 'Dispositivo no vinculado' })
      let pedido
      try {
        pedido = descifrar(dispositivo.clave, dispositivo.id, 'pedido', sobre)
      } catch {
        return responder(res, 403, { error: 'No se pudo descifrar' })
      }
      try {
        if (vinculando) {
          dispositivos.push(dispositivo)
          pendiente = null
        }
        responder(res, 200, cifrar(dispositivo.clave, dispositivo.id, 'respuesta', atender(dispositivo, pedido)))
      } catch (e) {
        responder(res, 200, cifrar(dispositivo.clave, dispositivo.id, 'respuesta', { error: e.message }))
      }
    })
  }

  function encender() {
    if (servidor) return
    error = ''
    servidor = createServer(alPedir)
    servidor.on('error', (e) => {
      error = e.code === 'EADDRINUSE' ? `El puerto ${PUERTO} está ocupado por otro programa.` : e.message
      servidor = null
      alCambiar()
    })
    servidor.listen(PUERTO, '0.0.0.0')
  }
  function apagarSiNoHaceFalta() {
    if (servidor && !dispositivos.length && !pendiente) {
      servidor.close()
      servidor = null
    }
  }
  if (dispositivos.length) encender()

  return {
    PUERTO,
    /** Prepara un código nuevo (vence en 10 minutos) y enciende el servidor. */
    async vincular() {
      const codigo = nuevoCodigo()
      pendiente = { id: idDeCodigo(codigo), clave: claveDeCodigo(codigo), vence: Date.now() + VIGENCIA_CODIGO }
      encender()
      const ips = direcciones()
      const texto = `FINANZLOCK1:${Buffer.from(JSON.stringify({ pc: hostname(), ips, puerto: PUERTO, codigo })).toString('base64url')}`
      const qr = await QRCode.toString(texto, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
      return { codigo: mostrarCodigo(codigo), ips, puerto: PUERTO, qr, vence: pendiente.vence }
    },
    cancelarVinculo() {
      pendiente = null
      apagarSiNoHaceFalta()
    },
    listar: () => ({
      dispositivos: dispositivos.map(({ id, nombre, creado, visto }) => ({ id, nombre, creado, visto: visto ?? null })),
      vinculando: !!pendiente && Date.now() < pendiente.vence,
      encendido: !!servidor,
      error,
      ips: direcciones(),
    }),
    quitar(id) {
      dispositivos = dispositivos.filter((d) => d.id !== id)
      guardar()
      apagarSiNoHaceFalta()
    },
    hayDispositivos: () => dispositivos.length > 0,
    cerrar: () => servidor?.close(),
  }
}
