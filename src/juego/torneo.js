// torneo.js — Copa Arena: 8 equipos, cuartos de final, semifinal y final.
// Los partidos que no juegas se simulan con los atributos de cada equipo (goles de Poisson)
// y, si empatan, con una tanda de penales simulada. Se guarda en localStorage.

import { EQUIPOS } from '../config.js';

const RONDAS = ['Cuartos de final', 'Semifinal', 'Final'];
const CLAVE = 'arena-copa';

function poisson(l) { let k = 0, p = 1; const e = Math.exp(-l); do { k++; p *= Math.random(); } while (p > e); return k - 1; }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Copa {
  constructor(tuyo, datos = null) {
    this.tuyo = tuyo;
    if (datos) { Object.assign(this, datos); return; }
    const otros = EQUIPOS.map((e) => e.id).filter((id) => id !== tuyo).sort(() => Math.random() - 0.5);
    const ids = [tuyo, ...otros];
    // Sorteo: tú vas en el primer cruce, el resto al azar
    this.rondas = [[0, 1, 2, 3].map((i) => ({ a: ids[i * 2], b: ids[i * 2 + 1] }))];
    this.ronda = 0;
  }

  static cargar(tuyo) {
    try {
      const d = JSON.parse(localStorage.getItem(CLAVE) || 'null');
      if (d && d.tuyo === tuyo) { const c = new Copa(tuyo, d); if (!c.campeon) return c; }
    } catch {}
    return null;
  }
  guardar() { localStorage.setItem(CLAVE, JSON.stringify({ tuyo: this.tuyo, rondas: this.rondas, ronda: this.ronda })); }

  equipo(id) { return EQUIPOS.find((e) => e.id === id); }
  nombreRonda() { return RONDAS[this.ronda]; }
  get campeon() { return this.rondas[2]?.[0]?.ganador || null; }
  get eliminado() { return this.rondas.flat().some((c) => c.ganador && (c.a === this.tuyo || c.b === this.tuyo) && c.ganador !== this.tuyo); }
  ganadorDe(c) { return c.ganador; }

  proximoCruce() {
    if (this.campeon || this.eliminado) return null;
    return this.rondas[this.ronda].find((c) => !c.ganador && (c.a === this.tuyo || c.b === this.tuyo)) || null;
  }

  registrar(c, ga, gb, pen) {
    c.ga = ga; c.gb = gb;
    if (pen) { c.pa = pen[0]; c.pb = pen[1]; }
    c.ganador = ga > gb ? c.a : gb > ga ? c.b : pen && pen[0] > pen[1] ? c.a : c.b;
    this.guardar();
  }

  simularCruce(c) {
    const A = this.equipo(c.a), B = this.equipo(c.b);
    const ga = poisson(1.35 * (A.ata / B.def) * (80 / B.arq) ** 0.5), gb = poisson(1.35 * (B.ata / A.def) * (80 / A.arq) ** 0.5);
    let pen = null;
    if (ga === gb) {
      pen = [0, 0];
      const prob = (atq, arq) => 0.76 + (atq - arq) / 200;
      for (let i = 0; i < 5; i++) { pen[0] += Math.random() < prob(A.ata, B.arq); pen[1] += Math.random() < prob(B.ata, A.arq); }
      while (pen[0] === pen[1]) { pen[0] += Math.random() < 0.7; pen[1] += Math.random() < 0.7; }
    }
    this.registrar(c, ga, gb, pen);
  }

  // Simula lo que falta de la ronda (menos tu partido pendiente) y arma la siguiente si se completó
  completarRonda() {
    const r = this.rondas[this.ronda];
    for (const c of r) if (!c.ganador && !((c.a === this.tuyo || c.b === this.tuyo) && !this.eliminado)) this.simularCruce(c);
    if (r.every((c) => c.ganador) && this.ronda < 2) {
      const g = r.map((c) => c.ganador);
      this.rondas.push(g.reduce((l, id, i) => (i % 2 ? l : [...l, { a: id, b: g[i + 1] }]), []));
      this.ronda++;
    }
    this.guardar();
  }
  simularTodo() { let n = 0; while (!this.campeon && n++ < 6) { for (const c of this.rondas[this.ronda]) if (!c.ganador) this.simularCruce(c); this.completarRonda(); } }

  html() {
    const fila = (c, lado) => {
      const id = c[lado], e = this.equipo(id);
      if (!e) return '<div><span style="opacity:.4">Por definir</span></div>';
      const g = c.ganador ? (lado === 'a' ? c.ga : c.gb) : '';
      const p = c.pa !== undefined ? ` <small>(${lado === 'a' ? c.pa : c.pb})</small>` : '';
      const cls = c.ganador ? (c.ganador === id ? 'gana' : 'pierde') : '';
      return `<div class="${cls}"><i style="background:${e.camiseta}"></i>${esc(e.nombre)}${id === this.tuyo ? ' ★' : ''}<em>${g}${p}</em></div>`;
    };
    const col = (i, n) => {
      const r = this.rondas[i] || Array.from({ length: n }, () => ({}));
      return `<div class="ronda"><h5>${RONDAS[i].toUpperCase()}</h5>${r.map((c) => `<div class="cruce ${c.a === this.tuyo || c.b === this.tuyo ? 'tuyo' : ''}">${fila(c, 'a')}${fila(c, 'b')}</div>`).join('')}</div>`;
    };
    const camp = this.campeon ? this.equipo(this.campeon) : null;
    const copa = `<svg width="90" height="110" viewBox="0 0 90 110" aria-hidden="true"><path d="M20 8h50v22c0 20-12 34-25 34S20 50 20 30z" fill="#f2c14e"/><path d="M20 14H6c0 16 8 24 16 24M70 14h14c0 16-8 24-16 24" stroke="#f2c14e" stroke-width="6" fill="none"/><rect x="38" y="62" width="14" height="20" fill="#d9a536"/><rect x="24" y="82" width="42" height="12" rx="3" fill="#f2c14e"/><rect x="18" y="94" width="54" height="10" rx="3" fill="#b98a2a"/></svg>`;
    return `<div class="llave">${col(0, 4)}${col(1, 2)}${col(2, 1)}<div class="ronda"><h5>CAMPEÓN</h5><div class="trofeo">${copa}${camp ? esc(camp.nombre) : '?'}</div></div></div>`;
  }
}
