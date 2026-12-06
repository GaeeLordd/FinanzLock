<p align="center">
  <img src="public/icono-192.png" width="88" alt="">
</p>

<h1 align="center">FinanzLock</h1>

<p align="center">
  <strong>Finanzas personales sin nube, para Windows y Android.</strong><br>
  Cuánto entra, cuánto sale y en qué, cuánto separar para el ahorro y cuánto queda libre en el mes.<br>
  Sin cuentas ni servidores: los datos viven en tus dispositivos, detrás de un PIN.
</p>

<p align="center">
  <a href="https://github.com/GaeeLordd/FinanzLock/releases/latest/download/FinanzLock.apk"><strong>Descargar para Android</strong></a>
  &nbsp;·&nbsp;
  <a href="#windows"><strong>Instalar en Windows</strong></a>
  &nbsp;·&nbsp;
  <a href="docs/GUIA.md">Guía de uso</a>
</p>

<p align="center">
  <img src="docs/capturas/pc-inicio.png" width="640" alt="FinanzLock en Windows: el resumen del mes">
  &nbsp;
  <img src="docs/capturas/celular-inicio.png" width="196" alt="FinanzLock en Android: el resumen del mes">
</p>

## Qué hace

- **El mes de un vistazo.** Lo disponible ahora, lo que queda libre después de pagar todo, lo separado para el ahorro y en qué se va la plata, por categoría.
- **Anotar en segundos.** Monto, categoría y listo. También gastos de otro día, en cuotas o con tarjeta de crédito (cuenta en el mes en que se paga el resumen).
- **Pesos y dólares.** Cada movimiento guarda el tipo de cambio de su momento. El dólar oficial, blue, MEP y otros se actualizan solos.
- **Gastos mensuales.** Alquiler, servicios y suscripciones, con aumentos por porcentaje, pausas y bajas desde un mes en adelante.
- **Ahorro y metas.** Un total por moneda, metas con fecha y cuánto guardar por mes para llegar.
- **Topes, tendencias y búsqueda.** Topes por categoría con aviso, comparación con meses anteriores y búsqueda por texto, categoría y fechas.
- **Respaldo.** Copias automáticas diarias en la PC y exportación a un archivo cuando quieras.

## Privado de verdad

- **Sin cuentas ni nube.** No hay registro ni servidor: los datos se guardan en la PC y en el celular, y en ningún otro lado.
- **PIN al abrir.** Con espera creciente después de varios intentos fallidos.
- **La PC y el celular se sincronizan por el wifi de casa,** directo entre ellos y cifrado de punta a punta (AES-256-GCM). Nada pasa por internet.
- **Las únicas conexiones a internet** son para consultar la cotización del dólar ([DolarApi](https://dolarapi.com), [CriptoYa](https://criptoya.com)) y buscar versiones nuevas en GitHub. Ninguna recibe tus datos.

## Descargar

### Android

Desde el celular, descargá **[FinanzLock.apk](https://github.com/GaeeLordd/FinanzLock/releases/latest/download/FinanzLock.apk)** y abrilo. Android va a preguntar si permitís que el navegador instale apps: aceptá para esa vez. Requiere Android 8 o más nuevo.

Funciona sola o vinculada a una PC. Cuando hay una versión nueva, la app avisa y se actualiza en dos toques, sin perder los datos.

### Windows

Requiere [Git](https://git-scm.com) y [Node.js](https://nodejs.org) 22.12 o más nuevo. En PowerShell:

```powershell
git clone https://github.com/GaeeLordd/FinanzLock.git
```

```powershell
cd FinanzLock
```

```powershell
npm run instalar
```

Crea el acceso directo **FinanzLock** en el escritorio y en el menú Inicio. La carpeta tiene que quedar donde está: el acceso directo apunta ahí. Desde ese momento FinanzLock se actualiza sola cada vez que se abre.

**Desinstalar.** Desde **Configuración de Windows > Aplicaciones > FinanzLock > Desinstalar**, o en la app desde **Ajustes > Desinstalar FinanzLock**. Pregunta si querés borrar también tus datos (si no, quedan guardados por si la volvés a instalar).

## La PC y el celular, sincronizados

<img src="docs/capturas/pc-vincular.png" width="420" align="right" alt="Vincular un celular desde la PC">

1. En la PC: **Ajustes > Celulares > Vincular un celular**.
2. En el celular: **Más > Sincronizar con la PC** y escanear el código.

Con los dos en el mismo wifi, lo que se anota en uno aparece en el otro. Si la PC está apagada, el celular guarda los cambios y los manda cuando la encuentra. Con la ventana cerrada, FinanzLock sigue atendiendo a los celulares desde un ícono junto al reloj.

<br clear="right">

## Más información

- [Guía de uso](docs/GUIA.md): cómo calcula cada cosa, dónde se guardan los datos, el PIN, las actualizaciones y la sincronización en detalle.
- [Desarrollo](docs/DESARROLLO.md): cómo está hecha, cómo compilarla y cómo se prueba.
- [Contribuir](CONTRIBUTING.md): cómo proponer cambios.

## Contribuir

Las mejoras son bienvenidas: hacé un fork, trabajá en una rama y abrí un pull request. Para ideas o errores, abrí un [issue](https://github.com/GaeeLordd/FinanzLock/issues). En [CONTRIBUTING.md](CONTRIBUTING.md) está cómo preparar el entorno y qué revisar antes de mandar los cambios.

## Licencia

[MIT](LICENSE): se puede usar, copiar, modificar y redistribuir libremente, manteniendo el aviso de copyright.
