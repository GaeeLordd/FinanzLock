# Contribuir a FinanzLock

¡Gracias por querer mejorarla! Cualquier aporte suma: arreglos, ideas, textos más claros o funciones nuevas.

## Cómo proponer un cambio

1. Hacé un **fork** del repositorio y cloná tu copia.
2. Creá una **rama** con un nombre que diga qué hace: `git switch -c arreglo-cuotas-tarjeta`.
3. Hacé los cambios y corré las pruebas (ver abajo).
4. Abrí un **pull request** contra `main` contando qué cambia y por qué. Si toca pantallas, sumá una captura.

Para algo grande conviene abrir primero un [issue](https://github.com/GaeeLordd/FinanzLock/issues) y charlarlo, así nadie trabaja de más.

## Preparar el entorno

Hace falta [Git](https://git-scm.com) y [Node.js](https://nodejs.org) 22.12 o más nuevo.

```powershell
npm ci
```

- `npm run dev`: la interfaz en el navegador, con datos de prueba guardados en ese navegador. Lo más cómodo para trabajar en pantallas.
- `npm run build` y después `npm run iniciar`: la app de escritorio completa desde la carpeta.
- Para no tocar datos reales: `$env:FINANZLOCK_CARPETA = "C:\temp\finanzlock-prueba"; npm run iniciar`.
- Android: ver [docs/DESARROLLO.md](docs/DESARROLLO.md#android).

## Antes de mandar el pull request

```powershell
npm test
```

```powershell
npx tsc --noEmit
```

```powershell
npm run test:e2e
```

```powershell
npm run test:sincro
```

GitHub corre las mismas pruebas en cada pull request.

## Algunas reglas de la casa

- **Todo en español**: textos de la app, nombres en el código, commits y documentación. Los textos de la app hablan de vos y son cortos.
- **`src/dominio` no toca nada externo**: ni pantallas, ni disco, ni red. Ahí van los cálculos, con sus pruebas en `pruebas/unidad`.
- **Si cambia cómo se guardan los datos**, subí `VERSION_DATOS` en `src/dominio/documentos.ts`.
- **La sincronización** tiene que seguir entendiéndose entre versiones distintas de la PC y del celular (el protocolo es `/v1/`). Si hace falta romperla, se hace con una versión nueva del protocolo.
- **Nunca subas datos reales**, respaldos, llaves ni contraseñas.

## Ten en cuenta

Lo que entra a `main` les llega a todos: las PC se actualizan solas al abrirse y los celulares reciben un APK nuevo. Por eso los cambios se revisan con cuidado antes de unirlos, sobre todo los que tocan las actualizaciones, la sincronización, el cifrado o los workflows de GitHub.

Al contribuir, aceptás que tu aporte se publique bajo la [licencia MIT](LICENSE) del proyecto.
