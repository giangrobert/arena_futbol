// main.js — Arma la escena, el bucle de paso fijo y los modos: Copa, amistoso, penales y Baggio.

import * as THREE from 'three';
import { EQUIPOS, BAGGIO, PATROCINADORES, LOGOS } from './config.js';
import { crearEntrada } from './motor/entrada.js';
import { Director } from './motor/camaras.js';
import { crearEstadio } from './mundo/estadio.js';
import { crearClima } from './mundo/clima.js';
import { Partido } from './juego/partido.js';
import { Tanda } from './juego/penales.js';
import { crearHud } from './juego/hud.js';
import { crearSonido } from './juego/sonido.js';
import { crearNarrador } from './juego/narrador.js';
import { crearGrabador } from './juego/grabador.js';
import { Copa } from './juego/torneo.js';
import { iniciarEntrada, transicion, activarParalaje, balonesFlotantes } from './juego/transiciones.js';

// ---------------------------------------------------------------- escena
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
document.getElementById('juego').appendChild(renderer.domElement);
const escena = new THREE.Scene();
const estadio = crearEstadio(escena);

const eventos = (() => {
  const o = {};
  return { on(n, f) { (o[n] ||= []).push(f); }, emitir(n, d = {}) { for (const f of o[n] || []) f(d); } };
})();
const sonido = crearSonido();
const narrador = crearNarrador(sonido);
const clima = crearClima({ escena, renderer, sol: estadio.sol, hemi: estadio.hemi, sonido });
const partido = new Partido(escena, eventos);
const director = new Director(renderer, escena);
const hud = crearHud(document.getElementById('hud'), { partido, director, eventos });
const entrada = crearEntrada();
const grabador = crearGrabador({ renderer, partido, eventos });
const ajustar = () => renderer.setSize(innerWidth, innerHeight);
addEventListener('resize', ajustar); ajustar();

// ---------------------------------------------------------------- estado de la app
const app = { modo: 'menu', opciones: { equipo: 'con', duracion: 4, dificultad: 1, clima: 'cambia' }, copa: null, cruce: null, lento: 0, llovio: false };
const $ = (id) => document.getElementById(id);
const pantallas = ['menu', 'copa', 'resultado', 'pausa'];
function mostrar(id) { for (const p of pantallas) $(p).classList.toggle('visible', p === id); $('hud').classList.toggle('oculto', !!id && id !== 'pausa'); }
const equipo = (id) => EQUIPOS.find((e) => e.id === id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
try { Object.assign(app.opciones, JSON.parse(localStorage.getItem('arena-opciones') || '{}')); } catch {}

// Partido de fondo para el menú: la IA juega sola y la cámara gira
function fondoMenu() {
  app.modo = 'menu';
  partido.autopiloto = true;
  partido.configurar({ local: EQUIPOS[0], visita: EQUIPOS[3], duracion: 99 });
  director.pip = false; director.elegir('tv'); director.tomar('grua', 1e9);
  clima.poner(0); hud.etapa = ''; hud.tanda(null); hud.benchips(null);
  mostrar('menu');
}

function empezarPartido({ local, visita, eliminatoria = false, etapa = '' }) {
  partido.autopiloto = false;
  partido.configurar({ local, visita, duracion: app.opciones.duracion, eliminatoria, dificultad: app.opciones.dificultad });
  director.soltar(); director.elegir('tv'); director.chica = 'arco'; director.pip = true;
  app.llovio = false;
  clima.poner(app.opciones.clima === 'lluvia' ? 1 : 0);
  hud.clima = app.opciones.clima === 'lluvia' ? 'Lluvia' : 'Sol';
  hud.etapa = etapa; hud.equipos(); hud.tanda(null); hud.benchips(null); hud.ayudaPartido();
  estadio.pantalla.dibujar({ local: local.corto, visita: visita.corto, goles: [0, 0], reloj: '00:00', mensaje: etapa || 'AMISTOSO' });
  mostrar(null);
  narrador.decir('inicio', [`¡Arranca el partido! ${local.nombre} contra ${visita.nombre}.`, `Rueda la pelota en la Copa Arena. ${local.nombre} y ${visita.nombre}.`], true);
}

function empezarTanda({ local, visita, previos = null, guion = null, primero = 0, etapa = 'TANDA DE PENALES' }) {
  partido.autopiloto = false;
  partido.configurar({ local, visita, duracion: app.opciones.duracion, dificultad: app.opciones.dificultad });
  iniciarTanda({ previos, guion, primero, etapa });
  mostrar(null);
}

function iniciarTanda({ previos = null, guion = null, primero = 0, etapa = 'TANDA DE PENALES' }) {
  director.soltar(); director.elegir('penal'); director.chica = 'arco'; director.pip = true;
  new Tanda(partido, { primero, previos, guion });
  hud.etapa = etapa; hud.equipos(); hud.tanda(partido.tanda.tiros); hud.benchips(null, partido.tanda.tiros);
}

// ---------------------------------------------------------------- menú
function chips(cont, lista, clave) {
  cont.innerHTML = lista.map(([v, html]) => `<button class="chip" data-v="${v}" aria-pressed="${String(app.opciones[clave]) === String(v)}">${html}</button>`).join('');
  cont.onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    app.opciones[clave] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v;
    localStorage.setItem('arena-opciones', JSON.stringify(app.opciones));
    for (const c of cont.children) c.setAttribute('aria-pressed', c === b);
  };
}
chips($('optEquipo'), EQUIPOS.map((e) => [e.id, `<i style="background:${e.camiseta}"></i>${esc(e.nombre)}`]), 'equipo');
chips($('optDuracion'), [[2, '2 min'], [4, '4 min'], [6, '6 min']], 'duracion');
chips($('optDificultad'), [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], 'dificultad');
chips($('optClima'), [['sol', 'Sol'], ['cambia', 'Sol → lluvia'], ['lluvia', 'Lluvia']], 'clima');

$('sponsors').innerHTML = PATROCINADORES.filter((p) => p.logo).map((p) =>
  `<div class="sp ${p.fondo !== '#ffffff' ? 'oscuro' : ''}" style="background:${p.fondo};--ac:${p.acento}"><img src="${LOGOS[p.logo]}" alt="${esc(p.texto)}"></div>`).join('');

$('menu').addEventListener('click', (e) => {
  const b = e.target.closest('.modo'); if (!b) return;
  sonido.despertar();
  transicion(() => elegirModo(b.dataset.modo));
});
function elegirModo(modo) {
  const b = { dataset: { modo } };
  const mio = equipo(app.opciones.equipo);
  const rival = () => { const otros = EQUIPOS.filter((x) => x.id !== mio.id); return otros[(Math.random() * otros.length) | 0]; };
  if (b.dataset.modo === 'amistoso') { app.modo = 'amistoso'; empezarPartido({ local: mio, visita: rival(), etapa: 'AMISTOSO' }); }
  if (b.dataset.modo === 'penales') { app.modo = 'penales'; clima.poner(app.opciones.clima === 'lluvia' ? 1 : 0); empezarTanda({ local: mio, visita: rival() }); }
  if (b.dataset.modo === 'baggio') introBaggio();
  if (b.dataset.modo === 'copa') { app.modo = 'copa'; app.copa = Copa.cargar(mio.id) || new Copa(mio.id); verCopa(); }
}

// ---------------------------------------------------------------- Copa Arena
function verCopa(mensaje = '') {
  const c = app.copa; c.guardar();
  const cruce = c.proximoCruce();
  const campeon = c.campeon;
  $('copaCaja').innerHTML = `
    <h2 class="titulo" style="font-size:clamp(40px,6vw,72px)">Copa <span>Arena</span></h2>
    <p class="sub">${esc(mensaje || (campeon ? `Campeón: ${c.equipo(campeon).nombre}` : cruce ? `${c.nombreRonda()} · Tu rival: ${c.equipo(cruce.a === c.tuyo ? cruce.b : cruce.a).nombre}` : c.eliminado ? 'Quedaste eliminado. Mira cómo termina.' : ''))}</p>
    ${c.html()}
    <div class="acciones">
      ${cruce ? '<button class="btn" id="btnJugarCopa">Jugar partido</button><button class="btn sec" id="btnSimularCopa">Simular mi partido</button>' : ''}
      ${!cruce && !campeon ? '<button class="btn" id="btnSeguirCopa">Simular el resto</button>' : ''}
      ${campeon ? '<button class="btn" id="btnNuevaCopa">Nueva Copa</button>' : ''}
      <button class="btn sec" id="btnMenuCopa">Menú</button>
    </div>`;
  mostrar('copa');
  $('btnJugarCopa')?.addEventListener('click', () => transicion(() => {
    app.cruce = cruce;
    const local = c.equipo(c.tuyo), visita = c.equipo(cruce.a === c.tuyo ? cruce.b : cruce.a);
    empezarPartido({ local, visita, eliminatoria: true, etapa: c.nombreRonda().toUpperCase() });
  }));
  $('btnSimularCopa')?.addEventListener('click', () => { c.simularCruce(cruce); c.completarRonda(); verCopa(); });
  $('btnSeguirCopa')?.addEventListener('click', () => { c.simularTodo(); verCopa(); });
  $('btnNuevaCopa')?.addEventListener('click', () => { app.copa = new Copa(app.opciones.equipo); verCopa(); });
  $('btnMenuCopa')?.addEventListener('click', () => transicion(fondoMenu));
  if (campeon) {
    estadio.publico.festejar(8);
    if (campeon === c.tuyo) narrador.decir('campeon', `¡${c.equipo(campeon).nombre} es campeón de la Copa Arena! ¡Qué torneo!`, true);
  }
}

function terminarCopa() {
  const c = app.copa, cruce = app.cruce;
  const tuyoEsA = cruce.a === c.tuyo;
  const [g0, g1] = partido.marcador, pen = partido.penales;
  c.registrar(cruce, tuyoEsA ? g0 : g1, tuyoEsA ? g1 : g0, pen ? (tuyoEsA ? pen : [pen[1], pen[0]]) : null);
  c.completarRonda();
  app.cruce = null;
  const gane = c.ganadorDe(cruce) === c.tuyo;
  verCopa(gane ? (c.campeon === c.tuyo ? '¡CAMPEÓN DE LA COPA ARENA!' : '¡Pasas de ronda!') : 'Eliminado. Así sigue la Copa.');
}

// ---------------------------------------------------------------- El penal de Baggio
function introBaggio() {
  app.modo = 'baggio';
  $('resultadoCaja').innerHTML = `
    <h2 class="titulo" style="font-size:clamp(40px,7vw,86px)">El penal de <span>Baggio</span></h2>
    <p class="sub">Pasadena, 17 de julio de 1994. Final del Mundial, 0-0 después de la prórroga.<br>
    Tanda: Italia 2, Brasil 3. Último penal de Italia: el 10 tiene que anotar para seguir con vida.</p>
    <div class="acciones">
      <button class="btn" id="btnHistoria">Ver cómo fue</button>
      <button class="btn sec" id="btnCambiar">Patea tú: cambia la historia</button>
      <button class="btn sec" id="btnMenuB">Menú</button>
    </div>
    <p class="pie">Consejo: con la barra de potencia al tope, el balón se va por arriba del travesaño.</p>`;
  mostrar('resultado');
  const jugar = (historia) => {
    clima.poner(0); hud.clima = 'Sol';
    empezarTanda({
      local: BAGGIO.azul, visita: BAGGIO.amarillo, primero: 0, etapa: 'FINAL · 1994',
      previos: [[false, true, true, false], [false, true, true, true]],
      guion: { equipo: 0, tirador: 4, auto: historia, lento: true, ...(historia ? { forzar: { z: 0.3, y: 3.45, fuerza: 1 }, buzo: -1 } : {}) },
    });
    app.historia = historia;
  };
  $('btnHistoria').onclick = () => transicion(() => jugar(true));
  $('btnCambiar').onclick = () => transicion(() => jugar(false));
  $('btnMenuB').onclick = () => transicion(fondoMenu);
}

// ---------------------------------------------------------------- eventos del juego
eventos.on('tiro', ({ fuerza }) => { sonido.patada(fuerza ?? 0.8); if (!partido.tanda) narrador.decir('tiro', ['¡Remate!', '¡Dispara!', '¡Le pega al arco!']); });
eventos.on('pase', () => sonido.patada(0.25));
eventos.on('poste', () => { sonido.poste(); sonido.uy(); narrador.decir('poste', ['¡Al palo!', '¡Uy, en el poste!'], true); });
eventos.on('atajada', () => { sonido.uy(); if (!partido.tanda) narrador.decir('atajada', ['¡Qué atajada!', '¡Lo saca el arquero!'], true); if (!partido.tanda && app.modo !== 'menu') director.tomar('arco', 1.6); });
eventos.on('silbato', () => sonido.silbato());
eventos.on('salida', () => sonido.silbato());
eventos.on('gol', ({ equipo, marcador, minuto }) => {
  if (app.modo === 'menu') return;
  const d = partido.datos[equipo];
  sonido.gol(); estadio.publico.festejar(4);
  estadio.pantalla.dibujar({ gol: `${d.nombre.toUpperCase()} · ${minuto}'`, local: partido.datos[0].corto, visita: partido.datos[1].corto, goles: marcador });
  narrador.decir('gol', [`¡Gooool! ¡Gol de ${d.nombre}!`, `¡Gooool! ¡Lo grita ${d.nombre}! PJG System lo anuncia: ${marcador[0]} a ${marcador[1]}.`], true);
  director.tomar('arco', 1.6); setTimeout(() => app.modo !== 'menu' && !partido.tanda && director.tomar('grua', 2), 1600);
});
eventos.on('fintiempo', () => {
  sonido.silbato(true);
  narrador.decir('final', 'Final del tiempo reglamentario. ¡Empate! Se define desde el punto penal.', true);
  setTimeout(() => { if (partido.estado === 'fintiempo') iniciarTanda({ etapa: (hud.etapa ? hud.etapa + ' · ' : '') + 'PENALES' }); }, 3000);
});
eventos.on('final', ({ marcador, penales, ganador }) => {
  if (app.modo === 'menu') return;
  sonido.silbato(true);
  const d = partido.datos;
  const g = ganador ?? (marcador[0] > marcador[1] ? 0 : marcador[1] > marcador[0] ? 1 : null);
  if (app.modo !== 'baggio') narrador.decir('final', g === null ? 'Final del partido. Reparten puntos.' : `¡Final! Gana ${d[g].nombre}.`, !penales);
  if (g !== null) estadio.publico.festejar(5);
  hud.avisar(penales ? `${d[g].nombre} gana ${penales[g]}-${penales[1 - g]} en penales` : `Final ${marcador[0]} - ${marcador[1]}`, 'gol', 5);
  setTimeout(() => {
    transicion(() => (app.modo === 'copa' && app.cruce ? terminarCopa() : pantallaFinal(marcador, penales, g)));
  }, app.modo === 'baggio' ? 7500 : 4500);
});

function pantallaFinal(marcador, penales, g) {
  const d = partido.datos;
  const baggio = app.modo === 'baggio';
  const texto = baggio
    ? (g === 1 ? (app.historia ? 'Así fue: el balón se fue por arriba y Brasil fue campeón del mundo.' : 'La historia se repitió. Brasil campeón.') : '¡Cambiaste la historia! Italia campeona.')
    : g === null ? 'Empate.' : `Ganó ${d[g].nombre}.`;
  $('resultadoCaja').innerHTML = `
    <h2 class="titulo" style="font-size:clamp(40px,7vw,86px)">${esc(d[0].corto)} ${marcador[0]} <span>-</span> ${marcador[1]} ${esc(d[1].corto)}</h2>
    ${penales ? `<p class="sub">Penales: ${penales[0]} - ${penales[1]}</p>` : ''}
    <p class="sub">${esc(texto)}</p>
    <div class="acciones">
      <button class="btn" id="btnOtra">${baggio ? 'Patear de nuevo' : 'Otra vez'}</button>
      <button class="btn sec" id="btnMenuR">Menú</button>
    </div>`;
  mostrar('resultado');
  $('btnOtra').onclick = () => transicion(() => {
    if (baggio) return introBaggio();
    if (app.modo === 'penales') return empezarTanda({ local: d[0], visita: d[1] });
    empezarPartido({ local: d[0], visita: d[1], etapa: 'AMISTOSO' });
  });
  $('btnMenuR').onclick = () => transicion(fondoMenu);
}

// Penales: anuncio de Pragmatic y Holistec, Benchips, cámaras y cámara lenta para Baggio
eventos.on('penalPrepara', ({ equipo, tirador, numero, guion }) => {
  const d = partido.datos[equipo];
  hud.tanda(partido.tanda.tiros);
  if (guion) {
    hud.bannerPenal(`${d.nombre} · N.º 10 · el penal decisivo`, 3.4);
    director.tomar('rostro', 3.2);
    narrador.decir('baggio', 'Pasadena, mil novecientos noventa y cuatro. Final del mundo. Penal presentado por Pragmatic y Holistec. Si no anota, Brasil es campeón.', true);
  } else {
    hud.bannerPenal(`${d.nombre} · penal ${numero}`);
    narrador.decir('penal', [`Penal presentado por Pragmatic y Holistec. Patea ${d.nombre}.`, `Pragmatic y Holistec presentan el penal número ${numero} de ${d.nombre}.`], true);
  }
  hud.ayuda(partido.tanda.usuarioTira ? '<span><kbd>←</kbd> <kbd>→</kbd> apuntar</span><span><kbd>K</kbd> mantener para cargar, soltar para patear</span><span>Barra al tope = se va por arriba</span>'
    : partido.tanda.usuarioAtaja ? '<span>Ataja: <kbd>←</kbd> <kbd>→</kbd> elige el lado</span><span><kbd>Espacio</kbd> quedarse al medio</span>' : '');
  grabador.empezar();
});
eventos.on('penalPatada', ({ guion }) => {
  sonido.patada(1);
  if (guion?.lento) { app.lento = 1.6; }
});
eventos.on('penal', ({ registro, tiros, guion }) => {
  hud.tanda(tiros); hud.benchips(registro, tiros);
  const d = partido.datos[registro.equipo];
  if (registro.gol) {
    sonido.gol(); estadio.publico.festejar(3);
    hud.avisar('¡GOL!', 'gol', 2.2); hud.anunciarGol(`¡GOL DE ${d.nombre.toUpperCase()} DESDE EL PUNTO PENAL!`);
    estadio.pantalla.dibujar({ gol: `PENAL · ${d.nombre.toUpperCase()}`, local: partido.datos[0].corto, visita: partido.datos[1].corto, goles: partido.penales || tiros.map((t) => t.filter((x) => x.gol).length) });
    narrador.decir('gol', guion ? '¡Gooool! ¡Cambió la historia! ¡Italia sigue con vida!' : [`¡Gooool! ¡Adentro! ${registro.kmh} kilómetros por hora.`, `¡Gol! Lo anuncia PJG System.`], true);
  } else {
    sonido.uy();
    hud.avisar(registro.resultado, 'mal', 2.2);
    narrador.decir('atajada', guion ? '¡Se fue por arriba! ¡Se fue por arriba! ¡Brasil es campeón del mundo!' : registro.resultado === 'ATAJADO' ? '¡Lo ataja! ¡Qué arquero!' : registro.resultado === 'POR ARRIBA' ? '¡Se fue por arriba!' : '¡Afuera!', true);
  }
  if (guion) { director.tomar('rostro', 4.5); setTimeout(() => director.tomar('grua', 6), 4500); }
  setTimeout(() => grabador.terminar(registro), 500);
});

// ---------------------------------------------------------------- controles
function leerControles() {
  entrada.leerMando();
  const { x, y } = entrada.eje();
  const { adelante, derecha } = director.ejesPantalla();
  const m = partido.mando;
  m.dir.set(adelante.x * y + derecha.x * x, 0, adelante.z * y + derecha.z * x);
  m.sprint = entrada.mantiene('sprint');
  if (entrada.pulso('pase')) m.pase = true;
  m.tiroMantiene = entrada.mantiene('tiro');
  if (entrada.solto('tiro')) m.tiroSuelta = true;
  if (entrada.pulso('cambiar')) m.cambiar = true;
  if (app.modo !== 'menu') {
    if (entrada.pulso('camara')) { director.soltar(); director.siguiente(); }
    for (let i = 0; i < director.claves.length; i++) if (entrada.pulso('cam' + (i + 1))) { director.soltar(); director.elegir(director.claves[i]); }
    if (entrada.pulso('clima')) { const llueve = clima.alternar(); hud.clima = llueve ? 'Lluvia' : 'Sol'; hud.avisar(llueve ? 'Empieza a llover' : 'Sale el sol', '', 1.6); if (llueve) narrador.decir('lluvia', '¡Cambia el clima! Se larga a llover en la Arena.', true); }
    if (entrada.pulso('pausa') && !$('resultado').classList.contains('visible') && !$('copa').classList.contains('visible')) pausar(!pausado);
  }
  if (entrada.pulso('sonido')) hud.avisar(sonido.silenciar() ? 'Sonido activado' : 'Silencio', '', 1.2);
  entrada.finCuadro();
}
let pausado = false;
function pausar(si) { pausado = si; $('pausa').classList.toggle('visible', si); }
$('btnSeguir').onclick = () => pausar(false);
$('btnReiniciar').onclick = () => { pausar(false); if (app.modo === 'baggio') introBaggio(); else if (partido.tanda && app.modo === 'penales') empezarTanda({ local: partido.datos[0], visita: partido.datos[1] }); else empezarPartido({ local: partido.datos[0], visita: partido.datos[1], eliminatoria: partido.eliminatoria, etapa: hud.etapa }); };
$('btnSalir').onclick = () => transicion(() => { pausar(false); fondoMenu(); });

// ---------------------------------------------------------------- bucle de paso fijo (1/120 s)
const PASO = 1 / 120;
let acumulado = 0, antes = performance.now();
function cuadro(ahora) {
  const real = Math.min(0.1, (ahora - antes) / 1000); antes = ahora;
  leerControles();
  // Cámara lenta (penal de Baggio): el tiempo de juego va al 30 %
  app.lento = Math.max(0, app.lento - real);
  const escala = pausado ? 0 : app.lento > 0 ? 0.3 : 1;
  acumulado += real * escala;
  let n = 0;
  while (acumulado >= PASO && n < 24) { partido.paso(PASO); acumulado -= PASO; n++; }
  if (n === 24) acumulado = 0;
  const dj = real * escala;
  // Cambio de clima a mitad del partido
  if (app.modo !== 'menu' && !partido.tanda && app.opciones.clima === 'cambia' && !app.llovio && partido.minuto >= 45) {
    app.llovio = true; clima.llover(true); hud.clima = 'Lluvia';
    hud.avisar('¡Cambio de clima! Empieza a llover', '', 2.5);
    narrador.decir('lluvia', 'Atención: cambia el clima. Se nubla y empieza a llover en la Arena. La pelota va a correr más.', true);
  }
  partido.actualizarVisual(dj);
  director.actualizar(real, partido);
  clima.actualizar(real, director.camara);
  estadio.actualizar(real);
  if (app.modo !== 'menu' && !partido.tanda && partido.estado !== 'gol') estadio.pantalla.dibujar({ local: partido.datos[0].corto, visita: partido.datos[1].corto, goles: partido.marcador, reloj: partido.textoReloj, mensaje: hud.etapa || 'COPA ARENA 2026' });
  director.dibujar();
  grabador.cuadro();
  hud.actualizar();
  requestAnimationFrame(cuadro);
}

fondoMenu();
balonesFlotantes($('flotantes'), 8);
activarParalaje();
iniciarEntrada({ alEntrar() { sonido.despertar(); sonido.silbato(); sonido.ola(0.4, 3); } });
$('cargando').remove();
requestAnimationFrame((t) => { antes = t; cuadro(t); });
window.ARENA = { partido, director, clima, app, estadio, eventos, iniciarTanda };
