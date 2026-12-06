// Crea los accesos directos de FinanzLock en el escritorio y en el menú Inicio de Windows.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'win32') {
  console.log('Los accesos directos son para Windows. En otros sistemas abrila con: npm run iniciar')
  process.exit(0)
}
const raiz = dirname(dirname(fileURLToPath(import.meta.url)))
const electron = createRequire(import.meta.url)('electron')
if (!existsSync(electron)) {
  console.error('Falta Electron. Ejecutá primero: npm ci')
  process.exit(1)
}

// Las rutas van por variables de entorno para no tener que escaparlas dentro del script de PowerShell.
const script = `
$shell = New-Object -ComObject WScript.Shell
foreach ($carpeta in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
  $acceso = $shell.CreateShortcut((Join-Path $carpeta 'FinanzLock.lnk'))
  $acceso.TargetPath = $env:FL_ELECTRON
  $acceso.Arguments = '"' + $env:FL_RAIZ + '"'
  $acceso.WorkingDirectory = $env:FL_RAIZ
  $acceso.IconLocation = $env:FL_ICONO
  $acceso.Description = 'FinanzLock: cuánto gano, cuánto gasto y cuánto me queda libre'
  $acceso.Save()
  Write-Output "Acceso directo creado en $carpeta"
}`
const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
  stdio: 'inherit',
  env: { ...process.env, FL_ELECTRON: electron, FL_RAIZ: raiz, FL_ICONO: join(raiz, 'public', 'icono.ico') },
})
process.exit(r.status ?? 1)
