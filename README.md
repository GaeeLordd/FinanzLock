# FinanzLock

Finanzas personales: cuánto ganás, cuánto gastás y en qué, cuánto separar y cuánto te queda libre. **Sin nube ni cuentas**: los datos quedan solo en tu PC, detrás de un PIN.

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

## Actualizaciones

Cada vez que se abre, FinanzLock pregunta a GitHub si hay commits nuevos en `main`. Si los hay, los baja (`git pull`), recompila y se vuelve a abrir sola. Si cambiaron las dependencias, se abre una ventana negra que las reinstala; no la cierres, al terminar vuelve a abrir la app.

- Sin internet, o si GitHub tarda más de unos segundos, abre igual. Si la respuesta llega después, avisa abajo con **Actualizar**.
- En **Ajustes > Buscar actualizaciones** se puede buscar a mano.
- Para no pisar nada, no se actualiza sola si modificaste archivos de la carpeta o si no está en la rama `main`. En ese caso actualizala a mano con `git pull` y `npm run build`.
- Si la versión nueva no compila, vuelve a la anterior y lo avisa.
- Si GitHub no la deja entrar (por ejemplo, si el repositorio volviera a ser privado y la sesión de Git venció), lo avisa en rojo en vez de dejar de actualizarse sin decir nada. Se arregla abriendo una consola en la carpeta y ejecutando `git fetch`.
- Si GitHub no la deja entrar (por ejemplo, si el repositorio volviera a ser privado y la sesión de Git venció), lo avisa en rojo en vez de dejar de actualizarse sin decir nada. Se arregla abriendo una consola en la carpeta y ejecutando `git fetch`.

Para publicar una versión nueva alcanza con hacer push a `main`.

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
| `npm run test:conexiones` | Las conexiones reales, sin simular: DolarApi, CriptoYa (los 8 dólares) y el acceso al repositorio de GitHub. Necesita internet |
| `npm run test:conexiones` | Las conexiones reales, sin simular: DolarApi, CriptoYa (los 8 dólares) y el acceso al repositorio de GitHub. Necesita internet |

En GitHub corren `npm test` y `npm run test:e2e` solas en cada push (`.github/workflows/pruebas.yml`).

## Desarrollar

- `npm run iniciar` abre la app desde la carpeta (compila antes con `npm run build` si cambiaste la interfaz).
- `npm run dev` abre solo la interfaz en el navegador, con los datos en ese navegador: sirve para trabajar en las pantallas.
- Para probar sin tocar tus datos: `$env:FINANZLOCK_CARPETA = "C:\temp\finanzlock-prueba"; npm run iniciar`.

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

- `electron`: el programa de escritorio. `main.mjs` abre la ventana y atiende a la página; `datos.mjs` guarda el archivo; `pin.mjs` el PIN; `actualizar.mjs` las actualizaciones desde GitHub.
- `src/dominio`: cálculos y reglas, sin interfaz ni disco (igual que en la base).
- `src/datos`: `escritorio.ts` habla con Electron; `local.ts` guarda en el navegador para `npm run dev`.
- `src/ui`: pantallas. `Bloqueo.tsx` es la del PIN.
- `scripts`: acceso directo, íconos, el actualizador que corre con la app cerrada y el que trae cambios de la base.
