// logos.js — Carga los logos de los patrocinadores (un archivo por marca en img/).
// logo('pragmatic') devuelve una promesa con la imagen lista para dibujar en un canvas.

import { LOGOS } from '../config.js';

const listos = new Map();

export function logo(clave) {
  if (!listos.has(clave)) listos.set(clave, new Promise((ok, mal) => {
    const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = LOGOS[clave];
  }));
  return listos.get(clave);
}

// Pone los logos en todos los <img data-logo="clave"> que haya dentro de raiz
export function pintarLogos(raiz) {
  for (const el of raiz.querySelectorAll('img[data-logo]')) if (LOGOS[el.dataset.logo]) el.src = LOGOS[el.dataset.logo];
}
