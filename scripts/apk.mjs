// Arma el APK de Android: compila la app web para Android, la copia al proyecto nativo y corre Gradle.
//
// Variables de entorno (las pone GitHub Actions; en la PC son opcionales):
//   FINANZLOCK_COMPILACION  número de compilación (el de la versión: android-<número>). Sin él, 1.
//   FINANZLOCK_LLAVE        ruta de la llave de firma (.p12). Sin ella se arma un APK de prueba (firma debug).
//   FINANZLOCK_LLAVE_CLAVE  contraseña de la llave.
//
// Deja el resultado en apk/FinanzLock.apk.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const raiz = join(import.meta.dirname, '..')
const compilacion = process.env.FINANZLOCK_COMPILACION ?? '1'
if (!/^\d+$/.test(compilacion)) throw new Error(`FINANZLOCK_COMPILACION no es un número: ${compilacion}`)
const firmado = Boolean(process.env.FINANZLOCK_LLAVE)
if (firmado && !existsSync(process.env.FINANZLOCK_LLAVE)) throw new Error('No existe la llave de FINANZLOCK_LLAVE')
if (firmado && !process.env.FINANZLOCK_LLAVE_CLAVE) throw new Error('Falta FINANZLOCK_LLAVE_CLAVE')

const windows = process.platform === 'win32'
const env = {
  ...process.env,
  FINANZLOCK_COMPILACION: compilacion,
  VITE_COMPILACION: compilacion,
  VITE_FECHA: new Date().toISOString(),
}
if (!env.ANDROID_HOME && !env.ANDROID_SDK_ROOT && windows && env.LOCALAPPDATA) {
  env.ANDROID_HOME = join(env.LOCALAPPDATA, 'Android', 'Sdk')
}

const correr = (comando, argumentos, cwd = raiz) =>
  execFileSync(comando, argumentos, { cwd, env, stdio: 'inherit', shell: windows })

correr('npx', ['vite', 'build', '--mode', 'android', '--logLevel', 'warn'])
correr('npx', ['cap', 'sync', 'android'])
const tarea = firmado ? 'assembleRelease' : 'assembleDebug'
correr(join(raiz, 'android', windows ? 'gradlew.bat' : 'gradlew'), [tarea, '--no-daemon', '--console=plain', '-q'], join(raiz, 'android'))

const tipo = firmado ? 'release' : 'debug'
const salida = join(raiz, 'android', 'app', 'build', 'outputs', 'apk', tipo, `app-${tipo}.apk`)
mkdirSync(join(raiz, 'apk'), { recursive: true })
copyFileSync(salida, join(raiz, 'apk', 'FinanzLock.apk'))
console.log(`\nListo: apk/FinanzLock.apk (compilación ${compilacion}${firmado ? ', firmado' : ', de prueba: firma debug'})`)
