// main.js — Arma la escena, el bucle de paso fijo y los modos: Copa, amistoso, penales y Baggio.

import * as THREE from 'three';
import { EQUIPOS, BAGGIO, PATROCINADORES, LOGOS, ESTADIOS, casaDe } from './config.js';
import { crearEntrada } from './motor/entrada.js';
import { Director } from './motor/camaras.js';
import { crearEstadio, AMBIENTES } from './mundo/estadio.js';
import { crearClima } from './mundo/clima.js';
import { Partido } from './juego/partido.js';
import { Tanda } from './juego/penales.js';
import { crearHud } from './juego/hud.js';
import { crearSonido } from './juego/sonido.js';
import { crearNarrador } from './juego/narrador.js';
import { crearGrabador } from './juego/grabador.js';
import { Copa } from './juego/torneo.js';
import { crearCalidad } from './motor/calidad.js';
import { crearRepeticion } from './juego/repeticion.js';
import { presentar, cerrarPresentacion } from './juego/presentacion.js';
import { escudo } from './mundo/escudo.js';
import { crearArbitro } from './juego/arbitro.js';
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
const arbitro = crearArbitro(escena, partido);
const director = new Director(renderer, escena);
const hud = crearHud(document.getElementById('hud'), { partido, director, eventos });
const entrada = crearEntrada();
const grabador = crearGrabador({ renderer, partido, eventos, sonido });
const ajustar = () => renderer.setSize(innerWidth, innerHeight);
addEventListener('resize', ajustar); ajustar();

// ---------------------------------------------------------------- estado de la app
const app = { entrada: true, cuadros: 0, modo: 'menu', opciones: { equipo: 'con', duracion: 4, dificultad: 1, clima: 'cambia', graficos: 'auto', estadio: 'auto' }, sede: null, copa: null, cruce: null, lento: 0, llovio: false };
const $ = (id) => document.getElementById(id);
const pantallas = ['menu', 'preparar', 'copa', 'resultado', 'pausa'];
function mostrar(id) { for (const p of pantallas) $(p).classList.toggle('visible', p === id); $('hud').classList.toggle('oculto', !!id && id !== 'pausa'); if (id === 'menu' || id === 'preparar') sonido.musica('inicio'); }
const equipo = (id) => EQUIPOS.find((e) => e.id === id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
try { Object.assign(app.opciones, JSON.parse(localStorage.getItem('arena-opciones') || '{}')); } catch {}

// En el menú no hay partido: se pasean los estadios vacíos, uno tras otro, con su nombre.
function verJugadores(si) {
  for (const j of partido.todos) j.cuerpo.raiz.visible = si;
  partido.balon3d.visible = si; partido.sombras.position.y = si ? 0 : -60; partido.marca.visible &&= si;
}
const SEDES = Object.keys(ESTADIOS);
let giraSede = 0, relojSede = 0;
let compas = { pulso: 0, grave: 0, golpe: false, suena: false }, pulsoCss = 0, destello = 1;   // ritmo de la música en este cuadro
const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;
function rotuloSede() { $('menuSede').innerHTML = `<small>Estadio</small><b>${esc(app.sede.nombre)}</b><span>${esc(app.sede.ciudad)} · ${AMBIENTES[app.sede.ambiente].nombre}</span>`; }
function pasearSedes(real) {
  if (app.modo !== 'menu' || !$('menu').classList.contains('visible')) { relojSede = 0; return; }
  relojSede += real;
  // El cambio de estadio cae justo en un golpe de la música (si no suena, a los 7 segundos)
  if (!(compas.suena ? (relojSede >= 6 && compas.golpe) || relojSede >= 8 : relojSede >= 7)) return;
  relojSede = -0.45;
  const lienzo = renderer.domElement; lienzo.style.transition = 'opacity .4s'; lienzo.style.opacity = 0;
  setTimeout(() => {
    if (app.modo === 'menu' && $('menu').classList.contains('visible')) {
      giraSede = (giraSede + 1) % SEDES.length; const clave = SEDES[giraSede];
      ponerSede({ fija: clave, local: EQUIPOS.find((q) => casaDe(q.id) === clave) || null }); rotuloSede();
    }
    lienzo.style.opacity = 1;
  }, 420);
}

function fondoMenu() {
  app.modo = 'menu';
  partido.autopiloto = true; repeticion.limpiar(); cerrarPresentacion(); app.presentando = false;
  partido.configurar({ local: EQUIPOS[0], visita: EQUIPOS[3], duracion: 99 });
  director.pip = false; director.elegir('tv'); director.tomar('paseo', 1e9);
  verJugadores(false);
  giraSede = Math.max(0, SEDES.indexOf(casaDe(app.opciones.equipo))); relojSede = 0;
  ponerSede({ fija: SEDES[giraSede], local: equipo(app.opciones.equipo) }); rotuloSede();
  clima.poner(0); hud.etapa = ''; hud.tanda(null); hud.benchips(null);
  mostrar('menu');
}

// Sorteo: el árbitro lanza la moneda en el centro y se anuncia quién saca
function sortear(fin) {
  if (app.modo === 'menu' || !partido.reanuda) return fin();
  const d = partido.datos[partido.reanuda.equipo], modo = app.modo;
  arbitro.p.set(0, 0, -2.4); arbitro.v.set(0, 0, 0); arbitro.yaw = 0; arbitro.sorteo = true; arbitro.ver(true);
  partido.foco = arbitro; director.tomar('tarjeta', 2.6);
  const el = document.createElement('div'); el.id = 'sorteo';
  el.innerHTML = `<div class="moneda"><i></i></div><p><small>Sorteo</small><b>Saca ${esc(d.nombre)}</b></p>`;
  document.body.append(el); requestAnimationFrame(() => el.classList.add('entra'));
  setTimeout(() => {
    el.remove(); arbitro.sorteo = false; if (partido.foco === arbitro) partido.foco = null;
    if (app.modo === modo && app.presentando) fin();
  }, 2400);
}

function empezarPartido({ local, visita, eliminatoria = false, etapa = '', ronda = -1 }) {
  partido.autopiloto = false; repeticion.limpiar();
  partido.configurar({ local, visita, duracion: app.opciones.duracion, eliminatoria, dificultad: app.opciones.dificultad }); verJugadores(true);
  director.soltar(); director.elegir('tv'); director.chica = 'arco'; director.pip = true;
  app.llovio = false;
  const sede = ponerSede({ local, visita, ronda });
  clima.poner(app.opciones.clima === 'lluvia' ? 1 : 0);
  hud.clima = app.opciones.clima === 'lluvia' ? 'Lluvia' : 'Sol';
  hud.etapa = etapa; hud.equipos(); hud.tanda(null); hud.benchips(null); hud.ayudaPartido();
  estadio.pantalla.dibujar({ local: local.corto, visita: visita.corto, goles: [0, 0], reloj: '00:00', mensaje: sede.nombre.toUpperCase() });
  mostrar(null);
  // Presentación de los equipos: el juego espera y la cámara recorre el estadio
  app.presentando = true; director.tomar('grua', 8); estadio.publico.festejar(4); sonido.musica('inicio');
  presentar({ local, visita, etapa, sede }, () => sortear(() => { app.presentando = false; director.soltar(); sonido.silbato(); sonido.musica(null); estadio.publico.festejar(2); sonido.ola(0.45, 3); narrador.decir('inicio', [`¡Arranca el partido! ${local.nombre} contra ${visita.nombre}.`, `Rueda la pelota en la Copa Arena.`], true); }));
  // Como en los clásicos: el relator da la bienvenida mientras se presentan los equipos, y canta el arranque con el pitazo
  narrador.decir('bienvenida', `¡Bienvenidos a la Copa Arena! Desde ${sede.nombre}, ${local.nombre} contra ${visita.nombre}. ¡Esto está por comenzar!`, true);
}

function empezarTanda({ local, visita, previos = null, guion = null, primero = 0, etapa = 'TANDA DE PENALES', libre = false }) {
  partido.autopiloto = false; repeticion.limpiar();
  partido.configurar({ local, visita, duracion: app.opciones.duracion, dificultad: app.opciones.dificultad }); verJugadores(true);
  ponerSede(guion ? { fija: 'arena', local, visita } : { local, visita });
  iniciarTanda({ previos, guion, primero, etapa, libre });
  mostrar(null);
}

function iniciarTanda({ previos = null, guion = null, primero = 0, etapa = 'TANDA DE PENALES', libre = false }) {
  repeticion.limpiar(); sonido.musica(null);
  director.soltar(); director.elegir('penal'); director.chica = 'arco'; director.pip = true;
  new Tanda(partido, { primero, previos, guion, libre });
  estadio.pantalla.dibujar({ local: partido.datos[0].corto, visita: partido.datos[1].corto, goles: previos ? previos.map((t) => t.filter((x) => x).length) : [0, 0], mensaje: etapa });   // sin restos del partido anterior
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
chips($('optEquipo'), EQUIPOS.map((e) => [e.id, `${escudo(e, 40)}<span><b>${esc(e.nombre)}</b><small>ATA ${e.ata} · DEF ${e.def} · VEL ${e.vel}</small></span>`]), 'equipo');
chips($('optDuracion'), [[2, '2 min'], [4, '4 min'], [6, '6 min']], 'duracion');
chips($('optDificultad'), [[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], 'dificultad');
chips($('optClima'), [['sol', 'Sol'], ['cambia', 'Sol → lluvia'], ['lluvia', 'Lluvia']], 'clima');

const repeticion = crearRepeticion({ partido, director });

// Estadio: la hora del día cambia en vivo detrás del menú
if (app.opciones.estadio !== 'auto' && !ESTADIOS[app.opciones.estadio]) app.opciones.estadio = 'auto';
// Viste el estadio como la sede que toca. En «auto»: tu casa en amistosos y cuartos, la Arena JMD
// en semifinales y el Coliseo de noche en la final.
function ponerSede({ local = null, visita = null, ronda = -1, fija = null } = {}) {
  const el = app.opciones.estadio;
  const clave = fija || (el !== 'auto' ? el : ronda === 2 ? 'coliseo' : ronda === 1 ? 'arena' : local ? casaDe(local.id) : 'arena');
  app.sede = ESTADIOS[clave];
  clima.ambiente(estadio.sede(app.sede, local, visita));
  partido.pelota(app.sede.balon);
  return app.sede;
}
const CIELOS = { dia: 'linear-gradient(#3f7fd1, #dce9f5 62%, #3d7a33 62%)', tarde: 'linear-gradient(#34479a, #ffab6b 62%, #3f6f2c 62%)', noche: 'linear-gradient(#040817, #1b2c5c 62%, #235a2a 62%)' };
$('optEstadio').innerHTML = `<button class="sede" data-v="auto" style="--cielo:linear-gradient(120deg,#3f7fd1,#ffab6b 50%,#0b1428)"><b>Según el partido</b><small>Cada ronda en su sede</small></button>`
  + Object.entries(ESTADIOS).map(([k, e]) => `<button class="sede" data-v="${k}" style="--cielo:${CIELOS[e.ambiente]};--h:${e.hormigon}"><b>${esc(e.nombre)}</b><small>${esc(e.ciudad)} · ${AMBIENTES[e.ambiente].nombre}</small></button>`).join('');
const marcarSede = () => { for (const b of $('optEstadio').children) b.setAttribute('aria-pressed', b.dataset.v === app.opciones.estadio); };
$('optEstadio').onclick = (ev) => {
  const b = ev.target.closest('.sede'); if (!b) return;
  app.opciones.estadio = b.dataset.v; localStorage.setItem('arena-opciones', JSON.stringify(app.opciones));
  marcarSede(); ponerSede({ local: equipo(app.opciones.equipo) });
};
marcarSede();
$('optEquipo').addEventListener('click', () => { if (app.modo === 'menu') ponerSede({ local: equipo(app.opciones.equipo) }); });   // el fondo del menú muestra la casa de tu equipo

// Calidad adaptativa: en «Auto» se ajusta sola a la computadora
const calidad = crearCalidad({ renderer, sol: estadio.sol, director, clima, estadio, partido, grabador, ajustar });
calidad.elegir(app.opciones.graficos);
chips($('optGraficos'), [['auto', 'Auto'], [3, 'Alta'], [2, 'Media'], [1, 'Baja']], 'graficos');
$('optGraficos').addEventListener('click', () => calidad.elegir(app.opciones.graficos));

$('sponsors').innerHTML = PATROCINADORES.filter((p) => p.logo).map((p) =>
  `<div class="sp ${p.fondo !== '#ffffff' ? 'oscuro' : ''}" style="background:${p.fondo};--ac:${p.acento}"><img src="${LOGOS[p.logo]}" alt="${esc(p.texto)}"></div>`).join('');

$('menu').addEventListener('click', (e) => {
  const b = e.target.closest('.modo'); if (!b) return;
  sonido.despertar();
  const modo = b.dataset.modo;
  transicion(() => (modo === 'baggio' ? elegirModo(modo) : abrirPreparar(modo)));
});
// Antes de jugar: equipo, estadio, clima y reglas. El estadio elegido se ve en vivo detrás.
const NOMBRE_MODO = { copa: 'Copa Arena', amistoso: 'Amistoso', penales: 'Tanda de penales', libres: 'Tiros libres' };
let modoPendiente = 'amistoso';
function abrirPreparar(modo) {
  modoPendiente = modo;
  $('ppModo').textContent = NOMBRE_MODO[modo] || '';
  $('grupoDuracion').style.display = modo === 'copa' || modo === 'amistoso' ? '' : 'none';
  ponerSede({ local: equipo(app.opciones.equipo) });
  mostrar('preparar');
}
$('btnJugarPP').onclick = () => transicion(() => elegirModo(modoPendiente));
$('btnVolverPP').onclick = () => transicion(() => mostrar('menu'));

function elegirModo(modo) {
  const b = { dataset: { modo } };
  const mio = equipo(app.opciones.equipo);
  const rival = () => { const otros = EQUIPOS.filter((x) => x.id !== mio.id); return otros[(Math.random() * otros.length) | 0]; };
  if (b.dataset.modo === 'amistoso') { app.modo = 'amistoso'; empezarPartido({ local: mio, visita: rival(), etapa: 'AMISTOSO' }); }
  if (b.dataset.modo === 'penales') { app.modo = 'penales'; clima.poner(app.opciones.clima === 'lluvia' ? 1 : 0); empezarTanda({ local: mio, visita: rival() }); }
  if (b.dataset.modo === 'libres') { app.modo = 'penales'; clima.poner(app.opciones.clima === 'lluvia' ? 1 : 0); empezarTanda({ local: mio, visita: rival(), libre: true, etapa: 'TIROS LIBRES' }); }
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
    empezarPartido({ local, visita, eliminatoria: true, etapa: c.nombreRonda().toUpperCase(), ronda: c.ronda });
  }));
  $('btnSimularCopa')?.addEventListener('click', () => { c.simularCruce(cruce); c.completarRonda(); verCopa(); });
  $('btnSeguirCopa')?.addEventListener('click', () => { c.simularTodo(); verCopa(); });
  $('btnNuevaCopa')?.addEventListener('click', () => { app.copa = new Copa(app.opciones.equipo); verCopa(); });
  $('btnMenuCopa')?.addEventListener('click', () => transicion(fondoMenu));
  if (campeon) {
    estadio.publico.festejar(8); sonido.musica('final');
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
eventos.on('pase', () => { sonido.patada(0.25); relato.pases++; });
// Relato continuo, como en los clásicos de consola: el relator acompaña la jugada sin pisar los momentos grandes
const relato = { pases: 0, zona: 0, t: 0 };
const enJuego = () => app.modo !== 'menu' && !partido.tanda && !partido.autopiloto && !app.presentando && partido.estado === 'juego' && !repeticion.activa;
eventos.on('quite', () => { relato.pases = 0; if (enJuego() && Math.random() < 0.6) narrador.comentar('robo', ['¡Recupera la pelota!', '¡Gran quite!']); });
eventos.on('salida', ({ tipo }) => {
  relato.pases = 0; if (app.modo === 'menu' || partido.autopiloto) return;
  if (tipo === 'corner') narrador.comentar('corner', 'Tiro de esquina. Suben los grandes al área.', 3000);
  else if (tipo === 'banda' && Math.random() < 0.5) narrador.comentar('banda', 'Saque de banda.');
});
function relatar(dt) {
  if (!enJuego()) { relato.t = 0; return; }
  relato.t += dt;
  const x = partido.balon.p.x, zona = x > 8 ? 1 : x < -8 ? -1 : 0;          // la pelota entra al último tercio
  if (zona && zona !== relato.zona && narrador.comentar('ataque', ['¡Atención, que se viene el ataque!', 'Encara, busca el arco. ¡Peligro!'])) relato.t = 0;
  relato.zona = zona;
  if (relato.pases >= 2 && narrador.comentar('pase', ['Toca y se va. Buena circulación.', 'Juega en corto, con paciencia.'])) { relato.pases = 0; relato.t = 0; }
  if (relato.t > 10 && narrador.comentar('ambiente', '¡Partidazo en la Copa Arena! La hinchada no para de alentar.')) relato.t = 0;
}
eventos.on('poste', () => { sonido.poste(); sonido.uy(); narrador.decir('poste', ['¡Al palo!', '¡Uy, en el poste!'], true); });
eventos.on('atajada', () => { sonido.uy(); if (!partido.tanda) narrador.decir('atajada', ['¡Qué atajada!', '¡Lo saca el arquero!'], true); if (!partido.tanda && app.modo !== 'menu') director.tomar('arco', 1.6); });
eventos.on('silbato', () => sonido.silbato());
eventos.on('salida', () => sonido.silbato());
eventos.on('gol', ({ equipo, marcador, minuto }) => {
  if (app.modo === 'menu') return;
  const d = partido.datos[equipo];
  sonido.gol(); estadio.publico.festejar(4);
  estadio.pantalla.dibujar({ gol: `${d.nombre.toUpperCase()} · ${minuto}'`, local: partido.datos[0].corto, visita: partido.datos[1].corto, goles: marcador });
  const ausp = ['Pragmatic', 'Holistec', 'G Perú', 'Benchips', 'Imports King'][(marcador[0] + marcador[1]) % 5];   // cada gol nombra a un auspiciador distinto
  narrador.decir('gol', [`¡Gooool! ¡Gol de ${d.nombre}! Este gol llega gracias a ${ausp}.`, `¡Gooool! ¡Lo grita ${d.nombre}! PJG System lo anuncia: ${marcador[0]} a ${marcador[1]}. Con el apoyo de ${ausp}.`], true);
  // Como en la tele: el balón en la red, la cámara se va con el que festeja y recién después la repetición
  director.tomar('arco', 0.9); setTimeout(() => app.modo !== 'menu' && !partido.tanda && !repeticion.activa && partido.estado === 'gol' && director.tomar('festejo', 2.9), 900);
  repeticion.programar({ espera: 3.8, antes: 2.4, despues: 0.5, vel: 0.5, camara: 'arco' });
});
eventos.on('finta', ({ j }) => { if (app.modo === 'menu') return; estadio.publico.festejar(0.7); if (!partido.autopiloto && j.equipo === partido.usuario) narrador.decir('finta', ['¡Olé!', '¡Qué finta!', '¡Lo dejó en el camino!'], false); });
eventos.on('acrobacia', ({ tipo, clase }) => {
  if (app.modo === 'menu') return;
  const N = { cabeza: ['¡Cabezazo!', '¡De cabeza!'], chilena: ['¡De chilena!', '¡Qué chilena!'], volea: ['¡De volea!', '¡De primera!'] }[tipo];
  const arqueroVolando = partido.todos.some((o) => o.arquero && o.accion?.tipo === 'estirada');   // sin cámara lenta si el arquero está en plena estirada: parecía congelado en el aire
  if (clase === 'tiro') { app.lento = arqueroVolando ? 0 : tipo === 'chilena' ? 0.7 : 0.35; hud.avisar(N[0], '', 1.2); estadio.publico.festejar(0.8); narrador.decir('acrobacia', N, true); }
});
eventos.on('centro', () => { if (app.modo !== 'menu') narrador.decir('centro', ['¡Centro al área!', '¡La mandan al área!'], false); });
eventos.on('falta', ({ j, rival, tarjeta }) => {
  if (app.modo === 'menu') return;
  const d = partido.datos[j.equipo];
  // El golpe en cámara lenta y la cámara encima de los dos: que se vea que fue falta
  app.lento = 0.55; sonido.uy(); estadio.publico.festejar(0.5);
  hud.avisar('¡Falta!', 'gol', 1.3);
  partido.foco = { p: rival.p, amonestado: j, get adelante() { const dx = j.p.x - rival.p.x, dz = j.p.z - rival.p.z, n = Math.hypot(dx, dz) || 1; return { x: dx / n, z: dz / n }; } };
  const foco = partido.foco; director.tomar('tarjeta', tarjeta ? 1.9 : 2.3);
  const soltar = (ms) => setTimeout(() => { if (partido.foco === foco || partido.foco === arbitro) partido.foco = null; }, ms);
  if (!tarjeta) { narrador.decir('falta', ['¡Falta! Tiro libre.', 'El árbitro cobra la falta.', '¡Lo bajaron! Falta.'], true); soltar(2350); return; }
  arbitro.mostrar(j, 4.4);
  setTimeout(() => {                                      // después, el árbitro frente al infractor con la tarjeta en alto
    if (app.modo === 'menu' || partido.estado !== 'saque' || repeticion.activa) return;
    partido.foco = arbitro; director.tomar('tarjeta', 2.3);
    hud.avisar(`Tarjeta amarilla · ${d.nombre}`, 'amarilla', 2.3);
  }, 1900);
  soltar(4300);
  narrador.decir('amarilla', [`¡Falta y tarjeta amarilla para ${d.nombre}!`, `Amarilla. Fue fuerte la entrada de ${d.nombre}.`], true);
});
eventos.on('fintiempo', () => {
  sonido.silbato(true);
  narrador.decir('final', 'Final del tiempo reglamentario. ¡Empate! Se define desde el punto penal.', true);
  setTimeout(() => { if (partido.estado === 'fintiempo') iniciarTanda({ etapa: (hud.etapa ? hud.etapa + ' · ' : '') + 'PENALES' }); }, 3000);
});
eventos.on('final', ({ marcador, penales, ganador }) => {
  if (app.modo === 'menu') return;
  sonido.silbato(true); sonido.musica('final');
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
    hud.avisar('¡GOL!', 'gol', 2.2); hud.anunciarGol(`¡GOL DE ${d.nombre.toUpperCase()} ${partido.tanda?.libre ? 'DE TIRO LIBRE' : 'DESDE EL PUNTO PENAL'}!`);
    estadio.pantalla.dibujar({ gol: `PENAL · ${d.nombre.toUpperCase()}`, local: partido.datos[0].corto, visita: partido.datos[1].corto, goles: partido.penales || tiros.map((t) => t.filter((x) => x.gol).length) });
    narrador.decir(guion ? 'gol' : 'golpenal', guion ? '¡Gooool! ¡Cambió la historia! ¡Italia sigue con vida!' : [`¡Gooool! ¡Adentro! ${registro.kmh} kilómetros por hora.`, `¡Gol! Lo anuncia PJG System.`], true);
  } else {
    sonido.uy();
    hud.avisar(registro.resultado, 'mal', 2.2);
    narrador.decir('atajada', guion ? '¡Se fue por arriba! ¡Se fue por arriba! ¡Brasil es campeón del mundo!' : registro.resultado === 'ATAJADO' ? '¡Lo ataja! ¡Qué arquero!' : registro.resultado === 'POR ARRIBA' ? '¡Se fue por arriba!' : '¡Afuera!', true);
  }
  if (guion) { director.tomar('rostro', 4.5); setTimeout(() => director.tomar('grua', 6), 4500); }
  else repeticion.programar({ espera: 1.3, antes: 1.9, despues: 0.35, vel: 0.5, camara: 'arco' });
  setTimeout(() => grabador.terminar(registro), 500);
});

// ---------------------------------------------------------------- controles
function leerControles() {
  entrada.leerMando();
  if (repeticion.activa && (entrada.pulso('pase') || entrada.pulso('tiro'))) repeticion.terminar();
  const { x, y } = entrada.eje();
  const { adelante, derecha } = director.ejesPantalla();
  const m = partido.mando;
  m.dir.set(adelante.x * y + derecha.x * x, 0, adelante.z * y + derecha.z * x);
  m.sprint = entrada.mantiene('sprint');
  if (entrada.pulso('pase')) m.pase = true;
  m.tiroMantiene = entrada.mantiene('tiro');
  if (entrada.solto('tiro')) m.tiroSuelta = true;
  if (entrada.pulso('cambiar')) m.cambiar = true;
  if (entrada.pulso('finta')) m.finta = true;
  if (app.modo !== 'menu') {
    if (entrada.pulso('camara')) { director.soltar(); director.siguiente(); }
    for (let i = 0; i < director.claves.length; i++) if (entrada.pulso('cam' + (i + 1))) { director.soltar(); director.elegir(director.claves[i]); }
    if (entrada.pulso('clima')) { const llueve = clima.alternar(); hud.clima = llueve ? 'Lluvia' : 'Sol'; hud.avisar(llueve ? 'Empieza a llover' : 'Sale el sol', '', 1.6); if (llueve) narrador.decir('lluvia', '¡Cambia el clima! Se larga a llover en la Arena.', true); }
    if (entrada.pulso('pausa') && !$('resultado').classList.contains('visible') && !$('copa').classList.contains('visible')) pausar(!pausado);
  }
  if (entrada.pulso('pip')) {
    director.pipModo = { auto: 'siempre', siempre: 'no', no: 'auto' }[director.pipModo];
    hud.avisar(`Cámara chica: ${{ auto: 'automática', siempre: 'siempre visible', no: 'apagada' }[director.pipModo]}`, '', 1.4);
  }
  if (entrada.pulso('calidad')) {
    hud.avisar(`Gráficos: ${calidad.siguiente()}`, '', 1.4);
    app.opciones.graficos = calidad.modo === 'auto' ? 'auto' : calidad.nivel;
    localStorage.setItem('arena-opciones', JSON.stringify(app.opciones));
    for (const c of $('optGraficos').children) c.setAttribute('aria-pressed', c.dataset.v === String(app.opciones.graficos));
  }
  if (entrada.pulso('sonido')) hud.avisar(sonido.silenciar() ? 'Sonido activado' : 'Silencio', '', 1.2);
  entrada.finCuadro();
}
let pausado = false;
function pausar(si) { pausado = si; $('pausa').classList.toggle('visible', si); }
$('btnSeguir').onclick = () => pausar(false);
$('btnReiniciar').onclick = () => { pausar(false); if (app.modo === 'baggio') introBaggio(); else if (partido.tanda && app.modo === 'penales') empezarTanda({ local: partido.datos[0], visita: partido.datos[1], libre: partido.tanda.libre, etapa: hud.etapa }); else empezarPartido({ local: partido.datos[0], visita: partido.datos[1], eliminatoria: partido.eliminatoria, etapa: hud.etapa }); };
$('btnSalir').onclick = () => transicion(() => { pausar(false); fondoMenu(); });

// ---------------------------------------------------------------- bucle de paso fijo (1/120 s)
const PASO = 1 / 120;
let acumulado = 0, antes = performance.now();
function cuadro(ahora) {
  const real = Math.min(0.1, (ahora - antes) / 1000); antes = ahora;
  leerControles();
  // Cámara lenta (penal de Baggio): el tiempo de juego va al 30 %
  app.lento = Math.max(0, app.lento - real);
  // La música marca el compás: título y balones del menú, focos, carteles y brillo del estadio
  compas = sonido.ritmo(real);
  const golpeVisual = sinMovimiento ? 0 : compas.pulso;
  estadio.ritmo(golpeVisual);
  if (Math.abs(golpeVisual - pulsoCss) > 0.01 || (!golpeVisual && pulsoCss)) { pulsoCss = golpeVisual; document.documentElement.style.setProperty('--pulso', golpeVisual.toFixed(3)); }
  pasearSedes(real);
  const escala = pausado || repeticion.activa || app.presentando || app.modo === 'menu' ? 0 : app.lento > 0 ? 0.3 : 1;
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
  // Repetición: en vez de animar el presente, se vuelve a poner en escena lo grabado
  // Al terminar la repetición de un gol se saca del medio de frente, sin volver al festejo
  if (app.enRepe && !repeticion.activa && partido.estado === 'gol') partido.tGol = partido.t - 99;
  app.enRepe = repeticion.activa;
  if (!repeticion.reproducir(pausado ? 0 : real)) { partido.actualizarVisual(dj); if (app.modo !== 'menu') repeticion.grabar(dj); }
  relatar(real);
  sonido.animada = app.modo !== 'menu' && !pausado && !app.presentando;
  arbitro.ver(app.modo !== 'menu' && !partido.tanda); arbitro.actualizar(arbitro.sorteo ? real : repeticion.activa ? 0 : dj);
  if (app.presentando) partido.marca.visible = false;   // sin la flecha del jugador durante la presentación
  director.actualizar(real, partido);
  renderer.toneMappingExposure /= destello;             // se quita el destello del cuadro anterior antes de que el clima calcule el suyo
  clima.actualizar(real, director.camara);
  destello = 1 + golpeVisual * 0.07; renderer.toneMappingExposure *= destello;
  estadio.actualizar(real);
  if (app.modo !== 'menu' && !partido.tanda && partido.estado !== 'gol') estadio.pantalla.dibujar({ local: partido.datos[0].corto, visita: partido.datos[1].corto, goles: partido.marcador, reloj: partido.textoReloj, mensaje: hud.etapa || 'COPA ARENA 2026' });
  // Ahorros: con la entrada encima no se dibuja el 3D (salvo los primeros cuadros, que compilan
  // los materiales), y detrás del menú se dibuja un cuadro sí y otro no.
  app.cuadros++;
  const tapado = app.entrada && app.cuadros > 4;
  const dibuja = !tapado && !(app.modo === 'menu' && (app.cuadros & 1));
  if (dibuja) director.dibujar();
  grabador.cuadro();
  calidad.cuadro(real, !tapado && !pausado && app.modo !== 'menu');
  hud.calidad = `Gráficos · ${calidad.texto()} · ${calidad.fps} fps`;
  hud.actualizar();
  requestAnimationFrame(cuadro);
}

fondoMenu();
balonesFlotantes($('flotantes'), 8);
activarParalaje();
iniciarEntrada({ alEntrar() { app.entrada = false; sonido.despertar(); sonido.silbato(); sonido.ola(0.4, 3); } });
$('cargando').remove();
requestAnimationFrame((t) => { antes = t; cuadro(t); });
window.ARENA = { arbitro, sonido, narrador, repeticion, grabador, calidad, partido, director, clima, app, estadio, eventos, iniciarTanda };
