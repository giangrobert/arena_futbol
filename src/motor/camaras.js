// camaras.js — Varias cámaras y una ventana chica (picture-in-picture) con setViewport + setScissor.
// Cada vista decide, cuadro a cuadro, dónde se pone la cámara (pos) y a qué mira (mira).
// «tomar(clave, seg)» impone una vista unos segundos (gol, tiro, penal) y luego vuelve.

import * as THREE from 'three';
import { CAMPO, PUNTO_PENAL } from '../config.js';

const L = CAMPO.largo, W = CAMPO.ancho;
const lim = (v, a, b) => Math.max(a, Math.min(b, v));

export const VISTAS = {
  tv: {
    nombre: 'TV', fov: 32,
    meta(p, pos, mira) { const b = p.balon.p; mira.set(lim(b.x, -L / 2 + 8, L / 2 - 8), 0.5, b.z * 0.35); pos.set(mira.x * 0.9, 13, W / 2 + 15); },
    rapidez: 2.4,
  },
  jugador: {
    nombre: 'Jugador', fov: 55,
    meta(p, pos, mira) { const j = p.activo, a = j.ataca; mira.set(j.p.x + a * 7, 0.9, j.p.z * 0.85 + p.balon.p.z * 0.15); pos.set(j.p.x - a * 7.5, 3.6, j.p.z * 0.92); },
    rapidez: 4,
  },
  aerea: {
    nombre: 'Aérea', fov: 40,
    meta(p, pos, mira) { const b = p.balon.p; mira.set(b.x * 0.3, 0, b.z * 0.15); pos.set(mira.x, 52, mira.z + 18); },
    rapidez: 2,
  },
  arco: {
    nombre: 'Detrás del arco', fov: 46,
    meta(p, pos, mira, cam) {
      const b = p.balon.p, d = p.balon.dueno || p.balon.ultimo;
      let lado = Math.sign(b.x) || 1;
      if (d && Math.abs(b.x) < 12) lado = d.ataca;
      if (Math.abs(b.x) > 12 || cam.userData.lado === undefined) cam.userData.lado = lado;
      pos.set(cam.userData.lado * (L / 2 + 7), 3.4, lim(b.z * 0.25, -4, 4));
      mira.set(lim(b.x, -L / 2 + 1, L / 2 - 1), lim(b.y, 0.6, 2.6), lim(b.z, -W / 2, W / 2));   // si el balón se va a la tribuna, la cámara se queda mirando la cancha
    },
    rapidez: 3,
  },
  cancha: {                                              // a ras de cancha, pegada a la jugada: el primer plano de la cámara chica
    nombre: 'A ras de cancha', fov: 34, oculta: true,
    meta(p, pos, mira) {
      const b = p.balon.p, d = p.balon.dueno, o = d ? d.p : b;
      pos.set(lim(o.x - 2.5, -L / 2 + 2, L / 2 - 2), 1.7, Math.min(o.z + 8.5, W / 2 + 2.5));
      mira.set(o.x, d ? 1.05 : Math.max(0.5, b.y), o.z);
    },
    rapidez: 5,
  },
  penal: {
    nombre: 'Penal', fov: 38,
    meta(p, pos, mira) {
      const o = p.tanda?.origen;
      if (o) {                                            // tiro libre: detrás del balón, mirando al arco
        const dx = L / 2 - o.x, dz = -o.z, d = Math.hypot(dx, dz);
        pos.set(o.x - (dx / d) * 8 + (dz / d) * 0.8, 2.5, o.z - (dz / d) * 8 - (dx / d) * 0.8); mira.set(L / 2 + 1, 1.2, 0);
        const q = p.balon.p;
        if (q.x > o.x + 1) mira.lerp(new THREE.Vector3(q.x, Math.max(1, q.y), q.z), 0.25);
        return;
      }
      const xs = L / 2 - PUNTO_PENAL;
      pos.set(xs - 8.5, 2.3, 0.6); mira.set(L / 2 + 1, 1.15, 0);
      const b = p.balon.p;
      if (b.x > xs + 1) mira.lerp(new THREE.Vector3(b.x, Math.max(1, b.y), b.z), 0.25);
    },
    rapidez: 5,
  },
  // Tomas de cine para el penal de Baggio y los festejos
  rostro: {
    nombre: 'Primer plano', fov: 30, oculta: true,
    meta(p, pos, mira) { const j = p.foco || p.activo; const f = j.adelante; pos.set(j.p.x + f.x * 3.2 + 0.6, 1.75, j.p.z + f.z * 3.2 + 0.4); mira.set(j.p.x, 1.45, j.p.z); },
    rapidez: 3,
  },
  tarjeta: {                                             // de costado: el árbitro con la tarjeta en alto y el amonestado enfrente
    nombre: 'Tarjeta', fov: 34, oculta: true,
    meta(p, pos, mira) {
      const a = p.foco || p.activo, o = a.amonestado || a, f = a.adelante, mx = (a.p.x + o.p.x) / 2, mz = (a.p.z + o.p.z) / 2;
      const lado = mz > 0 ? 1 : -1;                         // siempre desde adentro de la cancha
      pos.set(mx + f.z * 4.6 * (f.z * -mz >= 0 ? 1 : -1) * 1 + 0, 1.55, mz - f.x * 4.6 * (f.z * -mz >= 0 ? 1 : -1)); pos.z += 0 * lado;
      mira.set(mx, 1.35, mz);
    },
    rapidez: 5,
  },
  festejo: {                                             // va con el goleador: baja, de frente y girando despacio a su alrededor
    nombre: 'Festejo', fov: 38, oculta: true,
    meta(p, pos, mira, cam, t) {
      const j = p.goleador || p.foco || p.activo, a = Math.sin(t * 0.6) * 0.7;
      pos.set(lim(j.p.x + Math.sin(a) * 3.7, -L / 2 + 1, L / 2 - 1), 1.1, Math.min(j.p.z + Math.cos(a) * 3.7, W / 2 + 0.5));
      mira.set(j.p.x, 1.3, j.p.z);
    },
    rapidez: 4,
  },
  paseo: {                                               // recorrido por el estadio vacío (menú)
    nombre: 'Paseo', fov: 52, oculta: true,
    meta(p, pos, mira, cam, t) { const a = t * 0.11; pos.set(Math.cos(a) * 20, 7.5 + Math.sin(t * 0.07) * 2.5, Math.sin(a) * 12); mira.set(-Math.cos(a) * 16, 4.5, -Math.sin(a) * 11); },
    rapidez: 2,
  },
  grua: {
    nombre: 'Grúa', fov: 45, oculta: true,
    meta(p, pos, mira, cam, t) { const b = p.foco ? p.foco.p : p.balon.p; const a = t * 0.25; mira.set(b.x, 1, b.z); pos.set(b.x + Math.cos(a) * 14, 7, b.z + Math.sin(a) * 14); },
    rapidez: 2.5,
  },
};

export class Director {
  constructor(renderer, escena) {
    this.renderer = renderer; this.escena = escena;
    this.claves = Object.keys(VISTAS).filter((k) => !VISTAS[k].oculta);
    this.camaras = {};
    for (const k of Object.keys(VISTAS)) {
      const c = new THREE.PerspectiveCamera(VISTAS[k].fov, 16 / 9, 0.1, 3000);
      c.userData = { mira: new THREE.Vector3(), primera: true };
      this.camaras[k] = c;
    }
    this.principal = 'tv'; this.chica = 'arco'; this.pip = true;
    this.pipModo = 'siempre'; this.pipInteres = 0;
    this.pipPermitida = true;   // la calidad baja apaga la cámara chica (ahorra dibujar la escena otra vez)
    this.forzada = null; this.t = 0;
    this.pos = new THREE.Vector3(); this.mira = new THREE.Vector3();
  }
  get activa() { return this.forzada ? this.forzada.clave : this.principal; }
  get camara() { return this.camaras[this.activa]; }
  // La cámara chica solo aparece cuando aporta: en «auto», si el balón está cerca de un arco, tras un gol
  // o en los penales. pipModo: 'auto' | 'siempre' | 'no' (tecla V).
  // Qué muestra la cámara chica: lejos de los arcos, el primer plano de la jugada; cerca, la toma de detrás del arco
  get chicaActiva() { return this.chica === 'arco' && !this.pipCerca ? 'cancha' : this.chica; }
  get pipVisible() { return this.pip && this.pipPermitida && this.chicaActiva !== this.activa && (this.pipModo === 'siempre' || (this.pipModo === 'auto' && this.pipInteres > 0)); }

  elegir(clave) { if (!VISTAS[clave]) return; if (clave === this.chica) this.chica = this.principal; this.principal = clave; this.forzada = null; this.camaras[clave].userData.primera = true; }
  siguiente() { this.elegir(this.claves[(this.claves.indexOf(this.principal) + 1) % this.claves.length]); }
  tomar(clave, seg) { this.forzada = { clave, hasta: this.t + seg }; this.camaras[clave].userData.primera = true; }
  soltar() { this.forzada = null; }

  actualizar(dt, partido) {
    const cerca = partido.tanda || partido.estado === 'gol' || Math.abs(partido.balon.p.x) > L / 2 - 12;
    if (!!cerca !== this.pipCerca) { this.pipCerca = !!cerca; this.camaras[this.chicaActiva].userData.primera = true; }
    this.pipInteres = cerca ? 1.5 : Math.max(0, this.pipInteres - dt);      // se queda 1,5 s más y se va
    this.t += dt;
    if (this.forzada && this.t > this.forzada.hasta) this.forzada = null;
    for (const k of new Set(this.pipVisible ? [this.activa, this.chicaActiva] : [this.activa])) {
      const v = VISTAS[k], cam = this.camaras[k];
      v.meta(partido, this.pos, this.mira, cam, this.t);
      const u = cam.userData;
      if (u.primera) { cam.position.copy(this.pos); u.mira.copy(this.mira); u.primera = false; }
      else { const f = 1 - Math.exp(-v.rapidez * dt); cam.position.lerp(this.pos, f); u.mira.lerp(this.mira, 1 - Math.exp(-v.rapidez * 1.3 * dt)); }
      cam.lookAt(u.mira);
    }
  }

  // Rectángulo de la ventana chica (px CSS, y desde arriba)
  rectChica(w, h) { const cw = Math.round(Math.min(w * 0.22, 320)), ch = Math.round(cw * 9 / 16); return { x: w - cw - 16, y: h - ch - 16, w: cw, h: ch }; }   // abajo a la derecha: arriba tapaba el juego

  dibujar() {
    const r = this.renderer, cv = r.domElement, w = cv.clientWidth, h = cv.clientHeight;
    const cam = this.camara; cam.aspect = w / h; cam.updateProjectionMatrix();
    r.setScissorTest(false); r.setViewport(0, 0, w, h); r.render(this.escena, cam);
    if (this.pipVisible) {
      const q = this.rectChica(w, h), c2 = this.camaras[this.chicaActiva];
      c2.aspect = q.w / q.h; c2.updateProjectionMatrix();
      const y = h - q.y - q.h;
      r.setScissorTest(true); r.setViewport(q.x, y, q.w, q.h); r.setScissor(q.x, y, q.w, q.h);
      r.render(this.escena, c2); r.setScissorTest(false);
    }
  }

  // «Arriba» y «derecha» de la pantalla proyectadas al césped, para mover al jugador
  ejesPantalla() {
    const e = this.camara.matrixWorld.elements;
    const adelante = new THREE.Vector3(-e[8], 0, -e[10]);
    if (adelante.lengthSq() < 0.05) adelante.set(e[4], 0, e[6]);
    adelante.normalize();
    return { adelante, derecha: new THREE.Vector3(-adelante.z, 0, adelante.x) };
  }
}
