// Pantalla del entrenador: elegir ejercicio, analizar un video o entrenar en
// vivo, y ver el informe con el esqueleto, las repeticiones y qué corregir.
(function () {
  "use strict";

  const U = window.NM.util, M = window.NM.motor, T = window.NM.tecnicas, L = window.NM.lineas, C = window.NM.correcciones, K = window.NM.comparar, Pose = window.NM.pose;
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
    return h && typeof h.id === "string" && /^\d{4}-\d{2}-\d{2}$/.test(h.fecha) && T.por(h.ejercicio) && Number.isFinite(h.reps) && (h.puntos == null || Number.isFinite(h.puntos));
  }
  const ejercicio = () => T.por(elegido) || T.LISTA[0];
  const medida = (v, unidad, signo) => {
    if (!Number.isFinite(v)) return "—";
    const n = unidad === "s" ? numero(v) : String(Math.round(v));
    return `${signo && Math.round(v) > 0 ? "+" : ""}${n === "-0" ? "0" : n}${unidad === "°" ? "°" : ` ${unidad}`}`;
  };

  // Igual que `medida`, pero sin números negativos: «11 cm por debajo», no «-11 cm».
  const enPalabras = (v, q) => (q.cero && Number.isFinite(v) && Math.round(v) ? `${Math.abs(Math.round(v))} cm ${q.cero[v < 0 ? 1 : 0]}` : medida(v, q.unidad));
  function limiteVerde(q) {
    const [bien, mal] = q.escala, v = mal + (bien - mal) * 0.8;
    if (q.cero && v < 0) return `hasta ${enPalabras(v, q)}`;
    return bien > mal ? `${enPalabras(v, q)} o más` : `hasta ${enPalabras(v, q)}`;
  }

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
          <li><strong>Sigue a una sola persona:</strong> que no haya nadie más ni un espejo detrás de ti. Si el esqueleto se pinta sobre otra persona, ignora ese resultado y grábate de nuevo.</li>
          <li><strong>No ve la curva de la espalda</strong> ni cuánta fuerza haces. En peso muerto y remo, revisa tu espalda en el video.</li>
          <li><strong>El ángulo de la cámara importa mucho.</strong> Grabado en diagonal, los ángulos salen mal; la app te avisa y no pone nota.</li>
          <li><strong>Los colores:</strong> verde está bien, amarillo casi, rojo hay que corregirlo. La línea punteada verde muestra hasta dónde deberías ir. En blanco, esa parte no se califica en ese momento.</li>
          <li><strong>La nota es una guía para compararte contigo mismo,</strong> no un examen. Si algo duele, para y consúltalo con tu entrenador o un médico.</li>
        </ul>
      </details>
      <details class="panel consejos">
        <summary><h2>En qué se basa para decir si está bien</h2></summary>
        <ul>
          <li><strong>Son reglas, no una opinión:</strong> ubica tus articulaciones, mide ángulos y tiempos, y los compara con un límite fijo para cada ejercicio.</li>
          <li><strong>Qué revisar</strong> sale de estudios sobre recorrido y ritmo, de guías y práctica de entrenadores y de lo que pide tu entrenador. Cada medida del informe dice cuál es su caso.</li>
          <li><strong>Con quién te compara:</strong> en sentadilla, flexiones, curl, press de hombros, remo inclinado y tríceps, con voluntarios de un estudio grabados haciendo bien el ejercicio, medidos con este mismo entrenador. En los demás, con la foto de ejemplo o solo con las reglas; el informe te dice cuál.</li>
          <li><strong>Los números exactos son de esta app.</strong> Ningún estudio dice «152 grados está bien y 138 mal». Se ajustaron midiendo a esos voluntarios; donde no hay videos libres son puntos de partida.</li>
          <li><strong>Tiene margen de error.</strong> En un estudio con un modelo de la misma familia, el ángulo de la rodilla falló unos 7° en promedio. Por eso hay una zona amarilla entre el verde y el rojo.</li>
          <li><strong>Los estudios no han probado</strong> que una técnica muy estricta haga crecer más. Sirve para trabajar el músculo que buscas y para que tus repeticiones sean comparables.</li>
          <li><strong>Si tu entrenador te corrige distinto, hazle caso:</strong> te ve completo y conoce tu cuerpo.</li>
        </ul>
        <p class="bloque__meta">Referencia medida a partir de videos de Sai Prashanth y otros, <a href="https://doi.org/10.17632/kgbb3yn47p.2" target="_blank" rel="noopener noreferrer">Mendeley Data</a> (CC BY 4.0). Aquí solo hay medidas nuestras, no sus videos.</p>
        <ul class="fuentes">${T.FUENTES.map(([n, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${esc(n)}</a></li>`).join("")}</ul>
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
  const AMARILLO = "#fdda24", NEGRO = "#131313";

  function ajustarLienzo(lienzo) {
    const r = lienzo.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(r.width * d), h = Math.round(r.height * d);
    if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
    return { g: lienzo.getContext("2d"), w, h, d };
  }

  // Lector de puntos para un cuadro recién detectado.
  const leer = (p) => (n) => { const q = p[M.PUNTOS[n]]; return { x: q[0], y: q[1], v: q[2] }; };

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
            if (p) L.dibujar(g, w / video.videoWidth, d, leer(p), { lado: "D", deFrente: true });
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
  const LEYENDA = `
    <ul class="trazos" aria-label="Qué significan las líneas">
      <li><i class="trazos__bien"></i>Bien</li><li><i class="trazos__regular"></i>Casi</li><li><i class="trazos__corregir"></i>Corregir</li>
      <li><i class="trazos__guia"></i>Hasta dónde ir</li><li><i></i>Sin calificar ahora</li>
    </ul>`;

  // Los mismos límites que usan los colores, en palabras.
  function limites(q) {
    const [bien, mal] = q.escala, rojo = mal + (bien - mal) * 0.45;
    return `Verde: ${limiteVerde(q)}. Rojo: ${bien > mal && !(q.cero && rojo < 0) ? "menos" : "más"} de ${enPalabras(rojo, q)}.`;
  }
  const enMinuscula = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  // Qué pasó en la repetición donde más se notó, con lado, dirección y medida.
  const explicar = (an, q) => C.explicar(an, an.reps[q.peor.n - 1], q.regla, q.peor);
  const cuantas = (q) => (q.fallan === q.de ? (q.de === 1 ? "En tu única repetición" : `En tus ${q.de} repeticiones`) : `En ${q.fallan} de ${q.de} repeticiones`);
  // «Tú» contra el límite y contra gente que lo hace bien.
  function contra(an, q) {
    const texto = (v) => enPalabras(v, q.regla), r = K.rango(an.ej, q.id), n = K.de(an.ej);
    return `
      <dl class="contra">
        <div><dt>Tú, repetición ${q.peor.n}</dt><dd>${texto(q.peor.valor)}</dd></div>
        <div><dt>Bien</dt><dd>${limiteVerde(q.regla)}</dd></div>
        ${r ? `<div><dt>${n.n} personas que lo hacen bien</dt><dd>${r[0] === r[1] ? texto(r[0]) : `${numero(r[0], q.unidad === "s" ? 1 : 0)}–${texto(r[1])}`}</dd></div>` : ""}
      </dl>`;
  }
  function htmlCorreccion(an, q) {
    const e = explicar(an, q);
    return `
      <li>
        <p class="correcciones__nombre">${esc(e.voz)}</p>
        <p><strong>Qué pasó:</strong> ${esc(e.que)}</p>
        <p><strong>Qué hacer:</strong> ${esc(e.haz)}</p>
        <p class="bloque__meta">${cuantas(q)}${q.de > 1 ? `; donde más se notó fue en la ${q.peor.n}` : ""}.</p>
        ${contra(an, q)}
        <button type="button" class="boton boton--icono" data-momento="${q.peor.i}">Ver el momento</button>
      </li>`;
  }

  // «más doblada», «casi igual»: para leer la diferencia sin saber de ángulos.
  function comoVa({ nombre, tu, ref }) {
    const o = nombre === "codo" ? "o" : "a", d = tu - ref;
    return Math.abs(d) <= 12 ? "casi igual" : `${Math.abs(d) > 30 ? "mucho " : ""}más ${d < 0 ? "doblad" : "estirad"}${o}`;
  }
  // Tu postura en los dos momentos clave, con la de referencia encima y la foto de ejemplo.
  function htmlComparar(an, r) {
    const { ej } = an, ref = K.de(ej), foto = fotoDe(ej);
    if (an.vistaMal || an.puntos === null || (!ref && !foto)) return "";
    const momento = (clave, nombre) => {
      const i = r[clave], dif = K.diferencias(an, r, i, clave);
      const lee = dif.map((d) => `${d.nombre} ${d.tu}° (referencia ${d.ref}°)`).join(", ");
      return `
        <figure class="comparar__momento">
          <figcaption>${esc(nombre)}</figcaption>
          <div>
            <div class="comparar__figura" role="img" aria-label="Tu postura: ${esc(lee || nombre)}">${K.dibujo(an, r, i, clave)}</div>
            ${foto ? `<img src="${foto.base}${foto[clave]}.jpg" alt="Foto de ejemplo: ${esc(nombre)}" loading="lazy" data-si-falla="quitar img">` : ""}
          </div>
          ${dif.map((d) => `<p>${d.nombre.charAt(0).toUpperCase()}${d.nombre.slice(1)}: <b>${comoVa(d)}</b>. Tú ${d.tu}°, referencia ${d.ref}°</p>`).join("")}
        </figure>`;
    };
    return `
      <h2>Tú y la referencia</h2>
      <div class="comparar${foto ? "" : " comparar--sola"}">${momento("ini", ej.fases[0])}${momento("pico", ej.fases[2])}</div>
      ${ref ? `<ul class="trazos trazos--clara"><li><i class="trazos__tu"></i>Tú, repetición ${r.n}</li><li><i class="trazos__guia"></i>Referencia</li></ul>` : ""}
      <p class="bloque__meta">${!ref ? "Para este ejercicio aún no hay medidas de referencia: compárate con la foto."
        : ref.fuente === "personas" ? `La referencia es la postura promedio de ${ref.n} personas haciéndolo bien (${ref.reps} repeticiones medidas con este mismo entrenador). Tu cuerpo puede tener otras proporciones: úsala como guía.`
          : "La referencia es la postura de la foto de ejemplo, medida con este mismo entrenador. Es una sola persona: úsala como guía."}</p>`;
  }
  // Foto de ejemplo guardada en la app y cuál de las dos es el inicio.
  function fotoDe(ej) {
    const F = window.FOTOS_EJERCICIOS, dir = F && ej.foto && ej.foto[0];
    if (!dir || !F.locales.includes(dir)) return null;
    return { base: `${F.local}${dir}/`, ini: ej.foto[1], pico: 1 - ej.foto[1] };
  }

  function fraseEsfuerzo(p) {
    if (p < 10) return ["Ritmo parejo", "La última repetición salió casi tan rápida como las primeras: probablemente te quedaban varias."];
    if (p < 30) return ["Buen esfuerzo", "Fuiste perdiendo velocidad de forma normal: seguramente te quedaban pocas repeticiones."];
    return ["Muy cerca del límite", "La última salió mucho más lenta que las primeras: te quedaban muy pocas o ninguna."];
  }

  function abrirInforme(an, url, recortado) {
    const { ej, reps } = an;
    const primero = an.corregir[0];
    const titular = an.vistaMal ? `Grábate ${ej.vista === "lado" ? "de lado" : "de frente"} para tener nota`
      : an.puntos === null ? "Conté tus repeticiones, pero no vi lo suficiente para dar nota"
      : primero ? `Lo primero: ${enMinuscula(explicar(an, primero).voz)}` : "Serie limpia: nada importante que corregir";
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
            <div class="escena" id="inf-escena"><video id="inf-video" playsinline muted loop src="${url}"></video><canvas id="inf-lienzo"></canvas><p class="escena__cartel" id="inf-cartel" hidden></p></div>
            ${an.vistaMal ? "" : LEYENDA}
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
            ${an.vistaMal ? '<p class="vacio-progreso">Repite el video con el ángulo indicado y aquí verás tus correcciones.</p>' : an.puntos === null && !an.corregir.length ? '<p class="vacio-progreso">En este video se te pierde alguna parte del cuerpo. Repítelo con más luz, sin nada que te tape y con el celular un poco más lejos.</p>' : an.corregir.length ? `<ol class="correcciones">${an.corregir.map((q) => htmlCorreccion(an, q)).join("")}</ol>` : '<p>Todas las medidas salieron en buen rango. Sigue así y sube la carga cuando te toque.</p>'}
            ${!an.vistaMal && an.bien.length ? `<p class="logros"><strong>Lo que ya haces bien:</strong> ${esc(an.bien.map((q) => q.nombre.toLowerCase()).join(", "))}.</p>` : ""}
            ${ej.nota ? `<p class="bloque__meta">${esc(ej.nota)}</p>` : ""}
            ${recortado ? `<p class="bloque__meta">Se analizaron los primeros ${Pose.MAX_SEGUNDOS / 60} minutos.</p>` : ""}
          </div>
          <div class="panel" id="inf-comparar" hidden></div>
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
    informe = { an, url, video, rep: 1, ritmo: 0.5, vivo: true, i: 0, cartel: 0, abiertas: new Set() };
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
    const marcas = L.enInforme(an, i);
    L.dibujar(g, k, d, (n) => {
      const j = M.PUNTOS[n];
      return { x: c.X[j][i], y: c.Y[j][i], v: c.V[j][i] };
    }, { lado, deFrente: ej.vista === "frente", marcas });
    // Trazo del recorrido; la bajada lleva el color de su ritmo.
    if (r) {
      const ritmo = !an.vistaMal && r.pruebas.find((q) => q.id === "bajada");
      for (let q = r.ini; q <= i; q += 1) {
        const p = ej.punto(c, q, lado), baja = ej.primero === "sube" ? q > r.p1 : q < r.p0;
        g.beginPath(); g.arc(p.x * k, p.y * k, 2.5 * d, 0, Math.PI * 2);
        g.fillStyle = (baja && ritmo && L.COLOR[ritmo.estado]) || "#fff"; g.fill();
      }
    }
    // Se sostiene un momento para que alcances a leerla.
    const cartel = $("#inf-cartel"), ahora = performance.now();
    if (marcas.voz) { cartel.textContent = marcas.voz; cartel.hidden = false; informe.cartel = ahora; }
    else if (!cartel.hidden && (video.paused || ahora - informe.cartel > 700)) cartel.hidden = true;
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
    const comparar = htmlComparar(an, r);
    $("#inf-comparar").hidden = !comparar;
    $("#inf-comparar").innerHTML = comparar;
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
        ${r.pruebas.map((q, k) => {
          const regla = an.ej.pruebas[k], base = T.baseDe(regla);
          return `<li><details data-prueba="${q.id}" ${informe.abiertas.has(q.id) ? "open" : ""}>
          <summary class="prueba prueba--${an.vistaMal ? "sin-medir" : q.estado}">
            <i aria-hidden="true">${an.vistaMal ? "–" : MARCAS[q.estado]}</i>
            <span>${esc(q.nombre)}<small>${an.vistaMal ? "Sin calificar" : PALABRAS[q.estado]}</small></span>
            <b>${q.valor === null ? "—" : enPalabras(q.valor, regla)}</b>
          </summary>
          <div class="prueba__base">${!an.vistaMal && ["regular", "corregir"].includes(q.estado) ? `<p><strong>${esc(C.explicar(an, r, regla, q).que)}</strong></p>` : ""}<p>${esc(limites(regla))}</p><p><strong>${esc(base.respaldo)}.</strong> ${esc(base.texto)}</p></div>
        </details></li>`;
        }).join("")}
      </ul>
      <p class="bloque__meta">Toca una medida para ver su límite y de dónde sale.</p>`;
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
    U.aislar(ev.raiz, true);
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
        const marcas = estado.lista ? estado.lineas.cuadro(t, p) : undefined;
        L.dibujar(g, w / ev.video.videoWidth, d, leer(p), { lado: estado.lado || "D", deFrente: estado.ej.vista === "frente" || !estado.lado, marcas });
        // El aviso escrito sale mientras pasa; la voz espera al final de la repetición.
        if (marcas && marcas.voz) mensaje(marcas.voz, "corregir");
      }
      if (t - (estado.revisado || 0) > 0.35) { estado.revisado = t; revisarVivo(estado, t); }
    }
    seguir();
  }

  function revisarVivo(estado, t) {
    const { ej } = estado;
    estado.cuadros = estado.cuadros.filter((c) => c.t > t - 22);
    if (!estado.lista) {
      let ultimos = estado.cuadros.filter((c) => c.t > t - 1.2);
      // Un equipo lento ve pocos cuadros por segundo: se le da más tiempo en vez de decir que no te ve.
      if (ultimos.length < 10) ultimos = estado.cuadros.filter((c) => c.t > t - 5).slice(-10);
      const lento = estado.cuadros.filter((c) => c.t > t - 3).length < 18; // menos de 6 por segundo
      const an = ultimos.length >= 10 ? M.analizar(ultimos, ej, { altura }) : { error: "sin-persona" };
      const ancho = ev.video.videoWidth, alto = ev.video.videoHeight;
      const dentro = !an.error && ej.usa.every((n) => {
        const q = an.c.p(n, an.c.n - 1);
        return q.x > ancho * 0.02 && q.x < ancho * 0.98 && q.y > alto * 0.02 && q.y < alto * 0.98;
      });
      let problema = "";
      if (ultimos.length && ultimos.length < 10) { mensaje("Buscándote…"); return; } // te ve, pero aún con pocos cuadros
      if (an.error) problema = "No te veo. Ponte frente a la cámara, a unos 2–3 metros.";
      else if (an.visible < 0.55 || !dentro) problema = "No te veo completo. Aléjate un poco.";
      else if (an.vistaMal) problema = ej.vista === "lado" ? "Gírate: ponte de lado a la cámara." : "Gírate: ponte de frente a la cámara.";
      // Si solo falla el ángulo y suma 12 segundos en posición, se empieza igual: contar sí se puede.
      const soloAngulo = Boolean(problema) && !an.error && an.vistaMal && an.visible >= 0.55 && dentro;
      if (soloAngulo) estado.mal = (estado.mal || 0) + Math.min(1, t - (estado.previo ?? t));
      estado.previo = t;
      const rendirse = soloAngulo && estado.mal > 12;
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
      estado.lineas = L.seguidor(ej, altura);
      estado.lineas.calibrar(an);
      estado.inicio = t;
      ev.conteo.hidden = false;
      ev.terminar.disabled = false;
      const arranque = rendirse ? "Empieza. Cuento, pero sin nota por el ángulo."
        : lento ? "Empieza. Este dispositivo va lento: si me salto repeticiones, mejor analiza un video." : "Listo. Empieza tu serie.";
      mensaje(arranque, "bien");
      decir(arranque);
      grabar(estado);
      return;
    }

    const cuadros = estado.cuadros.filter((c) => c.t > estado.inicio - 0.3);
    if (cuadros.length < 20) return;
    const an = M.analizar(cuadros, ej, { altura });
    if (an.error) return;
    // La escala mejora con más movimiento a la vista.
    if (an.reps.length) { estado.lineas.calibrar(an); estado.lado = an.c.lado; }
    const nuevas = an.reps.filter((r) => r.cerrada && r.t.p0 > estado.ultima + 0.2);
    if (!nuevas.length) return;
    const r = nuevas[nuevas.length - 1];
    estado.reps += nuevas.length;
    estado.ultima = r.t.fin;
    ev.reps.textContent = estado.reps;
    if (navigator.vibrate) navigator.vibrate(30);
    // Una sola corrección a la vez, la peor, y no en cada repetición.
    const peor = an.vistaMal ? null : r.pruebas.map((q, k) => ({ ...q, regla: ej.pruebas[k], peso: ej.pruebas[k].peso || 1 }))
      .filter((q) => q.puntos !== null && q.puntos < 45).sort((a, b) => (100 - b.puntos) * b.peso - (100 - a.puntos) * a.peso)[0];
    if (peor) {
      const { voz } = C.explicar(an, r, peor.regla, peor);
      mensaje(voz, "corregir");
      const repetida = estado.consejo === peor.id && estado.reps - estado.consejoRep < 3;
      decir(repetida ? String(estado.reps) : `${estado.reps}. ${voz}`);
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
    }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    ev.video.srcObject = null;
    ev.raiz.hidden = true;
    U.aislar(ev.raiz, false);
    if (estado && estado.foco && estado.foco.isConnected) estado.foco.focus();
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
  // La repetición se vuelve a pintar mientras corre el video: recuerda qué dejaste abierto.
  vista.addEventListener("toggle", (e) => {
    const id = e.target.dataset && e.target.dataset.prueba;
    if (id && informe && e.target.isConnected) informe.abiertas[e.target.open ? "add" : "delete"](id);
  }, true);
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
    } else if (b.dataset.momento) {
      // Lleva al instante exacto del fallo y se queda quieto para que lo veas.
      informe.video.pause();
      irA(informe.an.c.t0 + Number(b.dataset.momento) / M.FPS + 0.01);
      $("#inf-escena").scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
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
