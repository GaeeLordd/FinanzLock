// Proceso principal de FinanzLock: abre la ventana, guarda los datos en esta PC, pide el PIN
// y atiende a los celulares vinculados por wifi.
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, shell, Tray } from 'electron'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { actualizarConLaAppCerrada, bajar, buscarActualizacion, compilar, versionActual, volver } from './actualizar.mjs'
import { crearAlmacen } from './datos.mjs'
import { crearPin, pinValido } from './pin.mjs'
import { crearSincro } from './sincro.mjs'
import { borrarAlCerrar, cambiosSinSubir, esCarpetaDeFinanzLock, quitarDeWindows, registrarEnWindows } from './windows.mjs'

const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)))
const DIST = join(RAIZ, 'dist')
const ICONO = join(RAIZ, 'public', 'icono.ico')
const ORIGEN = 'app://finanzlock'
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "connect-src 'self' https://dolarapi.com https://criptoya.com", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ')
const TIPOS = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2',
}
/** Con este argumento arranca sin ventana, solo con el ícono junto al reloj (al iniciar Windows). */
const OCULTA = process.argv.includes('--oculta')
/** Con este argumento la abre Windows desde Configuración > Aplicaciones > Desinstalar. */
const DESINSTALAR = process.argv.includes('--desinstalar')

app.setName('FinanzLock')
// Las pruebas usan una carpeta temporal para no tocar los datos de verdad.
app.setPath('userData', process.env.FINANZLOCK_CARPETA || join(app.getPath('appData'), 'FinanzLock'))
const CARPETA = app.getPath('userData')
/** Las pruebas (con su carpeta temporal) no tocan el registro de Windows ni los accesos directos. */
const EN_WINDOWS = process.platform === 'win32' && !process.env.FINANZLOCK_CARPETA
const almacen = crearAlmacen(join(CARPETA, 'datos'))
const pin = crearPin(join(CARPETA, 'pin.json'))

// Una sola a la vez: dos escribiendo el mismo archivo podrían pisarse.
if (!app.requestSingleInstanceLock()) app.exit(0)

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

// --- Opciones -----------------------------------------------------------------------------------

const ARCHIVO_OPCIONES = join(CARPETA, 'opciones.json')
const OPCIONES_INICIALES = { segundoPlano: true, conWindows: false }
/** Un archivo de opciones dañado no puede impedir que la app abra: se vuelve a las opciones iniciales. */
function leerOpciones() {
  try {
    const x = existsSync(ARCHIVO_OPCIONES) ? JSON.parse(readFileSync(ARCHIVO_OPCIONES, 'utf8')) : {}
    return { ...OPCIONES_INICIALES, ...(x && typeof x === 'object' && !Array.isArray(x) ? x : {}) }
  } catch {
    return { ...OPCIONES_INICIALES }
  }
}
let opciones = leerOpciones()
function cambiarOpciones(nuevas) {
  opciones = { ...opciones, ...nuevas }
  // Aparte y después se renombra: si se corta la luz, queda el archivo anterior entero.
  writeFileSync(`${ARCHIVO_OPCIONES}.nuevo`, JSON.stringify(opciones, null, 2))
  renameSync(`${ARCHIVO_OPCIONES}.nuevo`, ARCHIVO_OPCIONES)
  if (EN_WINDOWS)
    app.setLoginItemSettings({ openAtLogin: opciones.conWindows, path: process.execPath, args: [RAIZ, '--oculta'] })
  return opciones
}

// --- Ventana y segundo plano --------------------------------------------------------------------

let ventana
let bandeja
let saliendo = false
let desbloqueado = false

const avisarVentana = (canal, ...args) => ventana?.webContents.send(canal, ...args)
const sincro = crearSincro({ carpeta: CARPETA, almacen, alCambiar: () => avisarVentana('dispositivos:cambiaron') })
// Lo que llega de los celulares se muestra al instante en la ventana (si está desbloqueada).
almacen.alCambiar((estado, origen) => {
  if (origen !== 'ventana' && desbloqueado) avisarVentana('datos:cambiaron', estado)
})

/** Con celulares vinculados, cerrar la ventana la deja atendiéndolos desde el ícono junto al reloj. */
const quedarseEnSegundoPlano = () => opciones.segundoPlano && sincro.hayDispositivos()

function crearVentana({ mostrar = true } = {}) {
  ventana = new BrowserWindow({
    width: 1280, height: 860, minWidth: 360, minHeight: 560,
    title: 'FinanzLock', icon: ICONO, backgroundColor: '#062a20', show: false,
    autoHideMenuBar: true,
    webPreferences: { preload: join(RAIZ, 'electron', 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  })
  if (mostrar) ventana.once('ready-to-show', () => ventana.show())
  // Los enlaces externos se abren en el navegador; la ventana nunca sale de la app.
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  ventana.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${ORIGEN}/`)) e.preventDefault()
  })
  ventana.on('close', (e) => {
    if (saliendo || !quedarseEnSegundoPlano()) return
    e.preventDefault()
    ventana.hide()
    // Al volver a abrirla pide el PIN de nuevo.
    desbloqueado = false
    ventana.webContents.reload()
    mostrarBandeja()
  })
  ventana.on('closed', () => { ventana = undefined })
  void ventana.loadURL(`${ORIGEN}/`)
}

function abrirVentana() {
  if (!ventana) return crearVentana()
  if (ventana.isMinimized()) ventana.restore()
  ventana.show()
  ventana.focus()
}

function salir() {
  saliendo = true
  app.quit()
}

function mostrarBandeja() {
  if (bandeja) return
  bandeja = new Tray(ICONO)
  bandeja.setToolTip('FinanzLock: atendiendo a tus celulares')
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir FinanzLock', click: abrirVentana },
    { type: 'separator' },
    { label: 'Salir (los celulares dejan de sincronizar)', click: salir },
  ]))
  bandeja.on('click', abrirVentana)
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

// --- Desinstalar ---------------------------------------------------------------------------------

let desinstalando = false
/**
 * Pregunta y desinstala: quita el inicio con Windows, los accesos directos y la anotación en Aplicaciones, cierra la
 * app y, ya cerrada, borra la carpeta del programa. Los datos se borran solo si se pide, con una segunda confirmación.
 * Devuelve false si se canceló.
 */
async function desinstalar() {
  if (desinstalando) return false
  desinstalando = true
  try {
    const padre = ventana && !ventana.isDestroyed() && ventana.isVisible() ? ventana : undefined
    const preguntar = (o) => (padre ? dialog.showMessageBox(padre, o) : dialog.showMessageBox(o))
    const conCambios = await cambiosSinSubir(RAIZ)
    const r = await preguntar({
      type: 'question', title: 'Desinstalar FinanzLock', message: '¿Desinstalar FinanzLock de esta PC?',
      detail: [
        `Se borran el programa (${RAIZ}) y sus accesos directos.`,
        'Tus datos quedan guardados en esta PC, salvo que marques la casilla de abajo: si volvés a instalar FinanzLock, '
          + 'aparecen como estaban.',
        sincro.hayDispositivos() ? 'Los celulares vinculados dejan de sincronizar; lo anotado en cada uno queda ahí.' : '',
        conCambios ? '\nOjo: la carpeta del programa tiene cambios que no están en GitHub y se van a perder.' : '',
      ].filter(Boolean).join('\n'),
      checkboxLabel: 'Borrar también mis datos (gastos, ahorro, copias diarias, PIN y celulares vinculados)',
      buttons: ['Desinstalar', 'Cancelar'], defaultId: 1, cancelId: 1, noLink: true,
    })
    if (r.response !== 0) return false
    const borrarDatos = r.checkboxChecked
    if (borrarDatos) {
      const seguro = await preguntar({
        type: 'warning', title: 'Desinstalar FinanzLock', message: 'Tus datos se van a borrar para siempre.',
        detail: `Se borra la carpeta ${CARPETA}, con las copias diarias. No se puede deshacer.\n\n`
          + 'Si querés conservarlos, cancelá y exportá antes una copia en Respaldo.',
        buttons: ['Borrar todo y desinstalar', 'Cancelar'], defaultId: 1, cancelId: 1, noLink: true,
      })
      if (seguro.response !== 0) return false
    }
    if (EN_WINDOWS) {
      app.setLoginItemSettings({ openAtLogin: false, path: process.execPath, args: [RAIZ, '--oculta'] })
      await quitarDeWindows({ raiz: RAIZ }).catch(() => {})
    }
    // Solo se borra la carpeta si de verdad es la de FinanzLock; los datos, solo si se pidió.
    borrarAlCerrar(process.pid, [esCarpetaDeFinanzLock(RAIZ) ? RAIZ : null, borrarDatos ? CARPETA : null])
    saliendo = true
    sincro.cerrar()
    app.exit(0)
    return true
  } finally {
    desinstalando = false
  }
}

// --- Lo que puede pedir la página ---------------------------------------------------------------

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
atender('datos:escribir', conLlave((ops) => almacen.escribir(ops, 'ventana')))
atender('carpeta', conLlave(() => shell.openPath(almacen.carpeta)))
atender('desinstalar', conLlave(() => desinstalar()))
atender('vinculo:iniciar', conLlave(() => sincro.vincular()))
atender('vinculo:cancelar', conLlave(() => sincro.cancelarVinculo()))
atender('dispositivos:listar', conLlave(() => sincro.listar()))
atender('dispositivos:quitar', conLlave((id) => sincro.quitar(id)))
atender('opciones:leer', conLlave(() => opciones))
atender('opciones:cambiar', conLlave((nuevas) => cambiarOpciones({
  ...(typeof nuevas?.segundoPlano === 'boolean' ? { segundoPlano: nuevas.segundoPlano } : {}),
  ...(typeof nuevas?.conWindows === 'boolean' ? { conWindows: nuevas.conWindows } : {}),
})))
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
      salir()
      return { ok: true }
    }
    await compilar(RAIZ)
  } catch (e) {
    if (antes) await volver(RAIZ, antes).catch(() => {})
    return { ok: false, error: String(e?.detalle || e?.message || e).split('\n')[0] }
  }
  sincro.cerrar()
  app.relaunch()
  app.exit(0)
  return { ok: true }
})

app.on('second-instance', (_e, argv) => (argv.includes('--desinstalar') ? void desinstalar() : abrirVentana()))
app.on('window-all-closed', () => {
  if (!quedarseEnSegundoPlano() || saliendo) app.quit()
})
app.on('before-quit', () => { saliendo = true })

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null)
  if (DESINSTALAR) {
    if (!(await desinstalar())) app.quit()
    return
  }
  protocol.handle('app', servir)
  // Aparece en Configuración > Aplicaciones, con «Desinstalar». Se hace en cada apertura por si la carpeta se movió.
  if (EN_WINDOWS) registrarEnWindows({ raiz: RAIZ, electron: process.execPath, icono: ICONO }).catch(() => {})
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
  if (OCULTA && quedarseEnSegundoPlano()) {
    crearVentana({ mostrar: false })
    mostrarBandeja()
  } else crearVentana()
})
