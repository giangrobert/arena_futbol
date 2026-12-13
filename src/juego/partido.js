// partido.js — Reglas, jugadores, IA de equipo, arquero y control del usuario.
//
// Cada paso fijo (1/120 s):  pensar (IA) → mando del usuario → mover → acciones (patada, quite,
// estirada) → conducción → física del balón → posesión → reglas (gol, salidas).
// Si hay una tanda de penales en curso, la tanda maneja el paso entero (penales.js).

import * as THREE from 'three';
import { CAMPO, ARCO, AREA, JUGADOR, FORMACION, BALON, EQUIPOS } from '../config.js';
import { Balon, velocidadRaso } from '../motor/fisica.js';
import { crearJugador3d, animarJugador } from '../mundo/jugador3d.js';

const L = CAMPO.largo, W = CAMPO.ancho, R = BALON.radio, G = 9.81;
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const azar = (a, b) => a + Math.random() * (b - a);
const V = () => new THREE.Vector3();
const GUANTES = ['#c6f24e', '#ff8a3d'];
const ARQUEROS = ['#2fa36b', '#f2d14e', '#8e44ad', '#ff7f50', '#5a6470'];

class Jugador {
  constructor(equipo, i) {
    this.equipo = equipo; this.i = i;
    this.rol = FORMACION[i].rol; this.arquero = this.rol === 'ARQ';
    this.ataca = equipo === 0 ? 1 : -1;
    this.p = V(); this.v = V(); this.quiere = V();
    this.yaw = 0; this.mira = null; this.accion = null;
    this.enfriar = 0; this.sprint = false; this.sostiene = false; this.conduce = 0; this.esperaPase = 0;
    this.piensa = Math.random() * 0.15; this.plan = null; this.vm = 1; this.pose = null;
    this.cuerpo = null;
  }
  get adelante() { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; }
  distA(x, z) { return Math.hypot(this.p.x - x, this.p.z - z); }
}

// Pinta la pelota: color de base y dos colores de paneles (cada estadio tiene la suya)
function pintarBalon(c, base = '#f7f7f2', c1 = '#c8262c', c2 = '#1b1f2a') {
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 512, 256);
  // Paneles: 12 manchas en las posiciones de un icosaedro, en proyección equirectangular
  const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position, vistos = [];
  for (let i = 0; i < ico.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(ico, i);
    if (vistos.some((u) => u.distanceTo(v) < 0.01)) continue; vistos.push(v);
    const lon = Math.atan2(v.z, v.x), lat = Math.asin(v.y);
    const px = ((lon / (2 * Math.PI)) + 0.5) * 512, py = (0.5 - lat / Math.PI) * 256;
    const ancho = 26 / Math.max(0.35, Math.cos(lat));
    x.fillStyle = i % 2 ? c2 : c1;
    for (const dx of [-512, 0, 512]) { x.beginPath(); x.ellipse(px + dx, py, ancho, 24, 0, 0, Math.PI * 2); x.fill(); }
  }
}
function crearBalon3d() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  pintarBalon(c);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 16), new THREE.MeshStandardMaterial({ map: t, roughness: 0.4 }));
  m.castShadow = true;
  return m;
}

export const FESTEJOS = ['giro', 'rodillas', 'cruzado', 'baile', 'cielo', 'mortal', 'avion'];
const MAT = new THREE.Matrix4();
const MANO = new THREE.Vector3(), MANO2 = new THREE.Vector3();

export class Partido {
  constructor(escena, eventos) {
    this.escena = escena; this.ev = eventos;
    this.balon = new Balon();
    this.balon3d = crearBalon3d(); escena.add(this.balon3d);
    // Estela del balón en los remates fuertes
    this.estela = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe7a0', transparent: true, opacity: 0.4, depthWrite: false }), 18);
    this.estela.frustumCulled = false; this.estela.name = 'estela'; this.rastro = []; this.fuego = 0; escena.add(this.estela);
    this.equipos = [0, 1].map((e) => FORMACION.map((_, i) => new Jugador(e, i)));
    this.todos = this.equipos.flat();
    this.datos = [EQUIPOS[0], EQUIPOS[1]];
    this.usuario = 0; this.autopiloto = false; this.dificultad = 1;
    this.duracion = 4; this.eliminatoria = false;
    this.marcador = [0, 0]; this.reloj = 0; this.t = 0; this.estado = 'saque';
    this.tanda = null; this.penales = null;
    this.carga = null; this.receptor = null;
    this.mando = { dir: V(), sprint: false, pase: false, tiroMantiene: false, tiroSuelta: false, cambiar: false, finta: false };
    this.marca = crearMarca(escena);
    this.sombras = crearSombras(escena, this.todos.length + 1);
    this.vestir();
    this.activo = this.equipos[0][4];
    this.saqueInicial(0);
  }

  // ------------------------------------------------------------ configuración
  // local y visita: entradas de EQUIPOS (o de BAGGIO). El usuario juega con el equipo 0.
  configurar({ local, visita, duracion = this.duracion, eliminatoria = false, dificultad = this.dificultad, usuario = 0 }) {
    this.datos = [local, visita];
    this.duracion = duracion; this.eliminatoria = eliminatoria; this.dificultad = dificultad; this.usuario = usuario;
    for (const j of this.todos) j.amarilla = false;
    this.vestir();
    this.reiniciar();
  }

  // Cambia la pelota del partido (colores de la sede)
  pelota(colores) { const t = this.balon3d.material.map; pintarBalon(t.image, ...(colores || [])); t.needsUpdate = true; }

  vestir() {
    const [a, b] = this.datos;
    for (const j of this.todos) {
      const d = this.datos[j.equipo];
      if (j.cuerpo) { this.escena.remove(j.cuerpo.raiz); j.cuerpo.liberar(); }
      const arqColor = ARQUEROS[(j.equipo * 2 + (a.id === b.id ? 1 : 0) + (d.id?.charCodeAt(0) || 0)) % ARQUEROS.length];
      j.cuerpo = crearJugador3d(j.arquero
        ? { camiseta: arqColor, detalle: '#111111', short: '#1b1b1b', medias: arqColor, guantes: GUANTES[j.equipo], numero: FORMACION[j.i].numero, semilla: j.i + j.equipo * 5, piel: d.piel + j.i }
        : { camiseta: d.camiseta, detalle: d.detalle, short: d.short, medias: d.medias, diseno: d.diseno, numero: FORMACION[j.i].numero, semilla: j.i + j.equipo * 5, piel: d.piel + j.i });
      this.escena.add(j.cuerpo.raiz);
      // Atributos: la velocidad del equipo y la dificultad cambian lo rápido que corren
      const cpu = j.equipo !== this.usuario || this.autopiloto;
      const dif = cpu ? [0.9, 1, 1.07][this.dificultad] : 1;
      j.vm = (0.9 + (d.vel - 60) / 300) * dif;
    }
    this.marca.material.color.set(this.datos[this.usuario].detalle);
  }

  get minuto() { return Math.min(90, (this.reloj / (this.duracion * 60)) * 90); }
  get textoReloj() { const s = Math.floor(this.minuto * 60); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }

  reiniciar() {
    this.tanda?.terminar?.(); this.tanda = null; this.penales = null;
    this.marcador = [0, 0]; this.reloj = 0;
    for (const j of this.todos) j.pose = null;
    this.saqueInicial(Math.random() < 0.5 ? 0 : 1);
  }

  saqueInicial(equipo) {
    for (const j of this.todos) {
      const f = FORMACION[j.i];
      j.p.set(j.ataca * (-L / 2 + f.x * L * 0.5), 0, (f.z - 0.5) * W * 0.7);
      if (j.ataca * j.p.x > -1.5) j.p.x = -j.ataca * 1.5;
      j.v.set(0, 0, 0); j.accion = null; j.sostiene = false; j.enfriar = 0; j.pose = null;
      j.yaw = j.ataca > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    const s = this.equipos[equipo][4];
    s.p.set(-s.ataca * 0.45, 0, 0);
    const apoyo = this.equipos[equipo][3]; apoyo.p.set(-apoyo.ataca * 1.5, 0, 3.5);
    this.reanudar('inicio', equipo, 0, 0, s);
    this.ev.emitir('inicio', { equipo });
  }

  reanudar(tipo, equipo, x, z, sacador = null) {
    const b = this.balon;
    b.colocar(x, z); b.quieto = true; b.dueno = null;
    for (const j of this.todos) j.sostiene = false;
    if (!sacador) {
      const lista = this.equipos[equipo].filter((j) => (tipo === 'meta' ? j.arquero : !j.arquero));
      sacador = lista.reduce((m, j) => (j.distA(x, z) < m.distA(x, z) ? j : m));
    }
    this.reanuda = { tipo, equipo, x, z, t: 0, sacador, min: tipo === 'corner' ? 2.4 : 0 };
    for (const j of this.todos) j.centro = false;
    if (tipo === 'corner') sacador.centro = true;
    this.estado = 'saque'; this.receptor = null;
    if (equipo === this.usuario && !sacador.arquero) this.activo = sacador;
    if (tipo !== 'inicio') this.ev.emitir('salida', { tipo, equipo });
  }

  // ------------------------------------------------------------ paso principal
  paso(dt) {
    this.t += dt;
    const b = this.balon;
    if (this.tanda) { this.tanda.paso(dt); this.limpiarMando(); return; }
    if (this.estado === 'juego') {
      this.reloj += dt;
      if (this.reloj >= this.duracion * 60) {
        if (this.eliminatoria && this.marcador[0] === this.marcador[1]) { this.estado = 'fintiempo'; this.ev.emitir('fintiempo', { marcador: [...this.marcador] }); }
        else { this.estado = 'final'; this.ev.emitir('final', { marcador: [...this.marcador] }); }
      }
    }
    if (this.estado === 'gol' && this.t - this.tGol > 5.2) this.saqueInicial(1 - this.equipoGol);
    if (this.estado === 'saque') this.pasoSaque(dt);

    for (const j of this.todos) {
      j.enfriar = Math.max(0, j.enfriar - dt);
      j.piensa -= dt;
      if (j.piensa <= 0) { j.piensa = 0.13 + Math.random() * 0.07; this.decidir(j); }
      this.seguirPlan(j, dt);
    }
    this.controlUsuario(dt);
    for (const j of this.todos) this.mover(j, dt);
    this.separar();
    for (const j of this.todos) this.acciones(j, dt);
    this.conducir();
    for (const ch of b.paso(dt)) this.ev.emitir(ch, {});
    if (this.estado === 'juego' || this.estado === 'saque') this.posesion();
    if (this.estado === 'juego') this.reglas();
    this.cambioAutomatico();
    this.limpiarMando();
  }
  limpiarMando() { this.mando.pase = this.mando.tiroSuelta = this.mando.cambiar = this.mando.finta = false; }

  pasoSaque(dt) {
    const r = this.reanuda, s = r.sacador, b = this.balon;
    r.t += dt;
    const tx = r.x - s.ataca * 0.4, tz = r.z;
    if (r.t > (r.tipo === 'inicio' ? 1.3 : 3.5) || (s.distA(tx, tz) < 0.4 && r.t > (r.min || 0.9))) {
      s.p.set(tx, 0, tz); s.v.set(0, 0, 0); s.yaw = s.ataca > 0 ? Math.PI / 2 : -Math.PI / 2;
      b.quieto = false; b.dueno = s; b.ultimo = s; s.conduce = 0;
      if (r.tipo === 'meta' && s.arquero) { s.sostiene = true; s.agarre = { t: 0, y: b.p.y }; }
      s.esperaPase = s.equipo === this.usuario && !this.autopiloto && !s.arquero ? 0 : 0.5;
      this.estado = 'juego';
      if (r.tipo === 'inicio') this.ev.emitir('silbato', {});
    }
  }

  // ------------------------------------------------------------ IA
  decidir(j) {
    const b = this.balon;
    if (this.manejado(j) && this.estado === 'juego') return;
    j.sprint = false; j.mira = b.p;
    if (this.estado === 'gol') { this.planFestejo(j); return; }
    if (['final', 'fintiempo'].includes(this.estado)) { j.plan = { tipo: 'quieto' }; return; }
    if (this.estado === 'juego' && b.dueno === j) { this.decidirConBalon(j); return; }
    // Balón dividido en el aire: remata de primera si está cerca del arco; si no, la baja de cabeza para un compañero
    if (this.estado === 'juego' && !b.dueno && !j.arquero && !j.accion && j.enfriar <= 0 && b.p.y > 0.7 && b.p.y < 2.2 && j.distA(b.p.x, b.p.z) < 1.3) {
      if (j.distA(j.ataca * L / 2, 0) < 17) this.tirar(j, azar(-0.9, 0.9), azar(0.5, 0.85));
      else { const m = this.mejorCompanero(j, null); if (m) this.pasar(j, m); }
      return;
    }
    if (j.arquero && !(this.estado === 'saque' && this.reanuda.sacador === j)) { j.plan = { tipo: 'arquero' }; return; }
    if (this.estado === 'saque') {
      const r = this.reanuda;
      j.plan = j === r.sacador ? { tipo: 'ir', x: r.x - j.ataca * 0.4, z: r.z } : { tipo: 'formacion' };
      if (r.tipo === 'corner' && j !== r.sacador && j.equipo === r.equipo && j.i >= 3) { j.plan = { tipo: 'ir', x: j.ataca * (L / 2 - 5.5), z: (j.i === 3 ? -2.2 : 2.2) }; j.sprint = true; return; }   // dos suben al área a buscar el centro
      j.sprint = j === r.sacador; return;
    }
    const nuestro = b.dueno ? b.dueno.equipo === j.equipo : false;
    if (this.receptor === j && !b.dueno) { j.plan = { tipo: 'balon' }; j.sprint = true; return; }
    if (nuestro) { j.plan = { tipo: 'formacion', apoyo: true }; return; }
    const orden = this.equipos[j.equipo].filter((o) => !o.arquero).sort((a, c) => a.distA(b.p.x, b.p.z) - c.distA(b.p.x, b.p.z));
    if (orden[0] === j) {
      j.plan = { tipo: 'balon' };
      const d = j.distA(b.p.x, b.p.z);
      j.sprint = d > 3;
      const cpu = j.equipo !== this.usuario || this.autopiloto;
      const ganas = cpu ? [0.08, 0.14, 0.2][this.dificultad] : 0.14;
      if (b.dueno && d < 1.5 && j.enfriar <= 0 && Math.random() < ganas) this.quitar(j);
    } else if (orden[1] === j) j.plan = { tipo: 'cubrir' };
    else j.plan = { tipo: 'formacion' };
  }

  // Festejo: el goleador corre hacia la tribuna con los brazos abiertos y los compañeros van a abrazarlo.
  planFestejo(j) {
    const g = this.goleador;
    if (j.equipo !== this.equipoGol) { j.plan = { tipo: 'quieto' }; j.pose = j.arquero ? 'triste' : null; return; }
    j.pose = 'festejo';
    if (j.arquero) { j.plan = { tipo: 'quieto' }; return; }
    j.sprint = true; j.mira = { x: j.p.x, z: W };          // al frenar, de cara a la tribuna principal
    const tg = this.t - this.tGol;
    if (j === g) {
      if (this.festejo === 'avion') { const a = tg * 1.5; j.plan = { tipo: 'ir', x: lim(g.p.x + Math.cos(a) * 4, -L / 2 + 3, L / 2 - 3), z: lim(g.p.z + 3 + Math.sin(a) * 4, -W / 2 + 3, W / 2 - 2) }; }
      else if (tg < 1.25) j.plan = { tipo: 'ir', x: j.ataca * (L / 2 - 8), z: W / 2 - 3 };
      else { j.plan = { tipo: 'quieto' }; j.sprint = false; }   // se planta (o se desliza frenando) y hace su festejo
    } else { const a = j.i * 2.1; j.plan = { tipo: 'ir', x: g.p.x + Math.cos(a) * 2.3, z: g.p.z + Math.sin(a) * 1.5 - 1.9 }; }
  }

  decidirConBalon(j) {
    if (j.sostiene) { j.plan = { tipo: 'quieto' }; if (j.conduce > 1.2) this.saqueArquero(j); return; }
    if (j.esperaPase > 0) { j.plan = { tipo: 'quieto' }; return; }
    if (j.centro) { this.centrar(j); return; }
    const gx = j.ataca * L / 2, dArco = j.distA(gx, 0), presion = this.rivalMasCerca(j);
    const d = this.datos[j.equipo];
    if (dArco < 17 && Math.abs(j.p.z) < 11 && Math.random() < 0.35 + (d.ata - 70) / 100) {
      this.tirar(j, azar(-0.9, 0.9), azar(0.45, 0.9));
    } else if (presion.d < 2.6 && Math.random() < 0.16 && this.fintar(j)) { j.plan = { tipo: 'conducir' };
    } else if ((presion.d < 2.4 && Math.random() < 0.55) || j.conduce > azar(1.6, 3.6)) {
      const m = this.mejorCompanero(j, null);
      if (m) this.pasar(j, m); else j.plan = { tipo: 'conducir' };
    } else j.plan = { tipo: 'conducir' };
  }

  seguirPlan(j, dt) {
    if (this.manejado(j) && this.estado === 'juego') return;
    const b = this.balon, plan = j.plan || { tipo: 'quieto' };
    const vel = j.sprint ? JUGADOR.sprint : JUGADOR.velocidad;
    let tx = j.p.x, tz = j.p.z, rapidez = vel;
    if (j.esperaPase > 0) {
      j.esperaPase -= dt;
      if (j.esperaPase <= 0 && b.dueno === j && !j.sostiene) { const m = this.mejorCompanero(j, null); if (m) this.pasar(j, m); }
    }
    if (b.dueno === j) j.conduce += dt;
    switch (plan.tipo) {
      case 'quieto': rapidez = 0; break;
      case 'ir': tx = plan.x; tz = plan.z; break;
      case 'balon': { const k = Math.min(0.6, j.distA(b.p.x, b.p.z) / 12); tx = b.p.x + b.v.x * k; tz = b.p.z + b.v.z * k; break; }
      case 'cubrir': {
        const ox = -j.ataca * L / 2, dx = ox - b.p.x, dz = -b.p.z, d = Math.hypot(dx, dz) || 1;
        tx = b.p.x + (dx / d) * 6; tz = b.p.z + (dz / d) * 6; rapidez = vel * 0.85; break;
      }
      case 'conducir': {
        let dx = j.ataca * L / 2 - j.p.x, dz = -j.p.z * 0.6;
        const r = this.rivalMasCerca(j);
        if (r.d < 4.5) { dx += (j.p.x - r.j.p.x) * 0.8; dz += (j.p.z - r.j.p.z) * 1.7; }
        const d = Math.hypot(dx, dz) || 1;
        tx = j.p.x + (dx / d) * 5; tz = j.p.z + (dz / d) * 5; rapidez = JUGADOR.velocidad * 0.85; break;
      }
      case 'arquero': this.planArquero(j); return;
      default: { const p = this.posicion(j, plan.apoyo); tx = p.x; tz = p.z; rapidez = vel * 0.8; }
    }
    const dx = tx - j.p.x, dz = tz - j.p.z, d = Math.hypot(dx, dz);
    if (d < 0.25 || rapidez === 0) j.quiere.set(0, 0, 0);
    else { const f = Math.min(1, d / 1.5); j.quiere.set((dx / d) * rapidez * f, 0, (dz / d) * rapidez * f); }
  }

  posicion(j, apoyo) {
    const b = this.balon, f = FORMACION[j.i], a = j.ataca;
    const tiene = b.ultimo ? b.ultimo.equipo === j.equipo : false;
    let x = a * (-L / 2 + f.x * L) + lim(b.p.x * 0.5 + a * (tiene ? 6 : -3), -14, 14);
    let z = (f.z - 0.5) * W * 0.8 + b.p.z * 0.3;
    if (apoyo) { z += Math.sin(this.t * 0.7 + j.i) * 2.5; x += a * 2; }
    if (this.estado === 'saque' && j.equipo !== this.reanuda.equipo) {
      const r = this.reanuda, dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz);
      if (d < 5) { x = r.x + (dx / (d || 1)) * 5; z = r.z + (dz / (d || 1)) * 5; }
    }
    return { x: lim(x, -L / 2 + 1, L / 2 - 1), z: lim(z, -W / 2 + 1, W / 2 - 1) };
  }

  planArquero(j) {
    const b = this.balon, lx = -j.ataca * L / 2;
    if (j.accion) return;
    if (j.sostiene) { j.quiere.set(0, 0, 0); return; }
    const dBalon = Math.hypot(b.p.x - lx, b.p.z);
    const libre = !b.dueno || b.dueno.equipo !== j.equipo;
    if (libre && dBalon < 7 && b.p.y < 1 && b.rapidez < 9 && this.masCercano(j.equipo) === j) {
      const dx = b.p.x - j.p.x, dz = b.p.z - j.p.z, d = Math.hypot(dx, dz) || 1;
      j.quiere.set((dx / d) * JUGADOR.sprint, 0, (dz / d) * JUGADOR.sprint); return;
    }
    const dx = b.p.x - lx, dz = b.p.z, d = Math.hypot(dx, dz) || 1, sale = 0.9 + Math.min(3, dBalon / 9);
    const tx = lx + (dx / d) * sale, tz = lim((dz / d) * sale, -ARCO.ancho / 2 + 0.3, ARCO.ancho / 2 - 0.3);
    const mx = tx - j.p.x, mz = tz - j.p.z, md = Math.hypot(mx, mz), rap = Math.min(JUGADOR.velocidad, md * 4);
    j.quiere.set(md > 0.05 ? (mx / md) * rap : 0, 0, md > 0.05 ? (mz / md) * rap : 0);
    j.mira = b.p;
    this.vigilarTiro(j);
  }

  vigilarTiro(j) {
    const b = this.balon, a = j.ataca;
    if (b.dueno || j.accion || (j.falla && j.falla > this.t)) return;
    if (b.v.x * -a < 6) return;
    const t = (j.p.x - b.p.x) / b.v.x;
    if (t <= 0 || t > 1.1) return;
    const z = b.p.z + b.v.z * t, y = Math.max(R, b.p.y + b.v.y * t - 0.5 * G * t * t);
    if (Math.abs(z) > ARCO.ancho / 2 + 0.8 || y > ARCO.alto + 0.5) return;
    const dz = z - j.p.z, rap = b.rapidez, arq = this.datos[j.equipo].arq;
    const cpu = j.equipo !== this.usuario || this.autopiloto;
    const bono = (arq - 80) / 120 + (cpu ? [-0.12, 0, 0.08][this.dificultad] : 0);
    const ataja = Math.random() < lim(1.0 - (rap - 12) * 0.03 - Math.abs(dz) * 0.1 + bono, 0.15, 0.95);
    if (Math.abs(dz) < 0.7 && y < 1.9) { if (!ataja) j.falla = this.t + 0.8; return; }
    const vz = lim(dz / Math.max(t, 0.28), -7.5, 7.5) * (ataja ? 1 : 0.6);
    j.accion = { tipo: 'estirada', t: 0, lado: Math.sign(dz) * -a, vz, ataja, resuelto: false };
    j.v.set(0, 0, 0);
  }

  saqueArquero(j) {
    const m = this.mejorCompanero(j, null, true);
    if (!m) return;
    const b = this.balon;
    b.dueno = null; j.sostiene = false;
    const dx = m.p.x - b.p.x, dz = m.p.z - b.p.z, d = Math.hypot(dx, dz);
    const larga = d > 18, ang = larga ? 0.6 : 0.16, v0 = larga ? Math.sqrt((G * d) / Math.sin(2 * ang)) * 1.05 : 11;
    b.v.set((dx / d) * v0 * Math.cos(ang), v0 * Math.sin(ang), (dz / d) * v0 * Math.cos(ang));
    b.ultimo = j; j.enfriar = 0.6; this.receptor = m;
    this.ev.emitir('pase', { de: j, a: m });
  }

  // ------------------------------------------------------------ usuario
  controlUsuario(dt) {
    const j = this.activo, m = this.mando, b = this.balon;
    if (!j || !this.manejado(j)) return;
    if (this.estado !== 'juego') return;                    // en saques, goles y finales los mueve la IA
    j.sprint = m.sprint;
    const vel = m.sprint ? JUGADOR.sprint : JUGADOR.velocidad;
    j.quiere.set(m.dir.x * vel, 0, m.dir.z * vel);
    j.mira = m.dir.lengthSq() < 0.01 ? b.p : null;
    const cerca = j.distA(b.p.x, b.p.z) < 1.5 && b.p.y < 2.3;
    if (m.pase) {
      if (b.dueno === j && j.centro) this.centrar(j);
      else if (b.dueno === j || (!b.dueno && cerca)) {
        const dir = m.dir.lengthSq() > 0.01 ? m.dir : new THREE.Vector3(Math.sin(j.yaw), 0, Math.cos(j.yaw));
        const c = this.mejorCompanero(j, dir);
        if (c) this.pasar(j, c);
        else this.patear(j, new THREE.Vector3(dir.x, 0, dir.z).normalize().multiplyScalar(velocidadRaso(14)), 'pase');
      } else if (b.dueno && b.dueno.equipo !== j.equipo) this.quitar(j);
    }
    if (m.tiroMantiene && (b.dueno === j || cerca || this.carga !== null)) this.carga = Math.min(1, (this.carga ?? 0) + dt / 0.85);
    if (m.tiroSuelta && this.carga !== null) {
      if (b.dueno === j || cerca) this.tirar(j, 0, this.carga, m.dir.z);
      this.carga = null;
    }
    if (m.finta && b.dueno === j) this.fintar(j, m.dir);
    if (m.cambiar) {
      const otros = this.equipos[this.usuario].filter((o) => o !== j && !o.arquero);
      this.activo = otros.reduce((a, o) => (o.distA(b.p.x, b.p.z) < a.distA(b.p.x, b.p.z) ? o : a));
      this.carga = null;
    }
  }

  cambioAutomatico() {
    const b = this.balon, eq = this.equipos[this.usuario];
    if (this.estado === 'saque') return;
    if (b.dueno && b.dueno.equipo === this.usuario && !b.dueno.arquero) { if (this.activo !== b.dueno) { this.activo = b.dueno; this.carga = null; } return; }
    if (this.receptor && this.receptor.equipo === this.usuario && !b.dueno) { this.activo = this.receptor; return; }
    if (b.dueno === this.activo) return;
    const cerca = eq.filter((o) => !o.arquero).reduce((a, o) => (o.distA(b.p.x, b.p.z) < a.distA(b.p.x, b.p.z) ? o : a));
    if (cerca !== this.activo && cerca.distA(b.p.x, b.p.z) + 3.5 < this.activo.distA(b.p.x, b.p.z)) { this.activo = cerca; this.carga = null; }
  }

  // ------------------------------------------------------------ jugadas
  pasar(j, m) {
    const b = this.balon, lleva = m.distA(b.p.x, b.p.z) / 12;
    const tx = m.p.x + m.v.x * lleva, tz = m.p.z + m.v.z * lleva;
    const dx = tx - b.p.x, dz = tz - b.p.z, d = Math.hypot(dx, dz) || 1;
    const tapado = this.bloqueo(b.p, { x: tx, z: tz }, 1 - j.equipo) > 0;
    let vel;
    if (d > 24 || (tapado && d > 11)) {
      const ang = 0.5, v0 = Math.sqrt((G * d * 0.92) / Math.sin(2 * ang)) * 1.07;
      vel = new THREE.Vector3((dx / d) * v0 * Math.cos(ang), v0 * Math.sin(ang), (dz / d) * v0 * Math.cos(ang));
    } else { const v0 = velocidadRaso(d, 6); vel = new THREE.Vector3((dx / d) * v0, 0, (dz / d) * v0); }
    if (this.patear(j, vel, 'pase')) this.receptorPendiente = m;
  }

  // lateral: -1..1 hacia un palo u otro (en coordenadas Z del mundo). fuerza: 0..1
  tirar(j, lateral, fuerza, dirZ = null) {
    const b = this.balon;
    if (dirZ !== null) lateral = lim(dirZ * 1.2, -1, 1);
    const gx = j.ataca * (L / 2 + 0.5), gz = lateral * (ARCO.ancho / 2 - 0.35);
    let dx = gx - b.p.x, dz = gz - b.p.z;
    const d = Math.hypot(dx, dz);
    const cpu = j.equipo !== this.usuario || this.autopiloto;
    const precision = (1.25 - this.datos[j.equipo].ata / 200) * (cpu ? [1.3, 1, 0.85][this.dificultad] : 1);
    const error = azar(-1, 1) * (0.025 + 0.06 * fuerza) * precision, c = Math.cos(error), s = Math.sin(error);
    [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
    const v0 = 15 + 14 * fuerza;
    const elev = ((2 + 12 * fuerza) * Math.PI) / 180 + Math.min(0.08, d / 400) + azar(-0.02, 0.02);
    const vel = new THREE.Vector3((dx / d) * v0 * Math.cos(elev), v0 * Math.sin(elev), (dz / d) * v0 * Math.cos(elev));
    this.patear(j, vel, 'tiro', fuerza, new THREE.Vector3(0, lateral * 6 * j.ataca, 0));
  }

  // Centro al área (córner): balón bombeado al punto penal para el cabezazo o la volea
  centrar(j) {
    j.centro = false;
    const b = this.balon, tx = j.ataca * (L / 2 - 5.5), tz = azar(-2.4, 2.4), dx = tx - b.p.x, dz = tz - b.p.z, d = Math.hypot(dx, dz) || 1;
    const ang = 0.62, v0 = Math.sqrt((G * d * 0.9) / Math.sin(2 * ang));
    this.patear(j, new THREE.Vector3((dx / d) * v0 * Math.cos(ang), v0 * Math.sin(ang), (dz / d) * v0 * Math.cos(ang)), 'pase');
    this.ev.emitir('centro', { j });
  }

  // La patada arranca ya; el balón sale cuando el pie llega (contacto).
  patear(j, vel, clase, fuerza = 0.4, giro = new THREE.Vector3()) {
    if (j.accion) return false;
    // Balón en el aire: de cabeza si viene alto; a media altura, volea o chilena
    const y = this.balon.p.y, estilo = this.balon.dueno === j ? null : y > 1.35 ? 'cabeza' : y > 0.6 ? (clase === 'tiro' && Math.random() < 0.45 ? 'chilena' : 'volea') : null;
    j.accion = { tipo: 'patada', t: 0, estilo, contacto: estilo === 'chilena' ? 0.2 : estilo ? 0.12 : clase === 'tiro' ? 0.16 : 0.11, fuerza: clase === 'tiro' ? 0.55 + 0.45 * fuerza : 0.35, vel, giro, clase, aplicado: false };
    j.yawPatada = Math.atan2(vel.x, vel.z);
    return true;
  }

  // Finta: bicicleta, recorte o ruleta según la situación. El rival que está encima «se la come»:
  // queda frenado un instante y no puede quitar el balón mientras dura.
  fintar(j, dir = null) {
    if (j.finta || j.accion || j.arquero || (j.fintaLista || 0) > this.t) return false;
    const r = this.rivalMasCerca(j), f = j.adelante;
    // lado: hacia donde apunta el mando si va de costado; si no, al lado contrario del rival
    let lado = dir && dir.lengthSq() > 0.01 ? Math.sign(dir.x * f.z - dir.z * f.x) * (Math.abs(dir.x * f.z - dir.z * f.x) > 0.35 ? 1 : 0) : 0;
    if (!lado) lado = r.j ? -Math.sign((r.j.p.x - j.p.x) * f.z - (r.j.p.z - j.p.z) * f.x) || 1 : (Math.random() < 0.5 ? 1 : -1);
    const tipo = r.d < 1.7 && Math.random() < 0.65 ? 'ruleta' : (j.sprint || Math.random() < 0.45) ? 'recorte' : 'bicicleta';
    j.finta = { tipo, t: 0, lado, dur: tipo === 'ruleta' ? 0.6 : tipo === 'recorte' ? 0.42 : 0.55 };
    j.fintaLista = this.t + 1.3;
    if (tipo !== 'bicicleta') { const k = tipo === 'recorte' ? 5.2 : 3.2; j.v.x += f.z * lado * k; j.v.z += -f.x * lado * k; }
    for (const o of this.equipos[1 - j.equipo]) {
      if (o.arquero || o.distA(j.p.x, j.p.z) > 3.2) continue;
      o.enfriar = Math.max(o.enfriar, 0.75); o.v.multiplyScalar(0.25); o.control = { t: 0, tipo: 'pie', lado: -lado };   // estira la pierna al lado equivocado
    }
    this.ev.emitir('finta', { j, tipo });
    return true;
  }

  // Falta: tiro libre para el que la recibió y, a veces, amarilla para el que la hizo.
  falta(j, rival) {
    const tarjeta = !j.amarilla && Math.random() < 0.5 ? 'amarilla' : null;
    if (tarjeta) j.amarilla = true;
    // El que la recibe sale despedido y cae; el que la hizo se frena y reclama que no fue nada
    const f = j.adelante, lado = Math.sign((rival.p.x - j.p.x) * f.z - (rival.p.z - j.p.z) * f.x) || 1;
    rival.accion = { tipo: 'caida', t: 0, lado }; rival.v.set(f.x * 3.2, 0, f.z * 3.2); rival.finta = null;
    j.accion = null; j.v.set(0, 0, 0); j.gesto = { tipo: 'inocente', t: 0, dur: 1.9 };
    this.reanudar('falta', rival.equipo, lim(rival.p.x, -L / 2 + 2, L / 2 - 2), lim(rival.p.z, -W / 2 + 2, W / 2 - 2), rival);
    this.reanuda.min = tarjeta ? 4.2 : 2.5; this.reanuda.t = -1.2;   // hay que dejarlo levantarse (y al árbitro, sacar la tarjeta)
    this.ev.emitir('falta', { j, rival, tarjeta });
  }

  quitar(j) {
    if (j.accion || j.enfriar > 0) return;
    const b = this.balon, dx = b.p.x - j.p.x, dz = b.p.z - j.p.z, d = Math.hypot(dx, dz) || 1;
    j.accion = { tipo: 'barrida', t: 0, resuelto: false };
    j.yaw = Math.atan2(dx, dz); j.v.set((dx / d) * 6.5, 0, (dz / d) * 6.5);
  }

  acciones(j, dt) {
    const a = j.accion, b = this.balon;
    if (!a) return;
    a.t += dt;
    if (a.tipo === 'caida') { j.v.multiplyScalar(Math.max(0, 1 - 5 * dt)); if (a.t > 2.1) j.accion = null; return; }
    if (a.tipo === 'patada') {
      if (!a.aplicado && a.t >= a.contacto) {
        a.aplicado = true;
        const f = j.adelante, px = j.p.x + f.x * 0.45, pz = j.p.z + f.z * 0.45;
        if (Math.hypot(b.p.x - px, b.p.z - pz) < (a.estilo ? 1.5 : 1.0) && b.p.y < (a.estilo ? 2.6 : 0.9) && !b.quieto) {
          if (a.estilo) this.ev.emitir('acrobacia', { j, tipo: a.estilo, clase: a.clase });
          b.dueno = null; b.p.y = Math.max(b.p.y, R + 0.01);
          b.v.copy(a.vel); b.w.copy(a.giro); b.ultimo = j; b.gol = 0; b.cruce = null;
          j.enfriar = 0.35; j.conduce = 0;
          if (a.clase === 'tiro') { this.receptor = null; this.ev.emitir('tiro', { j, rapidez: a.vel.length(), fuerza: a.fuerza }); }
          else { this.receptor = this.receptorPendiente || null; this.ev.emitir('pase', { de: j, a: this.receptor }); }
        }
        this.receptorPendiente = null;
      }
      if (a.t > a.contacto + 0.42) j.accion = null;
    } else if (a.tipo === 'estirada') {
      if (a.t < 0.55) j.p.z += a.vz * dt * (1 - a.t / 0.55) * 1.6;
      if (!a.resuelto && a.ataja && !b.dueno) {
        const lado = Math.abs(b.p.z - j.p.z), frente = Math.abs(b.p.x - j.p.x);
        if (frente < 0.8 && lado < 1.8 && b.p.y < 2.5) {
          a.resuelto = true;
          if (b.rapidez < 18 && b.p.y < 1.7) { b.dueno = j; j.sostiene = true; j.agarre = { t: 0, y: b.p.y, vuelo: true }; j.conduce = 0; b.ultimo = j; }
          else { b.v.set(-b.v.x * 0.28, azar(1.5, 3.5), Math.sign(b.p.z - j.p.z || 1) * azar(3, 6)); b.ultimo = j; j.enfriar = 0.8; }
          this.ev.emitir('atajada', { j, atrapada: j.sostiene });
        }
      }
      if (a.t > 1.6) j.accion = null;
    } else if (a.tipo === 'barrida') {
      j.v.multiplyScalar(1 - 3.2 * dt);
      if (!a.resuelto && a.t > 0.1 && a.t < 0.45) {
        const f = j.adelante, px = j.p.x + f.x * 0.7, pz = j.p.z + f.z * 0.7;
        if (Math.hypot(b.p.x - px, b.p.z - pz) < 0.9 && b.p.y < 0.5) {
          a.resuelto = true;
          const rival = b.dueno && b.dueno.equipo !== j.equipo ? b.dueno : null;
          const cpu = j.equipo !== this.usuario || this.autopiloto;
          const exito = (cpu ? 0.5 : [0.8, 0.7, 0.6][this.dificultad]) + (this.datos[j.equipo].def - 80) / 200;
          if (Math.random() < exito && !(rival && rival.finta)) {
            if (rival) rival.enfriar = 0.8;
            b.dueno = null; b.v.set(f.x * azar(3, 6) + azar(-1.5, 1.5), 0, f.z * azar(3, 6) + azar(-1.5, 1.5)); b.ultimo = j;
            this.ev.emitir('quite', { j });
          } else if (rival && this.estado === 'juego' && Math.random() < 0.5) this.falta(j, rival);   // no llegó al balón: fue al cuerpo
        }
      }
      if (a.t > 0.8) { j.accion = null; j.enfriar = 0.25; }
    }
  }

  // ------------------------------------------------------------ movimiento
  mover(j, dt) {
    const a = j.accion;
    if (a && (a.tipo === 'estirada' || a.tipo === 'barrida' || a.tipo === 'caida')) { j.p.addScaledVector(j.v, dt); this.limitar(j); return; }
    const max = (j.sprint ? JUGADOR.sprint : JUGADOR.velocidad) * j.vm;
    const q = j.quiere.clone().multiplyScalar(j.vm);
    if (q.length() > max) q.setLength(max);
    if (j === this.balon.dueno) q.multiplyScalar(0.9);
    if (a && a.tipo === 'patada') q.multiplyScalar(0.3);
    const dvx = q.x - j.v.x, dvz = q.z - j.v.z, dl = Math.hypot(dvx, dvz), acel = JUGADOR.aceleracion * dt;
    if (dl > acel) { j.v.x += (dvx / dl) * acel; j.v.z += (dvz / dl) * acel; } else { j.v.x = q.x; j.v.z = q.z; }
    j.p.addScaledVector(j.v, dt);
    this.limitar(j);
    let meta = j.yaw;
    const rap = Math.hypot(j.v.x, j.v.z);
    if (a && a.tipo === 'patada') meta = j.yawPatada;
    else if (j.arquero && j.mira && !j.sostiene) meta = Math.atan2(j.mira.x - j.p.x, j.mira.z - j.p.z);
    else if (rap > 0.8) meta = Math.atan2(j.v.x, j.v.z);
    else if (j.mira) meta = Math.atan2(j.mira.x - j.p.x, j.mira.z - j.p.z);
    const dif = ((meta - j.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const giro = JUGADOR.giro * (a && a.tipo === 'patada' ? 2.2 : 1) * dt;
    j.yaw += lim(dif, -giro, giro);
  }
  limitar(j) { j.p.x = lim(j.p.x, -L / 2 - 2.5, L / 2 + 2.5); j.p.z = lim(j.p.z, -W / 2 - 2, W / 2 + 2); }
  separar() {
    const t = this.todos;
    for (let i = 0; i < t.length; i++) for (let k = i + 1; k < t.length; k++) {
      const a = t[i], c = t[k], dx = c.p.x - a.p.x, dz = c.p.z - a.p.z, d = Math.hypot(dx, dz);
      if (d < 0.6 && d > 1e-4) { const e = (0.6 - d) / 2, nx = dx / d, nz = dz / d; a.p.x -= nx * e; a.p.z -= nz * e; c.p.x += nx * e; c.p.z += nz * e; }
    }
  }

  // ------------------------------------------------------------ conducción y posesión
  conducir() {
    const b = this.balon, j = b.dueno;
    if (!j) return;
    const f = j.adelante;
    if (j.sostiene) { b.p.set(j.p.x + f.x * 0.32, 1.1, j.p.z + f.z * 0.32); b.v.copy(j.v); b.v.y = 0; b.w.set(0, 0, 0); return; }
    const rap = Math.hypot(j.v.x, j.v.z), ade = 0.42 + 0.06 * rap;
    const tx = j.p.x + f.x * ade, tz = j.p.z + f.z * ade;
    if (Math.hypot(b.p.x - tx, b.p.z - tz) > 1.6) { b.dueno = null; return; }
    b.v.x = j.v.x + (tx - b.p.x) * 9; b.v.z = j.v.z + (tz - b.p.z) * 9;
  }

  posesion() {
    const b = this.balon;
    if (b.quieto || b.dueno) return;
    let mejor = null, md = Infinity;
    for (const j of this.todos) {
      if (j.enfriar > 0 || (j.accion && j.accion.tipo !== 'patada') || (j.falla && j.falla > this.t)) continue;
      const enArea = j.arquero && Math.abs(j.p.x) > L / 2 - AREA.largo && Math.abs(j.p.z) < AREA.ancho / 2;
      const f = j.adelante, px = j.p.x + f.x * 0.25, pz = j.p.z + f.z * 0.25;
      const d = Math.hypot(b.p.x - px, b.p.z - pz);
      const alcance = enArea ? 0.95 : JUGADOR.alcance, alto = enArea ? 2.3 : 0.62;
      if (d < alcance && b.p.y < alto) {
        const vr = Math.hypot(b.v.x - j.v.x, b.v.z - j.v.z);
        if (!enArea && vr > 17) { this.desviar(j); continue; }
        // El arquero no atrapa todo: un tiro fuerte y rasante lo saca con el pie, y uno muy fuerte al cuerpo rebota
        if (enArea && ((b.p.y < 0.4 && vr > 15) || vr > 24)) {
          const era = b.ultimo && b.ultimo.equipo !== j.equipo;
          j.control = { t: 0, tipo: b.p.y < 0.4 ? 'pie' : 'pecho', lado: Math.sign((b.p.x - j.p.x) * f.z - (b.p.z - j.p.z) * f.x) || 1 };
          this.desviar(j); if (b.p.y < 0.4) b.v.y = azar(1, 2.6);
          j.enfriar = 0.55;
          if (era) this.ev.emitir('atajada', { j, atrapada: false });
          continue;
        }
        if (d < md) { md = d; mejor = j; }
      } else if (d < 0.32 && b.p.y >= alto && b.p.y < 1.85) this.desviar(j);
    }
    if (!mejor) return;
    const enArea = mejor.arquero && Math.abs(mejor.p.x) > L / 2 - AREA.largo;
    const eraTiro = b.ultimo && b.ultimo.equipo !== mejor.equipo && b.rapidez > 12;
    b.dueno = mejor; mejor.conduce = 0;
    if (enArea) { mejor.sostiene = true; mejor.agarre = { t: 0, y: b.p.y }; if (eraTiro) this.ev.emitir('atajada', { j: mejor, atrapada: true }); }
    else { if (Math.hypot(b.v.x - mejor.v.x, b.v.z - mejor.v.z) > 6) mejor.control = { t: 0, tipo: b.p.y > 0.3 ? 'muslo' : 'toque', lado: -1 }; b.v.x = mejor.v.x; b.v.z = mejor.v.z; if (b.p.y > R + 0.05) b.v.y = Math.min(b.v.y, 0); }
    b.ultimo = mejor;
    if (this.receptor === mejor || (this.receptor && this.receptor.equipo !== mejor.equipo)) this.receptor = null;
  }

  desviar(j) {
    const b = this.balon, dx = b.p.x - j.p.x, dz = b.p.z - j.p.z, d = Math.hypot(dx, dz) || 1;
    const nx = dx / d, nz = dz / d, vn = b.v.x * nx + b.v.z * nz;
    if (vn < 0) { b.v.x -= 1.35 * vn * nx; b.v.z -= 1.35 * vn * nz; b.v.multiplyScalar(0.6); b.ultimo = j; }
  }

  // ------------------------------------------------------------ reglas
  reglas() {
    const b = this.balon;
    if (b.gol && Math.abs(b.p.x) > L / 2 + R) {
      const equipo = b.gol > 0 ? 0 : 1;
      this.marcador[equipo]++;
      this.estado = 'gol'; this.tGol = this.t; this.equipoGol = equipo;
      const otros = FESTEJOS.filter((f) => f !== this.festejo); this.festejo = otros[Math.floor(Math.random() * otros.length)];   // nunca el mismo dos veces seguidas
      b.dueno = null; this.receptor = null;
      this.goleador = b.ultimo && b.ultimo.equipo === equipo && !b.ultimo.arquero ? b.ultimo : this.equipos[equipo][4];
      for (const j of this.todos) { j.sostiene = false; j.piensa = 0; }
      this.ev.emitir('gol', { equipo, autor: b.ultimo, marcador: [...this.marcador], minuto: Math.floor(this.minuto) + 1 });
      return;
    }
    const ultimo = b.ultimo ? b.ultimo.equipo : 0;
    if (Math.abs(b.p.z) > W / 2 + R) this.reanudar('banda', 1 - ultimo, lim(b.p.x, -L / 2 + 1, L / 2 - 1), Math.sign(b.p.z) * (W / 2 - 0.2));
    else if (Math.abs(b.p.x) > L / 2 + R && !b.gol) {
      const lado = Math.sign(b.p.x), defiende = lado > 0 ? 1 : 0;
      if (ultimo === defiende) this.reanudar('corner', 1 - defiende, lado * (L / 2 - 0.4), Math.sign(b.p.z || 1) * (W / 2 - 0.4));
      else this.reanudar('meta', defiende, lado * (L / 2 - 3.5), 0);
    }
  }

  // ------------------------------------------------------------ ayudantes
  manejado(j) { return !this.autopiloto && j === this.activo && j.equipo === this.usuario && !j.arquero; }
  rivalMasCerca(j) { let m = null, md = Infinity; for (const o of this.equipos[1 - j.equipo]) { const d = o.distA(j.p.x, j.p.z); if (d < md) { md = d; m = o; } } return { j: m, d: md }; }
  masCercano(e) { const b = this.balon; return this.equipos[e].reduce((a, o) => (o.distA(b.p.x, b.p.z) < a.distA(b.p.x, b.p.z) ? o : a)); }
  bloqueo(a, c, rival) {
    let n = 0; const dx = c.x - a.x, dz = c.z - a.z, l2 = dx * dx + dz * dz || 1;
    for (const o of this.equipos[rival]) { const t = lim(((o.p.x - a.x) * dx + (o.p.z - a.z) * dz) / l2, 0, 1); if (Math.hypot(a.x + dx * t - o.p.x, a.z + dz * t - o.p.z) < 1.3) n++; }
    return n;
  }
  mejorCompanero(j, dir, desdeArquero = false) {
    let mejor = null, ms = -Infinity;
    for (const m of this.equipos[j.equipo]) {
      if (m === j || m.arquero) continue;
      const dx = m.p.x - j.p.x, dz = m.p.z - j.p.z, d = Math.hypot(dx, dz);
      if (d < 3.5 || d > (desdeArquero ? 42 : 30)) continue;
      let s;
      if (dir) {
        const cos = (dx * dir.x + dz * dir.z) / (d * (Math.hypot(dir.x, dir.z) || 1));
        if (cos < 0.5) continue;
        s = cos * 3 - d / 30 - this.bloqueo(j.p, m.p, 1 - j.equipo) * 0.6;
      } else {
        s = (m.p.x - j.p.x) * j.ataca * 0.06 + Math.min(6, this.rivalMasCerca(m).d) * 0.35 - this.bloqueo(j.p, m.p, 1 - j.equipo) * 1.5 - d / 40 + Math.random() * 0.5;
      }
      if (s > ms) { ms = s; mejor = m; }
    }
    return mejor;
  }

  // ------------------------------------------------------------ dibujo
  // Sin mapa de sombras, cada jugador lleva una sombra redonda: casi gratis y evita que «floten».
  sombrasSimples(si) { this.sombras.visible = si; }

  actualizarVisual(dt) {

    for (const j of this.todos) {
      const c = j.cuerpo;
      c.raiz.position.set(j.p.x, 0, j.p.z); c.raiz.rotation.y = j.yaw;
      if (j.agarre) { if (j.sostiene) j.agarre.t += dt; else j.agarre = null; }
      if (j.control && (j.control.t += dt) > 0.36) j.control = null;
      if (j.gesto && (j.gesto.t += dt) > j.gesto.dur) j.gesto = null;
      if (j.finta && ((j.finta.t += dt) > j.finta.dur || this.balon.dueno !== j)) j.finta = null;
      animarJugador(c, { dt, gesto: j.gesto, finta: j.finta, agita: !!this.tanda && this.tanda.arquero === j && ['apuntar', 'carrera'].includes(this.tanda.fase), festejo: this.estado === 'gol' && j === this.goleador ? { tipo: this.festejo, t: this.t - this.tGol } : null, agarre: j.agarre, control: j.control, vel: Math.hypot(j.v.x, j.v.z), accion: j.accion, arquero: j.arquero && (!this.tanda || this.tanda.arquero === j), sostiene: j.sostiene, pose: j.pose });   // en la tanda, solo el arquero de turno está en guardia
    }
    const b = this.balon, m = this.balon3d;
    const ag = b.dueno?.sostiene ? b.dueno.agarre : null;
    if (ag && !ag.desde) ag.desde = m.position.clone();   // dónde estaba el balón al atraparlo: de ahí viaja a los guantes, sin saltos
    m.position.copy(b.p);
    const q = b.dueno;
    if (q && q.sostiene) {                            // atrapado: el balón va entre los guantes, no pegado al pecho
      const c = q.cuerpo; c.raiz.updateMatrixWorld(true);
      const mi = c.brazos[1].codo.localToWorld(MANO.set(0, -0.27, 0.05)), md = c.brazos[-1].codo.localToWorld(MANO2.set(0, -0.27, 0.05));
      m.position.addVectors(mi, md).multiplyScalar(0.5);
      if (ag) { const k = Math.min(1, ag.t / (ag.vuelo ? 0.12 : 0.2)); m.position.lerpVectors(ag.desde, m.position, k * k * (3 - 2 * k)); }
      if (m.position.y < 0.12) m.position.y = 0.12;
    }
    const w = b.w.length();
    if (w > 0.01) m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(b.w.clone().divideScalar(w), w * dt));
    if (dt > 0) {                                     // la estela aparece arriba de ~65 km/h y se afina hacia atrás
      const libre = !b.dueno && !b.quieto;
      this.fuego += ((libre ? lim((b.rapidez - 17) / 9, 0, 1) : 0) - this.fuego) * Math.min(1, dt * 10);
      this.rastro.unshift(m.position.clone()); if (this.rastro.length > 18) this.rastro.pop();
      for (let i = 0; i < 18; i++) {
        const q = this.rastro[i] || m.position, e = this.fuego * 0.115 * (1 - i / 18);
        MAT.makeScale(e, e, e).setPosition(q.x, q.y, q.z); this.estela.setMatrixAt(i, MAT);
      }
      this.estela.instanceMatrix.needsUpdate = true; this.estela.visible = this.fuego > 0.02;
    }
    if (this.sombras.visible) {                       // sombras redondas (modo ligero)
      const s = this.sombras.children;
      this.todos.forEach((j, i) => s[i].position.set(j.p.x, 0.025, j.p.z));
      const sb = s[s.length - 1], k = Math.max(0.25, 1 - b.p.y * 0.12);
      sb.position.set(b.p.x, 0.026, b.p.z); sb.scale.setScalar(0.38 * k);
    }
    const a = this.activo;
    this.marca.visible = !!a && !this.autopiloto && !['final', 'gol'].includes(this.estado) && !this.tanda;
    if (a) { this.marca.position.set(a.p.x, 0.03, a.p.z); this.marca.rotation.y = a.yaw; }
  }
}

function crearSombras(escena, n) {
  const g = new THREE.Group(), geo = new THREE.CircleGeometry(0.5, 20);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.3, depthWrite: false });
  for (let i = 0; i < n; i++) { const s = new THREE.Mesh(geo, m); s.scale.set(0.95, 1, 0.95); s.renderOrder = 1; g.add(s); }
  g.visible = false;
  escena.add(g);
  return g;
}

function crearMarca(escena) {
  const s = new THREE.Shape();
  s.moveTo(0, 0.95); s.lineTo(0.42, 0.55); s.lineTo(0.3, 0.45); s.lineTo(0, 0.74); s.lineTo(-0.3, 0.45); s.lineTo(-0.42, 0.55); s.closePath();
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.scale(1, 1, -1);
  const anillo = new THREE.RingGeometry(0.42, 0.52, 32); anillo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#f2c14e', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  m.add(new THREE.Mesh(anillo, m.material));
  // Flecha sobre la cabeza del jugador que controlas
  const flecha = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 4), new THREE.MeshBasicMaterial({ color: '#f2c14e' }));
  flecha.rotation.x = Math.PI; flecha.position.y = 2.25; m.add(flecha);
  m.renderOrder = 2;
  escena.add(m);
  return m;
}
