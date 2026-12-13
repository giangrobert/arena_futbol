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
      mira.set(b.x, Math.max(0.6, b.y), b.z);
    },
    rapidez: 3,
  },
  penal: {
    nombre: 'Penal', fov: 38,
    meta(p, pos, mira) {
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
    this.forzada = null; this.t = 0;
    this.pos = new THREE.Vector3(); this.mira = new THREE.Vector3();
  }
  get activa() { return this.forzada ? this.forzada.clave : this.principal; }
  get camara() { return this.camaras[this.activa]; }

  elegir(clave) { if (!VISTAS[clave]) return; if (clave === this.chica) this.chica = this.principal; this.principal = clave; this.forzada = null; this.camaras[clave].userData.primera = true; }
  siguiente() { this.elegir(this.claves[(this.claves.indexOf(this.principal) + 1) % this.claves.length]); }
  tomar(clave, seg) { this.forzada = { clave, hasta: this.t + seg }; this.camaras[clave].userData.primera = true; }
  soltar() { this.forzada = null; }

  actualizar(dt, partido) {
    this.t += dt;
    if (this.forzada && this.t > this.forzada.hasta) this.forzada = null;
    for (const k of new Set([this.activa, this.chica])) {
      const v = VISTAS[k], cam = this.camaras[k];
      v.meta(partido, this.pos, this.mira, cam, this.t);
      const u = cam.userData;
      if (u.primera) { cam.position.copy(this.pos); u.mira.copy(this.mira); u.primera = false; }
      else { const f = 1 - Math.exp(-v.rapidez * dt); cam.position.lerp(this.pos, f); u.mira.lerp(this.mira, 1 - Math.exp(-v.rapidez * 1.3 * dt)); }
      cam.lookAt(u.mira);
    }
  }

  // Rectángulo de la ventana chica (px CSS, y desde arriba)
  rectChica(w, h) { const cw = Math.round(Math.min(w * 0.24, 340)), ch = Math.round(cw * 9 / 16); return { x: w - cw - 14, y: 70, w: cw, h: ch }; }

  dibujar() {
    const r = this.renderer, cv = r.domElement, w = cv.clientWidth, h = cv.clientHeight;
    const cam = this.camara; cam.aspect = w / h; cam.updateProjectionMatrix();
    r.setScissorTest(false); r.setViewport(0, 0, w, h); r.render(this.escena, cam);
    if (this.pip && this.chica !== this.activa) {
      const q = this.rectChica(w, h), c2 = this.camaras[this.chica];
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
