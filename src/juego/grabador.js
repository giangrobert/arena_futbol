// grabador.js — «¡Gol Benchips!»: graba cada penal y, si es gol tuyo, te deja compartir el video
// con un texto breve. Graba un lienzo 2D que copia el 3D y le dibuja encima la marca Benchips,
// el marcador PJG System y las estadísticas del disparo. Sin librerías: MediaRecorder.

// Mensaje oficial de la hackathon para compartir el gol. El enlace es la dirección pública del
// juego; si se está jugando en local, apunta al repositorio.
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';
const ENLACE = LOCAL ? 'https://github.com/giangrobert/arena_futbol' : location.origin + location.pathname;
const TEXTO = () => `¡GOL BENCHIPS! ⚽ Mi penal en el videojuego de fútbol que creé con IA en la Hackathon JMD. Gracias a Pragmatic, Import king, Holistec, Benchips y PJG System.
🎮 ${ENLACE}
📚 Aprende aquí: https://jmd-learn.online
#GolBenchips #HackathonJMD #JMDLearning`;

export function crearGrabador({ renderer, partido, sonido }) {
  const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720;
  const c = cv.getContext('2d');
  const caja = document.getElementById('compartir');
  let rec = null, trozos = [], activo = false, placa = null, tFin = 0, fps = 30, salto = 0;
  // La calidad ajusta el tamaño y los cuadros por segundo del video (en PC modestas, más liviano)
  function calidad(w, h, f) { if (!activo) { cv.width = w; cv.height = h; } fps = f; }
  const soportado = typeof MediaRecorder !== 'undefined' && !!cv.captureStream;
  const tipo = soportado ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) : null;

  function empezar() {
    if (!soportado || !tipo) return;
    if (rec && rec.state !== 'inactive') { if (!placa) rec.onstop = null; rec.stop(); }   // si ya tenía la placa del gol, se cierra y se muestra
    trozos = []; placa = null; activo = true;
    const flujo = cv.captureStream(fps), pista = sonido?.flujo?.()?.getAudioTracks()[0];   // el video lleva el sonido del juego: relato, tribuna y música
    if (pista) flujo.addTrack(pista);
    rec = new MediaRecorder(flujo, { mimeType: tipo, videoBitsPerSecond: cv.width > 900 ? 4e6 : 2.2e6, audioBitsPerSecond: 128000 });
    rec.ondataavailable = (e) => e.data.size && trozos.push(e.data);
    rec.start(250);
  }

  function terminar(registro) {
    if (!activo || !rec) return;
    const mio = registro.equipo === partido.usuario && !partido.autopiloto;
    if (!registro.gol || !mio) { activo = false; rec.onstop = null; rec.stop(); return; }
    placa = registro; tFin = performance.now() + 3200;          // 3,2 s más con la placa del gol: entra completo el grito «¡Gol Benchips!»
    const mios = trozos;
    rec.onstop = () => mostrar(new Blob(mios, { type: tipo.split(';')[0] }), registro);
  }

  // Se llama justo después de dibujar el 3D, en el mismo cuadro
  function cuadro() {
    if (!activo) return;
    const ahora = performance.now();                 // el video va a 30 fps o menos: no hace falta copiar los 60 de la pantalla
    if (ahora - salto < 1000 / fps - 3) return;
    salto = ahora;
    c.setTransform(cv.width / 1280, 0, 0, cv.height / 720, 0, 0);   // todo se dibuja en coordenadas de 1280x720
    const src = renderer.domElement, k = Math.max(1280 / src.width, 720 / src.height);
    c.drawImage(src, (1280 - src.width * k) / 2, (720 - src.height * k) / 2, src.width * k, src.height * k);
    // Marcador PJG System
    c.fillStyle = 'rgba(10,16,28,.82)'; c.fillRect(24, 24, 330, 78);
    c.fillStyle = '#f2c14e'; c.fillRect(24, 24, 330, 22);
    c.fillStyle = '#0b1220'; c.font = '900 16px Impact, sans-serif'; c.fillText('PJG SYSTEM', 36, 41);
    const t = partido.tanda?.tiros || [[], []];
    const g = t.map((x) => x.filter((y) => y.gol).length);
    c.fillStyle = '#fff'; c.font = '900 34px Impact, sans-serif';
    c.fillText(`${partido.datos[0].corto} ${g[0]} - ${g[1]} ${partido.datos[1].corto}`, 36, 90);
    // Sello Benchips
    c.fillStyle = '#ffb703'; c.fillRect(1280 - 230, 24, 206, 44);
    c.fillStyle = '#1d1d1d'; c.font = '900 30px Impact, sans-serif'; c.fillText('BENCHIPS', 1280 - 214, 58);
    if (placa) {
      c.fillStyle = 'rgba(255,183,3,.95)'; c.fillRect(0, 360 - 90, 1280, 180);
      c.fillStyle = '#1d1d1d'; c.textAlign = 'center';
      c.font = '900 110px Impact, sans-serif'; c.fillText('¡GOL BENCHIPS!', 640, 360 + 20);
      c.font = '800 30px system-ui, sans-serif';
      c.fillText(`${placa.kmh} km/h · ${placa.direccion} · altura ${placa.altura} · ${placa.arquero}`, 640, 360 + 70);
      c.textAlign = 'start';
      if (performance.now() > tFin) { activo = false; rec.stop(); }
    }
  }

  function mostrar(blob, r) {
    const d = partido.datos[r.equipo], texto = TEXTO(r, d);
    const url = URL.createObjectURL(blob), ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    const archivo = new File([blob], `gol-benchips-${Date.now()}.${ext}`, { type: blob.type });
    const t = encodeURIComponent(texto);
    caja.innerHTML = `<b>¡Gol Benchips!</b><video src="${url}" autoplay loop muted playsinline controls></video>
      <p style="white-space:pre-line">${texto.replace(/</g, '&lt;')}</p>
      <div class="acciones">
        <button class="btn" id="gbCompartir">Compartir</button>
        <button class="btn" id="gbFacebook" style="background:#1877f2;color:#fff">Facebook</button>
        <a class="btn sec" id="gbBajar" href="${url}" download="${archivo.name}">Descargar</a>
        <button class="btn sec" id="gbCopiar">Copiar texto</button>
        <a class="btn sec" href="https://wa.me/?text=${t}" target="_blank" rel="noopener">WhatsApp</a>
        <a class="btn sec" href="https://twitter.com/intent/tweet?text=${t}" target="_blank" rel="noopener">X</a>
        <button class="btn sec" id="gbCerrar">Cerrar</button>
      </div>`;
    caja.classList.add('visible');
    caja.querySelector('#gbCompartir').onclick = async () => {
      try {
        if (navigator.canShare?.({ files: [archivo] })) await navigator.share({ files: [archivo], text: texto, title: '¡Gol Benchips!' });
        else if (navigator.share) await navigator.share({ text: texto, title: '¡Gol Benchips!' });
        else { caja.querySelector('#gbBajar').click(); await navigator.clipboard?.writeText(texto); }
      } catch { /* el usuario canceló */ }
    };
    // Facebook directo: en el celular abre la hoja de compartir con el video listo (se elige Facebook y se publica);
    // en la PC, Facebook no deja que una página suba un video por ti: se descarga el MP4, se copia el texto y se abre la publicación con el enlace del juego.
    caja.querySelector('#gbFacebook').onclick = async () => {
      const movil = /Android|iPhone|iPad/i.test(navigator.userAgent);
      try {
        if (movil && navigator.canShare?.({ files: [archivo] })) { await navigator.share({ files: [archivo], text: texto, title: '¡Gol Benchips!' }); return; }
      } catch { return; }
      const fb = window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(ENLACE)}&hashtag=${encodeURIComponent('#GolBenchips')}`, '_blank', 'noopener,width=640,height=620');
      caja.querySelector('#gbBajar').click();
      navigator.clipboard?.writeText(texto).catch(() => {});
      let nota = caja.querySelector('.gb-nota');
      if (!nota) { nota = document.createElement('p'); nota.className = 'gb-nota'; nota.style.cssText = 'font-size:12px;font-weight:700;margin:6px 0 0'; caja.append(nota); }
      nota.textContent = 'Se abrió Facebook, se descargó tu video MP4 y el texto ya está copiado: pégalo y adjunta el video.';
      if (!fb) nota.textContent += ' (Permite las ventanas emergentes si no se abrió.)';
    };
    caja.querySelector('#gbCopiar').onclick = () => navigator.clipboard?.writeText(texto);
    caja.querySelector('#gbCerrar').onclick = () => caja.classList.remove('visible');
  }

  return { empezar, terminar, cuadro, calidad };
}
