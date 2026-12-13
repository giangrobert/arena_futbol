// tifo.js — Mosaico gigante de cartulinas en la tribuna detrás del arco de los penales.
// Se dibuja en un canvas grande, se reduce a «cartulinas» (píxeles gruesos) y se pega
// sobre la grada inclinada. Con TIFO.imagen se puede poner una foto en el centro.

import * as THREE from 'three';
import { CAMPO, TIFO } from '../config.js';
import { logo } from './logos.js';

const L = CAMPO.largo, W = CAMPO.ancho;

function dibujarCara(c, x, y, r) {
  // Retrato ilustrado y amable: medallón dorado, cara, pelo, lentes y sonrisa.
  c.fillStyle = '#f2c14e'; c.beginPath(); c.arc(x, y, r * 1.12, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#0b1f3a'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#c98a5e'; c.beginPath(); c.ellipse(x, y + r * 0.08, r * 0.58, r * 0.7, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#1b1410'; c.beginPath(); c.ellipse(x, y - r * 0.45, r * 0.62, r * 0.34, 0, Math.PI, Math.PI * 2); c.fill();
  c.fillRect(x - r * 0.62, y - r * 0.47, r * 1.24, r * 0.12);
  c.strokeStyle = '#111'; c.lineWidth = r * 0.07;
  for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * 0.24, y, r * 0.17, 0, Math.PI * 2); c.stroke(); }
  c.beginPath(); c.moveTo(x - r * 0.07, y); c.lineTo(x + r * 0.07, y); c.stroke();
  c.fillStyle = '#111';
  for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * 0.24, y, r * 0.06, 0, Math.PI * 2); c.fill(); }
  c.strokeStyle = '#5a2a1a'; c.lineWidth = r * 0.07;
  c.beginPath(); c.arc(x, y + r * 0.28, r * 0.24, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  c.fillStyle = '#e04a3a'; c.fillRect(x - r * 0.7, y + r * 0.72, r * 1.4, r * 0.3);   // cuello de camiseta
}

function lienzoTifo(imagen) {
  const w = 1600, h = 480;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  // Franjas diagonales azul y oro
  c.fillStyle = '#0b1f3a'; c.fillRect(0, 0, w, h);
  c.save(); c.translate(w / 2, h / 2); c.rotate(-0.35);
  for (let i = -20; i < 20; i++) { c.fillStyle = i % 2 ? '#123a6b' : '#0b1f3a'; c.fillRect(i * 80, -h * 2, 80, h * 4); }
  c.restore();
  c.strokeStyle = '#f2c14e'; c.lineWidth = 22; c.strokeRect(14, 14, w - 28, h - 28);
  // Retrato
  if (imagen) {
    c.save(); c.beginPath(); c.arc(250, h / 2, 170, 0, Math.PI * 2); c.clip();
    const k = Math.max(340 / imagen.width, 340 / imagen.height);
    c.drawImage(imagen, 250 - imagen.width * k / 2, h / 2 - imagen.height * k / 2, imagen.width * k, imagen.height * k);
    c.restore();
    c.strokeStyle = '#f2c14e'; c.lineWidth = 18; c.beginPath(); c.arc(250, h / 2, 176, 0, Math.PI * 2); c.stroke();
  } else dibujarCara(c, 250, h / 2, 165);
  // Nombre gigante
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '900 210px Impact, "Arial Black", system-ui, sans-serif';
  c.lineWidth = 18; c.strokeStyle = '#0b1f3a'; c.strokeText(TIFO.texto, 990, h / 2 - 30);
  c.fillStyle = '#ffffff'; c.fillText(TIFO.texto, 990, h / 2 - 30);
  c.font = '800 54px Impact, "Arial Black", system-ui, sans-serif';
  c.fillStyle = '#f2c14e'; c.fillText(TIFO.lema, 990, h / 2 + 120);
  // Estrellas
  c.fillStyle = '#f2c14e';
  for (const [x, y] of [[520, 80], [1460, 80], [520, 400], [1460, 400]]) estrella(c, x, y, 26);
  return cv;
}

function estrella(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath(); c.fill();
}

// Reduce a cartulinas: cada «píxel» es una persona levantando un cartón.
function cartulinas(fuente, cols = 200) {
  const filas = Math.round(cols * fuente.height / fuente.width);
  const peq = document.createElement('canvas'); peq.width = cols; peq.height = filas;
  const p = peq.getContext('2d'); p.drawImage(fuente, 0, 0, cols, filas);
  const k = 8, out = document.createElement('canvas'); out.width = cols * k; out.height = filas * k;
  const o = out.getContext('2d');
  o.imageSmoothingEnabled = false; o.drawImage(peq, 0, 0, out.width, out.height);
  o.fillStyle = 'rgba(0,0,0,0.28)';
  for (let x = 0; x < out.width; x += k) o.fillRect(x, 0, 1, out.height);
  for (let y = 0; y < out.height; y += k) o.fillRect(0, y, out.width, 1);
  // Algunas cartulinas un poco caídas: le da vida
  for (let i = 0; i < cols * filas * 0.02; i++) {
    o.fillStyle = `rgba(0,0,0,${0.15 + Math.random() * 0.25})`;
    o.fillRect(((Math.random() * cols) | 0) * k, ((Math.random() * filas) | 0) * k, k, k);
  }
  return out;
}

export function crearTifo(escena) {
  const tex = new THREE.CanvasTexture(cartulinas(lienzoTifo(null)));
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // La grada queda «de cabeza» respecto al plano: giramos la imagen 180°.
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(-1, -1); tex.offset.set(1, 1);
  if (TIFO.logo) logo(TIFO.logo).then((cara) => { tex.image = cartulinas(lienzoTifo(cara), 300); tex.needsUpdate = true; }).catch(() => {});
  // Misma geometría que la tribuna de fondo (prof 9, alto 6) detrás del arco +X
  const prof = 9, alto = 6, incl = Math.atan2(alto, prof), lado = Math.hypot(alto, prof);
  const g = new THREE.Group();
  const ancho = W + 6;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ancho, lado * 0.92),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.18 }));
  m.rotation.x = -Math.PI / 2 - incl;
  m.position.set(0, alto / 2 + 1.75, prof / 2);
  g.add(m);
  g.position.set(L / 2 + 8.5, 0, 0);
  g.rotation.y = Math.PI / 2;
  escena.add(g);
  return { malla: m, grupo: g };
}
