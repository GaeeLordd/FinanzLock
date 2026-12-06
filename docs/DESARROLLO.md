# Desarrollo de FinanzLock

[← Volver](../README.md)

FinanzLock es una app web (React, TypeScript y Vite) que corre dentro de [Electron](https://www.electronjs.org) en Windows y de [Capacitor](https://capacitorjs.com) en Android.

## Trabajar en la app

- `npm run iniciar` abre la app desde la carpeta (compila antes con `npm run build` si cambiaste la interfaz).
- `npm run dev` abre solo la interfaz en el navegador, con los datos en ese navegador: sirve para trabajar en las pantallas.
- Para probar sin tocar tus datos: `$env:FINANZLOCK_CARPETA = "C:\temp\finanzlock-prueba"; npm run iniciar`. Con esa variable tampoco toca el registro de Windows ni los accesos directos.
- **Ojo con Desinstalar en la carpeta de desarrollo:** borra la carpeta desde la que corre la app (avisa si tiene cambios sin subir).

## Android

La app de Android es la misma interfaz, empaquetada con [Capacitor](https://capacitorjs.com) (`android/`). Para armar el APK en la PC hace falta el SDK de Android (el de Android Studio) y Java 21 o más nuevo:

```powershell
npm run android:apk
```

Deja `apk/FinanzLock.apk`. Sin llave sale firmado para pruebas: se puede instalar, pero las versiones de GitHub no se instalan encima.

**La llave de firma.** Android solo instala una versión nueva encima de la anterior si las dos están firmadas con la misma llave. La llave no está en el repositorio: GitHub la tiene en los secretos `FINANZLOCK_LLAVE` (el `.p12` en base64) y `FINANZLOCK_LLAVE_CLAVE` (su contraseña). Si la llave se perdiera, para actualizar habría que desinstalar la app en cada celular.

## Traer cambios del repositorio base

Las pantallas y los cálculos salen de un repositorio base que no comparte historial con este: `.base-commit` guarda hasta qué commit de la base ya está incorporado, y el script trae solo la diferencia desde ahí. Hace falta acceso a ese repositorio y, una sola vez, agregar el remote:

```powershell
git remote add base <dirección del repositorio>
```

```powershell
npm run traer-base
```

Lo que choca con cambios propios de FinanzLock queda marcado como conflicto (casi siempre en `package.json`, `vite.config.ts`, `src/ui/App.tsx` y `src/ui/pantallas/Mas.tsx`). `src/dominio` es igual en las dos y casi nunca choca.

## Publicar una versión

Alcanza con hacer push a `main`:

- **Windows:** cada PC con FinanzLock baja los cambios la próxima vez que se abre.
- **Android:** si cambió algo de la app, GitHub arma el APK firmado y lo publica como versión `android-<número>` (`.github/workflows/android.yml`). Los celulares lo ven al abrir la app.

## Pruebas

| Orden | Qué prueba |
| --- | --- |
| `npm test` | Cálculos, meses, monedas y respaldo |
| `npm run test:e2e` | La app de escritorio completa: PIN, primer inicio, datos en el archivo, bloqueo y cambio de PIN (con una carpeta de datos temporal) |
| `npm run test:sincro` | La PC y el celular juntos: la app de escritorio y la de Android (en un navegador) se vinculan con el código y se pasan cambios en los dos sentidos, también con la PC cerrada |
| `npm run test:conexiones` | Las conexiones reales, sin simular: DolarApi, CriptoYa (los 8 dólares) y el acceso al repositorio de GitHub. Necesita internet |

En GitHub corren `npm test`, `npm run test:e2e` y `npm run test:sincro` solas en cada push (`.github/workflows/pruebas.yml`).

Para regenerar las capturas de esta documentación (con datos de ejemplo): `npx vite build`, `npx vite build --mode android` y `node scripts/capturas.mjs`.

## Carpetas

- `electron`: el programa de escritorio. `main.mjs` abre la ventana y atiende a la página; `datos.mjs` guarda el archivo; `pin.mjs` el PIN; `actualizar.mjs` las actualizaciones desde GitHub; `sincro.mjs` y `cifrado.mjs` atienden a los celulares; `windows.mjs` la anota en Configuración > Aplicaciones y la desinstala (con `--desinstalar`, que es lo que usa Windows).
- `android`: el proyecto nativo de Android (Capacitor). `RedLocalPlugin.java` pide el permiso de red local de Android 17.
- `src/dominio`: cálculos y reglas, sin interfaz ni disco (igual que en la base).
- `src/datos`: `plataforma.ts` elige dónde corre; `escritorio.ts` habla con Electron; `android.ts` guarda en el celular y sincroniza con la PC; `local.ts` guarda en el navegador para `npm run dev`.
- `src/ui`: pantallas. `Bloqueo.tsx` es la del PIN.
- `scripts`: acceso directo, íconos, el actualizador que corre con la app cerrada, el que trae cambios de la base y el que arma el APK.
