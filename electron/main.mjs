// Proceso principal de FinanzLock: abre la ventana, guarda los datos en esta PC y pide el PIN.
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, shell } from 'electron'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { actualizarConLaAppCerrada, bajar, buscarActualizacion, compilar, versionActual, volver } from './actualizar.mjs'
import { crearAlmacen } from './datos.mjs'
import { crearPin, pinValido } from './pin.mjs'

const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)))
const DIST = join(RAIZ, 'dist')
const ORIGEN = 'app://finanzlock'
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "connect-src 'self' https://dolarapi.com https://criptoya.com", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ')
const TIPOS = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2',
}

app.setName('FinanzLock')
// Las pruebas usan una carpeta temporal para no tocar los datos de verdad.
app.setPath('userData', process.env.FINANZLOCK_CARPETA || join(app.getPath('appData'), 'FinanzLock'))
const almacen = crearAlmacen(join(app.getPath('userData'), 'datos'))
const pin = crearPin(join(app.getPath('userData'), 'pin.json'))

// Una sola ventana a la vez: dos escribiendo el mismo archivo podrían pisarse.
if (!app.requestSingleInstanceLock()) app.exit(0)

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

let ventana
let desbloqueado = false

function crearVentana() {
  ventana = new BrowserWindow({
    width: 1280, height: 860, minWidth: 360, minHeight: 560,
    title: 'FinanzLock', icon: join(RAIZ, 'public', 'icono.ico'), backgroundColor: '#062a20', show: false,
    autoHideMenuBar: true,
    webPreferences: { preload: join(RAIZ, 'electron', 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  })
  ventana.once('ready-to-show', () => ventana.show())
  // Los enlaces externos se abren en el navegador; la ventana nunca sale de la app.
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  ventana.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${ORIGEN}/`)) e.preventDefault()
  })
  void ventana.loadURL(`${ORIGEN}/`)
}

/** Sirve dist/ con la misma política de seguridad que tenía la versión web. */
async function servir(pedido) {
  const ruta = decodeURIComponent(new URL(pedido.url).pathname)
  let archivo = resolve(DIST, `.${ruta}`)
  if (relative(DIST, archivo).startsWith('..')) return new Response('', { status: 404 })
  if (ruta === '/' || !extname(ruta)) archivo = join(DIST, 'index.html')
  try {
    const cuerpo = await readFile(archivo)
    return new Response(cuerpo, {
      headers: {
        'Content-Type': TIPOS[extname(archivo)] ?? 'application/octet-stream',
        'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache',
      },
    })
  } catch {
    return new Response('', { status: 404 })
  }
}

/** Solo responde a la página de la app, nunca a otra cosa cargada en la ventana. */
function atender(canal, f) {
  ipcMain.handle(canal, (e, ...args) => {
    if (!e.senderFrame?.url.startsWith(`${ORIGEN}/`)) throw new Error('Origen no permitido')
    return f(...args)
  })
}
const conLlave = (f) => (...args) => {
  if (!desbloqueado) throw new Error('FinanzLock está bloqueado')
  return f(...args)
}

atender('inicio', async () => {
  // Cada vez que se carga la página (también al recargar) vuelve a pedir el PIN.
  desbloqueado = false
  return { pin: pin.existe() ? 'pedir' : 'crear', version: await versionActual(RAIZ), carpeta: almacen.carpeta }
})
atender('pin:crear', (nuevo) => {
  if (pin.existe()) throw new Error('Ya hay un PIN')
  pin.guardar(nuevo)
  desbloqueado = true
})
atender('pin:probar', (intento) => {
  const r = pin.probar(intento)
  if (r.ok) desbloqueado = true
  return r
})
atender('pin:cambiar', conLlave((actual, nuevo) => {
  if (!pinValido(nuevo)) return { ok: false, error: 'El PIN nuevo tiene que tener de 4 a 8 números.' }
  const r = pin.probar(actual)
  if (!r.ok) return { ok: false, error: r.esperar ? `Demasiados intentos. Esperá ${r.esperar} segundos.` : 'El PIN actual no es correcto.' }
  pin.guardar(nuevo)
  return { ok: true }
}))
atender('bloquear', () => {
  desbloqueado = false
  ventana?.webContents.reload()
})
atender('datos:leer', conLlave(() => almacen.leer()))
atender('datos:guardar', conLlave((estado) => almacen.guardar(estado)))
atender('carpeta', conLlave(() => shell.openPath(almacen.carpeta)))
// Las pruebas no buscan actualizaciones: no tienen que depender de GitHub ni cambiar la carpeta.
const sinActualizar = process.env.FINANZLOCK_SIN_ACTUALIZAR === '1'
atender('actualizacion:buscar', () => (sinActualizar ? { estado: 'al-dia' } : buscarActualizacion(RAIZ)))
atender('actualizacion:aplicar', async () => {
  const busqueda = sinActualizar ? { estado: 'al-dia' } : await buscarActualizacion(RAIZ)
  if (busqueda.estado !== 'hay') return { ok: false, error: 'No hay una versión nueva para bajar.' }
  let antes
  try {
    const r = await bajar(RAIZ)
    antes = r.antes
    if (r.dependencias) {
      actualizarConLaAppCerrada(RAIZ)
      app.quit()
      return { ok: true }
    }
    await compilar(RAIZ)
  } catch (e) {
    if (antes) await volver(RAIZ, antes).catch(() => {})
    return { ok: false, error: String(e?.detalle || e?.message || e).split('\n')[0] }
  }
  app.relaunch()
  app.exit(0)
  return { ok: true }
})

app.on('second-instance', () => {
  if (!ventana) return
  if (ventana.isMinimized()) ventana.restore()
  ventana.focus()
})
app.on('window-all-closed', () => app.quit())

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null)
  protocol.handle('app', servir)
  // Recién instalada o con la carpeta dist borrada: compila antes de abrir.
  if (!existsSync(join(DIST, 'index.html'))) {
    try {
      await compilar(RAIZ)
    } catch (e) {
      dialog.showErrorBox('FinanzLock', `No se pudo preparar la app. Ejecutá "npm run build" en ${RAIZ}.\n\n${e?.message ?? e}`)
      app.exit(1)
      return
    }
  }
  crearVentana()
})
