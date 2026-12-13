// estadio.js — Cielo, luces, césped, líneas, arcos con red, vallas LED, tribunas con público,
// torres de luz, tifo y la pantalla gigante PJG System. Todo dibujado con código.

import * as THREE from 'three';
import { CAMPO, ARCO, AREA, PUNTO_PENAL, PATROCINADORES } from '../config.js';
import { crearTifo } from './tifo.js';
import { logo } from './logos.js';

const L = CAMPO.largo, W = CAMPO.ancho;

function lienzo(w, h, dibujar) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  dibujar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Ambientes del estadio: misma cancha, otra hora del día. Cambian el sol (color, fuerza y altura),
// la luz del cielo, la niebla, el cielo mismo y cuánto brillan los reflectores.
export const AMBIENTES = {
  dia: { nombre: 'Día', sol: 2.6, solColor: '#ffe6c4', solPos: [-30, 42, 22], hemi: 0.9, hemiCielo: '#dbe8ff', hemiSuelo: '#3d5a2c', niebla: '#bcd0e2', arriba: '#3f7fd1', horizonte: '#dce9f5', exp: 1.0, focos: 1.2, estrellas: 0 },
  tarde: { nombre: 'Atardecer', sol: 2.5, solColor: '#ff9d5c', solPos: [-48, 20, 12], hemi: 1.0, hemiCielo: '#ffc7a1', hemiSuelo: '#4a3b2c', niebla: '#e9b08a', arriba: '#34479a', horizonte: '#ffab6b', exp: 1.0, focos: 2.2, estrellas: 0 },
  noche: { nombre: 'Noche', sol: 2.1, solColor: '#e4ecff', solPos: [-16, 58, 14], hemi: 0.5, hemiCielo: '#6f86c9', hemiSuelo: '#1b2a1d', niebla: '#0b1428', arriba: '#040817', horizonte: '#1b2c5c', exp: 1.08, focos: 5, estrellas: 1 },
};
let matCielo = null, matFoco = null, estrellas = null, matHormigon = null, matTecho = null, suelo3d = null, hacerCesped = null;
const cespedes = {};

export function crearEstadio(escena) {
  let focosBase = 1;
  const luces = iluminar(escena);
  cielo(escena);
  cesped(escena);
  for (const lado of [-1, 1]) escena.add(arco(lado));
  const vallas = crearVallas(escena);
  const publico = tribunas(escena);
  torres(escena);
  crearTifo(escena);
  const pantalla = crearPantalla(escena);
  agruparFijas(escena);
  // El estadio no se mueve: se congelan sus matrices para no recalcularlas en cada cuadro
  escena.traverse((o) => { if (!o.isInstancedMesh && !o.isLight && !o.isScene) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
  escena.updateMatrixWorld(true);
  return {
    ...luces, pantalla, publico,
    // Viste el estadio como una sede: césped, tribunas, techo, hinchada y hora del día.
    sede(e, local, visita) {
      const k = `${e.cesped}|${e.tono}`;
      suelo3d.material.map = cespedes[k] || (cespedes[k] = hacerCesped(e.cesped, e.tono)); suelo3d.material.needsUpdate = true;
      matHormigon.color.set(e.hormigon);
      for (const o of escena.children) if (o.isMesh && o.material === matTecho) o.visible = e.techo;
      const neutros = ['#f4f4f0', '#222831', '#ff7f11', '#36a9e1', '#c8262c', '#17874a'];
      publico.colorear(local ? [...Array(7).fill(local.camiseta), local.detalle, local.detalle, visita?.camiseta || local.camiseta, ...neutros.slice(0, 3)] : ['#1b3f8f', '#f2b705', '#6a3fa0', ...neutros]);
      publico.carteles(local, e);
      return this.ambientar(e.ambiente);
    },
    // Cambia la hora del día. Devuelve el ambiente para que el clima lo tome como base.
    ambientar(clave) {
      const a = AMBIENTES[clave] || AMBIENTES.dia;
      luces.sol.position.set(...a.solPos); luces.hemi.groundColor.set(a.hemiSuelo);
      matCielo.uniforms.arriba.value.set(a.arriba); matCielo.uniforms.horizonte.value.set(a.horizonte);
      matCielo.uniforms.sol.value.set(...a.solPos).normalize(); matCielo.uniforms.astro.value = a.estrellas ? 0.35 : 1;
      focosBase = a.focos; matFoco.emissiveIntensity = a.focos; estrellas.visible = !!a.estrellas;
      return a;
    },
    actualizar(dt) { vallas.actualizar(dt); publico.actualizar(dt); },
    // Con la música: los focos destellan y los carteles de la hinchada saltan en cada golpe
    ritmo(p) { matFoco.emissiveIntensity = focosBase * (1 + p * 0.9); publico.pulso = p; },
  };
}

function iluminar(escena) {
  const hemi = new THREE.HemisphereLight('#dbe8ff', '#3d5a2c', 0.9);
  escena.add(hemi);
  const sol = new THREE.DirectionalLight('#ffe6c4', 2.6);
  sol.position.set(-30, 42, 22);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -48, right: 48, top: 36, bottom: -36, near: 5, far: 140 });
  sol.shadow.bias = -0.0003; sol.shadow.normalBias = 0.03;
  escena.add(sol);
  escena.fog = new THREE.Fog('#bcd0e2', 140, 600);
  return { sol, hemi };
}

function cielo(escena) {
  const geo = new THREE.SphereGeometry(1400, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { arriba: { value: new THREE.Color('#3f7fd1') }, horizonte: { value: new THREE.Color('#dce9f5') }, sol: { value: new THREE.Vector3(-30, 42, 22).normalize() }, astro: { value: 1 } },
    vertexShader: 'varying vec3 vd; void main(){ vd = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 arriba; uniform vec3 horizonte; uniform vec3 sol; uniform float astro; varying vec3 vd;
      void main(){ float h = clamp(vd.y, 0.0, 1.0); vec3 c = mix(horizonte, arriba, pow(h, 0.55));
      float s = max(dot(vd, sol), 0.0); c += vec3(1.0,0.9,0.7) * (pow(s, 400.0) * 1.5 + pow(s, 8.0) * 0.18) * astro;
      gl_FragColor = vec4(c, 1.0); }`,
  });
  const s = new THREE.Mesh(geo, m); s.renderOrder = -2;
  escena.add(s);
  matCielo = m;
  // Estrellas para la noche
  const p = [];
  for (let i = 0; i < 700; i++) { const u = Math.random() * Math.PI * 2, v = 0.08 + Math.random() * 0.92, r = Math.sqrt(1 - v * v); p.push(Math.cos(u) * r * 1300, v * 1300, Math.sin(u) * r * 1300); }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  estrellas = new THREE.Points(ge, new THREE.PointsMaterial({ color: '#ffffff', size: 1.8, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
  estrellas.visible = false; estrellas.renderOrder = -1; estrellas.frustumCulled = false;
  escena.add(estrellas);
}

function cesped(escena) {
  const margen = 7, ancho = L + margen * 2, alto = W + margen * 2, px = 20;
  // El corte del césped cambia en cada sede: franjas, bandas, damero, aros, diagonal…
  const hacer = (patron, tono) => lienzo(ancho * px, alto * px, (c, w, h) => {
    c.fillStyle = tono; c.fillRect(0, 0, w, h);
    const claro = 'rgba(255,255,255,0.06)', oscuro = 'rgba(0,0,0,0.08)', t = 4 * px;
    if (patron === 'bandas') for (let i = 0, y = 0; y < h; y += t, i++) { c.fillStyle = i % 2 ? claro : oscuro; c.fillRect(0, y, w, t); }
    else if (patron === 'damero') for (let i = 0, x = 0; x < w; x += t, i++) for (let j = 0, y = 0; y < h; y += t, j++) { c.fillStyle = (i + j) % 2 ? claro : oscuro; c.fillRect(x, y, t, t); }
    else if (patron === 'aros') for (let r = Math.hypot(w, h) / 2, i = 0; r > 0; r -= 3 * px, i++) { c.fillStyle = i % 2 ? '#00000000' : 'rgba(0,0,0,0.13)'; c.globalCompositeOperation = 'source-over'; if (i % 2 === 0) { c.beginPath(); c.arc(w / 2, h / 2, r, 0, Math.PI * 2); c.arc(w / 2, h / 2, Math.max(0, r - 3 * px), 0, Math.PI * 2, true); c.fill(); } }
    else if (patron === 'diagonal') { c.save(); c.translate(w / 2, h / 2); c.rotate(Math.PI / 4); for (let i = 0, x = -w; x < w; x += t, i++) { c.fillStyle = i % 2 ? claro : oscuro; c.fillRect(x, -w, t, w * 2); } c.restore(); }
    else { const a = patron === 'anchas' ? 7 * px : t; for (let i = 0, x = 0; x < w; x += a, i++) { c.fillStyle = i % 2 ? claro : oscuro; c.fillRect(x, 0, a, h); } }
    for (let i = 0; i < 70000; i++) {
      const v = Math.random();
      c.fillStyle = v < 0.5 ? `rgba(18,48,14,${0.1 + v * 0.12})` : `rgba(150,195,95,${(v - 0.5) * 0.14})`;
      c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1);
    }
    // Líneas
    const X = (x) => (x + ancho / 2) * px, Y = (z) => (z + alto / 2) * px;
    c.strokeStyle = 'rgba(255,255,255,0.92)'; c.lineWidth = 0.12 * px;
    c.strokeRect(X(-L / 2), Y(-W / 2), L * px, W * px);
    c.beginPath(); c.moveTo(X(0), Y(-W / 2)); c.lineTo(X(0), Y(W / 2)); c.stroke();
    c.beginPath(); c.arc(X(0), Y(0), 5 * px, 0, Math.PI * 2); c.stroke();
    for (const s of [-1, 1]) {
      const x0 = s * L / 2;
      c.strokeRect(Math.min(X(x0), X(x0 - s * AREA.largo)), Y(-AREA.ancho / 2), AREA.largo * px, AREA.ancho * px);
      c.strokeRect(Math.min(X(x0), X(x0 - s * 3)), Y(-ARCO.ancho / 2 - 2), 3 * px, (ARCO.ancho + 4) * px);
      c.fillStyle = '#fff'; c.beginPath(); c.arc(X(x0 - s * PUNTO_PENAL), Y(0), 0.2 * px, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(X(x0 - s * AREA.largo), Y(0), 4 * px, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2); c.stroke();
    }
    c.beginPath(); c.arc(X(0), Y(0), 0.2 * px, 0, Math.PI * 2); c.fill();
  });
  const tex = cespedes['franjas|#3d7a33'] = hacer('franjas', '#3d7a33');
  hacerCesped = hacer;
  const suelo = suelo3d = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }));
  suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = true; suelo.name = 'cesped';
  escena.add(suelo);
  const pista = new THREE.Mesh(new THREE.PlaneGeometry(300, 240), new THREE.MeshStandardMaterial({ color: '#3a4639', roughness: 1 }));
  pista.rotation.x = -Math.PI / 2; pista.position.y = -0.02; pista.receiveShadow = true;
  escena.add(pista);
}

function arco(lado) {
  const g = new THREE.Group();
  const blanco = new THREE.MeshStandardMaterial({ color: '#f7f7f7', roughness: 0.3, metalness: 0.3 });
  const r = ARCO.poste, x = lado * (L / 2 + r), zp = ARCO.ancho / 2 + r, h = ARCO.alto + r;
  for (const z of [-zp, zp]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), blanco);
    p.position.set(x, h / 2, z); p.castShadow = true; g.add(p);
  }
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, zp * 2, 12), blanco);
  t.rotation.x = Math.PI / 2; t.position.set(x, h, 0); t.castShadow = true; g.add(t);
  // Red: retícula de líneas que cae hacia atrás
  const v = [], xa = lado * L / 2, xb = lado * (L / 2 + ARCO.fondo), paso = 0.22;
  const yEn = (xx) => { const k = Math.abs(xx - xa) / ARCO.fondo; return h - k * (h - 0.4); };
  for (let z = -zp; z <= zp + 1e-3; z += paso) { v.push(xa, h, z, xb, 0.4, z, xb, 0.4, z, xb, 0, z); }
  for (let i = 0; i <= 8; i++) {
    const xx = xa + (xb - xa) * (i / 8), yy = yEn(xx);
    v.push(xx, yy, -zp, xx, yy, zp, xx, 0, -zp, xx, yy, -zp, xx, 0, zp, xx, yy, zp);
  }
  for (let y = 0; y <= 0.4; y += paso) v.push(xb, y, -zp, xb, y, zp);
  for (let y = 0.4; y <= h; y += paso) { const xx = xa + (xb - xa) * ((h - y) / (h - 0.4)); v.push(xx, y, -zp, xx, y, zp); }
  const red = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)),
    new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }));
  g.add(red);
  return g;
}

// Vallas LED: una marca por valla, grande. Todas las marcas viven en un atlas (una fila por marca)
// y cada cierto tiempo las vallas «ruedan» a la marca siguiente, como los LED de un estadio.
function crearVallas(escena) {
  const N = PATROCINADORES.length, FW = 1024, FH = 296;
  const cv = document.createElement('canvas'); cv.width = FW; cv.height = FH * N;
  const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  tex.wrapT = THREE.RepeatWrapping;
  const texturas = [];
  const refrescar = () => { tex.needsUpdate = true; for (const t of texturas) t.needsUpdate = true; };

  const fila = (i, img) => {
    const p = PATROCINADORES[i], y = i * FH;
    c.save(); c.beginPath(); c.rect(0, y, FW, FH); c.clip();
    c.fillStyle = p.fondo; c.fillRect(0, y, FW, FH);
    const brillo = c.createLinearGradient(0, y, 0, y + FH);                 // brillo suave de panel
    brillo.addColorStop(0, 'rgba(255,255,255,0.16)'); brillo.addColorStop(0.5, 'rgba(255,255,255,0)'); brillo.addColorStop(1, 'rgba(0,0,0,0.12)');
    c.fillStyle = brillo; c.fillRect(0, y, FW, FH);
    c.fillStyle = p.acento; c.fillRect(0, y, FW, 14); c.fillRect(0, y + FH - 14, FW, 14);   // filetes de marca
    c.textBaseline = 'middle'; c.fillStyle = p.tinta;
    const cy = y + FH / 2, altoUtil = FH - 64;
    if (img && p.al) {                                                      // logo cuadrado + nombre grande
      const k = altoUtil / img.height, w = img.width * k;
      c.font = '900 118px Impact, "Arial Black", system-ui, sans-serif';
      const tw = Math.min(c.measureText(p.al).width, FW - w - 150), total = w + 44 + tw, x0 = (FW - total) / 2;
      c.drawImage(img, x0, cy - altoUtil / 2, w, altoUtil);
      c.textAlign = 'left'; c.fillText(p.al, x0 + w + 44, cy + 6, tw);
    } else if (img) {
      const k = Math.min((FW - 110) / img.width, altoUtil / img.height);
      c.drawImage(img, FW / 2 - img.width * k / 2, cy - img.height * k / 2, img.width * k, img.height * k);
    } else {
      c.font = '900 150px Impact, "Arial Black", system-ui, sans-serif'; c.textAlign = 'center';
      c.fillText(p.texto, FW / 2, cy + 8, FW - 120);
    }
    c.fillStyle = 'rgba(0,0,0,0.10)';                                       // trama de LED
    for (let yy = y; yy < y + FH; yy += 4) c.fillRect(0, yy, FW, 1);
    for (let xx = 0; xx < FW; xx += 4) c.fillRect(xx, y, 1, FH);
    c.restore();
  };
  PATROCINADORES.forEach((p, i) => { fila(i); if (p.logo) logo(p.logo).then((img) => { fila(i, img); refrescar(); }).catch(() => {}); });

  // Todas las vallas son UNA malla: cada panel es un rectángulo cuyo UV ya apunta a su marca en el
  // atlas, y la rotación de marcas se hace moviendo el offset de una sola textura.
  tex.repeat.set(1, 1);
  const tramo = 4, alto = 1.15, pos = [], uv = [], cajas = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let n = 0;
  const poner = (x, z, ry) => {
    m4.compose(new THREE.Vector3(x, alto / 2 + 0.06, z), q.setFromAxisAngle(Y, ry), new THREE.Vector3(1, 1, 1));
    const w = (tramo - 0.06) / 2, h = alto / 2, v0 = 1 - (n + 1) / N, v1 = 1 - n / N;
    for (const [px, py, u, vv] of [[-w, -h, 0, v0], [w, -h, 1, v0], [w, h, 1, v1], [-w, -h, 0, v0], [w, h, 1, v1], [-w, h, 0, v1]]) {
      v.set(px, py, 0.085).applyMatrix4(m4); pos.push(v.x, v.y, v.z); uv.push(u, vv);
    }
    const c = new THREE.Mesh(new THREE.BoxGeometry(tramo - 0.06, alto, 0.16), caja); c.applyMatrix4(m4); c.castShadow = true; escena.add(c);
    n++;
  };
  const caja = new THREE.MeshStandardMaterial({ color: '#12161c', roughness: 0.7, metalness: 0.3 });
  for (const s of [-1, 1]) {
    for (let x = -L / 2 - 4 + tramo / 2; x < L / 2 + 4; x += tramo) poner(x, s * (W / 2 + 2.8), s > 0 ? Math.PI : 0);
    for (let z = -W / 2 + tramo / 2 - 1; z < W / 2 + 1; z += tramo) poner(s * (L / 2 + 3.6), z, s > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  escena.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.7, roughness: 0.45 })));
  let reloj = 0;
  const colocar = () => {
    const ciclo = 7, paso = Math.floor(reloj / ciclo), f = reloj / ciclo - paso;
    const desliza = f > 0.92 ? (f - 0.92) / 0.08 : 0, suave = desliza * desliza * (3 - 2 * desliza);
    tex.offset.y = -((paso % N) + suave) / N;
  };
  colocar();
  return { actualizar(dt) { reloj += dt; colocar(); } };
}

// Junta en una sola malla todas las piezas fijas que comparten material (escalones, torres, postes…).
// Menos mallas = menos llamadas de dibujo, que es lo que más pesa en una PC modesta.
function agruparFijas(escena) {
  escena.updateMatrixWorld(true);
  const grupos = new Map();
  escena.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.geometry.attributes.uv || !o.geometry.attributes.normal || o.name || o.renderOrder) return;
    const k = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`;
    (grupos.get(k) || grupos.set(k, []).get(k)).push(o);
  });
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const lista of grupos.values()) {
    if (lista.length < 2) continue;
    const pos = [], nor = [], uv = [];
    for (const o of lista) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv;
      nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
        uv.push(U.getX(i), U.getY(i));
      }
      o.parent.remove(o);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, lista[0].material); m.castShadow = lista[0].castShadow; m.receiveShadow = lista[0].receiveShadow;
    escena.add(m);
  }
}

// Tribunas escalonadas con público (instancias) que salta cuando hay gol.
function tribunas(escena) {
  const hormigon = matHormigon = new THREE.MeshStandardMaterial({ color: '#69727c', roughness: 0.95 });
  const techo = matTecho = new THREE.MeshStandardMaterial({ color: '#d0d5da', roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide });
  const personas = [];
  const tribuna = ({ largo, prof, alto, x, z, ry, gente = true }) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const filas = Math.round(prof / 0.9);
    for (let f = 0; f < filas; f++) {
      const escalon = new THREE.Mesh(new THREE.BoxGeometry(largo, (f + 1) * alto / filas + 1.2, prof / filas), hormigon);
      escalon.position.set(0, ((f + 1) * alto / filas + 1.2) / 2, (f + 0.5) * prof / filas);
      escalon.receiveShadow = true; g.add(escalon);
      if (gente) for (let k = -largo / 2 + 0.4; k < largo / 2 - 0.3; k += 0.62) {
        if (Math.random() < 0.1) continue;
        personas.push({ g, x: k + (Math.random() - 0.5) * 0.15, y: (f + 1) * alto / filas + 1.2, z: (f + 0.5) * prof / filas, fase: Math.random() * 6.28 });
      }
    }
    const fondo = new THREE.Mesh(new THREE.BoxGeometry(largo, alto + 5, 0.6), hormigon);
    fondo.position.set(0, (alto + 5) / 2, prof + 0.3); g.add(fondo);
    const t = new THREE.Mesh(new THREE.BoxGeometry(largo + 2, 0.25, prof * 0.85), techo);
    t.position.set(0, alto + 5.4, prof * 0.62); t.rotation.x = -0.07; t.castShadow = true; g.add(t);
    escena.add(g); g.updateMatrixWorld(true);
  };
  tribuna({ largo: L + 22, prof: 14, alto: 9, x: 0, z: W / 2 + 6.5, ry: 0 });
  tribuna({ largo: L + 22, prof: 14, alto: 9, x: 0, z: -W / 2 - 6.5, ry: Math.PI });
  tribuna({ largo: W + 14, prof: 9, alto: 6, x: L / 2 + 8.5, z: 0, ry: Math.PI / 2, gente: false });   // ahí va el tifo
  tribuna({ largo: W + 14, prof: 9, alto: 6, x: -L / 2 - 8.5, z: 0, ry: -Math.PI / 2 });

  const n = personas.length;
  const cuerpo = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.55, 0.3), new THREE.MeshStandardMaterial({ roughness: 0.9 }), n);
  const cabeza = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 0),   // 20 triángulos: de lejos se ve igual que una esfera
    new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
  const colores = ['#1b3f8f', '#f2b705', '#c8262c', '#f4f4f0', '#17874a', '#6a3fa0', '#36a9e1', '#222831', '#ff7f11'];
  const pieles = ['#f1c9a5', '#c98e62', '#8d5a3b', '#e0ac85'];
  const c = new THREE.Color(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  personas.forEach((p, i) => {
    v.set(p.x, p.y, p.z).applyMatrix4(p.g.matrixWorld); p.w = v.clone();
    cuerpo.setColorAt(i, c.set(colores[(Math.random() * colores.length) | 0]));
    cabeza.setColorAt(i, c.set(pieles[(Math.random() * 4) | 0]));
  });
  const ubicar = (salto, t) => {
    personas.forEach((p, i) => {
      const dy = salto > 0 ? Math.max(0, Math.sin(t * 9 + p.fase)) * 0.35 * salto : 0;
      m.makeTranslation(p.w.x, p.w.y + 0.3 + dy, p.w.z); cuerpo.setMatrixAt(i, m);
      m.makeTranslation(p.w.x, p.w.y + 0.7 + dy, p.w.z); cabeza.setMatrixAt(i, m);
    });
    cuerpo.instanceMatrix.needsUpdate = cabeza.instanceMatrix.needsUpdate = true;
  };
  ubicar(0, 0);
  escena.add(cuerpo, cabeza);
  const pub = { euforia: 0, pulso: 0, t: 0, n };
  // La hinchada se viste con los colores de los equipos (sobre todo del local)
  pub.colorear = (paleta) => {
    personas.forEach((p, i) => { const r = Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1; cuerpo.setColorAt(i, c.set(paleta[(r * paleta.length) | 0])); });
    cuerpo.instanceColor.needsUpdate = true;
  };
  pub.festejar = (seg = 4) => { pub.euforia = 1; pub.hasta = pub.t + seg; };

  // Carteles y banderas de la hinchada: los levantan sobre las cabezas, se mecen y saltan con el gol.
  // Cada sede los pinta con los colores y el nombre del equipo de casa.
  const carteles = [], banderas = [];
  const texBandera = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 64, height: 40 }));
  texBandera.colorSpace = THREE.SRGBColorSpace;
  const fila = (f, filas, alto, prof) => ({ y: (f + 1) * alto / filas + 1.2, d: (f + 0.5) * prof / filas });
  const armar = () => {
    const sitio = (lado, x, f) => {                       // lado: 1 tribuna principal, -1 la de enfrente, 0 la cabecera sin tifo
      if (lado) { const q = fila(f, 16, 9, 14); return { x, y: q.y, z: lado * (W / 2 + 6.5 + q.d), ry: lado > 0 ? Math.PI : 0 }; }
      const q = fila(f, 10, 6, 9); return { x: -(L / 2 + 8.5 + q.d), y: q.y, z: x, ry: Math.PI / 2 };
    };
    const plan = [[1, -21, 4, 1], [1, -12, 9, 0], [1, -3, 5, 1], [1, 7, 10, 0], [1, 15, 3, 1], [1, 23, 8, 0], [-1, -20, 6, 0], [-1, -10, 3, 1], [-1, 0, 9, 1], [-1, 10, 5, 0], [-1, 20, 8, 1], [0, -9, 4, 1], [0, 0, 7, 0], [0, 9, 3, 1]];
    plan.forEach(([lado, x, f, largo], i) => {
      const cv = Object.assign(document.createElement('canvas'), { width: largo ? 512 : 256, height: largo ? 112 : 160 });
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(largo ? 4.4 : 1.9, largo ? 0.96 : 1.19), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      const s = sitio(lado, x, f); m.position.set(s.x, s.y + 1.75, s.z); m.rotation.y = s.ry; m.name = 'cartel';
      escena.add(m); carteles.push({ m, cv, tex, y: s.y + 1.75, fase: i * 1.7, largo });
    });
    const matB = new THREE.MeshBasicMaterial({ map: texBandera, side: THREE.DoubleSide }), matPalo = new THREE.MeshBasicMaterial({ color: '#d8d8d8' });
    [[1, -17, 7], [1, -7, 3], [1, 2, 11], [1, 11, 6], [1, 20, 12], [-1, -15, 10], [-1, -5, 6], [-1, 5, 12], [-1, 15, 3], [-1, 24, 10], [0, -5, 8], [0, 5, 5]].forEach(([lado, x, f], i) => {
      const s = sitio(lado, x, f), g = new THREE.Group(); g.position.set(s.x, s.y + 0.9, s.z); g.rotation.y = s.ry; g.name = 'bandera';
      const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.6, 5), matPalo); palo.position.y = 1.3; palo.name = 'palo';
      const tela = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.95), matB); tela.position.set(0.75, 2.1, 0); tela.name = 'tela';
      g.add(palo, tela); escena.add(g); banderas.push({ g, fase: i * 2.3 });
    });
  };
  pub.carteles = (local, sede) => {
    if (!carteles.length) armar();
    const a = local?.camiseta || '#1b3f8f', b = local?.detalle || '#f2b705', nom = (local?.nombre || 'Copa Arena').toUpperCase(), corto = local?.corto || 'JMD';
    const frases = [`VAMOS ${nom}`, `${corto}\nTE AMO`, `${nom} ES PASIÓN`, '¡GOL\nBENCHIPS!', `AGUANTE ${nom}`, `${(sede?.ciudad || 'Lima').toUpperCase()}\nPRESENTE`, 'JMD LEARNING ♥', 'HOLA\nMAMÁ', `HOY GANA ${nom}`, 'EL 10\nES CRACK', 'HACKATHON READY SET GO', 'GRACIAS\nANTHONY', `${nom}\nCAMPEÓN`, `DALE ${corto} DALE`];
    const clara = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) > 150; };
    carteles.forEach((q, i) => {
      const x = q.cv.getContext('2d'), W2 = q.cv.width, H2 = q.cv.height, fondo = [a, '#f4f1e6', b, '#f4f1e6'][i % 4], tinta = clara(fondo) ? (clara(a) ? '#15181f' : a) : '#ffffff';
      x.fillStyle = fondo; x.fillRect(0, 0, W2, H2);
      x.strokeStyle = tinta; x.lineWidth = 8; x.strokeRect(4, 4, W2 - 8, H2 - 8);
      const lineas = (q.largo ? frases[i % frases.length].replace('\n', ' ') : frases[i % frases.length]).split('\n');
      x.fillStyle = tinta; x.textAlign = 'center'; x.textBaseline = 'middle';
      let px = q.largo ? 70 : 62; x.font = `900 ${px}px system-ui, sans-serif`;
      while (Math.max(...lineas.map((l) => x.measureText(l).width)) > W2 - 40 && px > 18) { px -= 3; x.font = `900 ${px}px system-ui, sans-serif`; }
      lineas.forEach((l, n) => x.fillText(l, W2 / 2, H2 / 2 + (n - (lineas.length - 1) / 2) * px * 1.05 + 3));
      q.tex.needsUpdate = true;
    });
    const x = texBandera.image.getContext('2d');
    x.fillStyle = a; x.fillRect(0, 0, 64, 40); x.fillStyle = b; x.fillRect(0, 14, 64, 12); texBandera.needsUpdate = true;
  };
  pub.actualizar = (dt) => {
    pub.t += dt;
    for (const q of carteles) {
      const salto = pub.euforia > 0 ? Math.abs(Math.sin(pub.t * 7 + q.fase)) * 0.45 * pub.euforia : 0;
      q.m.position.y = q.y + Math.sin(pub.t * 1.6 + q.fase) * 0.05 + salto + pub.pulso * 0.3; q.m.rotation.z = Math.sin(pub.t * 1.1 + q.fase) * 0.035;
    }
    for (const q of banderas) q.g.rotation.z = Math.sin(pub.t * (2.2 + 3 * pub.euforia) + q.fase) * (0.3 + 0.25 * pub.euforia + 0.2 * pub.pulso);
    if (pub.euforia <= 0) return;
    if (pub.t > pub.hasta) pub.euforia = Math.max(0, pub.euforia - dt * 0.8);
    // Modo ligero: toda la tribuna salta junta (un solo movimiento en vez de miles de matrices)
    if (pub.simple) { cuerpo.position.y = cabeza.position.y = Math.abs(Math.sin(pub.t * 8)) * 0.28 * pub.euforia; return; }
    cuerpo.position.y = cabeza.position.y = 0;
    ubicar(pub.euforia, pub.t);
  };
  return pub;
}

function torres(escena) {
  const metal = new THREE.MeshStandardMaterial({ color: '#7d868f', roughness: 0.5, metalness: 0.5 });
  const foco = matFoco = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6dc', emissiveIntensity: 1.2 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const g = new THREE.Group();
    const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 30, 10), metal); poste.position.y = 15; g.add(poste);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.5), metal); panel.position.y = 31; g.add(panel);
    const luz = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 0.1), foco); luz.position.set(0, 31, 0.3); g.add(luz);
    const x = sx * (L / 2 + 14), z = sz * (W / 2 + 20);
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(-x, -z);
    escena.add(g);
  }
}

// Pantalla gigante PJG System detrás del arco -X: marcador y anuncio de gol.
function crearPantalla(escena) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 440;
  const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const marco = new THREE.Mesh(new THREE.BoxGeometry(15, 6.8, 0.6), new THREE.MeshStandardMaterial({ color: '#15191f', roughness: 0.6 }));
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(14.2, 6.1), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  panel.position.z = 0.31;
  for (const s of [-1, 1]) { const pata = new THREE.Mesh(new THREE.BoxGeometry(0.5, 12, 0.5), marco.material); pata.position.set(s * 5, -7, -0.2); g.add(pata); }
  g.add(marco, panel);
  g.position.set(-L / 2 - 18.5, 15, 0); g.rotation.y = Math.PI / 2;
  escena.add(g);

  let ultimo = '';
  const dibujar = (d) => {
    const clave = JSON.stringify(d);
    if (clave === ultimo) return; ultimo = clave;
    const w = cv.width, h = cv.height;
    const grad = c.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, '#0b1220'); grad.addColorStop(1, '#141c2e');
    c.fillStyle = grad; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f2c14e'; c.fillRect(0, 0, w, 70);
    c.fillStyle = '#0b1220'; c.font = '900 50px Impact, "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('PJG SYSTEM', w / 2, 38);
    if (d.gol) {
      c.fillStyle = '#ffffff'; c.font = '900 170px Impact, "Arial Black", sans-serif'; c.fillText('¡GOL!', w / 2, 195);
      c.fillStyle = '#f2c14e'; c.font = '800 54px Impact, "Arial Black", sans-serif'; c.fillText(d.gol, w / 2, 320);
      c.fillStyle = '#9fb0c8'; c.font = '700 34px system-ui, sans-serif'; c.fillText(`${d.local} ${d.goles[0]} – ${d.goles[1]} ${d.visita}`, w / 2, 395);
    } else {
      c.fillStyle = '#ffffff'; c.font = '900 64px Impact, "Arial Black", sans-serif';
      c.textAlign = 'right'; c.fillText(d.local || 'LOCAL', w / 2 - 150, 175);
      c.textAlign = 'left'; c.fillText(d.visita || 'VISITA', w / 2 + 150, 175);
      c.textAlign = 'center'; c.font = '900 120px Impact, "Arial Black", sans-serif'; c.fillText(`${d.goles?.[0] ?? 0}-${d.goles?.[1] ?? 0}`, w / 2, 180);
      c.fillStyle = '#f2c14e'; c.font = '800 52px system-ui, sans-serif'; c.fillText(d.reloj || '00:00', w / 2, 290);
      c.fillStyle = '#9fb0c8'; c.font = '700 34px system-ui, sans-serif'; c.fillText(d.mensaje || 'COPA ARENA 2026', w / 2, 375);
    }
    tex.needsUpdate = true;
  };
  dibujar({});
  return { dibujar };
}
