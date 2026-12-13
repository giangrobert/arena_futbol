// calidad.js — Calidad adaptativa: el juego mide sus propios FPS y ajusta el detalle solo.
//
// Lo caro de dibujar aquí es repetir la escena: una vez para la pantalla, otra para las sombras
// y otra para la cámara chica. Cada nivel quita repeticiones y baja la resolución interna:
//
//   alta    resolución nativa (hasta 2x), sombras 2048, cámara chica, lluvia completa
//   media   resolución 1.25x, sombras 1024, cámara chica, media lluvia
//   baja    resolución 1x, sin mapa de sombras (sombra redonda bajo cada jugador), sin cámara chica
//   mínima  como baja, pero a 0.7x de resolución
//
// En «auto» arranca con una estimación del equipo y baja un nivel si el juego va a menos de
// 42 fps durante 3 s. Sube uno solo si va sobrado 15 s, y si al subir vuelve a caer, no reintenta.

export const NIVELES = [
  { nombre: 'Mínima', pr: 0.7, sombras: 0, pip: false, gotas: 1200, publico: false, video: [640, 360, 20] },
  { nombre: 'Baja', pr: 1, sombras: 0, pip: false, gotas: 2000, publico: false, video: [854, 480, 24] },
  { nombre: 'Media', pr: 1.25, sombras: 1024, pip: true, gotas: 3500, publico: true, video: [960, 540, 30] },
  { nombre: 'Alta', pr: 2, sombras: 2048, pip: true, gotas: 7000, publico: true, video: [1280, 720, 30] },
];

// Estimación inicial: núcleos, memoria, móvil y si el navegador dibuja por software.
export function estimarEquipo(renderer) {
  const nucleos = navigator.hardwareConcurrency || 4, memoria = navigator.deviceMemory || 4;
  const movil = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  let gpu = '';
  try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''; } catch {}
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 0;
  if (movil || nucleos <= 2 || memoria <= 2) return 1;
  if (nucleos <= 4 || memoria <= 4 || /intel.*(hd|uhd) graphics [2-6]\d{2}\b|mali|adreno [3-5]/i.test(gpu)) return 2;
  return 3;
}

export function crearCalidad({ renderer, sol, director, clima, estadio, partido, grabador, ajustar }) {
  const q = { modo: 'auto', nivel: estimarEquipo(renderer), fps: 60, techo: 3 };
  let tiempo = 0, cuadros = 0, malos = 0, buenos = 0, espera = 2, subio = false;

  function aplicar(n) {
    q.nivel = Math.max(0, Math.min(3, n));
    const c = NIVELES[q.nivel];
    renderer.setPixelRatio(Math.min(c.pr, devicePixelRatio || 1));
    const conSombras = c.sombras > 0;
    if (conSombras && sol.shadow.mapSize.x !== c.sombras) { sol.shadow.mapSize.set(c.sombras, c.sombras); sol.shadow.map?.dispose(); sol.shadow.map = null; }
    sol.castShadow = conSombras;
    partido.sombrasSimples(!conSombras);
    director.pipPermitida = c.pip;
    clima.gotas = c.gotas;
    estadio.publico.simple = !c.publico;
    grabador.calidad(...c.video);
    document.body.dataset.calidad = c.nombre.toLowerCase();
    ajustar();
    espera = 2.5; tiempo = cuadros = malos = buenos = 0;       // no medir mientras recompila
  }

  q.texto = () => (q.modo === 'auto' ? `Auto · ${NIVELES[q.nivel].nombre}` : NIVELES[q.nivel].nombre);
  q.elegir = (modo) => {           // 'auto' o un número de nivel
    q.modo = modo === 'auto' ? 'auto' : 'fijo';
    q.techo = 3; subio = false;
    aplicar(modo === 'auto' ? estimarEquipo(renderer) : +modo);
  };
  q.siguiente = () => { q.elegir(q.modo === 'auto' ? 3 : q.nivel > 0 ? q.nivel - 1 : 'auto'); return q.texto(); };

  // Se llama una vez por cuadro con el tiempo real transcurrido
  q.cuadro = (real, midiendo = true) => {
    if (real > 0.25 || document.hidden || !midiendo) { tiempo = cuadros = 0; return; }   // cambio de pestaña o pausa: no cuenta
    if (espera > 0) { espera -= real; return; }
    tiempo += real; cuadros++;
    if (tiempo < 1.5) return;
    q.fps = Math.round(cuadros / tiempo); tiempo = cuadros = 0;
    if (q.modo !== 'auto') return;
    if (q.fps < 42) { malos++; buenos = 0; } else { malos = 0; buenos = q.fps >= 57 ? buenos + 1 : 0; }
    if (malos >= 2 && q.nivel > 0) {
      if (subio) { q.techo = q.nivel - 1; subio = false; }       // subir no aguantó: no reintentar
      aplicar(q.nivel - 1);
    } else if (buenos >= 10 && q.nivel < q.techo) { subio = true; aplicar(q.nivel + 1); }
  };

  aplicar(q.nivel);
  return q;
}
