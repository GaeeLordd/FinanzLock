# FinanzLock

Finanzas personales: cuánto ganás, cuánto gastás y en qué, cuánto separar y cuánto te queda libre. **Sin nube ni cuentas**: los datos quedan en tu PC y en tu celular, detrás de un PIN, y se sincronizan entre ellos por el wifi de tu casa.

## Instalarla

Hace falta [Git](https://git-scm.com) y [Node.js](https://nodejs.org) 22.12 o más nuevo. El repositorio es público: no hace falta cuenta de GitHub ni para instalarla ni para actualizarla. Tus datos nunca se suben acá.

```powershell
git clone https://github.com/GaeeLordd/FinanzLock.git
```

```powershell
cd FinanzLock
```

```powershell
npm run instalar
```

Eso instala lo necesario, prepara la app y crea el acceso directo **FinanzLock** en el escritorio y en el menú Inicio. No muevas ni borres la carpeta después: el acceso directo apunta ahí.

La primera vez que la abras te pide que elijas el PIN y después el tipo de cambio, el sueldo y el ahorro.

## En el celular (Android)

Desde el celular, descargá [FinanzLock.apk](https://github.com/GaeeLordd/FinanzLock/releases/latest/download/FinanzLock.apk) y abrilo. Android pregunta si dejás que el navegador instale apps: aceptá solo para esa vez. Necesita Android 8 o más nuevo.

- Funciona sola, sin PC: los datos quedan en el celular, en una parte que las otras apps no pueden leer.
- Si la vinculás con FinanzLock de una PC (ver abajo), las dos muestran lo mismo.
- **Actualizaciones.** Al abrirse busca versiones nuevas en GitHub y avisa abajo; **Actualizar** descarga el APK nuevo y Android lo instala encima, sin tocar los datos.
- **PIN.** Igual que en la PC. Si la app queda más de un minuto en segundo plano, al volver lo pide de nuevo.
- **Respaldo.** **Exportar** abre el menú de compartir de Android para guardar la copia donde quieras.

## Sincronizar la PC y el celular

1. En la PC: **Ajustes > Celulares > Vincular un celular**. Aparece un código QR que vale 10 minutos.
2. En el celular: **Más > Sincronizar con la PC > Escanear el código** (o **Escribir el código** con la dirección y el código que muestra la PC).

Desde ahí, con los dos en el mismo wifi y FinanzLock abierto en la PC, se sincronizan solos: el celular manda lo que anotás al toque y trae lo de la PC cada 30 segundos. Sin la PC, el celular sigue andando y guarda los cambios como pendientes hasta encontrarla.

- **La PC manda.** Al vincular, el celular toma los datos de la PC (si la PC no tiene datos, le pasa los del celular). Después cada cambio se aplica en orden en la PC.
- **Privacidad.** No pasa por internet ni por ningún servidor: el celular le habla directo a la PC por el wifi. Todo viaja cifrado (AES-256-GCM) con una clave que sale del código del vínculo, y la PC solo atiende a los celulares vinculados.
- **Firewall.** La primera vez, Windows pregunta si FinanzLock puede usar la red: permitilo en redes **privadas**. La PC atiende en el puerto 47390, solo mientras tenga celulares vinculados.
- **Con la ventana cerrada.** Con celulares vinculados, cerrar la ventana deja FinanzLock junto al reloj, atendiendo a los celulares (se sale desde ese ícono). En **Ajustes > Celulares** se puede apagar, o hacer que abra con Windows.
- **Android 17 en adelante** pide permiso para usar la red local la primera vez que vinculás. Si lo negaste, habilitalo en Ajustes de Android > Apps > FinanzLock > Permisos.
- **Desvincular.** Desde la PC (**Ajustes > Celulares**) o desde el celular. Los datos quedan en el celular tal como estaban.

## Actualizaciones

Cada vez que se abre, FinanzLock pregunta a GitHub si hay commits nuevos en `main`. Si los hay, los baja (`git pull`), recompila y se vuelve a abrir sola. Si cambiaron las dependencias, se abre una ventana negra que las reinstala; no la cierres, al terminar vuelve a abrir la app.

- Sin internet, o si GitHub tarda más de unos segundos, abre igual. Si la respuesta llega después, avisa abajo con **Actualizar**.
- En **Ajustes > Buscar actualizaciones** se puede buscar a mano.
- Para no pisar nada, no se actualiza sola si modificaste archivos de la carpeta o si no está en la rama `main`. En ese caso actualizala a mano con `git pull` y `npm run build`.
- Si la versión nueva no compila, vuelve a la anterior y lo avisa.
- Si GitHub no la deja entrar (por ejemplo, si el repositorio volviera a ser privado y la sesión de Git venció), lo avisa en rojo en vez de dejar de actualizarse sin decir nada. Se arregla abriendo una consola en la carpeta y ejecutando `git fetch`.

Para publicar una versión nueva alcanza con hacer push a `main`. Si cambió algo de la app, GitHub además arma el APK de Android y lo publica como versión `android-<número>` (`.github/workflows/android.yml`).

## Tus datos

Están en `%APPDATA%\FinanzLock\datos\finanzas.json` (en **Ajustes > Abrir la carpeta de datos**). No se guardan en la carpeta de la app ni en GitHub.

- **Copias automáticas.** La primera vez que la abrís cada día se guarda una copia en `datos\respaldos` (quedan las últimas 30).
- **Copias a mano.** Como todo está en una sola PC, exportá cada tanto una copia en **Respaldo** y guardala en otro lado (un pendrive, la nube). La app te lo recuerda una vez por mes.
- **Otra PC.** Instalala ahí y copiá la carpeta `%APPDATA%\FinanzLock` entera (con la app cerrada), o importá una copia.

## El PIN

Se pide cada vez que abrís la app y al tocar **Ajustes > Bloquear ahora**. Se cambia en **Ajustes > Cambiar el PIN**. Después de 5 intentos fallidos hay que esperar 30 segundos, y cada error siguiente duplica la espera (hasta 15 minutos).

El PIN es un candado de la app: evita que alguien que usa tu PC la abra, pero **no cifra el archivo de datos**. Alguien con acceso a tu usuario de Windows podría leer `finanzas.json` directamente. El PIN no se guarda: se guarda una huella (scrypt) en `%APPDATA%\FinanzLock\pin.json`.

**Olvidé el PIN.** Con la app cerrada, borrá `%APPDATA%\FinanzLock\pin.json`. Al abrirla te pide uno nuevo; tus datos no se tocan.

## Cómo funcionan algunas cosas

- **Tipo de cambio.** Cada gasto puntual e ingreso extra guarda el del momento en que lo anotás. El sueldo, el plan de ahorro y los gastos mensuales usan el último valor cargado en su mes. Los meses anteriores no se recalculan.
- **Dólar automático.** En **Tipo de cambio** podés elegir oficial, blue, MEP u otro: la app toma el valor de [DolarApi](https://dolarapi.com) (gratis, sin clave, no recibe tus datos). El **MEP AL30**, el que usan brokers como Cocos, sale de [CriptoYa](https://criptoya.com) con las mismas condiciones. Podés usar el de venta o el promedio entre compra y venta. Se actualiza con la app abierta. Si lo cargás a mano, deja de actualizarse solo.
- **Disponible ahora.** Ingresos del mes menos los gastos anotados, los mensuales tildados como pagados y lo que guardaste en el ahorro. No arrastra lo que sobró de meses anteriores.
- **Moneda de la cuenta.** Cada mes se calcula en la moneda de tu sueldo. Con sueldo en pesos, lo disponible y lo libre no se mueven cuando cambia el dólar.
- **Moneda principal.** En **Ajustes > Mostrar los totales en** elegís si los totales se ven en pesos, en dólares o como el sueldo. Debajo siempre aparece la otra moneda.
- **Ahorro.** Cada vez que guardás plata, anotala en **Ahorro > Guardar en el ahorro**: se suma al total. Se lleva por moneda: los pesos ahorrados siguen siendo los mismos pesos aunque suba el dólar, y los dólares se valúan con el dólar de hoy. Para sacar pesos tiene que haber pesos ahorrados; si vendiste dólares, anotalo en dólares.
- **Topes por categoría.** En **Categorías** le ponés a cada una un tope por mes y un color. Inicio avisa al llegar al 80 % y al pasarse, y el gráfico marca el tope en la barra. Las categorías se ordenan arrastrando ⠿ (o con las flechas del teclado).
- **Tarjeta de crédito.** En **Tarjetas** cargás el día de cierre y el de vencimiento. Lo que anotás con tarjeta cuenta en el mes en que pagás el resumen: si compraste después del cierre, en el siguiente. Las compras en cuotas con tarjeta empiezan en ese mismo mes.
- **Aumentar varios.** En **Mensuales > Aumentar varios en un porcentaje** subís los gastos que elijas (por ejemplo, por inflación) desde el mes que estás mirando. Los pesos se redondean y el aviso ofrece **Deshacer**.
- **Ingresos fijos y aguinaldo.** En **Ingresos** cargás lo que cobrás todos los meses además del sueldo. Si elegís sumar el aguinaldo, en junio y diciembre se suma la mitad del sueldo más alto de los últimos seis meses.
- **Metas.** En **Ahorro > Metas** le ponés nombre, monto y, si querés, fecha a lo que juntás. Al guardar o sacar del ahorro elegís la meta; la app muestra el avance y cuánto guardar por mes para llegar. La plata de la otra moneda se valúa con el dólar de hoy.
- **Tendencias y Buscar.** **Tendencias** muestra los gastos de los últimos 6 o 12 meses y compara cada categoría con el mes anterior. **Buscar** filtra los gastos anotados por texto, categoría y fechas (por la fecha de la compra).
- **Claro u oscuro.** Sigue al del sistema, salvo que elijas uno en **Ajustes**.
- **"Desde este mes en adelante"** se aplica al mes que estás mirando y reemplaza los cambios que ya tuvieras cargados para meses posteriores. La app te avisa si los hay.
- **Pausar o dar de baja** vale desde el mes que estás mirando. Si ese mes ya estaba pagado, se sigue contando.
- **Montos.** El punto separa miles y la coma, centavos: `3.000,50`. También se acepta `12.50`.
- **Respaldo.** Exportá una copia cada tanto. "Reemplazar todo" deja los datos iguales a la copia; se puede deshacer solo durante unos segundos, desde el aviso.
- **Borrar.** Gastos, ingresos y movimientos del ahorro se borran al toque y el aviso ofrece **Deshacer** durante unos segundos.
- **Versiones de los datos.** Si importás una copia hecha con una versión más nueva de FinanzLock, la app se bloquea hasta actualizarse. Al cambiar cómo se guarda algo, subí `VERSION_DATOS` en `src/dominio/documentos.ts`.

## Pruebas

| Orden | Qué prueba |
| --- | --- |
| `npm test` | Cálculos, meses, monedas y respaldo |
| `npm run test:e2e` | La app de escritorio completa: PIN, primer inicio, datos en el archivo, bloqueo y cambio de PIN (con una carpeta de datos temporal) |
| `npm run test:sincro` | La PC y el celular juntos: la app de escritorio y la de Android (en un navegador) se vinculan con el código y se pasan cambios en los dos sentidos, también con la PC cerrada |
| `npm run test:conexiones` | Las conexiones reales, sin simular: DolarApi, CriptoYa (los 8 dólares) y el acceso al repositorio de GitHub. Necesita internet |

En GitHub corren `npm test`, `npm run test:e2e` y `npm run test:sincro` solas en cada push (`.github/workflows/pruebas.yml`).

## Desarrollar

- `npm run iniciar` abre la app desde la carpeta (compila antes con `npm run build` si cambiaste la interfaz).
- `npm run dev` abre solo la interfaz en el navegador, con los datos en ese navegador: sirve para trabajar en las pantallas.
- Para probar sin tocar tus datos: `$env:FINANZLOCK_CARPETA = "C:\temp\finanzlock-prueba"; npm run iniciar`.

### Android

La app de Android es la misma interfaz, empaquetada con [Capacitor](https://capacitorjs.com) (`android/`). Para armar el APK en la PC hace falta el SDK de Android (el de Android Studio) y Java 21 o más nuevo:

```powershell
npm run android:apk
```

Deja `apk/FinanzLock.apk`. Sin llave, sale firmado para pruebas: sirve para tu celular, pero no se puede actualizar encima con las versiones de GitHub.

**La llave de firma.** Android solo instala una versión nueva encima de la anterior si las dos están firmadas con la misma llave. La llave no está en el repositorio: GitHub la tiene en los secretos `FINANZLOCK_LLAVE` (el `.p12` en base64) y `FINANZLOCK_LLAVE_CLAVE` (su contraseña). Guardá una copia fuera de la PC: si se pierde, para actualizar habría que desinstalar la app en los celulares.

### Traer cambios del repositorio base

Las pantallas y los cálculos salen de un repositorio base que no comparte historial con este: `.base-commit` guarda hasta qué commit de la base ya está incorporado, y el script trae solo la diferencia desde ahí. Hace falta acceso a ese repositorio y, una sola vez, agregar el remote:

```powershell
git remote add base <dirección del repositorio>
```

```powershell
npm run traer-base
```

Lo que choca con cambios propios de FinanzLock queda marcado como conflicto (casi siempre en `package.json`, `vite.config.ts`, `src/ui/App.tsx` y `src/ui/pantallas/Mas.tsx`). `src/dominio` es igual en las dos y casi nunca choca.

## Carpetas

- `electron`: el programa de escritorio. `main.mjs` abre la ventana y atiende a la página; `datos.mjs` guarda el archivo; `pin.mjs` el PIN; `actualizar.mjs` las actualizaciones desde GitHub; `sincro.mjs` y `cifrado.mjs` atienden a los celulares.
- `android`: el proyecto nativo de Android (Capacitor). `RedLocalPlugin.java` pide el permiso de red local de Android 17.
- `src/dominio`: cálculos y reglas, sin interfaz ni disco (igual que en la base).
- `src/datos`: `plataforma.ts` elige dónde corre; `escritorio.ts` habla con Electron; `android.ts` guarda en el celular y sincroniza con la PC; `local.ts` guarda en el navegador para `npm run dev`.
- `src/ui`: pantallas. `Bloqueo.tsx` es la del PIN.
- `scripts`: acceso directo, íconos, el actualizador que corre con la app cerrada, el que trae cambios de la base y el que arma el APK.
