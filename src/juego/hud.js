// hud.js — Todo lo que va encima del 3D (HTML: más nítido y fácil de estilizar).
// Marcador PJG System + reloj, anuncio de gol, cámara, clima, potencia, avisos,
// puntos de la tanda de penales, anuncio del penal y el panel Benchips de estadísticas.

import * as THREE from 'three';
import { VISTAS } from '../motor/camaras.js';
import { pintarLogos } from '../mundo/logos.js';
import { escudo } from '../mundo/escudo.js';

const SALIDAS = { banda: 'Saque de banda', corner: 'Tiro de esquina', meta: 'Saque de meta', falta: 'Falta · tiro libre' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function crearHud(raiz, { partido, director, eventos }) {
  raiz.innerHTML = `
    <div class="marcador" id="marcador">
      <div class="pjg"><img data-logo="pjg" alt="PJG System"></div>
      <div class="fila">
        <span class="eq"><span class="esc" id="c0"></span><b id="n0"></b></span>
        <span class="goles" id="goles">0 - 0</span>
        <span class="eq"><b id="n1"></b><span class="esc" id="c1"></span></span>
        <span class="reloj" id="reloj">00:00</span>
      </div>
      <div class="penales" id="penales"></div>
      <div class="anuncio-gol" id="anuncioGol"></div>
    </div>
    <div class="estado"><span id="etapa" class="pill oro"></span><span id="cam" class="pill"></span><span id="clima" class="pill"></span><span id="calidad" class="pill"></span></div>
    <div class="marco-pip" id="pip"><span>Cámara chica · <b id="pipNombre"></b></span></div>
    <div class="potencia" id="potencia"><div></div></div>
    <div class="aviso" id="aviso"></div>
    <div class="penal-banner" id="penalBanner">
      <small>EL PENAL ES PRESENTADO POR</small>
      <div class="marcas"><img data-logo="pragmatic" alt="Pragmatic"><em>&amp;</em><img data-logo="holistec" alt="Holistec"></div>
      <b id="penalQuien"></b>
    </div>
    <aside class="benchips" id="benchips"></aside>
    <canvas class="radar" id="radar" width="176" height="110"></canvas>
    <div class="ayuda" id="ayuda"></div>`;
  const $ = (id) => raiz.querySelector('#' + id);
  pintarLogos(raiz);
  const el = { goles: $('goles'), reloj: $('reloj'), cam: $('cam'), clima: $('clima'), etapa: $('etapa'), pot: $('potencia'), aviso: $('aviso'),
    anuncio: $('anuncioGol'), penales: $('penales'), banner: $('penalBanner'), quien: $('penalQuien'), bench: $('benchips'), ayuda: $('ayuda'), pip: $('pip'), pipNombre: $('pipNombre') };
  let avisoHasta = 0, anuncioHasta = 0, bannerHasta = 0;
  const hud = { etapa: '', clima: 'Sol', modo: 'partido', calidad: '' };
  // Escribe en el DOM solo cuando el texto cambia (evita trabajo del navegador en cada cuadro)
  const memo = new Map();
  const poner = (nodo, texto) => { if (memo.get(nodo) !== texto) { memo.set(nodo, texto); nodo.textContent = texto; } };
  const calidadEl = $('calidad');

  hud.equipos = () => {
    for (const e of [0, 1]) { $('c' + e).innerHTML = escudo(partido.datos[e], 30); $('n' + e).textContent = partido.datos[e].corto; }
  };
  hud.avisar = (texto, clase = '', seg = 1.8) => { el.aviso.textContent = texto; el.aviso.className = 'aviso visible ' + clase; avisoHasta = performance.now() + seg * 1000; };
  hud.anunciarGol = (texto) => { el.anuncio.innerHTML = `<span>PJG SYSTEM ANUNCIA</span><b>${esc(texto)}</b>`; el.anuncio.classList.add('visible'); $('marcador').classList.add('gol'); anuncioHasta = performance.now() + 4200; };
  hud.bannerPenal = (texto, seg = 2.6) => { el.quien.textContent = texto; el.banner.classList.add('visible'); bannerHasta = performance.now() + seg * 1000; };
  hud.ayuda = (html) => { el.ayuda.innerHTML = html; el.ayuda.classList.toggle('oculta', !html); };
  hud.ayudaPartido = () => hud.ayuda('<span><kbd>WASD</kbd> mover</span><span><kbd>Shift</kbd> correr</span><span><kbd>Espacio</kbd> pase</span><span><kbd>K</kbd> tiro (mantén)</span><span><kbd>E</kbd> finta</span><span><kbd>Q</kbd> cambiar</span><span><kbd>C</kbd> cámara</span><span><kbd>V</kbd> mini</span><span><kbd>L</kbd> clima</span><span><kbd>G</kbd> gráficos</span><span><kbd>P</kbd> pausa</span>');

  // Puntos de la tanda: ● gol, ✕ fallo, ○ pendiente
  hud.tanda = (tiros) => {
    if (!tiros) { el.penales.innerHTML = ''; return; }
    const fila = (e) => {
      const n = Math.max(5, tiros[0].length, tiros[1].length);
      let h = '';
      for (let i = 0; i < n; i++) { const r = tiros[e][i]; h += `<i class="${r === undefined ? '' : r.gol ? 'si' : 'no'}"></i>`; }
      return `<div><b>${esc(partido.datos[e].corto)}</b>${h}</div>`;
    };
    el.penales.innerHTML = fila(0) + fila(1);
  };

  // Panel Benchips: estadísticas del último penal y de toda la tanda
  hud.benchips = (ultimo, tiros) => {
    if (!tiros) { el.bench.classList.remove('visible'); return; }
    const resumen = (e) => {
      const t = tiros[e], g = t.filter((x) => x.gol).length, vels = t.map((x) => x.kmh).filter((x) => x > 0);
      return `<tr><td><i style="background:${partido.datos[e].camiseta}"></i>${esc(partido.datos[e].corto)}</td><td>${g}/${t.length}</td><td>${t.length ? Math.round((g / t.length) * 100) : 0}%</td><td>${vels.length ? Math.max(...vels) : '-'}</td></tr>`;
    };
    const u = ultimo ? `
      <div class="res ${ultimo.gol ? 'si' : 'no'}">${esc(ultimo.resultado)}</div>
      <dl>
        <dt>Velocidad</dt><dd>${ultimo.kmh} km/h</dd>
        <dt>Dirección</dt><dd>${esc(ultimo.direccion)}</dd>
        <dt>Altura en la línea</dt><dd>${ultimo.altura}</dd>
        <dt>Tiempo a la línea</dt><dd>${ultimo.tiempo}</dd>
        <dt>Arquero</dt><dd>${esc(ultimo.arquero)}</dd>
        <dt>Potencia</dt><dd>${ultimo.potencia}%</dd>
      </dl>` : '<p class="vacio">Esperando el primer disparo…</p>';
    el.bench.innerHTML = `<header><b>BENCHIPS</b><span>Estadísticas del penal</span></header>${u}
      <table><thead><tr><th>Equipo</th><th>Goles</th><th>Efect.</th><th>Máx km/h</th></tr></thead><tbody>${resumen(0)}${resumen(1)}</tbody></table>`;
    el.bench.classList.add('visible');
  };

  eventos.on('gol', ({ equipo, minuto }) => { if (!partido.tanda) { hud.avisar(`¡GOL de ${partido.datos[equipo].nombre}! · ${minuto}'`, 'gol', 3.2); hud.anunciarGol(`¡GOL DE ${partido.datos[equipo].nombre.toUpperCase()}!`); } });
  eventos.on('salida', ({ tipo }) => hud.avisar(SALIDAS[tipo] || '', '', 1.3));
  eventos.on('atajada', () => { if (!partido.tanda) hud.avisar('¡Atajada!', '', 1.2); });
  eventos.on('poste', () => hud.avisar('¡Al palo!', '', 1.2));
  eventos.on('fintiempo', () => hud.avisar('Empate · ¡Se define por penales!', 'gol', 3));
  eventos.on('inicio', () => { avisoHasta = 0; el.aviso.className = 'aviso'; });

  const v = new THREE.Vector3();
  // Radar: la cancha vista desde arriba, con los 10 jugadores y el balón
  const radar = $('radar'), rx = radar.getContext('2d');
  let radarTurno = 0;
  function dibujarRadar() {
    const ver = !partido.tanda && hud.modo !== 'menu' && !document.body.classList.contains('en-repeticion');
    if (memo.get('radar') !== ver) { memo.set('radar', ver); radar.style.display = ver ? '' : 'none'; }
    if (!ver || (radarTurno++ & 1)) return;                // se redibuja un cuadro sí y otro no
    const W = radar.width, H = radar.height, m = 8, L = 56, A = 34, kx = (W - m * 2) / L, kz = (H - m * 2) / A;
    const X = (x) => m + (x + L / 2) * kx, Z = (z) => m + (z + A / 2) * kz;
    rx.clearRect(0, 0, W, H);
    rx.strokeStyle = 'rgba(255,255,255,.55)'; rx.lineWidth = 1;
    rx.strokeRect(m, m, W - m * 2, H - m * 2);
    rx.beginPath(); rx.moveTo(W / 2, m); rx.lineTo(W / 2, H - m); rx.moveTo(W / 2 + 12, H / 2); rx.arc(W / 2, H / 2, 12, 0, Math.PI * 2); rx.stroke();
    for (const s of [-1, 1]) rx.strokeRect(s < 0 ? m : W - m - 18, H / 2 - 20, 18, 40);
    for (const j of partido.todos) {
      const activo = j === partido.activo && !partido.autopiloto;
      rx.beginPath(); rx.arc(X(j.p.x), Z(j.p.z), activo ? 4.6 : 3.6, 0, Math.PI * 2);
      rx.fillStyle = partido.datos[j.equipo].camiseta; rx.fill();
      rx.lineWidth = activo ? 2 : 1; rx.strokeStyle = activo ? '#f2c14e' : j.equipo ? '#0b1220' : '#ffffff'; rx.stroke();
    }
    const b = partido.balon.p;
    rx.beginPath(); rx.arc(X(b.x), Z(b.z), 2.6, 0, Math.PI * 2); rx.fillStyle = '#fff'; rx.fill(); rx.lineWidth = 1; rx.strokeStyle = '#000'; rx.stroke();
  }

  hud.actualizar = () => {
    dibujarRadar();
    const ahora = performance.now();
    poner(el.goles, `${partido.marcador[0]} - ${partido.marcador[1]}`);
    poner(el.reloj, partido.tanda ? (partido.tanda.libre ? 'T. LIBRES' : 'PENALES') : partido.textoReloj);
    poner(el.cam, `Cámara · ${nombreVista(director)}`);
    poner(el.clima, hud.clima); poner(calidadEl, hud.calidad);
    if (memo.get('etapa') !== hud.etapa) { memo.set('etapa', hud.etapa); el.etapa.textContent = hud.etapa; el.etapa.style.display = hud.etapa ? '' : 'none'; }
    if (ahora > avisoHasta) el.aviso.classList.remove('visible');
    if (ahora > anuncioHasta) { el.anuncio.classList.remove('visible'); $('marcador').classList.remove('gol'); }
    if (ahora > bannerHasta) el.banner.classList.remove('visible');
    // Marco de la cámara chica
    const cv = director.renderer.domElement;
    const visiblePip = director.pipVisible;
    if (memo.get('pipV') !== visiblePip) { memo.set('pipV', visiblePip); el.pip.style.display = visiblePip ? '' : 'none'; }
    if (visiblePip) {
      const q = director.rectChica(cv.clientWidth, cv.clientHeight), clave = `${q.x},${q.y},${q.w}`;
      if (memo.get('pip') !== clave) { memo.set('pip', clave); Object.assign(el.pip.style, { left: q.x + 'px', top: q.y + 'px', width: q.w + 'px', height: q.h + 'px' }); }
      poner(el.pipNombre, nombreVista(director, director.chicaActiva));
    }
    // Barra de potencia sobre el jugador
    const carga = partido.tanda ? partido.tanda.carga : partido.carga;
    const j = partido.tanda ? partido.tanda.tirador : partido.activo;
    if (carga !== null && carga !== undefined && j) {
      v.set(j.p.x, 2.2, j.p.z).project(director.camara);
      el.pot.style.left = ((v.x + 1) / 2) * cv.clientWidth + 'px'; el.pot.style.top = ((1 - v.y) / 2) * cv.clientHeight + 'px';
      el.pot.firstElementChild.style.width = Math.round(carga * 100) + '%';
      el.pot.classList.add('visible');
    } else el.pot.classList.remove('visible');
  };
  hud.equipos(); hud.ayudaPartido();
  return hud;
}

function nombreVista(director, clave = director.activa) { return VISTAS[clave]?.nombre || clave; }
