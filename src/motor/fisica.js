// fisica.js — El balón. Integración de paso fijo (1/120 s), sin librerías.
//
//  aire:   gravedad + arrastre (∝ v²) + Magnus (giro × velocidad → la curva)
//  suelo:  bote con pérdida de energía y, cuando ya no bota, rodadura que frena
//  arcos:  postes y travesaño como cilindros, red que absorbe y retiene
// Devuelve los choques del paso ('poste', 'red', 'bote') para sonido y narración.

import * as THREE from 'three';
import { BALON, CAMPO, ARCO } from '../config.js';

const G = 9.81, R = BALON.radio;
const L = CAMPO.largo;
const tmp = new THREE.Vector3();

export class Balon {
  constructor() {
    this.p = new THREE.Vector3(0, R, 0);
    this.v = new THREE.Vector3();
    this.w = new THREE.Vector3();     // giro (rad/s)
    this.dueno = null;                // jugador que lo conduce
    this.ultimo = null;               // último que lo tocó
    this.quieto = false;              // retenido para un saque
    this.gol = 0;                     // +1 / -1: entró al arco de ese lado
    this.cruce = null;                // { z, y } donde cruzó la línea de gol (para estadísticas)
  }

  colocar(x, z) { this.p.set(x, R, z); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.gol = 0; this.cruce = null; }

  get rapidez() { return this.v.length(); }

  paso(dt) {
    const choques = [];
    if (this.quieto) return choques;
    const { p, v, w } = this;
    const antes = p.clone();
    const rap = v.length();
    const apoyado = p.y <= R + 0.002 && v.y <= 0.05;

    if (!apoyado) {
      v.y -= G * dt;
      if (rap > 0.01) {
        v.addScaledVector(v, -BALON.arrastre * rap * dt);
        tmp.crossVectors(w, v).multiplyScalar(BALON.magnus * dt);
        v.add(tmp);
      }
      w.multiplyScalar(1 - 0.1 * dt);
    } else {
      p.y = R; v.y = 0;
      if (!this.dueno) {
        const h = Math.hypot(v.x, v.z);
        if (h > 0) {
          const frena = Math.min(h, (BALON.rodadura + BALON.arrastre * h * h) * dt);
          v.x -= (v.x / h) * frena; v.z -= (v.z / h) * frena;
        }
      }
      w.set(v.z / R, w.y * (1 - 3 * dt), -v.x / R);    // rueda sin resbalar
    }

    p.addScaledVector(v, dt);

    if (p.y < R) {
      p.y = R;
      if (v.y < -0.8 && !this.dueno) {
        v.y = -v.y * BALON.rebote; v.x *= 0.86; v.z *= 0.86;
        if (v.y > 1.5) choques.push('bote');
      } else v.y = 0;
    }
    for (const lado of [-1, 1]) this.arco(lado, antes, choques);
    return choques;
  }

  arco(lado, antes, choques) {
    const { p, v } = this;
    const linea = lado * L / 2;
    const r = ARCO.poste, zp = ARCO.ancho / 2 + r, alto = ARCO.alto + r;
    const xp = linea + lado * r;

    for (const zs of [-zp, zp]) {                       // postes
      const dx = p.x - xp, dz = p.z - zs, d = Math.hypot(dx, dz);
      if (d < R + r && p.y < alto + R) {
        const nx = dx / (d || 1), nz = dz / (d || 1);
        p.x = xp + nx * (R + r); p.z = zs + nz * (R + r);
        const vn = v.x * nx + v.z * nz;
        if (vn < 0) { v.x -= 1.65 * vn * nx; v.z -= 1.65 * vn * nz; if (-vn > 3) choques.push('poste'); }
      }
    }
    if (Math.abs(p.z) < zp) {                           // travesaño
      const dx = p.x - xp, dy = p.y - alto, d = Math.hypot(dx, dy);
      if (d < R + r) {
        const nx = dx / (d || 1), ny = dy / (d || 1);
        p.x = xp + nx * (R + r); p.y = alto + ny * (R + r);
        const vn = v.x * nx + v.y * ny;
        if (vn < 0) { v.x -= 1.65 * vn * nx; v.y -= 1.65 * vn * ny; if (-vn > 3) choques.push('poste'); }
      }
    }

    // Cruce de la línea de gol: guarda dónde pasó y si fue por la boca del arco
    const cruzo = lado * antes.x < L / 2 && lado * p.x >= L / 2;
    if (cruzo) {
      this.cruce = { lado, z: p.z, y: p.y };
      if (Math.abs(p.z) < ARCO.ancho / 2 && p.y < ARCO.alto) this.gol = lado;
    }

    // Red: dentro del volumen del arco frena el balón y no lo deja salir
    const fondo = linea + lado * ARCO.fondo;
    const dentro = lado * p.x > L / 2 && lado * p.x < lado * fondo + R && Math.abs(p.z) < zp + R && p.y < alto + R;
    if (!dentro) return;
    if (this.gol === lado) {
      if (lado * p.x > lado * fondo - R) { p.x = fondo - lado * R; v.x *= -0.1; v.z *= 0.5; v.y *= 0.6; choques.push('red'); }
      if (Math.abs(p.z) > zp - R) { p.z = Math.sign(p.z) * (zp - R); v.z *= -0.15; v.x *= 0.6; }
      if (p.y > alto - R) { p.y = alto - R; v.y *= -0.1; }
    } else if (!(lado * antes.x > L / 2 && Math.abs(antes.z) < zp + R && antes.y < alto + R)) {
      p.copy(antes); v.multiplyScalar(-0.2);           // entró por atrás o por el costado: la red lo devuelve
    }
  }
}

// Velocidad para que un pase raso recorra «d» metros y llegue a «llegada» m/s.
export function velocidadRaso(d, llegada = 6) {
  const a = BALON.rodadura + 0.5;
  return Math.min(26, Math.sqrt(llegada * llegada + 2 * a * d));
}

// Velocidad inicial para llegar al punto (dx, dy, dz) en t segundos (sin aire; se compensa un poco).
export function velocidadHacia(dx, dy, dz, t) {
  const k = 1.06;   // compensa el arrastre
  return new THREE.Vector3((dx / t) * k, (dy + 0.5 * G * t * t) / t, (dz / t) * k);
}
