// FinanzLock en Windows: aparecer en Configuración > Aplicaciones (para poder desinstalarla desde ahí)
// y desinstalarse. No hace falta ser administrador: todo es de esta cuenta de Windows.
// Las rutas viajan a PowerShell por variables de entorno para no tener que escaparlas dentro del script.
import { execFile, spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, parse, resolve } from 'node:path'

const CLAVE = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\FinanzLock'

function powershell(script, env, opciones = {}) {
  return new Promise((ok, mal) =>
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 30_000, env: { ...process.env, ...env }, ...opciones },
      (e, salida) => (e ? mal(e) : ok(String(salida).trim()))),
  )
}

/**
 * Anota FinanzLock en Configuración > Aplicaciones, con «Desinstalar» apuntando a esta carpeta.
 * Se llama en cada apertura: si la carpeta o Electron cambiaron de lugar, queda al día.
 */
export function registrarEnWindows({ raiz, electron, icono }) {
  const script = `
$k = '${CLAVE}'
if (-not (Test-Path -LiteralPath $k)) { New-Item -Path $k | Out-Null }
Set-ItemProperty -LiteralPath $k -Name DisplayName -Value 'FinanzLock'
Set-ItemProperty -LiteralPath $k -Name Publisher -Value 'GaeeLordd'
Set-ItemProperty -LiteralPath $k -Name DisplayIcon -Value $env:FL_ICONO
Set-ItemProperty -LiteralPath $k -Name InstallLocation -Value $env:FL_RAIZ
Set-ItemProperty -LiteralPath $k -Name UninstallString -Value ('"' + $env:FL_ELECTRON + '" "' + $env:FL_RAIZ + '" --desinstalar')
Set-ItemProperty -LiteralPath $k -Name URLInfoAbout -Value 'https://github.com/GaeeLordd/FinanzLock'
Set-ItemProperty -LiteralPath $k -Name NoModify -Value 1 -Type DWord
Set-ItemProperty -LiteralPath $k -Name NoRepair -Value 1 -Type DWord`
  return powershell(script, { FL_RAIZ: raiz, FL_ELECTRON: electron, FL_ICONO: icono })
}

/** Quita los accesos directos que apuntan a esta carpeta y la anotación en Aplicaciones (si es de esta carpeta). */
export function quitarDeWindows({ raiz }) {
  const script = `
$shell = New-Object -ComObject WScript.Shell
foreach ($carpeta in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
  $ruta = Join-Path $carpeta 'FinanzLock.lnk'
  if (Test-Path -LiteralPath $ruta) {
    $acceso = $shell.CreateShortcut($ruta)
    if ($acceso.WorkingDirectory -eq $env:FL_RAIZ -or $acceso.Arguments.Contains($env:FL_RAIZ)) { Remove-Item -LiteralPath $ruta -Force }
  }
}
$k = '${CLAVE}'
if ((Get-ItemProperty -LiteralPath $k -ErrorAction SilentlyContinue).InstallLocation -eq $env:FL_RAIZ) {
  Remove-Item -LiteralPath $k -Recurse -Force
}`
  return powershell(script, { FL_RAIZ: raiz })
}

/** Una carpeta que no se puede borrar nunca, por las dudas: la raíz de un disco, la del usuario o una carpeta de sistema. */
export function esCarpetaSegura(ruta) {
  const r = resolve(ruta)
  const prohibidas = [parse(r).root, homedir(), process.env.APPDATA, process.env.LOCALAPPDATA, process.env.USERPROFILE,
    process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.SystemRoot, tmpdir()]
    .filter(Boolean).map((x) => resolve(x).toLowerCase())
  return !prohibidas.includes(r.toLowerCase()) && r.length > 6
}

/** La carpeta del programa es la de FinanzLock de verdad (y no otra cosa que se pasó por error). */
export function esCarpetaDeFinanzLock(raiz) {
  try {
    const paquete = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8'))
    return paquete.name === 'finanzlock' && existsSync(join(raiz, 'electron', 'main.mjs'))
  } catch {
    return false
  }
}

/** Si la carpeta tiene cambios o commits que no están en GitHub (alguien trabaja en ella), para avisar antes de borrarla. */
export function cambiosSinSubir(raiz) {
  const git = (...args) => new Promise((ok) =>
    execFile('git', args, { cwd: raiz, windowsHide: true, timeout: 10_000 }, (e, salida) => ok(e ? null : String(salida).trim())))
  return Promise.all([git('status', '--porcelain'), git('rev-list', '--count', '@{upstream}..HEAD')])
    .then(([estado, adelante]) => !!estado || (adelante !== null && Number(adelante) > 0))
}

/**
 * Borra las carpetas cuando termine el proceso `pid` (la app abierta usa archivos de ahí, como electron.exe).
 * Corre aparte, sin ventana, y reintenta unos segundos por si Windows tarda en soltar algún archivo.
 */
export function borrarAlCerrar(pid, carpetas) {
  const seguras = carpetas.filter((c) => c && esCarpetaSegura(c)).map((c) => resolve(c))
  if (!seguras.length) return
  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Wait-Process -Id ([int]$env:FL_PID) -Timeout 120
foreach ($ruta in ($env:FL_BORRAR -split "\`n")) {
  for ($i = 0; $i -lt 30 -and (Test-Path -LiteralPath $ruta); $i++) {
    cmd.exe /d /c "rd /s /q ""$ruta"""
    if (Test-Path -LiteralPath $ruta) { Remove-Item -LiteralPath $ruta -Recurse -Force; Start-Sleep -Seconds 1 }
  }
}`
  // PowerShell lanzado directo con `detached` sale sin hacer nada (queda sin consola): se abre con `start`, como el
  // actualizador. El título va entre comillas (tiene espacios) y el script codificado, para no escapar nada.
  const codificado = Buffer.from(script, 'utf16le').toString('base64')
  spawn('cmd.exe', ['/d', '/c', 'start', 'FinanzLock - desinstalando', '/min', 'powershell.exe', '-NoProfile', '-NonInteractive',
    '-WindowStyle', 'Hidden', '-EncodedCommand', codificado], {
    cwd: tmpdir(), detached: true, stdio: 'ignore', windowsHide: true,
    env: { ...process.env, FL_PID: String(pid), FL_BORRAR: seguras.join('\n') },
  }).unref()
}
