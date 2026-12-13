// penales.js — Tanda de penales: 5 por lado y muerte súbita, todos al arco del tifo (+X).
//
// Fases de cada penal:  anuncio (Pragmatic y Holistec) → apuntar (retícula + carga) →
// carrera → patada → vuelo → resultado (estadísticas Benchips).
// Si pateas tú: ← → mueve la retícula, K se mantiene para cargar y se suelta para patear.
// Mucha potencia = el balón sube: con la barra al tope se va por arriba, como Baggio en 1994.
// Si atajas tú: ← → elige el lado al que se tira el arquero (Espacio: quedarse al medio).
//
// libre: true convierte la tanda en tiros libres: el balón sale de un punto distinto cada vez
// (14 a 19 m del arco) y dos rivales forman barrera tapando el primer palo.
//
// guion (opcional, para el homenaje a Baggio): { tirador, auto, forzar: { z, y, fuerza }, buzo, lento }

import * as THREE from 'three';
import { CAMPO, ARCO, PUNTO_PENAL, BALON } from '../config.js';
import { velocidadHacia } from '../motor/fisica.js';

const L = CAMPO.largo, R = BALON.radio;
const ORDEN = [4, 3, 1, 2, 0];                 // quién patea: delantero, volante, defensas, arquero
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const azar = (a, b) => a + Math.random() * (b - a);

// Altura a la que llega el balón según la potencia (0..1)
export const alturaPorPotencia = (f) => 0.25 + 1.45 * f * f + (f > 0.88 ? (f - 0.88) * 14 : 0);

export class Tanda {
  constructor(partido, { primero = 0, previos = null, guion = null, libre = false } = {}) {
    this.libre = libre; this.barrera = []; this.origen = null;
    this.p = partido; this.ev = partido.ev;
    this.tiros = previos ? [previos[0].map((g) => historico(g)), previos[1].map((g) => historico(g))] : [[], []];
    this.primero = primero; this.guion = guion;
    this.carga = null; this.tirador = null; this.arquero = null;
    this.ganador = null;
    partido.tanda = this; partido.estado = 'penales'; partido.carga = null;
    this.reticula = crearReticula(partido.escena);
    this.ev.emitir('tandaInicio', { tiros: this.tiros });
    this.preparar();
  }

  terminar() { this.p.escena.remove(this.reticula); }

  get siguienteEquipo() {
    const [a, b] = this.tiros;
    if (a.length === b.length) return this.primero;
    return a.length < b.length ? 0 : 1;
  }

  preparar() {
    const p = this.p, b = p.balon, eq = this.siguienteEquipo;
    const n = this.tiros[eq].length;
    const g = this.guion && !this.guion.usado && eq === (this.guion.equipo ?? 0) ? this.guion : null;
    this.actual = g;
    const s = p.equipos[eq][g?.tirador ?? ORDEN[n % 5]], k = p.equipos[1 - eq][0];
    this.tirador = s; this.arquero = k; this.equipo = eq;
    let xs = L / 2 - PUNTO_PENAL, zs = 0;
    this.barrera = []; this.origen = null; this.enBarrera = false;
    if (this.libre) {                                     // punto del tiro libre: alterna de lado
      const t = this.tiros[0].length + this.tiros[1].length;
      xs = L / 2 - azar(14, 19); zs = (t % 2 ? -1 : 1) * azar(2, 7.5);
      this.origen = new THREE.Vector3(xs, 0, zs);
    }
    b.colocar(xs, zs); b.quieto = false; b.dueno = null; b.ultimo = null;
    let fila = [0, 0];
    for (const j of p.todos) {
      j.accion = null; j.sostiene = false; j.v.set(0, 0, 0); j.quiere.set(0, 0, 0); j.enfriar = 0; j.sprint = false;
      if (j.pose !== 'festejo' || this.tiros[0].length + this.tiros[1].length === 0) j.pose = null;
      if (j === s || j === k) continue;
      const i = fila[j.equipo]++;
      j.p.set(-1.2 + j.equipo * 2.4 + (i % 2) * 0.3, 0, (i - 2) * 1.25 + (j.equipo ? 0.6 : 0));
      j.yaw = Math.PI / 2; j.mira = b.p;
    }
    for (const j of p.todos) j.pose = null;
    const atras = this.libre ? 4.4 : 3.2, costado = this.libre ? 1.7 : 1.3;   // carrera en diagonal, más larga en el tiro libre
    s.p.set(xs - atras, 0, zs - costado); s.yaw = Math.atan2(atras, costado); s.mira = b.p;
    if (this.libre) {                                     // barrera a 5,5 m, sobre la línea balón → primer palo
      const lado = Math.sign(zs) || 1, gx = L / 2 - xs, gz = lado * 1.35 - zs, gd = Math.hypot(gx, gz);
      const ux = gx / gd, uz = gz / gd;
      this.barrera = [p.equipos[1 - eq][1], p.equipos[1 - eq][2]];
      this.barrera.forEach((j, i) => { j.p.set(xs + ux * 5.5 - uz * (i - 0.5) * 0.62, 0, zs + uz * 5.5 + ux * (i - 0.5) * 0.62); j.yaw = Math.atan2(-ux, -uz); j.mira = b.p; });
      this.primerPalo = lado;
    }
    k.p.set(L / 2 - 0.25, 0, 0); k.yaw = -Math.PI / 2; k.mira = b.p;
    p.activo = s; p.foco = s; this.reticula.visible = false;
    this.fase = 'anuncio'; this.t = 0; this.apunta = 0; this.buzo = 0; this.carga = null; this.poste = false; this.tLinea = null; this.atajado = false;
    this.ev.emitir('penalPrepara', { equipo: eq, tirador: s, numero: n + 1, guion: g });
  }

  get usuarioTira() { return this.tirador.equipo === this.p.usuario && !this.p.autopiloto && !this.actual?.auto; }
  get usuarioAtaja() { return this.arquero.equipo === this.p.usuario && !this.p.autopiloto; }

  paso(dt) {
    const p = this.p, b = p.balon, m = p.mando, s = this.tirador, k = this.arquero;
    this.t += dt;
    for (const j of p.todos) {
      j.enfriar = Math.max(0, j.enfriar - dt);
      if (j !== s && j !== k) { j.quiere.set(0, 0, 0); j.mira = b.p; }
      if (this.fase === 'fin' && j.equipo === this.ganador && !j.arquero) {     // los campeones corren a abrazar a su arquero
        const a = p.equipos[this.ganador][0], dx = a.p.x - j.p.x, dz = a.p.z - j.p.z, d = Math.hypot(dx, dz);
        if (d > 1.3) { j.quiere.set((dx / d) * 6.5, 0, (dz / d) * 6.5); j.sprint = true; } else j.quiere.set(0, 0, 0);
      }
    }
    if (!k.accion && this.fase !== 'resultado' && this.fase !== 'fin') {   // el arquero se mueve sobre la línea
      const tz = Math.sin(this.t * 2.1) * 0.35;
      k.quiere.set((L / 2 - 0.25 - k.p.x) * 4, 0, (tz - k.p.z) * 4); k.mira = b.p;
    }
    if (this.usuarioAtaja && ['apuntar', 'carrera'].includes(this.fase)) {
      if (Math.abs(m.dir.z) > 0.3) this.buzo = Math.sign(m.dir.z);
      if (m.pase) this.buzo = 0;
    }

    switch (this.fase) {
      case 'anuncio':
        s.quiere.set(0, 0, 0);
        if (this.t > (this.actual ? 3.4 : 2.4)) { this.fase = 'apuntar'; this.t = 0; }
        break;
      case 'apuntar': {
        s.quiere.set(0, 0, 0);
        if (this.usuarioTira) {
          this.apunta = lim(this.apunta + m.dir.z * dt * 1.7, -1, 1);
          if (m.tiroMantiene) this.carga = Math.min(1, (this.carga ?? 0) + dt / 1.15);
          if ((m.tiroSuelta && this.carga !== null) || this.t > 15) this.lanzar(this.apunta, this.carga ?? 0.6);
        } else if (this.t > (this.actual ? 1.2 : azar(1.2, 1.8))) {
          const centro = Math.random() < 0.14;
          if (this.libre) this.lanzar((Math.random() < 0.88 ? -this.primerPalo : this.primerPalo) * azar(0.3, 1), azar(0.5, 0.86));
          else this.lanzar(centro ? azar(-0.25, 0.25) : (Math.random() < 0.5 ? -1 : 1) * azar(0.45, 1), azar(0.45, 0.86));
        }
        const r = this.reticula;
        r.visible = this.usuarioTira && this.fase === 'apuntar';
        r.position.set(L / 2 + 0.03, Math.min(alturaPorPotencia(this.carga ?? 0.55), 3.2), this.apunta * (ARCO.ancho / 2 - 0.3));
        r.material.color.set(alturaPorPotencia(this.carga ?? 0.55) > ARCO.alto - 0.1 ? '#ef4f4f' : '#f2c14e');
        break;
      }
      case 'carrera': {
        const tx = b.p.x - 0.42, tz = b.p.z - (this.libre ? 0.05 : 0), dx = tx - s.p.x, dz = tz - s.p.z, d = Math.hypot(dx, dz);
        // Un instante quieto mirando el arco, pasos cortos y aceleración hasta el balón
        const PAUSA = 0.5;
        if (this.t < PAUSA) { s.quiere.set(0, 0, 0); s.sprint = false; s.pose = 'saltito'; break; }
        if (s.pose === 'saltito') s.pose = null;
        if (d < 0.3 || this.t > 3.4) {
          s.p.set(tx, 0, tz); s.v.set(0, 0, 0); s.quiere.set(0, 0, 0); s.yaw = Math.PI / 2; s.sprint = false;
          this.patear();
        } else {
          const k = Math.min(1, (this.t - PAUSA) / 0.8), vel = 2.2 + 4.3 * k * k;
          s.sprint = k > 0.6; s.quiere.set((dx / d) * vel, 0, (dz / d) * vel);
        }
        break;
      }
      case 'patada':
        if (b.ultimo === s) { this.fase = 'vuelo'; this.t = 0; }
        else if (this.t > 0.5) { b.v.copy(this.vel); b.w.copy(this.giro); b.ultimo = s; this.fase = 'vuelo'; this.t = 0; }
        break;
      case 'vuelo':
        if (b.cruce && this.tLinea === null) this.tLinea = this.t;
        if (k.sostiene || k.accion?.resuelto) this.atajado = true;
        for (const j of this.barrera) {                   // el balón pega en la barrera
          if (!this.enBarrera && b.p.y < 1.85 && Math.hypot(b.p.x - j.p.x, b.p.z - j.p.z) < 0.4) {
            this.enBarrera = true; b.v.set(-b.v.x * 0.25, azar(1, 3), azar(-4, 4)); b.w.set(0, 0, 0); this.ev.emitir('poste', {});
          }
        }
        if (b.gol === 1 && b.p.x > L / 2 + R) this.resolver(true);
        else if (this.t > (this.libre ? 3 : 2.4) || ((this.atajado || this.enBarrera) && this.t > 1.1)) this.resolver(false);
        break;
      case 'resultado':
        if (this.t > (this.actual ? 6 : 2.6)) this.siguiente();
        break;
    }

    for (const j of p.todos) p.mover(j, dt);
    p.separar();
    for (const j of p.todos) p.acciones(j, dt);
    p.conducir();
    for (const ch of b.paso(dt)) { if (ch === 'poste') this.poste = true; this.ev.emitir(ch, {}); }
    if (this.fase !== 'vuelo' && this.fase !== 'patada' && b.dueno === null && this.fase !== 'resultado' && this.fase !== 'fin') { /* balón quieto en el punto */ }
  }

  lanzar(lateral, fuerza) {
    this.tiro = { lateral, fuerza };
    this.fase = 'carrera'; this.t = 0; this.reticula.visible = false; this.carga = null;
  }

  patear() {
    const p = this.p, b = p.balon, s = this.tirador, k = this.arquero, g = this.actual;
    let { lateral, fuerza: f } = this.tiro;
    let zt = lateral * (ARCO.ancho / 2 - 0.3), yt = alturaPorPotencia(f);
    const err = (0.12 + 0.55 * f) * (1.2 - p.datos[s.equipo].ata / 200);
    zt += azar(-1, 1) * err * 0.7; yt += azar(-1, 1) * 0.15 * f;
    if (g?.forzar) { zt = g.forzar.z; yt = g.forzar.y; f = g.forzar.fuerza; }
    yt = Math.max(R, yt);
    const v0 = this.libre ? 19 + 9 * f : 17 + 13 * f, d = L / 2 - b.p.x, T = d / v0;
    this.vel = velocidadHacia(d, yt - R, zt - b.p.z, T);
    this.giro = new THREE.Vector3(0, -lateral * 3, 0);
    this.objetivo = { z: zt, y: yt };
    this.fuerza = f;
    p.patear(s, this.vel, 'tiro', f, this.giro);
    this.fase = 'patada'; this.t = 0;

    // El arquero elige su lado en el momento de la patada
    let lado;
    if (g && g.buzo !== undefined) lado = g.buzo;
    else if (this.usuarioAtaja) lado = this.buzo;
    else {
      const lee = (p.datos[k.equipo].arq - 60) / 160;
      if (Math.random() < 0.22 + lee) lado = Math.abs(zt) > 0.7 ? Math.sign(zt) : 0;
      else { const r = Math.random(); lado = r < 0.42 ? -1 : r < 0.58 ? 0 : 1; }
    }
    const acierta = (lado === 0 && Math.abs(zt) < 1.0) || (lado !== 0 && Math.sign(zt) === lado && Math.abs(zt) >= 0.45);
    const alcanza = yt < 2.3 && Math.abs(zt) < ARCO.ancho / 2 + 0.2;
    const prob = 0.8 + (p.datos[k.equipo].arq - 80) / 100 - (v0 - 23) * 0.025 - (Math.abs(zt) > 1.9 ? 0.25 : 0) - (yt > 1.6 ? 0.15 : 0);
    const ataja = !g?.forzar && acierta && alcanza && Math.random() < prob;
    this.ladoArquero = lado;
    const vz = lado === 0 ? 0 : lim(acierta ? zt / 0.44 : lado * 2.1 / 0.44, -7.5, 7.5);
    setTimeout(() => {
      if (this.arquero !== k) return;
      k.accion = { tipo: 'estirada', t: 0, lado: lado || 0.001, vz, ataja, resuelto: false };
      k.v.set(0, 0, 0);
    }, this.libre ? Math.max(120, (T - 0.5) * 1000) : 120);
    this.ev.emitir('penalPatada', { guion: g, fuerza: f, kmh: Math.round(this.vel.length() * 3.6) });
  }

  resolver(gol) {
    const p = this.p, b = p.balon, s = this.tirador, k = this.arquero, c = b.cruce, o = this.objetivo;
    const atajado = !gol && this.atajado;
    const resultado = gol ? '¡GOL!' : this.enBarrera ? 'EN LA BARRERA' : atajado ? 'ATAJADO' : this.poste ? 'AL PALO' : (c && c.y >= ARCO.alto) || o.y > ARCO.alto + 0.2 ? 'POR ARRIBA' : 'AFUERA';
    const dir = o.z > 0.8 ? 'Derecha' : o.z < -0.8 ? 'Izquierda' : 'Centro';
    const alto = o.y > 1.4 ? ' arriba' : o.y < 0.6 ? ' rasante' : ' a media altura';
    const registro = {
      equipo: this.equipo, gol, resultado, kmh: Math.round(this.vel.length() * 3.6),
      direccion: dir + alto,
      altura: c ? `${c.y.toFixed(2)} m` : `${o.y.toFixed(2)} m`,
      tiempo: this.tLinea !== null ? `${(this.tLinea).toFixed(2)} s` : '—',
      arquero: this.ladoArquero === 0 ? 'Se quedó al medio' : this.ladoArquero === Math.sign(o.z) ? 'Adivinó el lado' : 'Se tiró al otro lado',
      potencia: Math.round(this.fuerza * 100),
      tirador: s, numero: s.cuerpo ? undefined : undefined,
    };
    this.tiros[this.equipo].push(registro);
    if (this.actual) this.actual.usado = true;
    s.pose = gol ? 'festejo' : 'triste';
    if (!gol) k.pose = 'festejo';
    this.ultimo = registro;
    this.fase = 'resultado'; this.t = 0;
    this.ev.emitir('penal', { registro, tiros: this.tiros, equipo: this.equipo, guion: this.actual });
  }

  decidido() {
    const [a, b] = this.tiros, ga = a.filter((x) => x.gol).length, gb = b.filter((x) => x.gol).length;
    if (a.length <= 5 && b.length <= 5) {
      if (ga + (5 - a.length) < gb) return 1;
      if (gb + (5 - b.length) < ga) return 0;
      if (a.length === 5 && b.length === 5 && ga !== gb) return ga > gb ? 0 : 1;
      return null;
    }
    if (a.length === b.length && ga !== gb) return ga > gb ? 0 : 1;
    return null;
  }

  siguiente() {
    const gan = this.decidido();
    if (gan === null) { this.preparar(); return; }
    const p = this.p;
    this.ganador = gan; this.fase = 'fin'; this.t = 0;
    p.penales = this.tiros.map((t) => t.filter((x) => x.gol).length);
    p.ganadorPenales = gan;
    p.estado = 'final';
    for (const j of p.todos) j.pose = j.equipo === gan ? 'festejo' : 'triste';
    this.ev.emitir('final', { marcador: [...p.marcador], penales: p.penales, ganador: gan });
  }
}

function historico(gol) { return { gol, resultado: gol ? '¡GOL!' : 'FALLÓ', kmh: 0, direccion: '—', altura: '—', tiempo: '—', arquero: '—', potencia: 0, historico: true }; }

function crearReticula(escena) {
  const g = new THREE.RingGeometry(0.2, 0.28, 32);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#f2c14e', transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide }));
  const cruz = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), m.material); m.add(cruz);
  m.rotation.y = -Math.PI / 2; m.renderOrder = 5; m.visible = false;
  escena.add(m);
  return m;
}
