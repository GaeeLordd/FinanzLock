// Lo único que la página puede pedirle al proceso principal.
const { contextBridge, ipcRenderer } = require('electron')

const llamar = (canal) => (...args) => ipcRenderer.invoke(canal, ...args)

contextBridge.exposeInMainWorld('finanzlock', {
  inicio: llamar('inicio'),
  crearPin: llamar('pin:crear'),
  probarPin: llamar('pin:probar'),
  cambiarPin: llamar('pin:cambiar'),
  bloquear: llamar('bloquear'),
  leerDatos: llamar('datos:leer'),
  guardarDatos: llamar('datos:guardar'),
  abrirCarpeta: llamar('carpeta'),
  buscarActualizacion: llamar('actualizacion:buscar'),
  actualizar: llamar('actualizacion:aplicar'),
})
