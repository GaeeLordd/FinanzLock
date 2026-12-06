# Guía de uso de FinanzLock

[← Volver](../README.md)

- [Primeros pasos](#primeros-pasos)
- [En el celular](#en-el-celular)
- [La PC y el celular](#la-pc-y-el-celular)
- [Actualizaciones](#actualizaciones)
- [Desinstalar](#desinstalar)
- [Los datos](#los-datos)
- [El PIN](#el-pin)
- [Cómo calcula cada cosa](#cómo-calcula-cada-cosa)

## Primeros pasos

La primera vez pide elegir un PIN y después el tipo de cambio, el sueldo y el ahorro mínimo y la meta de cada mes. Todo se puede cambiar después.

<img src="capturas/celular-anotar.png" width="220" align="right" alt="Anotar un gasto en el celular">

Para anotar un gasto: **Anotar**, el monto, la categoría (se sugiere sola según la descripción) y **Guardar gasto**. **Es de otro día** y **Es en cuotas** abren más opciones.

<br clear="right">

## En el celular

- Funciona sola, sin PC: los datos quedan en el celular, en una parte que las otras apps no pueden leer.
- Si la vinculás con FinanzLock de una PC (ver [La PC y el celular](#la-pc-y-el-celular)), las dos muestran lo mismo.
- **Actualizaciones.** Al abrirse busca versiones nuevas en GitHub y avisa abajo. **Actualizar** descarga el APK nuevo y Android pregunta si instalarlo encima; los datos no se tocan. Android no deja que una app instalada fuera del Play Store se actualice sin preguntar.
- **PIN.** Igual que en la PC. Si la app queda más de un minuto en segundo plano, al volver lo pide de nuevo.
- **Respaldo.** **Exportar** abre el menú de compartir de Android para guardar la copia donde quieras.

## La PC y el celular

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

**En la PC.** Cada vez que se abre, FinanzLock pregunta a GitHub si hay commits nuevos en `main`. Si los hay, los baja (`git pull`), recompila y se vuelve a abrir sola. Si cambiaron las dependencias, se abre una ventana negra que las reinstala; no la cierres, al terminar vuelve a abrir la app.

- Sin internet, o si GitHub tarda más de unos segundos, abre igual. Si la respuesta llega después, avisa abajo con **Actualizar**.
- En **Ajustes > Buscar actualizaciones** se puede buscar a mano.
- Para no pisar nada, no se actualiza sola si se modificaron archivos de la carpeta o si no está en la rama `main`. En ese caso se actualiza a mano con `git pull` y `npm run build`.
- Si la versión nueva no compila, vuelve a la anterior y lo avisa.
- Si GitHub no la deja entrar, lo avisa en rojo en vez de dejar de actualizarse sin decir nada. Abrir una consola en la carpeta y ejecutar `git fetch` muestra el motivo.

**En Android**, ver [En el celular](#en-el-celular).

## Desinstalar

**En la PC.** Desde **Configuración de Windows > Aplicaciones > Aplicaciones instaladas > FinanzLock > Desinstalar**, o desde la app en **Ajustes > Desinstalar FinanzLock** (ahí pide el PIN antes, como toda la app).

- Borra la carpeta del programa, los accesos directos del escritorio y del menú Inicio, el inicio con Windows y la anotación en Aplicaciones. No hace falta ser administrador.
- **Tus datos se conservan**, salvo que marques **Borrar también mis datos**: en ese caso pide confirmar de nuevo y borra `%APPDATA%\FinanzLock` entera (datos, copias diarias, PIN y celulares vinculados). No se puede deshacer, así que antes conviene exportar una copia en **Respaldo**.
- Si la carpeta del programa tiene cambios que no están en GitHub (por ejemplo, si trabajás en ella), lo avisa antes.
- Los celulares vinculados dejan de sincronizar; lo anotado en cada uno queda ahí.

**En Android**, como cualquier app: mantenela apretada > **Desinstalar**. Android borra también sus datos.

## Los datos

**En la PC** están en `%APPDATA%\FinanzLock\datos\finanzas.json` (en **Ajustes > Abrir la carpeta de datos**). No se guardan en la carpeta de la app ni en GitHub.

- **Copias automáticas.** La primera vez que se abre cada día se guarda una copia en `datos\respaldos` (quedan las últimas 30).
- **Copias a mano.** Conviene exportar cada tanto una copia en **Respaldo** y guardarla en otro lado (un pendrive, la nube). La app lo recuerda una vez por mes.
- **Importar.** **Respaldo > Importar** acepta copias de FinanzLock.
- **Otra PC.** Instalar FinanzLock ahí y copiar la carpeta `%APPDATA%\FinanzLock` entera (con la app cerrada), o importar una copia.
- **En el celular** quedan en el almacenamiento privado de la app, que las otras apps no pueden leer. No se incluyen en las copias de seguridad automáticas de Android.

## El PIN

Se pide cada vez que se abre la app y al tocar **Ajustes > Bloquear ahora**. Se cambia en **Ajustes > Cambiar el PIN**. Después de 5 intentos fallidos hay que esperar 30 segundos, y cada error siguiente duplica la espera (hasta 15 minutos).

El PIN es un candado de la app: evita que otra persona que use la PC la abra, pero **no cifra el archivo de datos**. Alguien con acceso al usuario de Windows podría leer `finanzas.json` directamente. El PIN no se guarda: se guarda una huella (scrypt) en `%APPDATA%\FinanzLock\pin.json`.

**Si se olvida el PIN** en la PC: con la app cerrada, borrar `%APPDATA%\FinanzLock\pin.json`. Al abrirla pide uno nuevo; los datos no se tocan. En el celular no hay forma de recuperarlo: si está vinculado a la PC, se puede reinstalar y volver a vincular.

## Cómo calcula cada cosa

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
