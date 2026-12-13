// entrada.js — Teclado y mando convertidos en acciones del juego.
// El juego pregunta «¿quiere tirar?», nunca «¿está apretada la K?». Las teclas viven en TECLAS.

export const TECLAS = {
  arriba: ['KeyW', 'ArrowUp'], abajo: ['KeyS', 'ArrowDown'], izquierda: ['KeyA', 'ArrowLeft'], derecha: ['KeyD', 'ArrowRight'],
  pase: ['Space', 'KeyJ', 'Boton0'],
  tiro: ['KeyK', 'Boton2', 'Boton1'],
  sprint: ['ShiftLeft', 'ShiftRight', 'Boton5', 'Boton7'],
  cambiar: ['KeyQ', 'Boton4'],
  finta: ['KeyE', 'KeyF', 'Boton6'],
  camara: ['KeyC', 'Boton3'],
  clima: ['KeyL'],
  calidad: ['KeyG'],
  pip: ['KeyV'],
  pausa: ['KeyP', 'Escape', 'Boton9'],
  sonido: ['KeyM'],
  cam1: ['Digit1'], cam2: ['Digit2'], cam3: ['Digit3'], cam4: ['Digit4'], cam5: ['Digit5'],
};

export function crearEntrada() {
  const abajo = new Set(), nuevas = new Set(), sueltas = new Set();
  const stick = { x: 0, y: 0 };
  let botonesAntes = new Set();
  const sinScroll = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea')) return;
    if (sinScroll.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    abajo.add(e.code); nuevas.add(e.code);
  });
  addEventListener('keyup', (e) => { abajo.delete(e.code); sueltas.add(e.code); });
  addEventListener('blur', () => { for (const c of abajo) sueltas.add(c); abajo.clear(); });

  function leerMando() {
    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
    const ahora = new Set();
    stick.x = stick.y = 0;
    if (pad) {
      pad.buttons.forEach((b, i) => b.pressed && ahora.add('Boton' + i));
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.2) { stick.x = ax; stick.y = -ay; }
      if (pad.buttons[12]?.pressed) stick.y = 1; if (pad.buttons[13]?.pressed) stick.y = -1;
      if (pad.buttons[14]?.pressed) stick.x = -1; if (pad.buttons[15]?.pressed) stick.x = 1;
    }
    for (const c of ahora) if (!botonesAntes.has(c)) { abajo.add(c); nuevas.add(c); }
    for (const c of botonesAntes) if (!ahora.has(c)) { abajo.delete(c); sueltas.add(c); }
    botonesAntes = ahora;
  }

  const alguna = (lista, set) => lista.some((c) => set.has(c));
  return {
    leerMando,
    mantiene: (a) => alguna(TECLAS[a], abajo),
    pulso: (a) => alguna(TECLAS[a], nuevas),
    solto: (a) => alguna(TECLAS[a], sueltas),
    // x: derecha de la pantalla, y: arriba de la pantalla. Largo máximo 1.
    eje() {
      let x = stick.x, y = stick.y;
      if (alguna(TECLAS.derecha, abajo)) x += 1;
      if (alguna(TECLAS.izquierda, abajo)) x -= 1;
      if (alguna(TECLAS.arriba, abajo)) y += 1;
      if (alguna(TECLAS.abajo, abajo)) y -= 1;
      const l = Math.hypot(x, y);
      return l > 1 ? { x: x / l, y: y / l } : { x, y };
    },
    finCuadro() { nuevas.clear(); sueltas.clear(); },
  };
}
