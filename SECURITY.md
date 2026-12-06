# Seguridad

FinanzLock guarda datos personales (gastos, ingresos, ahorro) y las PCs se actualizan solas desde la rama `main`, así que cualquier falla de seguridad se toma en serio.

## Versiones con arreglos de seguridad

| Dónde | Versión | Recibe arreglos |
| --- | --- | --- |
| Windows | La última de `main` (se actualiza sola al abrir la app) | Sí |
| Android | La última versión publicada (`android-N` en [Releases](https://github.com/GaeeLordd/FinanzLock/releases/latest)) | Sí |
| Cualquiera | Versiones anteriores | No: actualizá a la última |

## Cómo avisar una falla

**No abras un issue público.** Avisala en privado desde **[Reportar una vulnerabilidad](https://github.com/GaeeLordd/FinanzLock/security/advisories/new)** (pestaña *Security* del repositorio). Solo la ve quien mantiene el proyecto.

Contá, si podés:

- Qué parte afecta (PC, Android, sincronización por wifi, PIN, actualizaciones, respaldo).
- Cómo reproducirla, paso a paso.
- Qué podría hacer alguien que la aproveche.

## Qué esperar

- Una primera respuesta dentro de los **7 días**.
- Si se confirma, se arregla lo antes posible. Al publicarse, las PCs la reciben al abrir FinanzLock y los celulares ven la versión nueva.
- Cuando el arreglo esté publicado, la falla se informa en [Advisories](https://github.com/GaeeLordd/FinanzLock/security/advisories), con crédito para quien la encontró si lo quiere.
- Si no se considera una falla de seguridad, se explica por qué.

## Qué cuenta como falla

Por ejemplo: leer o modificar los datos de otra persona, saltear el PIN sin acceso a su cuenta de Windows o a su celular, entrar en la sincronización por wifi sin el código de vinculación, o lograr que una PC ejecute código que no salió de este repositorio.

No cuentan: que alguien con acceso total a tu cuenta de Windows pueda leer el archivo de datos (el PIN es un candado de la app, no cifra el archivo; ver [la guía](docs/GUIA.md#el-pin)), ni fallas en servicios de terceros como DolarApi o CriptoYa.
