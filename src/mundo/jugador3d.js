// jugador3d.js — Jugador articulado hecho con código: 15 piezas en una jerarquía de articulaciones
// (cadera → torso → cuello → cabeza, hombros → codos, caderas → rodillas → tobillos).
// La animación solo gira articulaciones: carrera, patada, estirada, festejo y cabeza gacha.
// Mira hacia +Z; el yaw lo gira la raíz.

import * as THREE from 'three';

const PIELES = ['#f1c9a5', '#c98e62', '#8d5a3b', '#e0ac85'];
const PELOS = ['#1d1410', '#3b2516', '#0d0d0d', '#6b4a2a', '#c9a15c'];
const mats = new Map();
const mat = (color, extra = {}) => {
  const k = color + JSON.stringify(extra);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra }));
  return mats.get(k);
};
const cap = (r, l, s = 10) => new THREE.CapsuleGeometry(r, l, 4, s);
const GEO = {
  pecho: cap(0.17, 0.3, 14), pelvis: cap(0.15, 0.1, 12), cuello: new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10),
  cabeza: new THREE.SphereGeometry(0.115, 20, 16), pelo: new THREE.SphereGeometry(0.122, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
  ojo: new THREE.SphereGeometry(0.014, 8, 6), nariz: new THREE.ConeGeometry(0.018, 0.05, 6),
  manga: cap(0.066, 0.1), brazo: cap(0.048, 0.2), antebrazo: cap(0.042, 0.2), mano: new THREE.SphereGeometry(0.048, 10, 8),
  short: cap(0.085, 0.14), muslo: cap(0.072, 0.26), media: cap(0.058, 0.3), bota: new THREE.BoxGeometry(0.1, 0.08, 0.27),
  cuelloCam: new THREE.TorusGeometry(0.07, 0.018, 6, 16), numero: new THREE.PlaneGeometry(0.24, 0.24),
};

const numeros = new Map();
function texturaNumero(n, color, borde) {
  const k = `${n}${color}${borde}`;
  if (numeros.has(k)) return numeros.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.font = '900 96px Impact, "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 8; x.strokeStyle = borde; x.strokeText(n, 64, 68); x.fillStyle = color; x.fillText(n, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  numeros.set(k, t);
  return t;
}

function pieza(geo, material, padre, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.castShadow = true;
  padre.add(m);
  return m;
}
function articulacion(padre, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); padre.add(g); return g; }

// o: { camiseta, detalle, short, medias, piel, numero, semilla, guantes }
export function crearJugador3d(o) {
  const s = o.semilla ?? 0;
  const piel = mat(PIELES[(o.piel ?? s) % PIELES.length]);
  const pelo = mat(PELOS[(s * 3 + 1) % PELOS.length], { roughness: 0.9 });
  const cam = mat(o.camiseta, { roughness: 0.82 }), det = mat(o.detalle), sho = mat(o.short), med = mat(o.medias);
  const bota = mat(o.botas || '#151515', { roughness: 0.35, metalness: 0.1 });
  const mano = o.guantes ? mat(o.guantes) : piel;

  const raiz = new THREE.Group();
  raiz.rotation.order = 'YXZ';   // inclinaciones en el marco del jugador, después el giro
  const cadera = articulacion(raiz, 0, 0.95, 0);
  pieza(GEO.pelvis, sho, cadera, 0, 0.02, 0).scale.set(1.15, 1, 0.85);
  const torso = articulacion(cadera, 0, 0.1, 0);
  pieza(GEO.pecho, cam, torso, 0, 0.27, 0).scale.set(1.2, 1, 0.78);
  pieza(GEO.cuelloCam, det, torso, 0, 0.5, 0).rotation.x = Math.PI / 2;
  const num = new THREE.Mesh(GEO.numero, new THREE.MeshStandardMaterial({ map: texturaNumero(o.numero, o.detalle, o.camiseta), transparent: true, roughness: 0.8 }));
  num.position.set(0, 0.3, -0.142); num.rotation.y = Math.PI; torso.add(num);
  const frente = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), num.material);
  frente.position.set(0.08, 0.38, 0.141); torso.add(frente);

  const cuello = articulacion(torso, 0, 0.5, 0);
  pieza(GEO.cuello, piel, cuello, 0, 0.04, 0);
  const cabeza = articulacion(cuello, 0, 0.16, 0.01);
  pieza(GEO.cabeza, piel, cabeza).scale.set(0.92, 1.08, 1);
  const p = pieza(GEO.pelo, pelo, cabeza, 0, 0.012, -0.008); p.scale.set(0.95, 1.05 + (s % 3) * 0.08, 1.02); p.rotation.x = -0.25;
  for (const sx of [-1, 1]) pieza(GEO.ojo, mat('#141414'), cabeza, sx * 0.038, 0.018, 0.1);
  const n = pieza(GEO.nariz, piel, cabeza, 0, -0.01, 0.115); n.rotation.x = Math.PI / 2;

  const brazos = {};
  for (const lado of [1, -1]) {
    const hombro = articulacion(torso, lado * 0.235, 0.45, 0);
    pieza(GEO.manga, cam, hombro, 0, -0.08, 0);
    pieza(GEO.brazo, piel, hombro, 0, -0.14, 0);
    const codo = articulacion(hombro, 0, -0.28, 0);
    pieza(GEO.antebrazo, piel, codo, 0, -0.12, 0);
    pieza(GEO.mano, mano, codo, 0, -0.27, 0);
    brazos[lado] = { hombro, codo };
  }
  const piernas = {};
  for (const lado of [1, -1]) {
    const cad = articulacion(cadera, lado * 0.095, -0.02, 0);
    pieza(GEO.short, sho, cad, 0, -0.1, 0);
    pieza(GEO.muslo, piel, cad, 0, -0.22, 0);
    const rodilla = articulacion(cad, 0, -0.44, 0);
    pieza(GEO.media, med, rodilla, 0, -0.2, 0);
    const tobillo = articulacion(rodilla, 0, -0.42, 0);
    pieza(GEO.bota, bota, tobillo, 0, -0.035, 0.05);
    piernas[lado] = { cad, rodilla, tobillo };
  }
  const alto = 0.95 + (s % 5) * 0.025;
  raiz.scale.setScalar(alto);
  return { raiz, cadera, torso, cuello, cabeza, brazos, piernas, fase: Math.random() * 6, t: 0 };
}

const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));

// e: { dt, vel, accion: { tipo, t, lado }, arquero, sostiene, pose: 'festejo' | 'triste' | null }
export function animarJugador(c, e) {
  c.t += e.dt;
  const amp = Math.min(1, e.vel / 7.5);
  c.fase += e.dt * (4 + e.vel * 1.45);
  const f = c.fase, sw = Math.sin(f) * amp;
  const I = c.piernas[1], D = c.piernas[-1], bI = c.brazos[1], bD = c.brazos[-1];

  // Base: carrera
  let cy = 0.95 + Math.abs(Math.cos(f)) * 0.05 * amp, lean = 0.14 * amp, rotZ = 0;
  I.cad.rotation.set(-sw * 0.85, 0, 0); D.cad.rotation.set(sw * 0.85, 0, 0);
  I.rodilla.rotation.x = Math.max(0, Math.sin(f + 1.6)) * 1.3 * amp + 0.05;
  D.rodilla.rotation.x = Math.max(0, Math.sin(f + 1.6 + Math.PI)) * 1.3 * amp + 0.05;
  I.tobillo.rotation.x = D.tobillo.rotation.x = 0;
  bI.hombro.rotation.set(sw * 0.9, 0, 0.12); bD.hombro.rotation.set(-sw * 0.9, 0, -0.12);
  bI.codo.rotation.x = bD.codo.rotation.x = -0.4 - amp * 0.9;
  c.cabeza.rotation.set(0, 0, 0); c.torso.rotation.set(lean, Math.sin(f) * 0.15 * amp, 0);
  c.raiz.rotation.z = 0; c.raiz.rotation.x = 0;

  if (e.arquero && amp < 0.3 && !e.sostiene) {          // arquero en guardia
    cy = 0.86; lean = 0.3; c.torso.rotation.x = lean;
    I.cad.rotation.x = D.cad.rotation.x = -0.45; I.rodilla.rotation.x = D.rodilla.rotation.x = 0.8;
    I.cad.rotation.z = 0.12; D.cad.rotation.z = -0.12;
    bI.hombro.rotation.set(-0.5, 0, 0.7); bD.hombro.rotation.set(-0.5, 0, -0.7);
    bI.codo.rotation.x = bD.codo.rotation.x = -0.7;
  }
  if (e.sostiene) {                                       // balón en las manos
    bI.hombro.rotation.set(-1.15, 0, -0.25); bD.hombro.rotation.set(-1.15, 0, 0.25);
    bI.codo.rotation.x = bD.codo.rotation.x = -0.5;
  }

  const a = e.accion;
  if (a?.tipo === 'patada') {
    const t = a.t, k = a.fuerza ?? 0.6;
    const atras = t < 0.14 ? lerp(0, 0.9 * k + 0.3, t / 0.14) : lerp(0.9 * k + 0.3, -1.4 * k - 0.2, (t - 0.14) / 0.14);
    const vuelve = t > 0.32 ? lerp(-1.4 * k - 0.2, 0, (t - 0.32) / 0.25) : atras;
    D.cad.rotation.x = vuelve;
    D.rodilla.rotation.x = t < 0.2 ? 1.4 * (t / 0.2) : lerp(1.4, 0.1, (t - 0.2) / 0.1);
    I.cad.rotation.x = -0.15; I.rodilla.rotation.x = 0.25;
    bI.hombro.rotation.set(-0.6, 0, 0.9); bD.hombro.rotation.set(0.6, 0, -0.5);
    c.torso.rotation.x = 0.05 - k * 0.12 * Math.sin(Math.min(1, t / 0.3) * Math.PI);
  } else if (a?.tipo === 'estirada') {
    const t = Math.min(1, a.t / 0.32), lado = a.lado || 1;
    rotZ = -lado * 1.35 * t;
    cy = 0.9 + Math.sin(Math.min(1, a.t / 0.55) * Math.PI) * 0.45 - (a.t > 0.6 ? Math.min(0.5, (a.t - 0.6) * 1.2) : 0);
    bI.hombro.rotation.set(0, 0, 2.7); bD.hombro.rotation.set(0, 0, -2.7);
    bI.codo.rotation.x = bD.codo.rotation.x = -0.1;
    I.cad.rotation.x = -0.2; D.cad.rotation.x = 0.2; I.rodilla.rotation.x = D.rodilla.rotation.x = 0.2;
  } else if (a?.tipo === 'barrida') {
    const t = Math.min(1, a.t / 0.2);
    cy = lerp(0.95, 0.42, t); c.raiz.rotation.x = -0.9 * t; c.torso.rotation.x = 0.3;
    D.cad.rotation.x = -1.3 * t; D.rodilla.rotation.x = 0.1; I.cad.rotation.x = -0.4; I.rodilla.rotation.x = 1.5 * t;
  }

  if (e.pose === 'festejo') {
    const salto = Math.abs(Math.sin(c.t * 7));
    cy = 0.95 + salto * 0.18;
    bI.hombro.rotation.set(0, 0, 2.6 + Math.sin(c.t * 9) * 0.2); bD.hombro.rotation.set(0, 0, -2.6 - Math.sin(c.t * 9) * 0.2);
    bI.codo.rotation.x = bD.codo.rotation.x = -0.2;
    c.cabeza.rotation.x = -0.3;
  } else if (e.pose === 'triste') {                      // la pose del penal de Baggio: cabeza gacha, manos en la cintura
    lean = 0.12; c.torso.rotation.set(lean, 0, 0);
    c.cabeza.rotation.x = 0.75;
    bI.hombro.rotation.set(0.25, 0, 0.55); bD.hombro.rotation.set(0.25, 0, -0.55);
    bI.codo.rotation.set(-1.7, 0, 0); bD.codo.rotation.set(-1.7, 0, 0);
    I.cad.rotation.x = D.cad.rotation.x = 0; I.rodilla.rotation.x = D.rodilla.rotation.x = 0.04;
  }

  c.cadera.position.y = cy;
  c.raiz.rotation.z = rotZ || c.raiz.rotation.z;
}
