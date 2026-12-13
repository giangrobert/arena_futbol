// repeticion.js — Repetición en cámara lenta.
//
// Mientras se juega se guarda, cuadro a cuadro, dónde está cada jugador, la pose de sus 14 huesos
// y el balón (un anillo con los últimos ~7 s). Tras un gol o un penal la simulación se congela y
// esos cuadros se vuelven a poner en escena más despacio y desde otra cámara. No se vuelve a
// simular nada: es exactamente lo que pasó. Al terminar, el partido sigue donde estaba.

const CUADROS = 420, POR_JUGADOR = 7 + 14 * 4;

const huesos = (c) => [c.cadera, c.torso, c.cuello, c.cabeza,
  c.brazos[1].hombro, c.brazos[1].codo, c.brazos[-1].hombro, c.brazos[-1].codo,
  c.piernas[1].cad, c.piernas[1].rodilla, c.piernas[1].tobillo, c.piernas[-1].cad, c.piernas[-1].rodilla, c.piernas[-1].tobillo];

export function crearRepeticion({ partido, director }) {
  const N = partido.todos.length, LARGO = N * POR_JUGADOR + 7;
  const anillo = Array.from({ length: CUADROS }, () => new Float32Array(LARGO)), tiempos = new Float64Array(CUADROS);
  let cabeza = 0, guardados = 0, reloj = 0, pendiente = null;
  const el = document.createElement('div');
  el.id = 'repeticion';
  el.innerHTML = '<i class="franja arriba"></i><i class="franja abajo"></i><div class="sello"><b></b>REPETICIÓN<small>cámara lenta</small></div><div class="saltar"><kbd>Espacio</kbd> saltar</div><div class="destello"></div>';
  document.body.append(el);
  const r = { activa: false, t: 0, fin: 0, vel: 0.5 };
  const guardado = { balon: null, pip: true };

  // Guarda el cuadro actual (se llama después de animar, con el tiempo de juego transcurrido)
  r.grabar = (dt) => {
    if (dt <= 0) return;
    reloj += dt;
    const f = anillo[cabeza]; tiempos[cabeza] = reloj;
    let k = 0;
    for (const j of partido.todos) {
      const c = j.cuerpo, z = c.raiz;
      f[k++] = z.position.x; f[k++] = z.position.y; f[k++] = z.position.z;
      f[k++] = z.rotation.x; f[k++] = z.rotation.y; f[k++] = z.rotation.z; f[k++] = c.cadera.position.y;
      for (const h of huesos(c)) { const q = h.quaternion; f[k++] = q.x; f[k++] = q.y; f[k++] = q.z; f[k++] = q.w; }
    }
    const m = partido.balon3d;
    f[k++] = m.position.x; f[k++] = m.position.y; f[k++] = m.position.z;
    f[k++] = m.quaternion.x; f[k++] = m.quaternion.y; f[k++] = m.quaternion.z; f[k++] = m.quaternion.w;
    cabeza = (cabeza + 1) % CUADROS; guardados = Math.min(CUADROS, guardados + 1);
    if (pendiente && reloj >= pendiente.cuando) { const p = pendiente; pendiente = null; empezar(p); }
  };

  // Pide una repetición del momento actual: empieza «espera» s después y muestra desde «antes» s
  // antes hasta «despues» s después del momento.
  r.programar = ({ espera = 1.5, antes = 2.2, despues = 0.4, vel = 0.5, camara = 'arco' } = {}) => {
    pendiente = { cuando: reloj + espera, desde: reloj - antes, hasta: reloj + despues, vel, camara };
  };

  function empezar(p) {
    const viejo = guardados ? tiempos[(cabeza - guardados + CUADROS) % CUADROS] : reloj;
    r.t = Math.max(p.desde, viejo); r.fin = Math.min(p.hasta, reloj); r.vel = p.vel;
    if (r.fin - r.t < 0.6) return;                         // no hay material suficiente
    r.activa = true; r.camara = p.camara;
    guardado.balon = partido.balon.p.clone(); guardado.pip = director.pip;
    director.pip = false;
    el.classList.add('visible'); document.body.classList.add('en-repeticion');
  }

  const mezcla = (a, b, k, i) => a[i] + (b[i] - a[i]) * k;
  // Pone en escena el instante r.t, mezclando los dos cuadros guardados que lo rodean
  function poner() {
    let ia = -1;
    for (let n = 1; n <= guardados; n++) { const i = (cabeza - n + CUADROS) % CUADROS; if (tiempos[i] <= r.t) { ia = i; break; } }
    if (ia < 0) ia = (cabeza - guardados + CUADROS) % CUADROS;
    const ib = (ia + 1) % CUADROS === cabeza ? ia : (ia + 1) % CUADROS;
    const a = anillo[ia], b = anillo[ib], dt = tiempos[ib] - tiempos[ia];
    const k = dt > 1e-6 ? Math.min(1, Math.max(0, (r.t - tiempos[ia]) / dt)) : 0;
    let i = 0;
    const sombras = partido.sombras.visible ? partido.sombras.children : null;
    partido.todos.forEach((j, n) => {
      const c = j.cuerpo, z = c.raiz;
      z.position.set(mezcla(a, b, k, i), mezcla(a, b, k, i + 1), mezcla(a, b, k, i + 2));
      const giro = (m) => (Math.abs(b[m] - a[m]) > 2 ? (k < 0.5 ? a[m] : b[m]) : mezcla(a, b, k, m));   // sin mezclar al cruzar ±180°
      z.rotation.set(giro(i + 3), giro(i + 4), giro(i + 5));
      c.cadera.position.y = mezcla(a, b, k, i + 6); i += 7;
      for (const h of huesos(c)) {
        const s = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3] < 0 ? -1 : 1;   // camino corto
        h.quaternion.set(a[i] + (s * b[i] - a[i]) * k, a[i + 1] + (s * b[i + 1] - a[i + 1]) * k, a[i + 2] + (s * b[i + 2] - a[i + 2]) * k, a[i + 3] + (s * b[i + 3] - a[i + 3]) * k).normalize();
        i += 4;
      }
      if (sombras) sombras[n].position.set(z.position.x, 0.025, z.position.z);
    });
    const m = partido.balon3d;
    m.position.set(mezcla(a, b, k, i), mezcla(a, b, k, i + 1), mezcla(a, b, k, i + 2));
    const s = a[i + 3] * b[i + 3] + a[i + 4] * b[i + 4] + a[i + 5] * b[i + 5] + a[i + 6] * b[i + 6] < 0 ? -1 : 1;
    m.quaternion.set(a[i + 3] + (s * b[i + 3] - a[i + 3]) * k, a[i + 4] + (s * b[i + 4] - a[i + 4]) * k, a[i + 5] + (s * b[i + 5] - a[i + 5]) * k, a[i + 6] + (s * b[i + 6] - a[i + 6]) * k).normalize();
    partido.balon.p.copy(m.position);                     // las cámaras siguen al balón de la física
    partido.balon.p.x = Math.max(-27, Math.min(27, partido.balon.p.x)); partido.balon.p.y = Math.min(2.4, partido.balon.p.y);   // sin salirse del estadio si el tiro se va lejos
    if (sombras) sombras[sombras.length - 1].position.set(m.position.x, 0.026, m.position.z);
    partido.marca.visible = false;
    if (partido.tanda?.reticula) partido.tanda.reticula.visible = false;
  }

  // Avanza la repetición (tiempo real). Devuelve false cuando ya terminó.
  r.reproducir = (real) => {
    if (!r.activa) return false;
    r.t += real * r.vel;
    if (r.t >= r.fin) { r.terminar(); return false; }
    director.forzada = { clave: r.camara, hasta: Infinity };
    poner();
    return true;
  };

  r.terminar = () => {
    pendiente = null;
    if (!r.activa) return;
    r.activa = false;
    partido.balon.p.copy(guardado.balon); director.pip = guardado.pip; director.soltar();
    for (const j of partido.todos) for (const h of huesos(j.cuerpo)) h.rotation.set(0, 0, 0);   // la animación normal retoma desde limpio
    el.classList.remove('visible'); document.body.classList.remove('en-repeticion');
  };

  // Partido nuevo: se olvida lo grabado
  r.limpiar = () => { r.terminar(); guardados = 0; cabeza = 0; };
  return r;
}
