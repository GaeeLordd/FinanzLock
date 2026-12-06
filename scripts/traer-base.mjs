// Trae a FinanzLock los cambios nuevos del repositorio base sin compartir su historial.
// En .base-commit queda el último commit de la base ya incorporado; se aplica la diferencia desde ahí.
// Hace falta el remote «base» (git remote add base <dirección del repositorio>) y acceso a él.
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = '.base-commit'
/** Lo que es solo de la base (Firebase, la PWA y sus pruebas) no se trae. */
const SOLO_DE_LA_BASE = [
  'firebase.json', '.firebaserc', 'firestore.rules', 'firestore.indexes.json', '.env.example', 'COMPARTIR.md',
  'src/datos/firebase.ts', 'src/datos/firestore.ts', 'pruebas/emulador', 'scripts/verificar.mjs', 'e2e',
  'public/apple-touch-icon.png', 'public/icono-maskable-512.png',
]

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const salir = (mensaje) => {
  console.error(mensaje)
  process.exit(1)
}

if (!git('remote').split('\n').includes('base'))
  salir('Falta el remote «base». Agregalo con: git remote add base <dirección del repositorio>')
if (git('status', '--porcelain', '--untracked-files=no')) salir('Hay cambios sin guardar: guardalos o descartalos antes.')

git('fetch', '--quiet', 'base', 'main')
const base = readFileSync(BASE, 'utf8').trim()
const destino = git('rev-parse', 'base/main')
if (base === destino) {
  console.log('Ya están todos los cambios de la base.')
  process.exit(0)
}
console.log('Cambios de la base que se traen:')
console.log(git('log', '--oneline', `${base}..${destino}`))

const parche = join(tmpdir(), `base-${Date.now()}.patch`)
const excluir = SOLO_DE_LA_BASE.map((r) => `:(exclude)${r}`)
writeFileSync(parche, execFileSync('git', ['diff', '--binary', base, destino, '--', '.', ...excluir]))
let conflictos = false
try {
  // --3way: lo que choca con cambios de FinanzLock queda marcado como conflicto en vez de fallar entero.
  execFileSync('git', ['apply', '--3way', '--index', parche], { stdio: 'inherit' })
} catch {
  conflictos = true
} finally {
  rmSync(parche, { force: true })
}
writeFileSync(BASE, `${destino}\n`)
git('add', BASE)
if (conflictos) console.error('\nHay conflictos: resolvelos (buscá <<<<<<< en los archivos que marca «git status»).')
console.log(`\nDespués revisá los cambios, corré «npm test» y «npm run test:e2e» y guardalos en un commit:`)
console.log(`  Trae cambios de la base hasta ${destino.slice(0, 7)}`)
