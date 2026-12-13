// jugador3d.js — Jugador articulado hecho con código y dibujado en UNA sola llamada.
//
// El cuerpo son 30 piezas simples (cápsulas, esferas, cajas) fundidas en una única malla con
// color por vértice. Cada vértice sigue a un solo hueso (piel rígida), así que el jugador entero
// se dibuja de una vez en lugar de pieza por pieza: 10 jugadores = 20 llamadas, no 330.
// Esqueleto: cadera → torso → cuello → cabeza, hombros → codos, caderas → rodillas → tobillos.
// La animación solo gira huesos: carrera, patada, estirada, festejo y cabeza gacha.
// Mira hacia +Z; el yaw lo gira la raíz.

import * as THREE from 'three';

const PIELES = ['#f1c9a5', '#c98e62', '#8d5a3b', '#e0ac85'];
const PELOS = ['#1d1410', '#3b2516', '#0d0d0d', '#6b4a2a', '#c9a15c'];
const cap = (r, l, s = 8) => new THREE.CapsuleGeometry(r, l, 3, s);
// Formas de torno: un perfil (radio, altura) girado sobre el eje vertical. Con esto el torso tiene
// cintura, pecho y hombros, y los brazos y piernas se afinan hacia la muñeca y el tobillo.
const torno = (pts, seg = 12) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
// Miembro que cuelga de su hueso (de 0 hacia -largo) con radio arriba, al medio y abajo
const miembro = (r0, rm, r1, largo, seg = 10) => torno([[0.001, -largo - r1 * 0.7], [r1 * 0.75, -largo - r1 * 0.4], [r1, -largo], [rm, -largo * 0.45], [r0, -largo * 0.05], [r0 * 0.8, r0 * 0.45], [0.001, r0 * 0.7]], seg);
const GEO = {
  torso: torno([[0.001, -0.03], [0.12, -0.02], [0.14, 0.03], [0.132, 0.12], [0.15, 0.22], [0.178, 0.32], [0.19, 0.4], [0.175, 0.455], [0.11, 0.49], [0.06, 0.505], [0.001, 0.51]], 16),
  cadera: torno([[0.001, -0.13], [0.1, -0.12], [0.15, -0.06], [0.155, 0.02], [0.14, 0.1], [0.001, 0.12]], 14),
  pernera: torno([[0.001, -0.25], [0.088, -0.25], [0.108, -0.24], [0.105, -0.1], [0.095, 0], [0.06, 0.06], [0.001, 0.07]]),
  muslo: miembro(0.085, 0.078, 0.058, 0.44),
  pantorrilla: torno([[0.001, -0.45], [0.04, -0.44], [0.043, -0.36], [0.067, -0.17], [0.06, -0.04], [0.05, 0.02], [0.001, 0.04]]),
  brazo: miembro(0.056, 0.05, 0.044, 0.28), antebrazo: miembro(0.044, 0.045, 0.033, 0.24),
  manga: torno([[0.001, -0.16], [0.058, -0.16], [0.068, -0.15], [0.066, -0.03], [0.06, 0.03], [0.035, 0.065], [0.001, 0.07]]),
  cuello: new THREE.CylinderGeometry(0.048, 0.058, 0.12, 10),
  cabeza: new THREE.SphereGeometry(0.115, 16, 12), pelo: new THREE.SphereGeometry(0.122, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
  ojo: new THREE.SphereGeometry(0.014, 6, 4), nariz: new THREE.ConeGeometry(0.018, 0.05, 5), ceja: new THREE.BoxGeometry(0.034, 0.009, 0.012),
  mano: new THREE.SphereGeometry(0.048, 8, 6), botin: cap(0.052, 0.15, 8), bota: new THREE.BoxGeometry(0.1, 0.08, 0.27),
  cuelloCam: new THREE.TorusGeometry(0.07, 0.018, 5, 12),
};
const MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });
// Luz de contorno: un brillo suave en los bordes que despega al jugador del césped
MATERIAL.onBeforeCompile = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
    'outgoingLight += diffuseColor.rgb * pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.5) * 0.55;\n#include <opaque_fragment>');
};

// Diseños de camiseta: devuelven el color de cada triángulo del torso según dónde cae
const DISENOS = {
  rayas: (o) => (x, y, z) => (Math.floor((Math.atan2(x, z) / (Math.PI * 2) + 0.5) * 16 + 0.5) % 4 === 0 ? o.detalle : null),
  banda: (o) => (x, y) => (y > 0.25 && y < 0.35 ? o.detalle : null),
  mitades: (o) => (x) => (x > 0 ? o.detalle : null),
};

// Esqueleto en reposo: [nombre, padre, x, y, z]
const HUESOS = [
  ['cadera', null, 0, 0.95, 0], ['torso', 'cadera', 0, 0.1, 0], ['cuello', 'torso', 0, 0.5, 0], ['cabeza', 'cuello', 0, 0.16, 0.01],
  ['hombroI', 'torso', 0.235, 0.45, 0], ['codoI', 'hombroI', 0, -0.28, 0], ['hombroD', 'torso', -0.235, 0.45, 0], ['codoD', 'hombroD', 0, -0.28, 0],
  ['cadI', 'cadera', 0.095, -0.02, 0], ['rodillaI', 'cadI', 0, -0.44, 0], ['tobilloI', 'rodillaI', 0, -0.42, 0],
  ['cadD', 'cadera', -0.095, -0.02, 0], ['rodillaD', 'cadD', 0, -0.44, 0], ['tobilloD', 'rodillaD', 0, -0.42, 0],
];
const IDX = Object.fromEntries(HUESOS.map((h, i) => [h[0], i]));

function crearEsqueleto() {
  const raiz = new THREE.Group(); raiz.rotation.order = 'YXZ';   // inclinaciones en el marco del jugador, después el giro
  const h = {};
  for (const [n, padre, x, y, z] of HUESOS) { const b = new THREE.Bone(); b.name = n; b.position.set(x, y, z); h[n] = b; (padre ? h[padre] : raiz).add(b); }
  raiz.updateMatrixWorld(true);
  return { raiz, h, lista: HUESOS.map((x) => h[x[0]]) };
}
const REPOSO = crearEsqueleto();        // solo para saber dónde está cada hueso al fundir las piezas

// Piezas del cuerpo: [geometría, color, hueso, x, y, z, escala?, giroX?]
function piezas(o) {
  const s = o.semilla ?? 0, L = [];
  const piel = PIELES[(o.piel ?? s) % PIELES.length], pelo = PELOS[(s * 3 + 1) % PELOS.length];
  const bota = o.botas || '#151515', mano = o.guantes || piel;
  const p = (geo, color, hueso, x = 0, y = 0, z = 0, esc = null, rx = 0) => L.push({ geo, color, h: IDX[hueso], x, y, z, esc, rx });
  const cap10 = +o.numero === 10, peinado = s % 3, dis = o.diseno || 'liso';
  const manga = dis === 'mangas' ? o.detalle : o.camiseta, vivo = dis === 'mangas' ? o.camiseta : o.detalle;
  // Tronco: una sola forma con cintura, pecho y hombros; el diseño de la camiseta se pinta por triángulo
  p(GEO.cadera, o.short, 'cadera', 0, 0, 0, [1.12, 1, 0.78]);
  p(GEO.torso, o.camiseta, 'torso', 0, 0, 0, [1.16, 1, 0.66]); if (DISENOS[dis]) L[L.length - 1].patron = DISENOS[dis](o);
  p(GEO.cuelloCam, vivo, 'torso', 0, 0.5, 0, [0.95, 0.95, 1], Math.PI / 2);
  p(GEO.cuello, piel, 'cuello', 0, 0.04, 0);
  // Cabeza: orejas, cejas y tres peinados
  p(GEO.cabeza, piel, 'cabeza', 0, 0, 0, [0.9, 1.06, 0.98]);
  if (peinado === 0) p(GEO.pelo, pelo, 'cabeza', 0, 0.012, -0.008, [0.95, 1.05, 1.02], -0.5);                  // corto
  if (peinado === 1) { p(GEO.pelo, pelo, 'cabeza', 0, 0.02, -0.012, [1.04, 1.3, 1.1], -0.55); p(GEO.mano, pelo, 'cabeza', 0, 0.0, -0.07, [1.5, 1.6, 1.1]); }   // con volumen
  if (peinado === 2) { p(GEO.pelo, pelo, 'cabeza', 0, 0.006, -0.004, [0.93, 1.0, 1.0], -0.4); p(GEO.ceja, pelo, 'cabeza', 0, 0.105, 0.03, [1.2, 5, 9]); }       // rapado con cresta
  for (const sx of [-1, 1]) {
    p(GEO.ojo, '#f4f1ea', 'cabeza', sx * 0.038, 0.018, 0.094, [1.5, 1.2, 1]); p(GEO.ojo, '#141414', 'cabeza', sx * 0.038, 0.018, 0.104, [0.8, 0.8, 0.8]);
    p(GEO.ceja, pelo, 'cabeza', sx * 0.038, 0.046, 0.1);
    p(GEO.ojo, piel, 'cabeza', sx * 0.102, 0, 0, [1.1, 2, 1.5]);
  }
  p(GEO.nariz, piel, 'cabeza', 0, -0.01, 0.112, null, Math.PI / 2);
  for (const l of ['I', 'D']) {
    p(GEO.brazo, piel, 'hombro' + l); p(GEO.manga, manga, 'hombro' + l);
    p(GEO.cuelloCam, vivo, 'hombro' + l, 0, -0.15, 0, [0.97, 0.97, 1.2], Math.PI / 2);
    p(GEO.antebrazo, piel, 'codo' + l);
    p(GEO.mano, mano, 'codo' + l, 0, -0.275, 0, o.guantes ? [1.25, 1.5, 1.25] : [0.78, 1.2, 0.95]);
    p(GEO.muslo, piel, 'cad' + l); p(GEO.pernera, o.short, 'cad' + l, 0, 0, 0, [1, 1, 1.08]);
    p(GEO.mano, piel, 'rodilla' + l, 0, 0, 0.014, [1.22, 1.15, 1.2]);                                   // rodilla
    p(GEO.pantorrilla, o.medias, 'rodilla' + l, 0, 0, -0.008, [1, 1, 1.12]);
    p(GEO.cuelloCam, o.detalle, 'rodilla' + l, 0, -0.06, -0.006, [0.86, 0.94, 1.6], Math.PI / 2);       // vivo de la media
    // Botín: empeine redondeado y suela clara
    p(GEO.botin, bota, 'tobillo' + l, 0, -0.03, 0.055, [1, 1, 0.78], Math.PI / 2);
    p(GEO.bota, '#e9e9e4', 'tobillo' + l, 0, -0.066, 0.055, [0.92, 0.16, 0.98]);
  }
  if (cap10) p(GEO.cuelloCam, '#ffffff', 'hombroI', 0, -0.1, 0, [1.0, 1.0, 2.2], Math.PI / 2);          // brazalete de capitán
  return { L, clave: [o.camiseta, o.detalle, o.short, o.medias, bota, mano, piel, pelo, s % 3, cap10, !!o.guantes, dis].join('|') };
}

// Funde todas las piezas en una geometría: posición, normal, color y hueso de cada vértice.
const sinIndice = new Map(), fundidas = new Map();
function fundir({ L, clave }) {
  if (fundidas.has(clave)) return fundidas.get(clave);
  const plana = (g) => { if (!sinIndice.has(g)) sinIndice.set(g, g.index ? g.toNonIndexed() : g); return sinIndice.get(g); };
  let n = 0; for (const q of L) n += plana(q.geo).attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), hi = new Uint16Array(n * 4), hw = new Float32Array(n * 4);
  const v = new THREE.Vector3(), m = new THREE.Matrix4(), nm = new THREE.Matrix3(), c = new THREE.Color();
  const loc = new THREE.Matrix4(), rot = new THREE.Quaternion(), eje = new THREE.Vector3(1, 0, 0), esc = new THREE.Vector3(), tr = new THREE.Vector3();
  let k = 0;
  for (const q of L) {
    const g = plana(q.geo), P = g.attributes.position, N = g.attributes.normal;
    rot.setFromAxisAngle(eje, q.rx); tr.set(q.x, q.y, q.z); q.esc ? esc.set(...q.esc) : esc.set(1, 1, 1);
    m.multiplyMatrices(REPOSO.lista[q.h].matrixWorld, loc.compose(tr, rot, esc)); nm.getNormalMatrix(m); c.set(q.color);
    for (let i = 0; i < P.count; i++, k++) {
      if (q.patron && i % 3 === 0) {                      // color por triángulo, según su centro
        const cx = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, cy = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, cz = (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3;
        c.set(q.patron(cx, cy, cz) || q.color);
      }
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z;
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[k * 3] = v.x; nor[k * 3 + 1] = v.y; nor[k * 3 + 2] = v.z;
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
      hi[k * 4] = q.h; hw[k * 4] = 1;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(hi, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(hw, 4));
  fundidas.set(clave, g);
  return g;
}

// Número: espalda grande y pecho chico en una sola geometría, pegada al torso.
let geoNumero = null;
function geometriaNumero() {
  if (geoNumero) return geoNumero;
  const pos = [], uv = [];
  const cara = (cx, cy, z, t, frente) => {
    const s = frente ? 1 : -1, x0 = cx - s * t / 2, x1 = cx + s * t / 2, y0 = cy - t / 2, y1 = cy + t / 2;
    pos.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };
  cara(0, 0.29, -0.128, 0.22, false); cara(0.075, 0.37, 0.128, 0.09, true);
  geoNumero = new THREE.BufferGeometry();
  geoNumero.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geoNumero.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geoNumero.computeVertexNormals();
  return geoNumero;
}
const numeros = new Map();
function materialNumero(n, color, borde) {
  const k = `${n}${color}${borde}`;
  if (numeros.has(k)) return numeros.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.font = '900 96px Impact, "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 8; x.strokeStyle = borde; x.strokeText(n, 64, 68); x.fillStyle = color; x.fillText(n, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8 });
  numeros.set(k, m);
  return m;
}

// o: { camiseta, detalle, short, medias, piel, numero, semilla, guantes }
export function crearJugador3d(o) {
  const s = o.semilla ?? 0;
  const { raiz, h, lista } = crearEsqueleto();
  const malla = new THREE.SkinnedMesh(fundir(piezas(o)), MATERIAL);
  malla.castShadow = true; malla.frustumCulled = false;       // el cuerpo se mueve con los huesos: no recortar por su caja en reposo
  raiz.add(malla); raiz.updateMatrixWorld(true);
  const esqueleto = new THREE.Skeleton(lista);
  malla.bind(esqueleto);
  h.torso.add(new THREE.Mesh(geometriaNumero(), ['rayas', 'mitades'].includes(o.diseno) ? materialNumero(o.numero, '#ffffff', '#111111') : materialNumero(o.numero, o.detalle, o.camiseta)));
  raiz.scale.setScalar(0.95 + (s % 5) * 0.025);
  return {
    raiz, cadera: h.cadera, torso: h.torso, cuello: h.cuello, cabeza: h.cabeza,
    brazos: { 1: { hombro: h.hombroI, codo: h.codoI }, [-1]: { hombro: h.hombroD, codo: h.codoD } },
    piernas: { 1: { cad: h.cadI, rodilla: h.rodillaI, tobillo: h.tobilloI }, [-1]: { cad: h.cadD, rodilla: h.rodillaD, tobillo: h.tobilloD } },
    fase: Math.random() * 6, t: 0, estilo: s % 2, ph: Math.random() * 6.28, tp: 0, poseAntes: null,
    liberar() { esqueleto.dispose(); },     // las geometrías y materiales se comparten y se reutilizan
  };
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
  let cy = 0.95 + Math.abs(Math.cos(f)) * 0.05 * amp, lean = 0.14 * amp, rotZ = 0, elev = 0, vuelta = 0, giroY = 0;
  I.cad.rotation.set(-sw * 0.85, 0, 0); D.cad.rotation.set(sw * 0.85, 0, 0);
  I.rodilla.rotation.x = Math.max(0, Math.sin(f + 1.6)) * 1.3 * amp + 0.05;
  D.rodilla.rotation.x = Math.max(0, Math.sin(f + 1.6 + Math.PI)) * 1.3 * amp + 0.05;
  I.tobillo.rotation.x = D.tobillo.rotation.x = 0;
  bI.hombro.rotation.set(sw * 0.9, 0, 0.12); bD.hombro.rotation.set(-sw * 0.9, 0, -0.12);
  bI.codo.rotation.x = bD.codo.rotation.x = -0.4 - amp * 0.9;
  c.cabeza.rotation.set(0, 0, 0); c.torso.rotation.set(lean, Math.sin(f) * 0.15 * amp, 0);
  c.raiz.rotation.z = 0; c.raiz.rotation.x = 0;

  // Espera: nadie se queda tieso. Respira, cambia el peso de pierna, mira alrededor y, cada tanto,
  // sacude las piernas o se lleva las manos a la cintura.
  if (amp < 0.06 && !e.arquero && !e.accion && !e.pose && !e.sostiene) {
    const t = c.t + c.ph, resp = Math.sin(t * 1.7), peso = Math.sin(t * 0.55), ciclo = (t * 0.11) % 1;
    cy = 0.945 + resp * 0.006;
    c.torso.rotation.set(0.04 + resp * 0.018, Math.sin(t * 0.31) * 0.1, peso * 0.045);
    c.cabeza.rotation.set(0, Math.sin(t * 0.43) * 0.5 * Math.max(0, Math.sin(t * 0.17)), 0);
    I.cad.rotation.set(0, 0, 0.05 + peso * 0.04); D.cad.rotation.set(0, 0, -0.05 + peso * 0.04);
    I.rodilla.rotation.x = 0.06 + Math.max(0, -peso) * 0.22; D.rodilla.rotation.x = 0.06 + Math.max(0, peso) * 0.22;
    bI.hombro.rotation.set(resp * 0.03, 0, 0.1); bD.hombro.rotation.set(-resp * 0.03, 0, -0.1);
    bI.codo.rotation.x = bD.codo.rotation.x = -0.22;
    if (ciclo > 0.72 && c.estilo) {                         // manos a la cintura
      const k = Math.min(1, (ciclo - 0.72) / 0.05) * Math.min(1, (1 - ciclo) / 0.05);
      bI.hombro.rotation.set(0.2 * k, 0, 0.1 + 0.5 * k); bD.hombro.rotation.set(0.2 * k, 0, -0.1 - 0.5 * k);
      bI.codo.rotation.x = bD.codo.rotation.x = -0.22 - 1.4 * k;
    } else if (ciclo > 0.78 && ciclo < 0.9) {               // sacude las piernas para soltarse
      const k = Math.sin((ciclo - 0.78) / 0.12 * Math.PI), s2 = Math.sin(t * 14);
      (s2 > 0 ? I : D).cad.rotation.x = -0.35 * k * Math.abs(s2); (s2 > 0 ? I : D).rodilla.rotation.x = 0.5 * k * Math.abs(s2);
      elev = Math.abs(s2) * 0.03 * k;
    }
  }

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
    const g = e.agarre;
    if (g && !g.vuelo && g.t < 0.6) {                     // va a buscar el balón donde está: se agacha si viene rasante, sube los brazos si viene alto
      const u = g.t / 0.6, ir = u < 0.33 ? u / 0.33 : 1 - (u - 0.33) / 0.67, s = ir * ir * (3 - 2 * ir);
      const bajo = lerp(1, 0, (g.y - 0.2) / 0.8) * s, alto = lerp(0, 1, (g.y - 1.3) / 0.8) * s;
      cy = lerp(cy, 0.52, bajo);
      c.torso.rotation.x = 0.95 * bajo - 0.1 * alto;
      I.cad.rotation.set(-1.15 * bajo, 0, 0.16 * bajo); D.cad.rotation.set(-1.15 * bajo, 0, -0.16 * bajo);
      I.rodilla.rotation.x = D.rodilla.rotation.x = 1.95 * bajo;
      const hx = -1.15 + 0.35 * bajo - 1.5 * alto;
      bI.hombro.rotation.set(hx, 0, -0.25 + 0.1 * bajo); bD.hombro.rotation.set(hx, 0, 0.25 - 0.1 * bajo);
      bI.codo.rotation.x = bD.codo.rotation.x = -0.5 + 0.35 * (bajo + alto);
      c.cabeza.rotation.x = 0.3 * bajo - 0.3 * alto;
    }
  }
  if (e.agita) {                                          // el arquero agita los brazos para distraer al pateador
    const w = Math.sin(c.t * 9);
    bI.hombro.rotation.set(-0.3, 0, 1.5 + w * 0.5); bD.hombro.rotation.set(-0.3, 0, -1.5 + w * 0.5);
    bI.codo.rotation.x = bD.codo.rotation.x = -0.25; elev = Math.abs(Math.sin(c.t * 9)) * 0.06;
  }
  if (e.gesto?.tipo === 'inocente') {                     // «¡no fue nada!»: brazos abiertos con las palmas arriba
    const k = Math.sin(Math.min(1, e.gesto.t / e.gesto.dur) * Math.PI), w = Math.sin(e.gesto.t * 6) * 0.08;
    bI.hombro.rotation.set(-0.55 * k, 0, 0.15 + 0.95 * k + w); bD.hombro.rotation.set(-0.55 * k, 0, -0.15 - 0.95 * k - w);
    bI.codo.rotation.x = bD.codo.rotation.x = -0.2 - 0.75 * k;
    c.torso.rotation.x = -0.08 * k; c.cabeza.rotation.set(-0.12 * k, Math.sin(e.gesto.t * 5) * 0.25 * k, 0);
  }
  const fi = e.finta;
  if (fi) {
    const k = Math.min(1, fi.t / fi.dur), s = Math.sin(k * Math.PI), P = fi.lado > 0 ? I : D, O = fi.lado > 0 ? D : I;
    if (fi.tipo === 'bicicleta') {                        // dos pasadas de pierna por encima del balón, una con cada una
      const fase = k * Math.PI * 2, a1 = Math.max(0, Math.sin(fase)), a2 = Math.max(0, -Math.sin(fase));
      P.cad.rotation.set(-0.75 * a1, 0, fi.lado * 0.55 * Math.sin(Math.min(fase, Math.PI) * 2) * (k < 0.5 ? 1 : 0)); P.rodilla.rotation.x = 0.5 * a1;
      O.cad.rotation.set(-0.75 * a2, 0, -fi.lado * 0.55 * Math.sin(Math.max(0, fase - Math.PI) * 2)); O.rodilla.rotation.x = 0.5 * a2;
      cy -= 0.06 * s; c.torso.rotation.set(0.22, 0, Math.sin(fase) * 0.2 * fi.lado);
      bI.hombro.rotation.set(0, 0, 0.75); bD.hombro.rotation.set(0, 0, -0.75); bI.codo.rotation.x = bD.codo.rotation.x = -0.5;
    } else if (fi.tipo === 'recorte') {                   // frena con la de afuera y sale para el otro lado, bien inclinado
      c.torso.rotation.set(0.2, 0, -fi.lado * 0.42 * s); cy -= 0.1 * s;
      O.cad.rotation.set(-0.3 * s, 0, -fi.lado * 0.6 * s); O.rodilla.rotation.x = 0.25 * s;
      P.cad.rotation.set(-0.7 * s, 0, 0); P.rodilla.rotation.x = 1.0 * s;
      bI.hombro.rotation.set(0, 0, 0.5 + 0.7 * s); bD.hombro.rotation.set(0, 0, -0.5 - 0.7 * s);
    } else {                                              // ruleta: pisa el balón y gira sobre sí mismo cubriéndolo
      giroY = fi.lado * Math.PI * 2 * (k * k * (3 - 2 * k)); cy -= 0.07 * s;
      c.torso.rotation.set(0.25 * s, 0, 0);
      P.cad.rotation.set(-0.5 * s, 0, fi.lado * 0.25 * s); P.rodilla.rotation.x = 0.7 * s; O.rodilla.rotation.x = 0.3 * s;
      bI.hombro.rotation.set(0, 0, 0.4 + 0.9 * s); bD.hombro.rotation.set(0, 0, -0.4 - 0.9 * s); bI.codo.rotation.x = bD.codo.rotation.x = -0.4;
    }
  }
  const ct = e.control;
  if (ct) {                                               // primer toque: amortigua con el pie o el muslo; el arquero tapa con la pierna o el pecho
    const k = Math.sin(Math.min(1, ct.t / 0.36) * Math.PI), P = ct.lado > 0 ? I : D, O = ct.lado > 0 ? D : I;
    if (ct.tipo === 'pie') { P.cad.rotation.set(-0.25 * k, 0, ct.lado * 0.85 * k); P.rodilla.rotation.x = 0.12; O.rodilla.rotation.x = 0.55 * k; cy -= 0.07 * k; c.torso.rotation.z = -ct.lado * 0.2 * k; }
    else if (ct.tipo === 'pecho') { c.torso.rotation.x = -0.28 * k; bI.hombro.rotation.set(0.3 * k, 0, 0.6 * k + 0.2); bD.hombro.rotation.set(0.3 * k, 0, -0.6 * k - 0.2); }
    else if (ct.tipo === 'muslo') { P.cad.rotation.x = -1.15 * k; P.rodilla.rotation.x = 1.3 * k; c.torso.rotation.x = -0.12 * k; bI.hombro.rotation.z = 0.25 + 0.5 * k; bD.hombro.rotation.z = -0.25 - 0.5 * k; }
    else { P.cad.rotation.x += -0.55 * k; P.cad.rotation.y = -ct.lado * 0.5 * k; P.rodilla.rotation.x = 0.35 * k; }
  }

  const a = e.accion;
  if (a?.tipo === 'patada' && a.estilo === 'cabeza') {    // salta, se arquea hacia atrás y mete el frentazo
    const t = a.t, s = Math.sin(lerp(0, 1, t / 0.45) * Math.PI), golpe = lerp(0, 1, (t - 0.08) / 0.1);
    elev = s * 0.42; c.torso.rotation.x = lerp(-0.4, 0.55, golpe) * s; c.cabeza.rotation.x = lerp(-0.3, 0.5, golpe) * s;
    bI.hombro.rotation.set(0.3, 0, 1.0); bD.hombro.rotation.set(0.3, 0, -1.0); bI.codo.rotation.x = bD.codo.rotation.x = -0.6;
    I.cad.rotation.x = D.cad.rotation.x = 0.25 * s; I.rodilla.rotation.x = D.rodilla.rotation.x = 0.7 * s;
  } else if (a?.tipo === 'patada' && a.estilo === 'chilena') {   // de espaldas en el aire, tijera con la derecha
    const t = a.t, k = lerp(0, 1, t / 0.58), s = Math.sin(k * Math.PI), golpe = lerp(0, 1, (t - 0.12) / 0.1);
    vuelta = -1.45 * s; elev = s * 0.55;
    D.cad.rotation.x = lerp(-0.4, -2.0, golpe) * s; D.rodilla.rotation.x = lerp(1.2, 0.1, golpe) * s;
    I.cad.rotation.x = lerp(-1.5, -0.3, golpe) * s; I.rodilla.rotation.x = 0.9 * s;
    bI.hombro.rotation.set(0.5 * s, 0, 1.2 * s + 0.2); bD.hombro.rotation.set(0.5 * s, 0, -1.2 * s - 0.2);
    c.cabeza.rotation.x = 0.35 * s;
  } else if (a?.tipo === 'patada' && a.estilo === 'volea') {     // de costado, con el cuerpo inclinado y la pierna a la altura del balón
    const t = a.t, s = Math.sin(lerp(0, 1, t / 0.45) * Math.PI), golpe = lerp(0, 1, (t - 0.05) / 0.1);
    rotZ = 0.55 * s || 1e-6; elev = 0.12 * s;
    D.cad.rotation.set(lerp(0.5, -1.3, golpe) * s, 0, -0.95 * s); D.rodilla.rotation.x = lerp(1.3, 0.1, golpe) * s;
    I.rodilla.rotation.x = 0.3 * s;
    bI.hombro.rotation.set(0, 0, 1.3 * s + 0.2); bD.hombro.rotation.set(0, 0, -0.6 * s - 0.2);
  } else if (a?.tipo === 'patada') {
    const t = a.t, k = a.fuerza ?? 0.6;
    const atras = t < 0.14 ? lerp(0, 0.9 * k + 0.3, t / 0.14) : lerp(0.9 * k + 0.3, -1.4 * k - 0.2, (t - 0.14) / 0.14);
    const vuelve = t > 0.32 ? lerp(-1.4 * k - 0.2, 0, (t - 0.32) / 0.25) : atras;
    D.cad.rotation.x = vuelve;
    D.rodilla.rotation.x = t < 0.2 ? 1.4 * (t / 0.2) : lerp(1.4, 0.1, (t - 0.2) / 0.1);
    I.cad.rotation.x = -0.15; I.rodilla.rotation.x = 0.25;
    bI.hombro.rotation.set(-0.6, 0, 0.9); bD.hombro.rotation.set(0.6, 0, -0.5);
    c.torso.rotation.x = 0.05 - k * 0.12 * Math.sin(Math.min(1, t / 0.3) * Math.PI);
  } else if (a?.tipo === 'estirada') {
    // Lado de la estirada en el marco del arquero (+1 = hacia su izquierda), a partir de hacia dónde vuela
    const t = a.t, s = a.vz ? Math.sign(a.vz * -Math.sin(c.raiz.rotation.y)) : 0;
    if (!s) {                                             // se queda al medio: salta y abre los brazos
      const k = Math.sin(Math.min(1, t / 0.55) * Math.PI);
      cy = 0.84 + k * 0.12; elev = k * 0.2;
      bI.hombro.rotation.set(-0.4, 0, 0.7 + k * 1.3); bD.hombro.rotation.set(-0.4, 0, -0.7 - k * 1.3);
      bI.codo.rotation.x = bD.codo.rotation.x = -0.15;
      I.cad.rotation.set(-0.2 * (1 - k), 0, 0.22); D.cad.rotation.set(-0.2 * (1 - k), 0, -0.22);
      I.rodilla.rotation.x = D.rodilla.rotation.x = 0.5 * (1 - k);
    } else {
      // 1) se agacha y empuja  2) vuela estirado con los brazos por delante  3) cae de costado  4) se levanta
      const prep = lerp(0, 1, t / 0.12), vuelo = lerp(0, 1, (t - 0.1) / 0.36), cae = lerp(0, 1, (t - 0.5) / 0.22), levanta = lerp(0, 1, (t - 1.18) / 0.4);
      const sv = vuelo * vuelo * (3 - 2 * vuelo), sl = levanta * levanta * (3 - 2 * levanta), tend = sv * (1 - sl);
      rotZ = -s * 1.42 * tend || 1e-6;
      elev = (Math.sin(lerp(0, 1, (t - 0.1) / 0.62) * Math.PI) * 0.62 + 0.13 * sv) * (1 - sl) + (cae > 0 && cae < 1 ? Math.sin(cae * Math.PI) * 0.05 : 0);
      cy = lerp(lerp(0.86, 0.72, prep), 1.0, vuelo) - 0.1 * sl * (1 - sl) * 4;
      const brazo = 0.5 + 2.4 * tend;                     // brazos estirados más allá de la cabeza
      if (e.sostiene) {                                   // lo atrapó: las manos se cierran sobre el balón y, al levantarse, lo lleva al pecho
        const bz = lerp(-0.25, 3.3, tend), fx = lerp(-1.15, -0.2, tend);
        bI.hombro.rotation.set(fx, 0, bz); bD.hombro.rotation.set(fx, 0, -bz);
        bI.codo.rotation.x = bD.codo.rotation.x = -0.5 + 0.38 * tend;
      } else {
        bI.hombro.rotation.set(-0.35, 0, brazo); bD.hombro.rotation.set(-0.35, 0, -brazo);
        bI.codo.rotation.x = bD.codo.rotation.x = -0.12 - 0.5 * (1 - tend);
      }
      c.torso.rotation.set(0.08, s * 0.3 * tend, 0); c.cabeza.rotation.set(-0.25 * tend, 0, -s * 0.3 * tend);
      // la pierna de arriba se recoge, la de abajo empuja y queda estirada
      const arriba = s > 0 ? D : I, abajo = s > 0 ? I : D;
      arriba.cad.rotation.set(-0.7 * tend - 0.3 * (1 - prep), 0, 0); arriba.rodilla.rotation.x = 0.9 * tend + 0.7 * (1 - vuelo) * prep;
      abajo.cad.rotation.set(0.2 * tend - 0.3 * (1 - prep), 0, 0); abajo.rodilla.rotation.x = 0.15 * tend + 0.8 * (1 - vuelo) * prep;
    }
  } else if (a?.tipo === 'caida') {
    // Falta recibida: cae de costado, se agarra la pierna unos segundos y se levanta
    const t = a.t, s = a.lado || 1, cae = lerp(0, 1, t / 0.28), sube = lerp(0, 1, (t - 1.45) / 0.6), tend = cae * cae * (3 - 2 * cae) * (1 - sube * sube * (3 - 2 * sube));
    rotZ = -s * 1.45 * tend || 1e-6; elev = Math.sin(lerp(0, 1, t / 0.3) * Math.PI) * 0.2 + 0.13 * tend;
    cy = 0.95 - 0.12 * Math.sin(sube * Math.PI);
    const duele = Math.sin(t * 7) * 0.06 * tend, arriba = s > 0 ? D : I, abajo = s > 0 ? I : D;
    arriba.cad.rotation.set(-1.25 * tend + duele, 0, 0); arriba.rodilla.rotation.x = 1.7 * tend;      // la pierna golpeada, recogida
    abajo.cad.rotation.set(-0.25 * tend, 0, 0); abajo.rodilla.rotation.x = 0.4 * tend;
    bI.hombro.rotation.set(-1.25 * tend, 0, 0.2 - 0.35 * tend); bD.hombro.rotation.set(-1.25 * tend, 0, -0.2 + 0.35 * tend);   // las dos manos a la rodilla
    bI.codo.rotation.x = bD.codo.rotation.x = -0.7 * tend - 0.15;
    c.torso.rotation.set(0.45 * tend, 0, 0); c.cabeza.rotation.set(0.3 * tend + duele, 0, 0);
  } else if (a?.tipo === 'barrida') {
    const t = Math.min(1, a.t / 0.2);
    cy = lerp(0.95, 0.42, t); c.raiz.rotation.x = -0.9 * t; c.torso.rotation.x = 0.3;
    D.cad.rotation.x = -1.3 * t; D.rodilla.rotation.x = 0.1; I.cad.rotation.x = -0.4; I.rodilla.rotation.x = 1.5 * t;
  }

  if (e.pose !== c.poseAntes) { c.poseAntes = e.pose; c.tp = 0; }
  c.tp += e.dt;
  if (e.pose === 'tarjeta') {                             // el árbitro: brazo en alto con la tarjeta, la otra mano a la cintura
    bD.hombro.rotation.set(-0.25, 0, -2.85); bD.codo.rotation.x = -0.08;
    bI.hombro.rotation.set(0.15, 0, 0.45); bI.codo.rotation.x = -1.3;
    c.torso.rotation.set(-0.05, 0, 0); c.cabeza.rotation.set(0.08, 0, 0);
    I.cad.rotation.z = 0.1; D.cad.rotation.z = -0.1;
  } else if (e.pose === 'saltito') {                             // un solo salto antes de la carrera: se agacha, salta y cae
    const u = Math.min(1, c.tp / 0.5);
    const agacha = u < 0.22 ? u / 0.22 : u < 0.78 ? Math.max(0, 1 - (u - 0.22) / 0.12) : Math.sin((u - 0.78) / 0.22 * Math.PI) * 0.8;   // flexión al tomar impulso y al caer
    const aire = u > 0.22 && u < 0.78 ? Math.sin((u - 0.22) / 0.56 * Math.PI) : 0;
    elev = aire * 0.15; cy = 0.95 - agacha * 0.09;
    I.cad.rotation.set(-0.38 * agacha, 0, 0.04); D.cad.rotation.set(-0.38 * agacha, 0, -0.04);
    I.rodilla.rotation.x = D.rodilla.rotation.x = 0.75 * agacha + 0.06;
    I.tobillo.rotation.x = D.tobillo.rotation.x = aire * 0.45;                 // puntas hacia abajo en el aire
    const brazo = 0.35 * agacha - 0.3 * aire;                                  // brazos atrás al agacharse, adelante al subir
    bI.hombro.rotation.set(brazo, 0, 0.14); bD.hombro.rotation.set(brazo, 0, -0.14);
    bI.codo.rotation.x = bD.codo.rotation.x = -0.55 - 0.3 * aire;
    c.torso.rotation.set(0.06 + 0.16 * agacha, 0, 0); c.cabeza.rotation.set(-0.1 * agacha, 0, 0);
  } else if (e.pose === 'festejo' && e.festejo && e.festejo.t > 1.4 && e.festejo.tipo !== 'avion') {
    // Festejos del goleador: cada gol toca uno distinto
    const u = e.festejo.t - 1.4, tipo = e.festejo.tipo;
    if (tipo === 'giro') {                                // salto con vuelta entera y caída de piernas abiertas, brazos abajo
      const prep = lerp(0, 1, u / 0.2) * (1 - lerp(0, 1, (u - 0.2) / 0.1)), k = lerp(0, 1, (u - 0.2) / 0.6), aire = Math.sin(k * Math.PI), cae = lerp(0, 1, (u - 0.8) / 0.12);
      elev = aire * 0.72; giroY = k * Math.PI * 2; cy = 0.95 - 0.14 * prep - 0.1 * Math.sin(cae * Math.PI);
      I.cad.rotation.set(-0.4 * prep, 0, 0.3 * cae + 0.1 * aire); D.cad.rotation.set(-0.4 * prep, 0, -0.3 * cae - 0.1 * aire);
      I.rodilla.rotation.x = D.rodilla.rotation.x = 0.8 * prep + 0.5 * aire * (1 - cae);
      const az = lerp(2.4 * aire + 0.3, 0.55, cae);
      bI.hombro.rotation.set(0.4 * cae, 0, az); bD.hombro.rotation.set(0.4 * cae, 0, -az);
      bI.codo.rotation.x = bD.codo.rotation.x = -0.06;
      c.torso.rotation.set(-0.14 * cae, 0, 0); c.cabeza.rotation.set(-0.22 * cae, 0, 0);
    } else if (tipo === 'rodillas') {                     // se desliza de rodillas con los brazos abiertos
      const s = lerp(0, 1, u / 0.22);
      cy = lerp(0.95, 0.5, s);
      I.cad.rotation.set(0.28 * s, 0, 0.2 * s); D.cad.rotation.set(0.28 * s, 0, -0.2 * s);
      I.rodilla.rotation.x = D.rodilla.rotation.x = 1.95 * s; I.tobillo.rotation.x = D.tobillo.rotation.x = 0.9 * s;
      const az = 1.2 + 1.1 * s + Math.sin(u * 5) * 0.06;
      bI.hombro.rotation.set(0, 0, az); bD.hombro.rotation.set(0, 0, -az); bI.codo.rotation.x = bD.codo.rotation.x = -0.2;
      c.torso.rotation.set(-0.32 * s, 0, 0); c.cabeza.rotation.set(-0.45 * s, 0, 0);
    } else if (tipo === 'cruzado') {                      // se planta, cruza los brazos y mira a la tribuna con el mentón arriba
      const s = lerp(0, 1, u / 0.25);
      I.cad.rotation.set(0, 0, 0.16 * s); D.cad.rotation.set(0, 0, -0.16 * s); I.rodilla.rotation.x = D.rodilla.rotation.x = 0.04;
      bI.hombro.rotation.set(-1.0 * s, 0, 0.1 - 0.65 * s); bD.hombro.rotation.set(-1.0 * s, 0, -0.1 + 0.65 * s);
      bI.codo.rotation.x = bD.codo.rotation.x = -1.75 * s;
      c.torso.rotation.set(-0.1 * s, 0, 0); c.cabeza.rotation.set(-0.2 * s + Math.sin(u * 5) * 0.05, Math.sin(u * 1.8) * 0.3 * s, 0);
    } else if (tipo === 'baile') {                        // baila: cadera de lado a lado y brazos al ritmo
      const b = Math.sin(u * 8.5), ab = Math.abs(b);
      cy = 0.9 + 0.04 * ab; giroY = b * 0.22;
      c.torso.rotation.set(0.05, b * 0.25, b * 0.18); c.cabeza.rotation.set(-0.1, 0, -b * 0.15);
      I.cad.rotation.set(-0.2, 0, 0.12 + Math.max(0, b) * 0.3); D.cad.rotation.set(-0.2, 0, -0.12 + Math.min(0, b) * 0.3);
      I.rodilla.rotation.x = D.rodilla.rotation.x = 0.35 + 0.25 * ab;
      bI.hombro.rotation.set(-0.9 + b * 0.55, 0, 0.5); bD.hombro.rotation.set(-0.9 - b * 0.55, 0, -0.5);
      bI.codo.rotation.x = bD.codo.rotation.x = -1.5;
    } else if (tipo === 'cielo') {                        // rodilla al piso, una mano al pecho y la otra señalando al cielo
      const s = lerp(0, 1, u / 0.3);
      cy = lerp(0.95, 0.6, s);
      I.cad.rotation.set(-1.45 * s, 0, 0.05); I.rodilla.rotation.x = 1.5 * s;
      D.cad.rotation.set(0.15 * s, 0, -0.05); D.rodilla.rotation.x = 1.75 * s; D.tobillo.rotation.x = 0.8 * s;
      bI.hombro.rotation.set(-0.15, 0, 0.1 + 2.85 * s); bI.codo.rotation.x = -0.05;
      bD.hombro.rotation.set(-0.9 * s, 0, 0.45 * s); bD.codo.rotation.x = -1.9 * s;
      c.torso.rotation.set(-0.08 * s, 0, 0); c.cabeza.rotation.set(-0.5 * s, 0, 0);
    } else {                                              // mortal hacia atrás: se agacha, despega, gira recogido a ritmo parejo y cae flexionando
      const prep = lerp(0, 1, u / 0.18) * (1 - lerp(0, 1, (u - 0.18) / 0.06)), k = lerp(0, 1, (u - 0.2) / 0.56), aire = 4 * k * (1 - k), fin = lerp(0, 1, (u - 0.76) / 0.22);
      const recoge = lerp(0, 1, k / 0.25) * (1 - lerp(0, 1, (k - 0.72) / 0.28));       // se hace bolita en el medio y se abre para caer
      vuelta = -Math.PI * 2 * (k * 0.85 + 0.15 * k * k * (3 - 2 * k)); elev = aire * 0.78;
      cy = 0.95 - 0.2 * prep - 0.16 * Math.sin(fin * Math.PI);
      I.cad.rotation.x = D.cad.rotation.x = -0.55 * prep - 1.7 * recoge - 0.4 * Math.sin(fin * Math.PI); I.rodilla.rotation.x = D.rodilla.rotation.x = 1.0 * prep + 2.0 * recoge + 0.7 * Math.sin(fin * Math.PI);
      const az = 0.2 + 2.35 * fin + (fin >= 1 ? Math.sin(u * 9) * 0.1 : 0);
      bI.hombro.rotation.set(0.8 * prep - 1.2 * recoge, 0, az); bD.hombro.rotation.set(0.8 * prep - 1.2 * recoge, 0, -az);
      bI.codo.rotation.x = bD.codo.rotation.x = -0.2 - 1.1 * recoge;
      c.torso.rotation.x = 0.25 * recoge; c.cabeza.rotation.x = 0.3 * recoge - 0.3 * fin;
    }
  } else if (e.pose === 'festejo') {
    if (e.vel > 1.5) {                                    // corre a festejar con los brazos abiertos, como avión
      const bal = Math.sin(c.t * 3.2) * 0.16;
      bI.hombro.rotation.set(0, 0, 1.45 + bal); bD.hombro.rotation.set(0, 0, -1.45 + bal);
      bI.codo.rotation.x = bD.codo.rotation.x = -0.08;
      c.torso.rotation.z = bal * 0.9; c.cabeza.rotation.x = -0.25;
    } else {                                              // salta de verdad: despega del piso y flexiona al caer
      const salto = Math.abs(Math.sin(c.t * 6.2 + c.estilo));
      elev = salto * 0.26; cy = 0.95 - (1 - salto) * 0.07;
      I.cad.rotation.x = D.cad.rotation.x = -(1 - salto) * 0.35; I.rodilla.rotation.x = D.rodilla.rotation.x = (1 - salto) * 0.7 + salto * 0.25;
      if (c.estilo) {                                     // puño al aire, alternando brazos
        const g = Math.sin(c.t * 6.2) > 0;
        bI.hombro.rotation.set(g ? -0.3 : 0.2, 0, g ? 2.7 : 0.35); bD.hombro.rotation.set(g ? 0.2 : -0.3, 0, g ? -0.35 : -2.7);
        bI.codo.rotation.x = g ? -0.5 : -1.6; bD.codo.rotation.x = g ? -1.6 : -0.5;
      } else {
        bI.hombro.rotation.set(0, 0, 2.55 + Math.sin(c.t * 9) * 0.2); bD.hombro.rotation.set(0, 0, -2.55 - Math.sin(c.t * 9) * 0.2);
        bI.codo.rotation.x = bD.codo.rotation.x = -0.25;
      }
      c.cabeza.rotation.x = -0.3; c.torso.rotation.x = -0.08;
    }
  } else if (e.pose === 'triste') {                      // la pose del penal de Baggio: cabeza gacha, manos en la cintura
    lean = 0.12; c.torso.rotation.set(lean, 0, 0);
    c.cabeza.rotation.x = 0.75;
    bI.hombro.rotation.set(0.25, 0, 0.55); bD.hombro.rotation.set(0.25, 0, -0.55);
    bI.codo.rotation.set(-1.7, 0, 0); bD.codo.rotation.set(-1.7, 0, 0);
    I.cad.rotation.x = D.cad.rotation.x = 0; I.rodilla.rotation.x = D.rodilla.rotation.x = 0.04;
  }

  c.cadera.position.y = cy;
  c.raiz.position.y = elev;
  if (vuelta) {                                           // la vuelta gira alrededor de la cintura, no de los pies
    const r = 0.78, yw = c.raiz.rotation.y;                 // recogido, el cuerpo gira sobre un punto más bajo
    c.raiz.rotation.x = vuelta; c.raiz.position.y += r * (1 - Math.cos(vuelta));
    c.raiz.position.x -= r * Math.sin(vuelta) * Math.sin(yw); c.raiz.position.z -= r * Math.sin(vuelta) * Math.cos(yw);
  }
  if (giroY) c.raiz.rotation.y += giroY;                               // despegue real del suelo (estirada, saltos)
  c.raiz.rotation.z = rotZ || c.raiz.rotation.z;
}
