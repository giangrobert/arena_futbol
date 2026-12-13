// clima.js — Cambio de clima: de sol a lluvia (criterio sorpresa «Clima»).
//
// La lluvia no es solo un efecto: cambia la luz (sol más débil y frío, cielo cubierto),
// la niebla, el brillo del césped mojado y la física del balón (rueda más y bota menos).
// nivel va de 0 (sol) a 1 (lluvia fuerte) y se acerca solo al objetivo en unos segundos.

import * as THREE from 'three';
import { BALON } from '../config.js';

const N = 7000;                       // gotas
const CAJA = { x: 90, y: 34, z: 70 }; // volumen de lluvia alrededor de la cámara
const mezcla = (a, b, t) => a + (b - a) * t;

export function crearClima({ escena, renderer, sol, hemi, sonido }) {
  const cesped = escena.getObjectByName('cesped');
  const base = {
    sol: sol.intensity, solColor: sol.color.clone(), hemi: hemi.intensity, hemiCielo: hemi.color.clone(),
    env: escena.environmentIntensity, niebla: escena.fog.color.clone(), cerca: escena.fog.near, lejos: escena.fog.far,
    exp: renderer.toneMappingExposure, rodadura: BALON.rodadura, rebote: BALON.rebote, rugosidad: cesped?.material.roughness ?? 0.92,
  };
  const frio = new THREE.Color('#c9d4e0'), gris = new THREE.Color('#8a96a2'), cieloGris = new THREE.Color('#b4bfca');

  // Bóveda de nubes: tapa el cielo de sol cuando llueve
  const nubes = new THREE.Mesh(new THREE.SphereGeometry(1150, 32, 16),
    new THREE.MeshBasicMaterial({ color: '#7a858f', side: THREE.BackSide, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  nubes.renderOrder = -1;
  escena.add(nubes);

  // Gotas: segmentos cortos que caen inclinados por el viento
  const pos = new Float32Array(N * 6);
  const semilla = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    semilla[i * 3] = Math.random() * CAJA.x; semilla[i * 3 + 1] = Math.random() * CAJA.y; semilla[i * 3 + 2] = Math.random() * CAJA.z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const gotas = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#c9d6e3', transparent: true, opacity: 0, depthWrite: false }));
  gotas.frustumCulled = false;
  escena.add(gotas);

  const c = { nivel: 0, objetivo: 0, rayo: 0, t: 0, gotas: N };   // gotas: cuántas se dibujan (lo ajusta la calidad)
  const viento = new THREE.Vector3(1.6, -24, 0.8);

  c.llover = (si = true) => { c.objetivo = si ? 1 : 0; };
  c.alternar = () => { c.llover(c.objetivo < 0.5); return c.objetivo > 0.5; };
  c.poner = (n) => { c.nivel = c.objetivo = n; aplicar(); };
  c.reiniciar = () => c.poner(0);
  // Hora del día: cambia la luz «de base» sobre la que actúa la lluvia
  c.ambiente = (a) => {
    base.sol = a.sol; base.solColor.set(a.solColor); base.hemi = a.hemi; base.hemiCielo.set(a.hemiCielo);
    base.niebla.set(a.niebla); base.exp = a.exp;
    aplicar();
  };

  function aplicar() {
    const t = c.nivel, s = t * t * (3 - 2 * t);
    sol.intensity = mezcla(base.sol, base.sol * 0.45, s);
    sol.color.copy(base.solColor).lerp(frio, s);
    hemi.intensity = mezcla(base.hemi, base.hemi * 2.1, s) + c.rayo * 4;
    hemi.color.copy(base.hemiCielo).lerp(cieloGris, s);
    escena.environmentIntensity = mezcla(base.env, base.env * 0.55, s);
    escena.fog.color.copy(base.niebla).lerp(gris, s);
    escena.fog.near = mezcla(base.cerca, 70, s); escena.fog.far = mezcla(base.lejos, 340, s);
    renderer.toneMappingExposure = mezcla(base.exp, base.exp * 1.05, s) + c.rayo * 0.5;
    nubes.material.opacity = Math.min(0.94, s * 1.1);
    gotas.material.opacity = 0.55 * s;
    gotas.visible = s > 0.01;
    if (cesped) cesped.material.roughness = mezcla(base.rugosidad, 0.42, s);   // césped mojado: brilla
    BALON.rodadura = mezcla(base.rodadura, base.rodadura * 0.62, s);         // el agua lo hace correr
    BALON.rebote = mezcla(base.rebote, base.rebote * 0.78, s);              // y bota menos
    sonido?.lluvia(s);
  }

  c.actualizar = (dt, camara) => {
    c.t += dt;
    const antes = c.nivel;
    c.nivel += Math.sign(c.objetivo - c.nivel) * Math.min(Math.abs(c.objetivo - c.nivel), dt / 7);
    // Relámpago de vez en cuando con lluvia fuerte
    c.rayo = Math.max(0, c.rayo - dt * 5);
    if (c.nivel > 0.85 && Math.random() < dt * 0.06) { c.rayo = 1; setTimeout(() => sonido?.trueno(), 600 + Math.random() * 1400); }
    if (c.nivel !== antes || c.rayo > 0 || c.nivel > 0) aplicar();
    if (!gotas.visible) return;
    const cx = camara.position.x, cz = camara.position.z;
    const caida = (c.t * -viento.y), n = Math.min(N, c.gotas);
    geo.setDrawRange(0, n * 2);
    for (let i = 0; i < n; i++) {
      const sx = semilla[i * 3], sy = semilla[i * 3 + 1], sz = semilla[i * 3 + 2];
      const y = CAJA.y - ((sy + caida) % CAJA.y);
      const arrastre = (CAJA.y - y) / -viento.y;
      const x = cx - CAJA.x / 2 + ((sx + viento.x * arrastre - cx) % CAJA.x + CAJA.x) % CAJA.x;
      const z = cz - CAJA.z / 2 + ((sz + viento.z * arrastre - cz) % CAJA.z + CAJA.z) % CAJA.z;
      const k = i * 6;
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      pos[k + 3] = x - viento.x * 0.025; pos[k + 4] = y + 0.55; pos[k + 5] = z - viento.z * 0.025;
    }
    geo.attributes.position.needsUpdate = true;
  };

  return c;
}
