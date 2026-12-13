// arbitro.js — El árbitro: corre siguiendo la jugada sin estorbar, y cuando hay falta va hasta
// el infractor y le muestra la amarilla. Es solo visual: no choca ni toca el balón.

import * as THREE from 'three';
import { CAMPO } from '../config.js';
import { crearJugador3d, animarJugador } from '../mundo/jugador3d.js';

const L = CAMPO.largo, W = CAMPO.ancho;
const lim = (v, a, b) => Math.max(a, Math.min(b, v));

export function crearArbitro(escena, partido) {
  const cuerpo = crearJugador3d({ camiseta: '#15181d', detalle: '#f2e205', short: '#15181d', medias: '#15181d', numero: 0, semilla: 3, piel: 1 });
  const tarjeta = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.17, 0.012), new THREE.MeshBasicMaterial({ color: '#ffd400' }));
  tarjeta.position.set(0, -0.33, 0.02); tarjeta.visible = false;
  cuerpo.brazos[-1].codo.add(tarjeta);
  escena.add(cuerpo.raiz);
  const a = {
    p: new THREE.Vector3(0, 0, -6), v: new THREE.Vector3(), yaw: 0, cuerpo, amonestado: null, hasta: 0, t: 0, sorteo: false,
    get adelante() { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; },
    mostrar(j, seg = 2.6) { this.amonestado = j; this.hasta = this.t + seg; },
    ver(si) { cuerpo.raiz.visible = si; },
    colocar() { this.p.set(0, 0, -6); this.v.set(0, 0, 0); this.amonestado = null; },
    actualizar(dt) {
      if (!cuerpo.raiz.visible) return;
      this.t += dt;
      const b = partido.balon.p;
      if (this.amonestado && this.t > this.hasta) this.amonestado = null;
      let tx, tz, cerca = false;
      if (this.sorteo) { tx = this.p.x; tz = this.p.z; }   // quieto en el centro, lanzando la moneda
      else if (this.amonestado) {                              // va hasta el infractor y se le planta enfrente
        const o = this.amonestado.p, dx = this.p.x - o.x, dz = this.p.z - o.z, d = Math.hypot(dx, dz) || 1;
        tx = o.x + (dx / d) * 1.7; tz = o.z + (dz / d) * 1.7; cerca = d < 2.6;
      } else {                                            // en diagonal a la jugada, del lado contrario de la banda más cercana
        tx = lim(b.x * 0.82 - Math.sign(b.x || 1) * 2.5, -L / 2 + 4, L / 2 - 4);
        tz = lim(b.z + (b.z > 0 ? -6.5 : 6.5), -W / 2 + 2, W / 2 - 2);
      }
      const dx = tx - this.p.x, dz = tz - this.p.z, d = Math.hypot(dx, dz);
      const quiere = d > 0.5 ? Math.min(this.amonestado ? 7.5 : 6, d * 2.2) : 0;
      const k = Math.min(1, dt * 6);
      this.v.x += ((d ? dx / d : 0) * quiere - this.v.x) * k; this.v.z += ((d ? dz / d : 0) * quiere - this.v.z) * k;
      this.p.addScaledVector(this.v, dt);
      const rap = Math.hypot(this.v.x, this.v.z), mira = this.sorteo ? { x: this.p.x, z: this.p.z + 10 } : this.amonestado ? this.amonestado.p : b;
      const meta = rap > 1.2 && !cerca ? Math.atan2(this.v.x, this.v.z) : Math.atan2(mira.x - this.p.x, mira.z - this.p.z);
      this.yaw += (((meta - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 9);
      const saca = !!this.amonestado && cerca && rap < 2.5;
      tarjeta.visible = saca;
      cuerpo.raiz.position.set(this.p.x, 0, this.p.z); cuerpo.raiz.rotation.y = this.yaw;
      animarJugador(cuerpo, { dt, vel: rap, pose: saca || this.sorteo ? 'tarjeta' : null });
    },
  };
  return a;
}
