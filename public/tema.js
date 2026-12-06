// Pone el tema de color elegido antes de que cargue la app, para que no se vea un instante el verde.
// Va en un archivo aparte porque la política de seguridad no deja scripts dentro del HTML.
try {
  var tema = localStorage.getItem('finanzas-tema')
  if (tema && tema !== 'verde') document.documentElement.dataset.tema = tema
  var modo = localStorage.getItem('finanzas-modo')
  if (modo === 'claro' || modo === 'oscuro') document.documentElement.dataset.modo = modo
} catch (e) {}
