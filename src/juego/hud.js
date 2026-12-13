// hud.js — Todo lo que va encima del 3D (HTML: más nítido y fácil de estilizar).
// Marcador PJG System + reloj, anuncio de gol, cámara, clima, potencia, avisos,
// puntos de la tanda de penales, anuncio del penal y el panel Benchips de estadísticas.

import * as THREE from 'three';
import { VISTAS } from '../motor/camaras.js';
import { pintarLogos } from '../mundo/logos.js';

const SALIDAS = { banda: 'Saque de banda', corner: 'Tiro de esquina', meta: 'Saque de meta' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function crearHud(raiz, { partido, director, eventos }) {
  raiz.innerHTML = `
    <div class="marcador" id="marcador">
      <div class="pjg"><img data-logo="pjg" alt="PJG System"></div>
      <div class="fila">
        <span class="eq"><i id="c0"></i><b id="n0"></b></span>
        <span class="goles" id="goles">0 - 0</span>
        <span class="eq"><b id="n1"></b><i id="c1"></i></span>
        <span class="reloj" id="reloj">00:00</span>
      </div>
      <div class="penales" id="penales"></div>
      <div class="anuncio-gol" id="anuncioGol"></div>
    </div>
    <div class="estado"><span id="etapa" class="pill oro"></span><span id="cam" class="pill"></span><span id="clima" class="pill"></span></div>
    <div class="marco-pip" id="pip"><span>Cámara chica · <b id="pipNombre"></b></span></div>
    <div class="potencia" id="potencia"><div></div></div>
    <div class="aviso" id="aviso"></div>
    <div class="penal-banner" id="penalBanner">
      <small>EL PENAL ES PRESENTADO POR</small>
      <div class="marcas"><img data-logo="pragmatic" alt="Pragmatic"><em>&amp;</em><img data-logo="holistec" alt="Holistec"></div>
      <b id="penalQuien"></b>
    </div>
    <aside class="benchips" id="benchips"></aside>
    <div class="ayuda" id="ayuda"></div>`;
  const $ = (id) => raiz.querySelector('#' + id);
  pintarLogos(raiz);
  const el = { goles: $('goles'), reloj: $('reloj'), cam: $('cam'), clima: $('clima'), etapa: $('etapa'), pot: $('potencia'), aviso: $('aviso'),
    anuncio: $('anuncioGol'), penales: $('penales'), banner: $('penalBanner'), quien: $('penalQuien'), bench: $('benchips'), ayuda: $('ayuda'), pip: $('pip'), pipNombre: $('pipNombre') };
  let avisoHasta = 0, anuncioHasta = 0, bannerHasta = 0;
  const hud = { etapa: '', clima: 'Sol', modo: 'partido' };

  hud.equipos = () => {
    for (const e of [0, 1]) { $('c' + e).style.background = partido.datos[e].camiseta; $('n' + e).textContent = partido.datos[e].corto; }
  };
  hud.avisar = (texto, clase = '', seg = 1.8) => { el.aviso.textContent = texto; el.aviso.className = 'aviso visible ' + clase; avisoHasta = performance.now() + seg * 1000; };
  hud.anunciarGol = (texto) => { el.anuncio.innerHTML = `<span>PJG SYSTEM ANUNCIA</span><b>${esc(texto)}</b>`; el.anuncio.classList.add('visible'); $('marcador').classList.add('gol'); anuncioHasta = performance.now() + 4200; };
  hud.bannerPenal = (texto, seg = 2.6) => { el.quien.textContent = texto; el.banner.classList.add('visible'); bannerHasta = performance.now() + seg * 1000; };
  hud.ayuda = (html) => { el.ayuda.innerHTML = html; el.ayuda.classList.toggle('oculta', !html); };
  hud.ayudaPartido = () => hud.ayuda('<span><kbd>WASD</kbd> mover</span><span><kbd>Shift</kbd> correr</span><span><kbd>Espacio</kbd> pase / quitar</span><span><kbd>K</kbd> mantener y soltar: tiro</span><span><kbd>Q</kbd> cambiar</span><span><kbd>C</kbd> cámara</span><span><kbd>L</kbd> clima</span><span><kbd>M</kbd> sonido</span><span><kbd>P</kbd> pausa</span>');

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
  hud.actualizar = () => {
    const ahora = performance.now();
    el.goles.textContent = `${partido.marcador[0]} - ${partido.marcador[1]}`;
    el.reloj.textContent = partido.tanda ? 'PENALES' : partido.textoReloj;
    el.cam.textContent = `Cámara · ${nombreVista(director)}`;
    el.clima.textContent = hud.clima;
    el.etapa.textContent = hud.etapa; el.etapa.style.display = hud.etapa ? '' : 'none';
    if (ahora > avisoHasta) el.aviso.classList.remove('visible');
    if (ahora > anuncioHasta) { el.anuncio.classList.remove('visible'); $('marcador').classList.remove('gol'); }
    if (ahora > bannerHasta) el.banner.classList.remove('visible');
    // Marco de la cámara chica
    const cv = director.renderer.domElement;
    const visiblePip = director.pip && director.chica !== director.activa;
    el.pip.style.display = visiblePip ? '' : 'none';
    if (visiblePip) { const q = director.rectChica(cv.clientWidth, cv.clientHeight); Object.assign(el.pip.style, { left: q.x + 'px', top: q.y + 'px', width: q.w + 'px', height: q.h + 'px' }); el.pipNombre.textContent = nombreVista(director, director.chica); }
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
