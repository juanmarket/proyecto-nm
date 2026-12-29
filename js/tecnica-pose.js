// Detección del cuerpo con el modelo de pose de Google (MediaPipe). Todo corre
// en el dispositivo: la biblioteca y el modelo están en vendor/mediapipe y el
// video nunca se envía a ningún lado.
(function () {
  "use strict";

  const BASE = new URL("vendor/mediapipe/", document.baseURI).href;
  const CACHE = "nm-pose-1"; // subir el número si se cambia la versión de vendor/mediapipe
  const MAX_SEGUNDOS = 120;

  let biblioteca = null;

  // Descarga con avance y guarda en caché, para que la segunda vez abra al instante.
  async function traer(ruta, tipo, alAvanzar) {
    const url = BASE + ruta;
    let cache = null;
    try { cache = await caches.open(CACHE); } catch { /* sin caché (por ejemplo, navegación privada) */ }
    const guardado = cache && await cache.match(url);
    if (guardado) return new Blob([await guardado.arrayBuffer()], { type: tipo });
    const r = await fetch(url);
    if (!r.ok) throw new Error("descarga");
    const lector = r.body.getReader(), partes = [];
    let recibido = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      partes.push(value);
      recibido += value.length;
      alAvanzar(recibido);
    }
    const blob = new Blob(partes, { type: tipo });
    if (cache) await cache.put(url, new Response(blob, { headers: { "Content-Type": tipo } })).catch(() => {});
    return blob;
  }

  async function preparar(alAvanzar) {
    if (!biblioteca) {
      const TOTAL = 20.5e6; // motor + modelo, para la barra de avance
      const llevo = [0, 0];
      const avance = (k) => (n) => { llevo[k] = n; alAvanzar(Math.min(1, (llevo[0] + llevo[1]) / TOTAL)); };
      biblioteca = Promise.all([
        import(BASE + "vision_bundle.mjs"),
        traer("wasm/vision_wasm_internal.wasm", "application/wasm", avance(0)),
        traer("pose_landmarker_full.task", "application/octet-stream", avance(1)),
      ]).then(async ([vision, motor, modelo]) => ({
        vision,
        archivos: { wasmLoaderPath: BASE + "wasm/vision_wasm_internal.js", wasmBinaryPath: URL.createObjectURL(motor) },
        modelo: new Uint8Array(await modelo.arrayBuffer()),
      }));
      biblioteca.catch(() => { biblioteca = null; });
    }
    return biblioteca;
  }

  // Un detector nuevo por video: el seguimiento no arrastra nada del anterior.
  async function crearDetector(alAvanzar = () => {}) {
    const { vision, archivos, modelo } = await preparar(alAvanzar);
    const crear = (delegate) => vision.PoseLandmarker.createFromOptions(archivos, {
      baseOptions: { modelAssetBuffer: modelo.slice(), delegate },
      runningMode: "VIDEO", numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    let detector;
    try { detector = await crear("GPU"); } catch { detector = await crear("CPU"); }
    let ultimo = -1;
    return {
      // Devuelve los 33 puntos en píxeles, o null si no ve a nadie.
      detectar(video, segundos) {
        const ms = Math.max(ultimo + 1, Math.round(segundos * 1000));
        ultimo = ms;
        const r = detector.detectForVideo(video, ms);
        const puntos = r.landmarks && r.landmarks[0];
        if (!puntos) return null;
        const w = video.videoWidth, h = video.videoHeight;
        return puntos.map((p) => [p.x * w, p.y * h, p.visibility ?? 1]);
      },
      cerrar() { try { detector.close(); } catch { /* ya cerrado */ } },
    };
  }

  const evento = (el, nombre, ms = 8000) => new Promise((ok, mal) => {
    const fin = (fn) => (v) => { clearTimeout(t); el.removeEventListener(nombre, si); el.removeEventListener("error", no); fn(v); };
    const si = fin(ok), no = fin(() => mal(new Error("video")));
    const t = setTimeout(no, ms);
    el.addEventListener(nombre, si);
    el.addEventListener("error", no);
  });

  // Carga un archivo en un <video> y espera a conocer su duración.
  async function abrirVideo(video, url) {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    video.load();
    if (video.readyState < 1) await evento(video, "loadedmetadata", 15000);
    // Las grabaciones del navegador a veces no traen la duración: ir al final la revela.
    if (!Number.isFinite(video.duration)) {
      video.currentTime = 1e7;
      await new Promise((ok) => {
        const t = setTimeout(ok, 4000);
        const ver = () => { if (Number.isFinite(video.duration)) { clearTimeout(t); video.removeEventListener("durationchange", ver); ok(); } };
        video.addEventListener("durationchange", ver);
        ver();
      });
      video.currentTime = 0;
      await evento(video, "seeked").catch(() => {});
    }
    if (!video.videoWidth) throw new Error("video");
    if (video.readyState < 2) await evento(video, "loadeddata", 15000);
  }

  // Recorre el video y devuelve los puntos de cada cuadro.
  // alCuadro(puntos, avance) permite dibujar mientras mide; señal.cancelado lo detiene.
  async function analizarVideo(video, { detector, alCuadro, senal }) {
    const cuadros = [];
    const fin = Math.min(video.duration, MAX_SEGUNDOS);
    let total = 0;
    const medir = (t) => {
      const p = detector.detectar(video, t);
      total++;
      if (p) cuadros.push({ t, p });
      alCuadro(p, Math.min(1, t / fin));
    };

    // Las primeras detecciones tardan mucho más; se hacen con el video quieto para
    // no perder el comienzo de la serie.
    if (video.currentTime > 0) { video.currentTime = 0; await evento(video, "seeked", 3000).catch(() => {}); }
    for (let k = 0; k < 4 && !senal.cancelado; k++) {
      detector.detectar(video, 0);
      await new Promise((ok) => setTimeout(ok));
    }

    // Lo normal es reproducir y medir cada cuadro. Si el navegador no entrega
    // cuadros (pestaña oculta o sin soporte), se avanza a saltos de 1/20 s.
    let termino = false;
    if ("requestVideoFrameCallback" in video && !document.hidden) {
      video.playbackRate = 1;
      termino = await new Promise((ok) => {
        let vigia, listo = false;
        const costos = []; // los primeros cuadros son lentos mientras arranca la tarjeta gráfica
        const cerrar = (v) => { if (listo) return; listo = true; clearTimeout(vigia); video.pause(); video.removeEventListener("ended", alFinal); ok(v); };
        const alFinal = () => cerrar(true);
        const esperar = () => { clearTimeout(vigia); vigia = setTimeout(() => cerrar(false), 2500); };
        const paso = (_, meta) => {
          if (listo) return;
          if (senal.cancelado) { cerrar(true); return; }
          const antes = performance.now();
          medir(meta.mediaTime);
          costos.push(performance.now() - antes);
          // Si el equipo no alcanza, se reproduce más lento para no perder cuadros.
          if (total % 15 === 0) {
            const costo = costos.splice(0).sort((a, b) => a - b)[7];
            video.playbackRate = costo > 90 ? 0.25 : costo > 45 ? 0.5 : 1;
          }
          if (meta.mediaTime >= fin) { cerrar(true); return; }
          esperar();
          video.requestVideoFrameCallback(paso);
        };
        video.addEventListener("ended", alFinal);
        video.requestVideoFrameCallback(paso);
        esperar();
        video.play().catch(() => cerrar(false));
      });
    }
    if (!termino && !senal.cancelado) {
      let t = cuadros.length ? cuadros[cuadros.length - 1].t + 0.05 : 0;
      for (; t < fin && !senal.cancelado; t += 0.05) {
        video.currentTime = t;
        await evento(video, "seeked", 3000);
        medir(t);
        if (total % 5 === 0) await new Promise((ok) => setTimeout(ok));
      }
    }
    video.playbackRate = 1;
    return { cuadros, total, recortado: video.duration > MAX_SEGUNDOS + 1 };
  }

  window.NM = window.NM || {};
  window.NM.pose = { crearDetector, abrirVideo, analizarVideo, MAX_SEGUNDOS };
})();
