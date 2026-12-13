// transiciones.js — La entrada al juego, las transiciones entre pantallas y el paralaje del menú.
//
//  entrada:      el balón entra rodando y se queda como la «O» de COPA; al entrar, hace zoom a cámara.
//  transicion:   un telón diagonal cruza la pantalla con balones en tres profundidades (paralaje):
//                los de adelante son grandes y rápidos, los del fondo chicos, lentos y desenfocados.
//  paralaje:     el mouse mueve --mx / --my (de -1 a 1) y cada capa se desplaza según su profundidad.

import { PATROCINADORES, LOGOS } from '../config.js';

const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Balón dibujado en SVG: pentágono central, cinco parches y costuras.
export function svgBalon() {
  const P = (r, a) => `${(r * Math.cos((a * Math.PI) / 180)).toFixed(2)},${(r * Math.sin((a * Math.PI) / 180)).toFixed(2)}`;
  let parches = `<polygon points="${[0, 1, 2, 3, 4].map((k) => P(17, -90 + 72 * k)).join(' ')}"/>`, costuras = '';
  for (let k = 0; k < 5; k++) {
    const a = -90 + 72 * k;
    parches += `<polygon points="${P(33, a)} ${P(43, a + 15)} ${P(58, a + 13)} ${P(58, a - 13)} ${P(43, a - 15)}"/>`;
    costuras += `<path d="M${P(17, a)} L${P(33, a)} M${P(43, a + 15)} L${P(46, a + 36)} L${P(43, a + 57)}"/>`;
  }
  return `<svg class="balon" viewBox="-50 -50 100 100" aria-hidden="true">
    <circle r="48" fill="url(#balonLuz)"/><g clip-path="url(#balonCorte)"><g fill="#141a26">${parches}</g><g fill="none" stroke="#141a26" stroke-width="2.4" stroke-linecap="round">${costuras}</g></g>
    <circle r="48" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/></svg>`;
}
// El degradado y el recorte se definen una sola vez, en un SVG siempre presente (no display:none)
document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <radialGradient id="balonLuz" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#dfe5ec"/><stop offset="1" stop-color="#9aa6b5"/></radialGradient>
  <clipPath id="balonCorte"><circle r="48"/></clipPath></defs></svg>`);

// ---------------------------------------------------------------- paralaje con el mouse
export function activarParalaje() {
  if (calma) return;
  let mx = 0, my = 0, x = 0, y = 0;
  addEventListener('pointermove', (e) => { mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / innerHeight) * 2 - 1; });
  const raiz = document.documentElement.style;
  (function seguir() {
    x += (mx - x) * 0.08; y += (my - y) * 0.08;
    raiz.setProperty('--mx', x.toFixed(4)); raiz.setProperty('--my', y.toFixed(4));
    requestAnimationFrame(seguir);
  })();
  // Las tarjetas de modo se inclinan hacia el cursor
  for (const t of document.querySelectorAll('.modo')) {
    t.addEventListener('pointermove', (e) => {
      const r = t.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      t.style.transform = `perspective(700px) rotateY(${px * 10}deg) rotateX(${-py * 10}deg) translateY(-4px)`;
      t.style.setProperty('--lx', `${(px + 0.5) * 100}%`); t.style.setProperty('--ly', `${(py + 0.5) * 100}%`);
    });
    t.addEventListener('pointerleave', () => { t.style.transform = ''; });
  }
}

// Balones flotando en capas de profundidad (para la entrada y el menú)
export function balonesFlotantes(cont, n = 9) {
  const b = svgBalon();
  let h = '';
  for (let i = 0; i < n; i++) {
    const prof = 0.15 + ((i * 37) % 100) / 100 * 0.85;                      // 0 = lejos, 1 = cerca
    const tam = Math.round(26 + prof * prof * 190), x = (i * 61 + 7) % 100, y = (i * 43 + 11) % 100;
    h += `<i class="flota" style="--p:${(prof * 70).toFixed(0)};left:${x}%;top:${y}%;width:${tam}px;height:${tam}px;filter:blur(${((1 - prof) * 5 + (prof > 0.85 ? 3 : 0)).toFixed(1)}px);opacity:${(0.25 + prof * 0.5).toFixed(2)};--d:${(7 + (i % 5) * 2.3).toFixed(1)}s;--r:${i % 2 ? 1 : -1}"><b>${b}</b></i>`;
  }
  cont.innerHTML = h;
}

// ---------------------------------------------------------------- transición con balones
let ocupada = false;
export function transicion(cambiar) {
  const el = document.getElementById('trans');
  if (calma || ocupada || !el.animate) { cambiar(); return; }
  ocupada = true;
  const DUR = 1150, b = svgBalon();
  const capas = [   // [tamaño px, alto %, retraso ms, duración ms, desenfoque]
    [70, 12, 120, 1000, 3], [54, 78, 60, 1050, 4], [90, 46, 200, 980, 2],
    [150, 26, 90, 860, 0.6], [130, 66, 170, 880, 0.6], [110, 88, 30, 900, 1],
    [300, 52, 60, 700, 0], [240, 6, 150, 720, 0], [200, 84, 220, 740, 0],
  ];
  el.innerHTML = '<div class="telon oro"></div><div class="telon"></div>' + capas.map(([s, y]) => `<i class="rueda" style="width:${s}px;height:${s}px;top:calc(${y}% - ${s / 2}px)">${b}</i>`).join('');
  el.classList.add('on');
  const [oro, telon, ...ruedas] = el.children;
  const cuadros = (a) => [{ transform: `translateX(-135%) skewX(${a}deg)` }, { transform: `translateX(0) skewX(${a}deg)`, offset: 0.42 }, { transform: `translateX(0) skewX(${a}deg)`, offset: 0.58 }, { transform: `translateX(135%) skewX(${a}deg)` }];
  oro.animate(cuadros(-14), { duration: DUR, easing: 'cubic-bezier(.7,0,.3,1)', fill: 'both' });
  telon.animate(cuadros(-14), { duration: DUR, delay: 70, easing: 'cubic-bezier(.7,0,.3,1)', fill: 'both' });
  ruedas.forEach((r, i) => {
    const [s, , retraso, dur, bl] = capas[i], viaje = innerWidth + s * 2.4, giro = (viaje / (Math.PI * s)) * 360;
    r.style.filter = bl ? `blur(${bl}px)` : '';
    r.animate([{ transform: `translateX(${-s * 1.2}px) rotate(0deg)` }, { transform: `translateX(${viaje - s * 1.2}px) rotate(${giro}deg)` }], { duration: dur, delay: retraso, easing: 'cubic-bezier(.5,0,.5,1)', fill: 'both' });
    r.firstElementChild.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-18 - s * 0.12}px)` }, { transform: 'translateY(0)' }], { duration: 300 + s, iterations: 4, easing: 'ease-in-out' });
  });
  setTimeout(cambiar, DUR * 0.5);
  setTimeout(() => { el.classList.remove('on'); el.innerHTML = ''; ocupada = false; }, DUR + 140);
}

// ---------------------------------------------------------------- entrada
export function iniciarEntrada({ alEntrar }) {
  const el = document.getElementById('entrada');
  const letras = (t, cls, desde) => [...t].map((l, i) => `<span class="l ${cls}" style="--i:${desde + i}">${l}</span>`).join('');
  el.innerHTML = `
    <div class="en-luces" aria-hidden="true"></div>
    <div class="en-cancha" aria-hidden="true"></div>
    <div class="flotantes" id="enFlotantes" aria-hidden="true"></div>
    <div class="en-centro">
      <p class="en-sello">JMD Learning · Hackathon Ready Set Go!</p>
      <h1 class="en-titulo" aria-label="Copa Arena">
        <span class="pal">${letras('C', '', 0)}<span class="en-o">${svgBalon()}</span>${letras('PA', '', 2)}</span>
        <span class="pal">${letras('ARENA', 'oro', 4)}</span>
      </h1>
      <p class="en-lema"><span>Fútbol 5 en 3D</span><span>Torneo</span><span>Penales</span><span>Pasadena 1994</span></p>
      <button class="en-btn" id="btnEntrar"><span>Entrar a la cancha</span></button>
      <p class="en-tecla">o presiona <kbd>Enter</kbd></p>
    </div>
    <div class="en-sponsors">${PATROCINADORES.filter((p) => p.logo).map((p) => `<span style="background:${p.fondo}"><img src="${LOGOS[p.logo]}" alt="${p.texto}"></span>`).join('')}</div>`;
  balonesFlotantes(el.querySelector('#enFlotantes'), 11);
  let hecho = false;
  const entrar = () => {
    if (hecho) return; hecho = true;
    removeEventListener('keydown', tecla);
    alEntrar();
    if (calma) { el.remove(); return; }
    // El balón de la «O» viene hacia la cámara y tapa la pantalla; detrás aparece el menú
    const o = el.querySelector('.en-o'), r = o.getBoundingClientRect();
    const escala = (Math.hypot(innerWidth, innerHeight) / r.width) * 2.4;
    el.classList.add('saliendo');
    o.animate([{ transform: 'scale(1) rotate(0deg)' }, { transform: `scale(${escala}) rotate(200deg)` }], { duration: 760, easing: 'cubic-bezier(.6,0,.9,.4)', fill: 'forwards' });
    el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1150, fill: 'forwards' }).onfinish = () => el.remove();
  };
  const tecla = (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); entrar(); } };
  addEventListener('keydown', tecla);
  el.querySelector('#btnEntrar').addEventListener('click', entrar);
  el.querySelector('#btnEntrar').focus({ preventScroll: true });
}
