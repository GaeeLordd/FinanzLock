// Lo único que la página puede pedirle al proceso principal.
const { contextBridge, ipcRenderer } = require('electron')

const llamar = (canal) => (...args) => ipcRenderer.invoke(canal, ...args)
/** Avisos del proceso principal (datos que llegaron de un celular, dispositivos que cambiaron). */
const escuchar = (canal) => (f) => {
  const oyente = (_e, ...args) => f(...args)
  ipcRenderer.on(canal, oyente)
  return () => ipcRenderer.removeListener(canal, oyente)
}

contextBridge.exposeInMainWorld('finanzlock', {
  inicio: llamar('inicio'),
  crearPin: llamar('pin:crear'),
  probarPin: llamar('pin:probar'),
  cambiarPin: llamar('pin:cambiar'),
  bloquear: llamar('bloquear'),
  leerDatos: llamar('datos:leer'),
  escribirDatos: llamar('datos:escribir'),
  alCambiarDatos: escuchar('datos:cambiaron'),
  abrirCarpeta: llamar('carpeta'),
  desinstalar: llamar('desinstalar'),
  buscarActualizacion: llamar('actualizacion:buscar'),
  actualizar: llamar('actualizacion:aplicar'),
  iniciarVinculo: llamar('vinculo:iniciar'),
  cancelarVinculo: llamar('vinculo:cancelar'),
  listarDispositivos: llamar('dispositivos:listar'),
  quitarDispositivo: llamar('dispositivos:quitar'),
  alCambiarDispositivos: escuchar('dispositivos:cambiaron'),
  leerOpciones: llamar('opciones:leer'),
  cambiarOpciones: llamar('opciones:cambiar'),
})
