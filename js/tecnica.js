// Pantalla del entrenador: elegir ejercicio, analizar un video o entrenar en
// vivo, y ver el informe con el esqueleto, las repeticiones y qué corregir.
(function () {
  "use strict";

  const U = window.NM.util, M = window.NM.motor, T = window.NM.tecnicas, Pose = window.NM.pose;
  const { $, esc, aviso, almacen, fechaCorta, hoyISO, ICONOS, numero } = U;
  const vista = $("#tecnica-vista");
  const MARCAS = { bien: "✓", regular: "!", corregir: "✕", "sin-medir": "–" };
  const PALABRAS = { bien: "Bien", regular: "Casi", corregir: "Corregir", "sin-medir": "Sin medir" };

  let historial = almacen.leer("nm.tecnica", []).filter(valido);
  let elegido = almacen.leer("nm.tecnica.ejercicio", "sentadilla");
  let altura = almacen.leer("nm.tecnica.altura", null);
  let trabajo = null;  // análisis en curso: { cancelado }
  let informe = null;  // { an, url, video, rep, … }
  let ocupado = false; // hay un análisis o un informe en pantalla

  function valido(h) {
    return h && typeof h.id === "string" && /^\d{4}-\d{2}-\d{2}$/.test(h.fecha) && T.por(h.ejercicio) && Number.isFinite(h.reps);
  }
  const ejercicio = () => T.por(elegido) || T.LISTA[0];
  const medida = (v, unidad, signo) => {
    if (!Number.isFinite(v)) return "—";
    const n = unidad === "s" ? numero(v) : String(Math.round(v));
    return `${signo && Math.round(v) > 0 ? "+" : ""}${n === "-0" ? "0" : n}${unidad === "°" ? "°" : ` ${unidad}`}`;
  };

  // ---------- Inicio ----------
  function pintarInicio() {
    ocupado = false;
    const plan = window.NM.plan && window.NM.plan.obtener();
    const enRutina = new Set();
    if (plan && plan.rutina) plan.rutina.dias.forEach((d) => d.ejercicios.forEach((e) => { const t = T.deEjercicio(e.id); if (t) enRutina.add(t.id); }));
    const opcion = (e) => `<option value="${e.id}" ${e.id === ejercicio().id ? "selected" : ""}>${esc(e.nombre)}</option>`;
    const suyos = T.LISTA.filter((e) => enRutina.has(e.id)), otros = T.LISTA.filter((e) => !enRutina.has(e.id));

    vista.innerHTML = `
      <div class="seccion__intro">
        <h1>Tu entrenador</h1>
        <p>Grábate haciendo una serie. Mide tus ángulos, cuenta las repeticiones y te dice qué corregir.</p>
      </div>
      <div class="panel panel--foco entrenador">
        <div class="entrenador__campos">
          <label class="selector"><span>Ejercicio</span>
            <select id="tec-ejercicio">${suyos.length ? `<optgroup label="En tu rutina">${suyos.map(opcion).join("")}</optgroup><optgroup label="Otros">${otros.map(opcion).join("")}</optgroup>` : otros.map(opcion).join("")}</select>
          </label>
          <label class="selector"><span>Tu estatura (cm)</span>
            <input type="number" id="tec-altura" min="120" max="230" step="1" inputmode="numeric" placeholder="Ej.: 175" value="${altura || ""}">
          </label>
        </div>
        <div class="entrenador__guia" id="tec-guia"></div>
        <div class="entrenador__acciones">
          <label class="boton boton--primario">Analizar un video<input type="file" id="tec-archivo" accept="video/*" class="sr"></label>
          <button type="button" class="boton entrenador__vivo" id="tec-vivo">Entrenar en vivo</button>
        </div>
        <p class="entrenador__privado">El video se analiza en este dispositivo: no se envía ni se guarda en ningún servidor. La primera vez descarga unos 21 MB; mejor con wifi.</p>
      </div>
      <div class="panel">
        <h2>Tus análisis</h2>
        <div id="tec-historial"></div>
      </div>
      <details class="panel consejos">
        <summary><h2>Qué mide y qué no</h2></summary>
        <ul>
          <li><strong>Mide:</strong> ángulos de las articulaciones, recorrido, tiempos de subida y bajada, velocidad y balanceo.</li>
          <li><strong>Los centímetros son aproximados:</strong> se calculan con tu estatura y proporciones promedio del cuerpo. Los ángulos no dependen de eso.</li>
          <li><strong>No ve la curva de la espalda</strong> ni cuánta fuerza haces. En peso muerto y remo, revisa tu espalda en el video.</li>
          <li><strong>El ángulo de la cámara importa mucho.</strong> Grabado en diagonal, los ángulos salen mal; la app te avisa y no pone nota.</li>
          <li><strong>La nota es una guía para compararte contigo mismo,</strong> no un examen. Si algo duele, para y consúltalo con tu entrenador o un médico.</li>
        </ul>
      </details>`;
    pintarGuia();
    pintarHistorial();
  }

  function pintarGuia() {
    const e = ejercicio();
    $("#tec-guia").innerHTML = `
      <p class="entrenador__vista"><b>${e.vista === "lado" ? "De lado" : "De frente"}</b></p>
      <p>${esc(e.grabar)}</p>
      ${e.nota ? `<p>${esc(e.nota)}</p>` : ""}`;
  }

  function pintarHistorial() {
    const caja = $("#tec-historial");
    if (!caja) return;
    if (!historial.length) {
      caja.innerHTML = '<p class="vacio-progreso">Aquí quedarán tus análisis para que veas si tu técnica mejora.</p>';
      return;
    }
    const orden = historial.slice().sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));
    caja.innerHTML = `<ul class="analisis-lista">${orden.slice(0, 30).map((h) => {
      const previo = orden.slice(orden.indexOf(h) + 1).find((x) => x.ejercicio === h.ejercicio && Number.isFinite(x.puntos));
      const dif = previo && Number.isFinite(h.puntos) ? h.puntos - previo.puntos : null;
      return `
        <li>
          <span class="analisis-lista__nota">${h.puntos ?? "—"}</span>
          <div>
            <p class="analisis-lista__nombre">${esc(T.por(h.ejercicio).nombre)}</p>
            <p class="bloque__meta">${esc(fechaCorta(h.fecha))} · ${h.reps} ${h.reps === 1 ? "repetición" : "repeticiones"}${dif === null ? "" : ` · ${dif > 0 ? "+" : ""}${dif} frente al anterior`}</p>
            ${h.corregir ? `<p class="bloque__meta">A corregir: ${esc(h.corregir)}</p>` : ""}
          </div>
          <button type="button" class="icono-btn" data-borrar-analisis="${esc(h.id)}" aria-label="Borrar análisis">${ICONOS.borrar}</button>
        </li>`;
    }).join("")}</ul>`;
  }

  // Lee la estatura; sin ella no hay escala en centímetros.
  function leerAltura() {
    const campo = $("#tec-altura"), v = parseInt(campo.value, 10);
    if (!(v >= 120 && v <= 230)) {
      aviso("Escribe tu estatura en centímetros");
      campo.focus();
      return false;
    }
    altura = v;
    almacen.guardar("nm.tecnica.altura", altura);
    return true;
  }

  // ---------- Dibujo sobre el video ----------
  const HUESOS = [["hombro", "codo"], ["codo", "muneca"], ["hombro", "cadera"], ["cadera", "rodilla"], ["rodilla", "tobillo"], ["talon", "punta"]];
  const TRAVESANOS = [["hombroI", "hombroD"], ["caderaI", "caderaD"]];
  const AMARILLO = "#fdda24", NEGRO = "#131313";

  function ajustarLienzo(lienzo) {
    const r = lienzo.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(r.width * d), h = Math.round(r.height * d);
    if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
    return { g: lienzo.getContext("2d"), w, h, d };
  }

  // punto(nombre) devuelve { x, y, v } en píxeles del video.
  function dibujarEsqueleto(g, k, d, punto, lado, deFrente) {
    const linea = (a, b, fuerte) => {
      const p = punto(a), q = punto(b);
      if (!p || !q || Math.min(p.v, q.v) < 0.35) return;
      g.beginPath(); g.moveTo(p.x * k, p.y * k); g.lineTo(q.x * k, q.y * k);
      g.lineCap = "round";
      if (fuerte) { g.strokeStyle = "rgba(19,19,19,0.65)"; g.lineWidth = 7 * d; g.stroke(); }
      g.strokeStyle = fuerte ? AMARILLO : "rgba(255,255,255,0.45)";
      g.lineWidth = (fuerte ? 3.5 : 2) * d;
      g.stroke();
    };
    const otro = lado === "I" ? "D" : "I";
    HUESOS.forEach(([a, b]) => linea(a + otro, b + otro, deFrente));
    TRAVESANOS.forEach(([a, b]) => linea(a, b, deFrente));
    HUESOS.forEach(([a, b]) => linea(a + lado, b + lado, true));
    (deFrente ? ["I", "D"] : [lado]).forEach((l) => ["hombro", "codo", "muneca", "cadera", "rodilla", "tobillo"].forEach((n) => {
      const p = punto(n + l);
      if (!p || p.v < 0.35) return;
      g.beginPath(); g.arc(p.x * k, p.y * k, 4.5 * d, 0, Math.PI * 2);
      g.fillStyle = "#fff"; g.fill(); g.lineWidth = 2 * d; g.strokeStyle = NEGRO; g.stroke();
    }));
  }

  // ---------- Analizar un archivo ----------
  async function procesar(archivo) {
    cerrarInforme();
    ocupado = true;
    const senal = trabajo = { cancelado: false };
    const ej = ejercicio();
    const url = URL.createObjectURL(archivo);
    vista.innerHTML = `
      <div class="panel panel--foco analizando">
        <h2>${esc(ej.nombre)}</h2>
        <p id="tec-estado" role="status">Preparando el entrenador…</p>
        <div class="avance" role="progressbar" aria-label="Avance" aria-valuemin="0" aria-valuemax="100" id="tec-avance"><i></i></div>
        <div class="escena" id="tec-escena" hidden><video id="tec-video" playsinline muted></video><canvas id="tec-lienzo"></canvas></div>
        <button type="button" class="boton" id="tec-cancelar">Cancelar</button>
      </div>`;
    window.scrollTo(0, 0);
    const avance = (f) => {
      const b = $("#tec-avance");
      if (!b) return;
      b.setAttribute("aria-valuenow", Math.round(f * 100));
      b.firstElementChild.style.transform = `scaleX(${f})`;
    };
    const estado = (t) => { const e = $("#tec-estado"); if (e) e.textContent = t; };
    const video = $("#tec-video"), lienzo = $("#tec-lienzo");
    let detector = null, error = "", medido = null;
    try {
      detector = await Pose.crearDetector((f) => {
        if (senal.cancelado) return;
        estado(`Descargando el entrenador (solo la primera vez): ${Math.round(f * 100)} %`);
        avance(f);
      });
    } catch (e) {
      console.error(e);
      error = "No se pudo cargar el entrenador. Revisa tu conexión y vuelve a intentarlo.";
    }
    if (!error && !senal.cancelado) {
      try {
        await Pose.abrirVideo(video, url);
        const escena = $("#tec-escena");
        escena.hidden = false;
        escena.style.setProperty("--razon", video.videoWidth / video.videoHeight);
        estado("Midiendo tu movimiento…");
        avance(0);
        medido = await Pose.analizarVideo(video, {
          detector, senal,
          alCuadro(p, f) {
            avance(f);
            const { g, w, h, d } = ajustarLienzo(lienzo);
            g.clearRect(0, 0, w, h);
            if (p) dibujarEsqueleto(g, w / video.videoWidth, d, (n) => { const q = p[M.PUNTOS[n]]; return { x: q[0], y: q[1], v: q[2] }; }, "D", true);
          },
        });
      } catch (e) {
        console.error(e);
        error = "Este navegador no pudo leer el video. Prueba grabándolo de nuevo con la cámara del celular, o abre la app en el mismo celular donde lo grabaste.";
      }
    }
    if (detector) detector.cerrar();
    if (trabajo !== senal) { URL.revokeObjectURL(url); return; } // se empezó otra cosa
    trabajo = null;
    if (senal.cancelado) { URL.revokeObjectURL(url); pintarInicio(); return; }

    let an = null;
    if (!error) {
      an = M.analizar(medido.cuadros, ej, { altura });
      if (an.error || medido.cuadros.length < medido.total * 0.4) error = "No se ve tu cuerpo en buena parte del video. Aleja el celular, busca más luz y que nada te tape.";
      else if (!an.reps.length) {
        error = `No encontré repeticiones completas de «${ej.nombre}». Revisa que sea el ejercicio correcto y que se te vea completo ${ej.vista === "lado" ? "de lado" : "de frente"} durante toda la serie.`;
      }
    }
    if (error) { URL.revokeObjectURL(url); pintarError(error); return; }
    abrirInforme(an, url, medido.recortado);
  }

  function pintarError(texto) {
    vista.innerHTML = `
      <div class="panel panel--foco analizando" role="alert">
        <h2>No se pudo analizar</h2>
        <p>${esc(texto)}</p>
        <p>${esc(ejercicio().grabar)}</p>
        <button type="button" class="boton boton--primario" data-volver>Intentar de nuevo</button>
      </div>`;
  }

  // ---------- Informe ----------
  function fraseEsfuerzo(p) {
    if (p < 10) return ["Ritmo parejo", "La última repetición salió casi tan rápida como las primeras: probablemente te quedaban varias."];
    if (p < 30) return ["Buen esfuerzo", "Fuiste perdiendo velocidad de forma normal: seguramente te quedaban pocas repeticiones."];
    return ["Muy cerca del límite", "La última salió mucho más lenta que las primeras: te quedaban muy pocas o ninguna."];
  }

  function abrirInforme(an, url, recortado) {
    const { ej, reps } = an;
    const primero = an.corregir[0];
    const titular = an.vistaMal ? `Grábate ${ej.vista === "lado" ? "de lado" : "de frente"} para tener nota`
      : primero ? `Lo primero: ${primero.voz.charAt(0).toLowerCase()}${primero.voz.slice(1)}` : "Serie limpia: nada importante que corregir";
    vista.innerHTML = `
      <div class="informe">
        <div class="panel panel--foco estudio">
          <div class="estudio__cabecera">
            ${an.puntos === null ? "" : `<div class="estudio__nota"><b>${an.puntos}</b><span>de 100</span></div>`}
            <div>
              <h1>${esc(ej.nombre)}</h1>
              <p>${reps.length} ${reps.length === 1 ? "repetición" : "repeticiones"}</p>
            </div>
            <button type="button" class="icono-btn" data-volver aria-label="Cerrar informe">${ICONOS.cerrar}</button>
            <p class="estudio__titular">${esc(titular)}</p>
          </div>
          <div class="estudio__video">
            <div class="escena" id="inf-escena"><video id="inf-video" playsinline muted loop src="${url}"></video><canvas id="inf-lienzo"></canvas></div>
            <div class="estudio__controles">
              <button type="button" class="boton boton--primario" id="inf-play">Pausar</button>
              <div class="pestanas" role="group" aria-label="Velocidad del video">
                ${[[1, "1×"], [0.5, "0,5×"], [0.25, "0,25×"]].map(([v, t]) => `<button type="button" class="pestana" data-ritmo="${v}" aria-pressed="${v === 0.5}">${t}</button>`).join("")}
              </div>
            </div>
          </div>
          <div class="estudio__datos">
            <div class="fases" id="inf-fases" aria-hidden="true">${ej.fases.map((f) => `<span>${esc(f)}</span>`).join("")}</div>
            <div class="reps" role="group" aria-label="Repeticiones">
              ${reps.map((r) => `<button type="button" class="rep" data-rep="${r.n}"><span>Rep ${r.n}</span><b>${an.vistaMal ? "·" : r.puntos ?? "—"}</b></button>`).join("")}
            </div>
            <div class="senal">
              <p class="senal__titulo"><span>${esc(ej.senalNombre)}</span><b id="inf-senal"></b></p>
              <div id="inf-grafica" class="senal__grafica" role="slider" tabindex="0" aria-label="Momento del video" aria-valuemin="0"></div>
            </div>
            <div class="rapidez"><b id="inf-velocidad">0,00</b><span>m/s<em id="inf-sentido"></em></span></div>
            <dl class="ejes" id="inf-ejes">
              ${ej.ejes.map((e, k) => `<div><dt><i>${k + 1}</i>${esc(e.nombre)}</dt><dd></dd></div>`).join("")}
            </dl>
          </div>
        </div>

        ${an.vistaMal ? `<div class="panel aviso-vista"><h2>El ángulo de la cámara no sirve para medir</h2><p>${esc(ej.grabar)} Te muestro las medidas como referencia, pero sin nota porque pueden estar equivocadas.</p></div>` : ""}
        <div class="informe__cuerpo">
          <div class="panel">
            <h2>Qué corregir</h2>
            ${an.vistaMal ? '<p class="vacio-progreso">Repite el video con el ángulo indicado y aquí verás tus correcciones.</p>' : an.corregir.length ? `<ol class="correcciones">${an.corregir.map((q) => `
              <li>
                <p class="correcciones__nombre">${esc(q.voz)}</p>
                <p class="bloque__meta">${q.fallan} de ${q.de} ${q.de === 1 ? "repetición" : "repeticiones"} · promedio ${medida(q.valor, q.unidad)}</p>
                <p>${esc(q.consejo)}</p>
              </li>`).join("")}</ol>` : '<p>Todas las medidas salieron en buen rango. Sigue así y sube la carga cuando te toque.</p>'}
            ${!an.vistaMal && an.bien.length ? `<p class="logros"><strong>Lo que ya haces bien:</strong> ${esc(an.bien.map((q) => q.nombre.toLowerCase()).join(", "))}.</p>` : ""}
            ${ej.nota ? `<p class="bloque__meta">${esc(ej.nota)}</p>` : ""}
            ${recortado ? `<p class="bloque__meta">Se analizaron los primeros ${Pose.MAX_SEGUNDOS / 60} minutos.</p>` : ""}
          </div>
          <div class="panel" id="inf-rep"></div>
          ${an.perdida !== null ? `<div class="panel"><h2>Esfuerzo de la serie</h2>
            <p class="esfuerzo"><b>${Math.max(0, an.perdida)} %</b><span>más lenta la última que la mejor de las primeras</span></p>
            <p><strong>${fraseEsfuerzo(an.perdida)[0]}.</strong> ${fraseEsfuerzo(an.perdida)[1]} Es una estimación.</p></div>` : ""}
        </div>
        <div class="informe__pie">
          <button type="button" class="boton" data-volver>Otro video</button>
          <button type="button" class="boton boton--primario" id="inf-guardar">Guardar</button>
        </div>
      </div>`;
    window.scrollTo(0, 0);
    const video = $("#inf-video");
    informe = { an, url, video, rep: 1, ritmo: 0.5, vivo: true, i: 0 };
    const esto = informe;
    $("#inf-escena").style.setProperty("--razon", 1);
    pintarGrafica();
    pintarRep(1);

    const cuadro = (_, meta) => {
      if (!esto.vivo) return;
      actualizar(meta ? meta.mediaTime : video.currentTime);
      programar();
    };
    const programar = () => {
      if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(cuadro);
      else requestAnimationFrame(() => cuadro());
    };
    video.addEventListener("loadedmetadata", () => {
      $("#inf-escena").style.setProperty("--razon", video.videoWidth / video.videoHeight);
      video.playbackRate = esto.ritmo;
      video.currentTime = Math.max(0, reps[0].t.ini - 0.3);
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) video.play().catch(() => {});
    }, { once: true });
    // Al cambiar de origen, el navegador reinicia el ritmo del video.
    video.addEventListener("play", () => { video.playbackRate = esto.ritmo; pintarPlay(); });
    video.addEventListener("pause", pintarPlay);
    video.addEventListener("seeked", () => { if (esto.vivo) actualizar(video.currentTime); });
    programar();
    pintarPlay();
  }

  function pintarPlay() {
    const b = $("#inf-play");
    if (b && informe) b.textContent = informe.video.paused ? "Reproducir" : "Pausar";
  }

  function cerrarInforme() {
    if (!informe) return;
    informe.vivo = false;
    informe.video.pause();
    informe.video.removeAttribute("src");
    informe.video.load();
    URL.revokeObjectURL(informe.url);
    informe = null;
  }

  // Curva del movimiento: una sola serie, con las repeticiones sombreadas.
  function pintarGrafica() {
    const { an } = informe, caja = $("#inf-grafica");
    const W = Math.max(240, Math.round(caja.clientWidth)), H = 128, arriba = 24, abajo = 8;
    const { c, u, reps, ej } = an;
    // La escala sale de las repeticiones, para que caminar al inicio no aplaste la curva.
    let min = Infinity, max = -Infinity;
    reps.forEach((r) => { for (let i = r.a; i <= r.b; i++) { min = Math.min(min, u[i]); max = Math.max(max, u[i]); } });
    const x = (i) => (i / (c.n - 1)) * W;
    const y = (v) => H - abajo - Math.max(-0.05, Math.min(1.05, (v - min) / (max - min || 1))) * (H - arriba - abajo);
    const paso = Math.max(1, Math.floor(c.n / W));
    let d = "";
    for (let i = 0; i < c.n; i += paso) d += `${d ? "L" : "M"}${x(i).toFixed(1)} ${y(u[i]).toFixed(1)}`;
    const ancho = (r) => x(r.fin) - x(r.ini);
    caja.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
        ${reps.map((r) => `<rect class="senal__rep" data-n="${r.n}" x="${x(r.ini).toFixed(1)}" y="0" width="${Math.max(2, ancho(r) - 2).toFixed(1)}" height="${H}" rx="8"/>${ancho(r) > 14 ? `<text x="${(x(r.ini) + ancho(r) / 2).toFixed(1)}" y="16">${r.n}</text>` : ""}`).join("")}
        <path d="${d}"/>
        <line id="inf-cursor" y1="0" y2="${H}"/><circle id="inf-punto" r="5"/>
      </svg>`;
    caja.setAttribute("aria-valuemax", ((c.n - 1) / c.fps).toFixed(1));
    informe.escala = { W, x, y };
    caja.title = `${ej.senalNombre}: arrastra para moverte por el video`;
  }

  function faseDe(r, i) {
    if (!r || i < r.ini || i > r.fin) return 0;
    if (i < r.p0) return 1;
    return i <= r.p1 ? 2 : 3;
  }

  // Todo lo que cambia con cada cuadro del video.
  function actualizar(t) {
    const { an, video, escala } = informe, { c, ej, u, reps } = an;
    const i = M.indiceEn(an, t);
    informe.i = i;
    const r = reps.find((x) => i >= x.ini && i <= x.fin);
    if (r && r.n !== informe.rep) pintarRep(r.n);

    const lienzo = $("#inf-lienzo"), { g, w, h, d } = ajustarLienzo(lienzo);
    g.clearRect(0, 0, w, h);
    const k = w / (video.videoWidth || 1), lado = r ? r.lado : c.lado;
    // Plomada: referencia vertical para ver inclinaciones.
    const eje = c.p(ej.vista === "frente" ? "nariz" : "cadera", i, lado);
    g.setLineDash([3 * d, 7 * d]); g.strokeStyle = "rgba(255,255,255,0.75)"; g.lineWidth = 1.5 * d;
    g.beginPath(); g.moveTo(eje.x * k, 0); g.lineTo(eje.x * k, h); g.stroke(); g.setLineDash([]);
    dibujarEsqueleto(g, k, d, (n) => {
      const j = M.PUNTOS[n];
      return { x: c.X[j][i], y: c.Y[j][i], v: c.V[j][i] };
    }, lado, ej.vista === "frente");
    // Trazo del recorrido en la repetición actual.
    if (r) {
      for (let q = r.ini; q <= i; q += 1) {
        const p = ej.punto(c, q, lado);
        g.beginPath(); g.arc(p.x * k, p.y * k, 2 * d, 0, Math.PI * 2);
        g.fillStyle = q < r.p0 ? "#fff" : AMARILLO; g.fill();
      }
    }
    ej.ejes.forEach((e, n) => {
      const p = c.p(e.en, i, lado), x = p.x * k + 20 * d, y = p.y * k - 14 * d;
      g.beginPath(); g.arc(x, y, 10 * d, 0, Math.PI * 2); g.fillStyle = AMARILLO; g.fill();
      g.lineWidth = 2 * d; g.strokeStyle = NEGRO; g.stroke();
      g.fillStyle = NEGRO; g.font = `700 ${12 * d}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(n + 1, x, y + 0.5 * d);
    });

    const fase = faseDe(r, i);
    [...$("#inf-fases").children].forEach((s, n) => s.classList.toggle("activa", n === fase));
    document.querySelectorAll(".rep").forEach((b) => b.setAttribute("aria-pressed", String(Boolean(r) && Number(b.dataset.rep) === r.n)));
    const v = M.velocidadEn(an, i);
    $("#inf-velocidad").textContent = numero(Math.abs(v), 2);
    $("#inf-sentido").textContent = Math.abs(v) < 0.05 ? "quieto" : v > 0 ? "subiendo" : "bajando";
    const celdas = $("#inf-ejes").querySelectorAll("dd");
    ej.ejes.forEach((e, n) => { celdas[n].textContent = medida(e.valor(c, i, lado), e.unidad, e.signo); });
    $("#inf-senal").textContent = ej.senalUnidad === "cm" ? "" : medida(u[i], ej.senalUnidad);
    const x = escala.x(i).toFixed(1);
    $("#inf-cursor").setAttribute("x1", x);
    $("#inf-cursor").setAttribute("x2", x);
    $("#inf-punto").setAttribute("cx", x);
    $("#inf-punto").setAttribute("cy", escala.y(u[i]).toFixed(1));
    const caja = $("#inf-grafica");
    caja.setAttribute("aria-valuenow", (i / c.fps).toFixed(1));
    caja.setAttribute("aria-valuetext", `${numero(i / c.fps)} segundos${r ? `, repetición ${r.n}` : ""}`);
  }

  function pintarRep(n) {
    informe.rep = n;
    const { an } = informe, r = an.reps[n - 1];
    document.querySelectorAll(".senal__rep").forEach((x) => x.classList.toggle("activa", Number(x.dataset.n) === n));
    const dato = (nombre, valor) => `<div><dt>${nombre}</dt><dd>${valor}</dd></div>`;
    $("#inf-rep").innerHTML = `
      <h2>Repetición ${n}</h2>
      <dl class="rep-datos">
        ${dato("Subida", medida(r.subida, "s"))}
        ${dato("Bajada", medida(r.bajada, "s"))}
        ${dato("Pausa", medida(r.pausa, "s"))}
        ${dato("Velocidad máx.", `${numero(r.maxima, 2)} m/s`)}
      </dl>
      <ul class="pruebas">
        ${r.pruebas.map((q) => `<li class="prueba prueba--${an.vistaMal ? "sin-medir" : q.estado}">
          <i aria-hidden="true">${an.vistaMal ? "–" : MARCAS[q.estado]}</i>
          <span>${esc(q.nombre)}<small>${an.vistaMal ? "Referencia" : PALABRAS[q.estado]}</small></span>
          <b>${q.valor === null ? "—" : medida(q.valor, q.unidad)}</b>
        </li>`).join("")}
      </ul>`;
  }

  function irA(t) {
    informe.video.currentTime = Math.max(0, Math.min(informe.video.duration || t, t));
  }

  function guardarInforme() {
    const { an } = informe;
    historial.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      fecha: hoyISO(), ejercicio: an.ej.id, puntos: an.puntos, reps: an.reps.length, perdida: an.perdida,
      corregir: an.vistaMal ? "" : an.corregir.map((q) => q.nombre.toLowerCase()).join(", "),
    });
    historial = historial.slice(-300);
    if (!almacen.guardar("nm.tecnica", historial)) return;
    aviso("Análisis guardado");
    volver();
  }

  function volver() {
    cerrarInforme();
    pintarInicio();
    window.scrollTo(0, 0);
  }

  // ---------- En vivo ----------
  const ev = {
    raiz: $("#envivo"), video: $("#ev-video"), lienzo: $("#ev-lienzo"), escena: $("#ev-escena"),
    aviso: $("#ev-aviso"), reps: $("#ev-reps"), conteo: $("#ev-conteo"), terminar: $("#ev-terminar"),
  };
  let vivo = null;
  let trasera = almacen.leer("nm.tecnica.trasera", false);
  let conVoz = almacen.leer("nm.tecnica.voz", true);

  function decir(texto) {
    if (!conVoz || !("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const f = new SpeechSynthesisUtterance(texto);
    const voz = speechSynthesis.getVoices().find((v) => /^es[-_](CO|MX|US|419)/i.test(v.lang)) || speechSynthesis.getVoices().find((v) => /^es/i.test(v.lang));
    if (voz) f.voice = voz;
    f.lang = voz ? voz.lang : "es-CO";
    f.rate = 1.1;
    speechSynthesis.speak(f);
  }
  function mensaje(texto, tipo = "") {
    if (ev.aviso.textContent !== texto) ev.aviso.textContent = texto;
    ev.aviso.dataset.tipo = tipo;
  }

  async function abrirCamara(estado) {
    if (estado.flujo) estado.flujo.getTracks().forEach((t) => t.stop());
    estado.flujo = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: trasera ? "environment" : "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      audio: false,
    });
    if (vivo !== estado) { estado.flujo.getTracks().forEach((t) => t.stop()); return; }
    ev.video.srcObject = estado.flujo;
    ev.escena.classList.toggle("espejo", !trasera);
    await ev.video.play().catch(() => {});
  }

  async function iniciarVivo() {
    const ej = ejercicio();
    const estado = vivo = { ej, cuadros: [], reps: 0, ultima: -1, lista: false, desde: null, foco: document.activeElement, partes: [], fallos: 0 };
    ev.raiz.hidden = false;
    document.documentElement.classList.add("sin-scroll");
    $("#ev-nombre").textContent = ej.nombre;
    ev.conteo.hidden = true;
    ev.reps.textContent = "0";
    ev.terminar.disabled = true;
    pintarVoz();
    mensaje("Preparando el entrenador…");
    decir(" "); // iPhone solo permite hablar después si la primera vez fue con un toque
    $("#ev-cerrar").focus();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      mensaje("Este navegador no da acceso a la cámara aquí. Usa «Analizar un video».", "error");
      return;
    }
    try { await abrirCamara(estado); } catch (e) {
      if (vivo === estado) {
        mensaje(e && e.name === "NotAllowedError"
          ? "No diste permiso para usar la cámara. Actívalo en la configuración del navegador o usa «Analizar un video»."
          : "No se pudo abrir la cámara. Usa «Analizar un video».", "error");
      }
      return;
    }
    try {
      const detector = await Pose.crearDetector((f) => { if (vivo === estado) mensaje(`Descargando el entrenador (solo la primera vez): ${Math.round(f * 100)} %`); });
      if (vivo !== estado) { detector.cerrar(); return; }
      estado.detector = detector;
    } catch (e) {
      console.error(e);
      if (vivo === estado) mensaje("No se pudo cargar el entrenador. Revisa tu conexión.", "error");
      return;
    }
    if (navigator.wakeLock) navigator.wakeLock.request("screen").then((w) => { if (vivo === estado) estado.pantalla = w; else w.release(); }).catch(() => {});
    estado.t0 = performance.now();
    cicloVivo(estado);
  }

  function cicloVivo(estado) {
    if (vivo !== estado) return;
    const seguir = () => {
      if ("requestVideoFrameCallback" in ev.video) ev.video.requestVideoFrameCallback(() => cicloVivo(estado));
      else requestAnimationFrame(() => cicloVivo(estado));
    };
    if (ev.video.readyState >= 2 && ev.video.videoWidth) {
      const t = (performance.now() - estado.t0) / 1000;
      let p = null;
      try { p = estado.detector.detectar(ev.video, t); } catch (e) { console.error(e); }
      ev.escena.style.setProperty("--razon", ev.video.videoWidth / ev.video.videoHeight);
      const { g, w, h, d } = ajustarLienzo(ev.lienzo);
      g.clearRect(0, 0, w, h);
      if (p) {
        estado.cuadros.push({ t, p });
        dibujarEsqueleto(g, w / ev.video.videoWidth, d, (n) => { const q = p[M.PUNTOS[n]]; return { x: q[0], y: q[1], v: q[2] }; }, estado.lado || "D", estado.ej.vista === "frente" || !estado.lado);
      }
      if (t - (estado.revisado || 0) > 0.35) { estado.revisado = t; revisarVivo(estado, t); }
    }
    seguir();
  }

  function revisarVivo(estado, t) {
    const { ej } = estado;
    estado.cuadros = estado.cuadros.filter((c) => c.t > t - 22);
    if (!estado.lista) {
      const ultimos = estado.cuadros.filter((c) => c.t > t - 1.2);
      const an = ultimos.length >= 10 ? M.analizar(ultimos, ej, { altura }) : { error: "sin-persona" };
      const ancho = ev.video.videoWidth, alto = ev.video.videoHeight;
      const dentro = !an.error && ej.usa.every((n) => {
        const q = an.c.p(n, an.c.n - 1);
        return q.x > ancho * 0.02 && q.x < ancho * 0.98 && q.y > alto * 0.02 && q.y < alto * 0.98;
      });
      let problema = "";
      if (an.error) problema = "No te veo. Ponte frente a la cámara, a unos 2–3 metros.";
      else if (an.visible < 0.55 || !dentro) problema = "No te veo completo. Aléjate un poco.";
      else if (an.vistaMal) problema = ej.vista === "lado" ? "Gírate: ponte de lado a la cámara." : "Gírate: ponte de frente a la cámara.";
      // Si solo falla el ángulo y pasan 12 segundos, se empieza igual: contar sí se puede.
      const soloAngulo = Boolean(problema) && !an.error && an.vistaMal && an.visible >= 0.55 && dentro;
      if (soloAngulo && estado.girar === undefined) estado.girar = t;
      const rendirse = soloAngulo && t - estado.girar > 12;
      if (problema && !rendirse) {
        estado.desde = null;
        mensaje(problema);
        if (t - (estado.dicho ?? -4) > 7) { estado.dicho = t; decir(problema); }
        return;
      }
      if (estado.desde === null) estado.desde = t;
      if (!rendirse && t - estado.desde < 0.8) { mensaje("Bien. Quédate ahí…"); return; }
      estado.lista = true;
      estado.lado = an.c.lado;
      estado.inicio = t;
      ev.conteo.hidden = false;
      ev.terminar.disabled = false;
      mensaje(rendirse ? "Empieza. Cuento, pero sin nota por el ángulo." : "Listo. Empieza tu serie.", "bien");
      decir(rendirse ? "Empieza. Cuento, pero sin nota por el ángulo." : "Listo. Empieza.");
      grabar(estado);
      return;
    }

    const cuadros = estado.cuadros.filter((c) => c.t > estado.inicio - 0.3);
    if (cuadros.length < 20) return;
    const an = M.analizar(cuadros, ej, { altura });
    if (an.error) return;
    const nuevas = an.reps.filter((r) => r.cerrada && r.t.p0 > estado.ultima + 0.2);
    if (!nuevas.length) return;
    const r = nuevas[nuevas.length - 1];
    estado.reps += nuevas.length;
    estado.ultima = r.t.fin;
    ev.reps.textContent = estado.reps;
    if (navigator.vibrate) navigator.vibrate(30);
    // Una sola corrección a la vez, la peor, y no en cada repetición.
    const peor = an.vistaMal ? null : r.pruebas.map((q, k) => ({ ...q, voz: ej.pruebas[k].voz, peso: ej.pruebas[k].peso || 1 }))
      .filter((q) => q.puntos !== null && q.puntos < 45).sort((a, b) => (100 - b.puntos) * b.peso - (100 - a.puntos) * a.peso)[0];
    if (peor) {
      mensaje(peor.voz, "corregir");
      const repetida = estado.consejo === peor.id && estado.reps - estado.consejoRep < 3;
      decir(repetida ? String(estado.reps) : `${estado.reps}. ${peor.voz}`);
      if (!repetida) { estado.consejo = peor.id; estado.consejoRep = estado.reps; }
    } else {
      mensaje(an.vistaMal ? `Repetición ${estado.reps}` : "¡Bien!", an.vistaMal ? "" : "bien");
      decir(String(estado.reps));
    }
  }

  function grabar(estado) {
    if (!("MediaRecorder" in window)) return;
    const tipo = ["video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((x) => MediaRecorder.isTypeSupported(x));
    try {
      const g = estado.grabadora = new MediaRecorder(estado.flujo, { ...(tipo ? { mimeType: tipo } : {}), videoBitsPerSecond: 4e6 });
      g.ondataavailable = (e) => { if (e.data.size) estado.partes.push(e.data); };
      g.start(1000);
    } catch (e) { console.error(e); estado.grabadora = null; }
  }

  function cerrarVivo() {
    const estado = vivo;
    vivo = null;
    if (estado) {
      if (estado.grabadora && estado.grabadora.state !== "inactive") estado.grabadora.stop();
      if (estado.flujo) estado.flujo.getTracks().forEach((t) => t.stop());
      if (estado.detector) estado.detector.cerrar();
      if (estado.pantalla) estado.pantalla.release().catch(() => {});
      if (estado.foco && estado.foco.isConnected) estado.foco.focus();
    }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    ev.video.srcObject = null;
    ev.raiz.hidden = true;
    document.documentElement.classList.remove("sin-scroll");
  }

  async function terminarVivo() {
    const estado = vivo;
    if (!estado || !estado.lista || estado.terminando) return;
    estado.terminando = true;
    ev.terminar.disabled = true;
    let archivo = null;
    const g = estado.grabadora;
    if (g && g.state !== "inactive") {
      await new Promise((ok) => { g.onstop = ok; g.stop(); setTimeout(ok, 3000); });
      if (estado.partes.length) archivo = new Blob(estado.partes, { type: g.mimeType || "video/webm" });
    }
    const reps = estado.reps;
    cerrarVivo();
    if (archivo) procesar(archivo);
    else aviso(`Conté ${reps} repeticiones. Este navegador no permite grabar: sube un video para ver el informe.`);
  }

  function pintarVoz() {
    $("#ev-voz").setAttribute("aria-pressed", String(conVoz));
    $("#ev-voz").textContent = conVoz ? "Voz activada" : "Voz apagada";
  }

  // ---------- Eventos ----------
  vista.addEventListener("change", (e) => {
    if (e.target.id === "tec-ejercicio") {
      elegido = e.target.value;
      almacen.guardar("nm.tecnica.ejercicio", elegido);
      pintarGuia();
    } else if (e.target.id === "tec-archivo") {
      const archivo = e.target.files[0];
      if (archivo && leerAltura()) procesar(archivo);
      else e.target.value = "";
    }
  });
  vista.addEventListener("click", (e) => {
    const b = e.target.closest("button, label");
    if (!b) return;
    // Pide la estatura antes de abrir la galería, no después de elegir el video.
    if (b.tagName === "LABEL") {
      if (b.contains($("#tec-archivo")) && !(altura && Number($("#tec-altura").value) === altura) && !leerAltura()) e.preventDefault();
      return;
    }
    if (b.id === "tec-vivo") { if (leerAltura()) iniciarVivo(); }
    else if (b.id === "tec-cancelar") { if (trabajo) trabajo.cancelado = true; b.disabled = true; b.textContent = "Cancelando…"; }
    else if ("volver" in b.dataset) volver();
    else if (b.id === "inf-guardar") guardarInforme();
    else if (b.id === "inf-play") { if (informe.video.paused) informe.video.play().catch(() => {}); else informe.video.pause(); }
    else if (b.dataset.ritmo) {
      informe.ritmo = Number(b.dataset.ritmo);
      informe.video.playbackRate = informe.ritmo;
      vista.querySelectorAll("[data-ritmo]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    } else if (b.dataset.rep) {
      const r = informe.an.reps[Number(b.dataset.rep) - 1];
      pintarRep(r.n);
      irA(r.t.ini + 0.02);
    } else if (b.dataset.borrarAnalisis && confirm("¿Borrar este análisis?")) {
      historial = historial.filter((h) => h.id !== b.dataset.borrarAnalisis);
      almacen.guardar("nm.tecnica", historial);
      pintarHistorial();
    }
  });

  // Arrastrar sobre la curva mueve el video con el dedo.
  const buscarEn = (e) => {
    const r = $("#inf-grafica").getBoundingClientRect(), { an } = informe;
    irA(an.c.t0 + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (an.c.n - 1) / an.c.fps);
  };
  vista.addEventListener("pointerdown", (e) => {
    const caja = e.target.closest("#inf-grafica");
    if (!caja || !informe) return;
    informe.arrastra = true;
    informe.video.pause();
    caja.setPointerCapture(e.pointerId);
    buscarEn(e);
  });
  vista.addEventListener("pointermove", (e) => { if (informe && informe.arrastra) buscarEn(e); });
  const soltar = () => { if (informe) informe.arrastra = false; };
  vista.addEventListener("pointerup", soltar);
  vista.addEventListener("pointercancel", soltar);
  vista.addEventListener("keydown", (e) => {
    if (e.target.id !== "inf-grafica" || !informe) return;
    const paso = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1, PageUp: 1, PageDown: -1 }[e.key];
    if (!paso) return;
    e.preventDefault();
    informe.video.pause();
    irA(informe.video.currentTime + paso);
  });

  $("#ev-cerrar").addEventListener("click", cerrarVivo);
  ev.terminar.addEventListener("click", terminarVivo);
  $("#ev-voz").addEventListener("click", () => {
    conVoz = !conVoz;
    almacen.guardar("nm.tecnica.voz", conVoz);
    if (!conVoz && "speechSynthesis" in window) speechSynthesis.cancel();
    pintarVoz();
  });
  $("#ev-girar").addEventListener("click", async () => {
    // Con la serie en marcha, cambiar de cámara cortaría la grabación.
    if (!vivo || vivo.lista) { if (vivo) aviso("Termina la serie antes de cambiar de cámara"); return; }
    trasera = !trasera;
    almacen.guardar("nm.tecnica.trasera", trasera);
    try { await abrirCamara(vivo); } catch { mensaje("No se pudo abrir esa cámara.", "error"); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !ev.raiz.hidden) cerrarVivo(); });
  // Al salir de la app, la cámara se apaga.
  document.addEventListener("visibilitychange", () => { if (document.hidden && vivo && vivo.detector) cerrarVivo(); });
  window.addEventListener("resize", () => {
    if (!informe || !$("#inf-grafica") || !$("#inf-grafica").clientWidth) return;
    pintarGrafica();
    pintarRep(informe.rep);
    actualizar(informe.video.currentTime);
  });

  window.NM.tecnica = {
    mostrar(activa) {
      if (!activa) {
        if (vivo) cerrarVivo();
        if (informe) informe.video.pause();
        return;
      }
      if (!ocupado) pintarInicio();
    },
    // Abre el entrenador con un ejercicio de la rutina ya elegido.
    elegir(id) {
      const t = T.deEjercicio(id);
      if (!t) return;
      if (trabajo) trabajo.cancelado = true;
      cerrarInforme();
      ocupado = false;
      elegido = t.id;
      almacen.guardar("nm.tecnica.ejercicio", elegido);
      if (location.hash === "#tecnica") pintarInicio(); else location.hash = "tecnica";
    },
    exportar: () => historial,
    importar(lista) {
      historial = lista.filter(valido).slice(-300);
      almacen.guardar("nm.tecnica", historial);
      if (!ocupado) pintarInicio();
    },
  };
})();
