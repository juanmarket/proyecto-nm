// Plan personal: rutina y dieta. Se arma en el chat, se importa como
// archivo JSON y se puede editar aquí. También registra las sesiones.
//
// Formato del plan (nm.plan):
// { tipo: "nm-plan", version: 1, actualizado: ISO,
//   rutina: { notas, dias: [{ titulo, notas, ejercicios: [
//     { id, nombre, series, reps, descanso, notas }] }] },
//   dieta: { notas, objetivos: { kcal, proteina, carbohidratos, grasas },
//     comidas: [{ nombre, hora, notas, alimentos: [
//       { nombre, cantidad, kcal, proteina, carbohidratos, grasas }] }] } }
// "id" es el de la biblioteca o "c-<nombre>" para ejercicios propios.
(function () {
  "use strict";

  const U = window.NM.util;
  const S = window.NM.sesiones;
  const { $, esc, aviso, almacen, fechaCorta, hoyISO, formatoSeries, ICONOS } = U;
  const EJERCICIOS = window.EJERCICIOS || [];

  // ---------- Modelo ----------
  const texto = (v, max = 300) => (typeof v === "string" ? v.slice(0, max) : v == null ? "" : String(v).slice(0, max));
  const num = (v) => {
    const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(",", "."));
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : null;
  };

  function limpiarEjercicio(e) {
    const nombre = texto(e.nombre, 120).trim();
    let id = texto(e.id, 80).trim();
    if (!id || (!U.ejercicio(id).nombreEn && !id.startsWith("c-"))) id = "c-" + U.slug(nombre || "ejercicio");
    return {
      id,
      nombre: nombre || U.ejercicio(id).nombre,
      series: Math.max(1, Math.min(20, parseInt(e.series, 10) || 3)),
      reps: texto(e.reps, 20) || "8–12",
      descanso: texto(e.descanso, 20),
      notas: texto(e.notas, 300),
      ...(e.movilidad ? { movilidad: true } : {}), // se marca hecho, sin kilos ni progresión
      ...(num(e.maximo) ? { maximo: num(e.maximo) } : {}), // peso máximo propio (por ejemplo, con barra)
    };
  }

  function limpiarAlimento(a) {
    return {
      nombre: texto(a.nombre, 120), cantidad: texto(a.cantidad, 40),
      kcal: num(a.kcal), proteina: num(a.proteina), carbohidratos: num(a.carbohidratos), grasas: num(a.grasas),
    };
  }

  function limpiarPlan(p) {
    p = p && typeof p === "object" ? p : {};
    const r = p.rutina && typeof p.rutina === "object" ? p.rutina : {};
    const d = p.dieta && typeof p.dieta === "object" ? p.dieta : {};
    const obj = d.objetivos && typeof d.objetivos === "object" ? d.objetivos : {};
    return {
      tipo: "nm-plan",
      version: 1,
      actualizado: new Date().toISOString(),
      rutina: {
        notas: texto(r.notas, 2000),
        ...(r.subirEnTope ? { subirEnTope: true } : {}), // subir peso en cuanto se completa el rango
        dias: (Array.isArray(r.dias) ? r.dias : []).slice(0, 14).map((dia, i) => ({
          titulo: texto(dia.titulo, 60) || `Día ${i + 1}`,
          notas: texto(dia.notas, 300),
          ejercicios: (Array.isArray(dia.ejercicios) ? dia.ejercicios : []).slice(0, 30).map(limpiarEjercicio),
        })),
      },
      dieta: {
        notas: texto(d.notas, 3000),
        objetivos: { kcal: num(obj.kcal), proteina: num(obj.proteina), carbohidratos: num(obj.carbohidratos), grasas: num(obj.grasas) },
        comidas: (Array.isArray(d.comidas) ? d.comidas : []).slice(0, 12).map((c, i) => ({
          nombre: texto(c.nombre, 60) || `Comida ${i + 1}`,
          hora: texto(c.hora, 20),
          notas: texto(c.notas, 300),
          alimentos: (Array.isArray(c.alimentos) ? c.alimentos : []).slice(0, 40).map(limpiarAlimento),
        })),
      },
    };
  }

  let plan = almacen.leer("nm.plan", null);
  if (!plan || plan.tipo !== "nm-plan") plan = null;

  // Sobrecarga progresiva: salto mínimo de peso y peso máximo disponible (kg).
  const AJUSTES_INICIALES = { paso: 2.5, maximo: 20 };
  let ajustes = { ...AJUSTES_INICIALES, ...almacen.leer("nm.progresion", {}) };
  const objetivo = (b) => (b.movilidad ? null : S.sugerencia(b.id, b, {
    ...ajustes, maximo: b.maximo || ajustes.maximo, subirEnTope: Boolean(plan && plan.rutina.subirEnTope),
  }));
  const etiquetaObjetivo = (s) => `<span class="objetivo objetivo--${s.tipo}">${esc(s.etiqueta)}</span>`;

  function guardarPlan(nuevo) {
    plan = limpiarPlan(nuevo);
    const guardado = almacen.guardar("nm.plan", plan);
    pintarRutina();
    pintarDieta();
    if (window.NM.diario) window.NM.diario.pintar(); // los objetivos pueden haber cambiado
    return guardado;
  }

  const copia = (o) => JSON.parse(JSON.stringify(o));
  const planVacio = () => limpiarPlan({});

  function mover(lista, i, delta) {
    const j = i + delta;
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }

  // ---------- Selector de ejercicios ----------
  const dialogoSelector = $("#selector");
  let alElegir = null;
  const indice = EJERCICIOS.map((e) => ({ e, t: U.normalizar(`${e.nombre} ${e.nombreEn} ${e.musculo} ${e.equipo}`) }));

  function pintarSelector() {
    const q = $("#selector-buscar").value.trim();
    const tokens = U.normalizar(q).split(/\s+/).filter(Boolean);
    const res = tokens.length
      ? indice.filter(({ t }) => tokens.every((k) => t.includes(k))).map(({ e }) => e).sort((a, b) => a.nombre.length - b.nombre.length).slice(0, 40)
      : [];
    $("#selector-lista").innerHTML =
      (q ? `<li><button type="button" class="selector__item selector__item--propio" data-propio="${esc(q)}">
          <span>Usar «${esc(q)}» como ejercicio propio</span></button></li>` : "") +
      res.map((e) => `<li><button type="button" class="selector__item" data-id="${e.id}">
          <span class="tarjeta__nombre">${esc(e.nombre)}</span>
          <span class="bloque__meta">${esc(e.musculo)} · ${esc(e.equipo)}</span></button></li>`).join("") +
      (!q ? '<li class="vacio">Escribe para buscar entre 1.324 ejercicios.</li>' : !res.length ? '<li class="vacio">Sin resultados en la biblioteca.</li>' : "");
  }

  function elegirEjercicio(cb) {
    alElegir = cb;
    $("#selector-buscar").value = "";
    pintarSelector();
    dialogoSelector.showModal();
    $("#selector-buscar").focus();
  }

  dialogoSelector.addEventListener("input", pintarSelector);
  dialogoSelector.addEventListener("click", (ev) => {
    if (ev.target === dialogoSelector || ev.target.closest("[data-cerrar-selector]")) { dialogoSelector.close(); return; }
    const b = ev.target.closest(".selector__item");
    if (!b || !alElegir) return;
    const elegido = b.dataset.id
      ? { id: b.dataset.id, nombre: U.ejercicio(b.dataset.id).nombre }
      : { id: "c-" + U.slug(b.dataset.propio), nombre: b.dataset.propio };
    dialogoSelector.close();
    alElegir(elegido);
  });

  // ---------- Rutina: vista ----------
  function ultimaHTML(b) {
    const u = b.movilidad ? null : S.ultima(b.id);
    if (!u) return "";
    const s = objetivo(b);
    return `<p class="bloque__ultima">Última (${esc(fechaCorta(u.fecha))}): ${esc(formatoSeries(u.series))}</p>` +
      (s && s.series.length ? `<p class="bloque__objetivo">${etiquetaObjetivo(s)} Hoy: ${esc(formatoSeries(s.series))}</p>` : "");
  }

  // Sesión que toca: la que quedó a medias, o la siguiente a la última
  // registrada en el orden del plan.
  function sesionSiguiente() {
    const dias = plan.rutina.dias;
    const aMedias = dias.map((_, d) => ({ d, b: borradorDe(d) })).filter((x) => x.b).sort((x, y) => (y.b.tocada || 0) - (x.b.tocada || 0))[0];
    if (aMedias) return { dia: aMedias.d, etiqueta: "Sesión a medias", boton: "Continuar sesión" };
    const ultima = S.todas()[0];
    const i = ultima ? dias.findIndex((d) => d.titulo === ultima.dia) : -1;
    for (let k = 1; k <= dias.length; k++) {
      const j = (i + k) % dias.length;
      if (!dias[j].ejercicios.length) continue;
      const hoyHecho = ultima && ultima.fecha === hoyISO();
      return { dia: j, etiqueta: hoyHecho ? "Hoy ya entrenaste. Después sigue" : ultima ? "Te toca" : "Empieza por", boton: "Registrar sesión" };
    }
    return null;
  }

  // "Día A · pecho y espalda" -> título grande y subtítulo.
  function partirTitulo(titulo) {
    const i = titulo.indexOf(" · ");
    if (i < 0) return { titulo, sub: "" };
    const sub = titulo.slice(i + 3);
    return { titulo: titulo.slice(0, i), sub: sub.charAt(0).toUpperCase() + sub.slice(1) };
  }

  // Sesión que toca, con la foto de su primer ejercicio a pantalla completa.
  function htmlHero(sig, dia) {
    const { titulo, sub } = partirTitulo(dia.titulo);
    const conFoto = dia.ejercicios.find((b) => U.fotos(b.id));
    return `
      <section class="hero${conFoto ? "" : " hero--sin-foto"}" aria-label="Sesión que toca">
        <div class="hero__foto">${conFoto ? `<img src="${esc(U.fotos(conFoto.id).inicio)}" alt="" data-si-falla="hero--sin-foto .hero">` : ""}</div>
        <div class="hero__capa">
          <p class="hero__etiqueta">${esc(sig.etiqueta)}</p>
          <h2 class="hero__titulo${titulo.length > 10 ? " hero__titulo--largo" : ""}">${esc(titulo)}</h2>
          ${sub ? `<p class="hero__sub">${esc(sub)}</p>` : ""}
          <p class="hero__meta">${dia.ejercicios.length} ejercicios${dia.notas ? ` · ${esc(dia.notas)}` : ""}</p>
          <button type="button" class="boton boton--primario" data-registrar="${sig.dia}">${sig.boton}</button>
        </div>
      </section>`;
  }

  function htmlEjercicio(b) {
    const e = U.ejercicio(b.id, b.nombre);
    const f = U.fotos(b.id);
    const datos = `data-id="${esc(b.id)}" data-nombre="${esc(b.nombre)}"`;
    return `
      <li class="bloque">
        <div class="bloque__info">
          <button type="button" class="bloque__nombre" ${datos}>${esc(b.nombre || e.nombre)}</button>
          <p class="bloque__dosis"><strong>${b.series} × ${esc(b.reps)}</strong>${b.descanso ? ` · descanso ${esc(b.descanso)}` : ""}</p>
          ${b.notas ? `<p class="bloque__nota">${esc(b.notas)}</p>` : ""}
          ${ultimaHTML(b)}
        </div>
        ${f ? `<button type="button" class="bloque__foto" ${datos} aria-label="Ver ejemplo de ${esc(b.nombre)}">
          <img src="${esc(f.inicio)}" alt="" loading="lazy" data-si-falla="quitar .bloque__foto"></button>` : ""}
      </li>`;
  }

  function pintarRutina() {
    const cont = $("#rutina-vista");
    if (!cont) return;
    const dias = plan ? plan.rutina.dias : [];
    const sig = dias.length && !editandoRutina ? sesionSiguiente() : null;
    $("#rutina-hero").innerHTML = sig ? htmlHero(sig, dias[sig.dia]) : "";
    $("#rutina-acciones").hidden = editandoRutina;
    $("#rutina-opciones").hidden = editandoRutina;
    $("#progresion").hidden = editandoRutina;
    $("#prog-salto-grande").hidden = Boolean(plan && plan.rutina.subirEnTope);
    if (editandoRutina) return;
    if (!dias.length) {
      cont.innerHTML = `
        <div class="panel vacio-plan">
          <h2>Aún no tienes rutina</h2>
          <p>La armamos juntos en el chat y la cargas con <strong>Importar plan</strong>. También puedes crearla tú con <strong>Editar</strong>.</p>
        </div>`;
      return;
    }
    // Los días que la persona abrió siguen abiertos al volver a pintar.
    const abiertos = new Set([...cont.querySelectorAll(".dia[open]")].map((d) => d.dataset.titulo));
    cont.innerHTML = `
      <div class="dias">
        ${dias.map((dia, d) => {
          const ultimaSesion = S.todas().find((s) => s.dia === dia.titulo);
          const { titulo, sub } = partirTitulo(dia.titulo);
          const toca = sig && sig.dia === d;
          return `
          <details class="panel dia" data-titulo="${esc(dia.titulo)}" ${abiertos.has(dia.titulo) ? "open" : ""}>
            <summary>
              <div class="dia__textos">
                <h3>${esc(titulo)}${toca ? ' <span class="dia__marca">Te toca</span>' : ""}</h3>
                ${sub ? `<p>${esc(sub)}</p>` : ""}
                <p class="dia__num">${dia.ejercicios.length} ejercicios${ultimaSesion ? ` · último registro ${esc(fechaCorta(ultimaSesion.fecha))}` : ""}</p>
              </div>
            </summary>
            ${dia.notas ? `<p class="dia__notas">${esc(dia.notas)}</p>` : ""}
            <ol>${dia.ejercicios.map(htmlEjercicio).join("")}</ol>
            ${dia.ejercicios.length ? `
              <div class="dia__pie">
                <button type="button" class="boton" data-registrar="${d}" aria-label="Registrar sesión de ${esc(dia.titulo)}">Registrar esta sesión</button>
              </div>` : ""}
          </details>`;
        }).join("")}
      </div>
      ${plan.rutina.notas ? `
        <details class="panel consejos notas-rutina">
          <summary><h2>Notas de la rutina</h2></summary>
          <div class="notas-plan">${htmlNotas(plan.rutina.notas)}</div>
        </details>` : ""}`;
  }

  // ---------- Rutina: editor ----------
  let editandoRutina = false;
  let edRutina = null;

  function pintarEditorRutina() {
    const cont = $("#rutina-vista");
    cont.innerHTML = `
      <form class="editor" id="editor-rutina">
        <div class="panel">
          <label class="selector"><span>Notas generales de la rutina</span>
            <textarea rows="3" data-campo="notas" placeholder="Ej.: calentar 10 min, subir peso cuando llegues al tope de repeticiones…">${esc(edRutina.notas)}</textarea>
          </label>
        </div>
        ${edRutina.dias.map((dia, d) => `
          <section class="panel editor__dia">
            <div class="editor__dia-cabecera">
              <label class="selector"><span>Día ${d + 1}</span>
                <input type="text" value="${esc(dia.titulo)}" data-d="${d}" data-campo="titulo" maxlength="60">
              </label>
              <div class="acciones-fila">
                <button type="button" class="icono-btn" data-accion="subir-dia" data-d="${d}" aria-label="Subir día">${ICONOS.arriba}</button>
                <button type="button" class="icono-btn" data-accion="bajar-dia" data-d="${d}" aria-label="Bajar día">${ICONOS.abajo}</button>
                <button type="button" class="icono-btn icono-btn--peligro" data-accion="borrar-dia" data-d="${d}" aria-label="Borrar día">${ICONOS.borrar}</button>
              </div>
            </div>
            <label class="selector"><span>Notas del día <em>opcional</em></span>
              <input type="text" value="${esc(dia.notas)}" data-d="${d}" data-campo="notas-dia" maxlength="300">
            </label>
            <ol class="editor__lista">
              ${dia.ejercicios.map((b, i) => `
                <li class="editor__ej">
                  <div class="editor__ej-cabecera">
                    <button type="button" class="editor__ej-nombre" data-accion="cambiar-ej" data-d="${d}" data-i="${i}" title="Cambiar ejercicio">
                      ${esc(b.nombre)}<span>Cambiar</span>
                    </button>
                    <div class="acciones-fila">
                      <button type="button" class="icono-btn" data-accion="subir-ej" data-d="${d}" data-i="${i}" aria-label="Subir ejercicio">${ICONOS.arriba}</button>
                      <button type="button" class="icono-btn" data-accion="bajar-ej" data-d="${d}" data-i="${i}" aria-label="Bajar ejercicio">${ICONOS.abajo}</button>
                      <button type="button" class="icono-btn icono-btn--peligro" data-accion="borrar-ej" data-d="${d}" data-i="${i}" aria-label="Quitar ejercicio">${ICONOS.borrar}</button>
                    </div>
                  </div>
                  <div class="editor__ej-campos">
                    <label class="selector"><span>Series</span><input type="number" min="1" max="20" inputmode="numeric" value="${b.series}" data-d="${d}" data-i="${i}" data-campo="series"></label>
                    <label class="selector"><span>Reps</span><input type="text" value="${esc(b.reps)}" data-d="${d}" data-i="${i}" data-campo="reps" maxlength="20" placeholder="8–12"></label>
                    <label class="selector"><span>Descanso</span><input type="text" value="${esc(b.descanso)}" data-d="${d}" data-i="${i}" data-campo="descanso" maxlength="20" placeholder="90 s"></label>
                    <label class="selector editor__nota"><span>Nota</span><input type="text" value="${esc(b.notas)}" data-d="${d}" data-i="${i}" data-campo="notas-ej" maxlength="300" placeholder="Técnica, tempo…"></label>
                  </div>
                </li>`).join("")}
            </ol>
            <button type="button" class="boton boton--icono" data-accion="agregar-ej" data-d="${d}">+ Añadir ejercicio</button>
          </section>`).join("")}
        <button type="button" class="boton" data-accion="agregar-dia">+ Añadir día</button>
        <div class="editor__pie">
          <button type="button" class="boton boton--texto" data-accion="cancelar">Cancelar</button>
          <button type="submit" class="boton boton--primario">Guardar rutina</button>
        </div>
      </form>`;
  }

  function editarRutina() {
    editandoRutina = true;
    edRutina = copia((plan || planVacio()).rutina);
    if (!edRutina.dias.length) edRutina.dias.push({ titulo: "Día 1", notas: "", ejercicios: [] });
    pintarRutina();
    pintarEditorRutina();
  }

  function terminarEdicionRutina() {
    editandoRutina = false;
    edRutina = null;
    pintarRutina();
  }

  function iniciarRutina() {
    $("#editar-rutina").addEventListener("click", editarRutina);
    $("#imprimir-rutina").addEventListener("click", () => window.print());
    $("#rutina-hero").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-registrar]");
      if (b) abrirSesion(Number(b.dataset.registrar));
    });
    // Al imprimir se despliega todo y después vuelve a como estaba.
    let cerrados = [];
    window.addEventListener("beforeprint", () => {
      cerrados = [...document.querySelectorAll("#rutina-vista details:not([open])")];
      cerrados.forEach((d) => { d.open = true; });
    });
    window.addEventListener("afterprint", () => cerrados.forEach((d) => { d.open = false; }));

    const cont = $("#rutina-vista");
    cont.addEventListener("input", (ev) => {
      if (!editandoRutina) return;
      const t = ev.target, c = t.dataset.campo;
      if (!c) return;
      if (c === "notas") edRutina.notas = t.value;
      else if (c === "titulo") edRutina.dias[t.dataset.d].titulo = t.value;
      else if (c === "notas-dia") edRutina.dias[t.dataset.d].notas = t.value;
      else {
        const ej = edRutina.dias[t.dataset.d].ejercicios[t.dataset.i];
        if (c === "series") ej.series = t.value;
        else if (c === "notas-ej") ej.notas = t.value;
        else ej[c] = t.value;
      }
    });

    cont.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const base = plan || planVacio();
      const ok = guardarPlan({ ...base, rutina: edRutina });
      terminarEdicionRutina();
      if (ok) aviso("Rutina guardada");
    });

    cont.addEventListener("click", (ev) => {
      const btnDetalle = ev.target.closest(".bloque [data-id]");
      if (btnDetalle && !editandoRutina) { window.NM.app.abrirDetalle(btnDetalle.dataset.id, btnDetalle.dataset.nombre); return; }
      const registrar = ev.target.closest("[data-registrar]");
      if (registrar) { abrirSesion(Number(registrar.dataset.registrar)); return; }

      const b = ev.target.closest("[data-accion]");
      if (!b || !editandoRutina) return;
      const d = Number(b.dataset.d), i = Number(b.dataset.i);
      const dias = edRutina.dias;
      switch (b.dataset.accion) {
        case "cancelar":
          if (confirm("¿Salir sin guardar los cambios?")) terminarEdicionRutina();
          return;
        case "agregar-dia":
          dias.push({ titulo: `Día ${dias.length + 1}`, notas: "", ejercicios: [] });
          break;
        case "borrar-dia":
          if (!confirm(`¿Borrar «${dias[d].titulo}» y sus ejercicios?`)) return;
          dias.splice(d, 1);
          break;
        case "subir-dia": mover(dias, d, -1); break;
        case "bajar-dia": mover(dias, d, 1); break;
        case "subir-ej": mover(dias[d].ejercicios, i, -1); break;
        case "bajar-ej": mover(dias[d].ejercicios, i, 1); break;
        case "borrar-ej": dias[d].ejercicios.splice(i, 1); break;
        case "agregar-ej":
          elegirEjercicio((e) => {
            dias[d].ejercicios.push({ ...e, series: 3, reps: "8–12", descanso: "90 s", notas: "" });
            pintarEditorRutina();
          });
          return;
        case "cambiar-ej":
          elegirEjercicio((e) => {
            const { series, reps, descanso, notas } = dias[d].ejercicios[i];
            dias[d].ejercicios[i] = { ...e, series, reps, descanso, notas };
            pintarEditorRutina();
          });
          return;
        default: return;
      }
      pintarEditorRutina();
    });
  }

  // ---------- Registro de sesión ----------
  // Se guarda un borrador en cuanto se anota algo, así no se pierde nada si
  // se cierra la ventana a mitad del entrenamiento.
  // Hay un borrador por día de la rutina: { "título del día": sesión }.
  const dialogoSesion = $("#sesion");
  let sesion = null;

  function leerBorradores() {
    const b = almacen.leer("nm.borrador", null);
    if (!b || typeof b !== "object") return {};
    if (!Array.isArray(b.ejercicios)) return b;
    const dia = plan && plan.rutina.dias[b.dia]; // formato anterior: un solo borrador
    return dia ? { [dia.titulo]: b } : {};
  }
  // El borrador de un día sirve mientras ese día tenga los mismos ejercicios,
  // aunque se haya cambiado otra parte del plan.
  function borradorDe(d) {
    const dia = plan.rutina.dias[d], b = leerBorradores()[dia.titulo];
    const sirve = b && Array.isArray(b.ejercicios) && b.ejercicios.length === dia.ejercicios.length &&
      b.ejercicios.every((ej, i) => ej && ej.id === dia.ejercicios[i].id && Array.isArray(ej.series));
    return sirve ? { ...b, dia: d } : null;
  }

  function nuevaSesion(d) {
    return {
      dia: d,
      fecha: hoyISO(),
      ejercicios: plan.rutina.dias[d].ejercicios.map((b) => {
        // Se propone el peso del objetivo de hoy; las repeticiones las anota la persona.
        const s = objetivo(b);
        const series = Array.from({ length: b.series }, (_, k) => {
          const meta = s && s.series[k];
          return { kg: meta && meta.kg ? String(meta.kg) : "", reps: "" };
        });
        return { id: b.id, series };
      }),
    };
  }

  const tituloSesion = () => plan.rutina.dias[sesion.dia].titulo;
  function guardarBorrador() {
    sesion.tocada = Date.now();
    almacen.guardar("nm.borrador", { ...leerBorradores(), [tituloSesion()]: sesion });
  }
  function borrarBorrador() {
    const { [tituloSesion()]: _, ...otros } = leerBorradores();
    if (Object.keys(otros).length) almacen.guardar("nm.borrador", otros); else localStorage.removeItem("nm.borrador");
  }

  // Qué se escribe en la casilla del peso: kilos, lastre opcional o nada (bandas).
  function pistaPeso(id, nombre) {
    const equipo = U.ejercicio(id).equipoEn;
    return equipo === "body weight" ? "lastre" : equipo.includes("band") || /banda/i.test(nombre) ? "sin kg" : "kg";
  }
  const llevaPeso = (id, nombre) => pistaPeso(id, nombre) === "kg" && (Boolean(U.ejercicio(id).nombreEn) || /mancuerna|barra|goblet|disco/i.test(nombre));

  function htmlSeries(ej, e) {
    const b = plan.rutina.dias[sesion.dia].ejercicios[e];
    const pistaKg = pistaPeso(ej.id, b.nombre);
    const meta = objetivo(b);
    return ej.series.map((s, k) => {
      // Repeticiones objetivo de esta serie: se muestran como guía y la casilla
      // se pone verde al alcanzarlas.
      const reps = meta && meta.series[k] ? meta.series[k].reps : null;
      return `
      <div class="serie-fila">
        <span class="serie-num">${k + 1}</span>
        <input type="number" inputmode="decimal" step="0.25" min="0" max="1000" aria-label="Serie ${k + 1}: kilos"
          placeholder="${pistaKg}" value="${esc(s.kg)}" data-e="${e}" data-s="${k}" data-campo="kg">
        <input type="number" inputmode="numeric" step="1" min="1" max="200" aria-label="Serie ${k + 1}: repeticiones"
          placeholder="${esc(reps ?? b.reps.replace(/ por .*/, ""))}" value="${esc(s.reps)}" data-e="${e}" data-s="${k}" data-campo="reps"
          ${reps ? `data-objetivo="${reps}"` : ""} class="${reps && Number(s.reps) >= reps ? "cumplida" : ""}">
      </div>`;
    }).join("");
  }

  // Movilidad: un solo botón para marcar el ejercicio como hecho.
  function htmlHecho(ej, e) {
    const hecho = ej.series.every((s) => s.reps);
    return `<button type="button" class="hecho" data-hecho="${e}" aria-pressed="${hecho}">${hecho ? "✓ Hecho" : "Marcar como hecho"}</button>`;
  }

  function pintarSesion() {
    const dia = plan.rutina.dias[sesion.dia];
    const soloMovilidad = dia.ejercicios.every((b) => b.movilidad);
    $("#sesion-contenido").innerHTML = `
      <form class="sesion__form" id="form-sesion" novalidate>
        <div class="detalle__cabecera">
          <div>
            <h2 id="sesion-titulo">${esc(dia.titulo)}</h2>
          </div>
          <button type="button" class="cerrar" data-cerrar-sesion aria-label="Cerrar">${ICONOS.cerrar}</button>
        </div>
        <div class="sesion__intro">
          <label class="selector sesion__fecha">
            <span>Fecha</span>
            <input type="date" id="sesion-fecha" value="${esc(sesion.fecha)}" max="${hoyISO()}" required>
          </label>
          <p class="sesion__ayuda">${soloMovilidad ? "Marca cada ejercicio cuando lo termines." : "Anota el peso y las repeticiones de cada serie. Las series sin repeticiones no se guardan."}</p>
        </div>
        ${sesion.ejercicios.map((ej, e) => {
          const b = dia.ejercicios[e];
          const u = b.movilidad ? null : S.ultima(ej.id);
          const s = objetivo(b);
          return `
          <section class="ej-sesion">
            <div class="ej-sesion__cabecera">
              <h3><button type="button" class="ej-sesion__ver" data-id="${esc(ej.id)}" data-nombre="${esc(b.nombre)}" title="Ver ejemplo">${esc(b.nombre)}</button></h3>
              <span class="etiqueta">${b.series} × ${esc(b.reps)}</span>
            </div>
            ${b.notas ? `<p class="bloque__nota">${esc(b.notas)}</p>` : ""}
            ${u ? `<p class="ej-sesion__ultima">Última vez (${esc(fechaCorta(u.fecha))}): ${esc(formatoSeries(u.series))}</p>` : ""}
            ${s ? `<p class="ej-sesion__objetivo">${etiquetaObjetivo(s)} ${esc(s.texto)}</p>` : ""}
            ${b.movilidad ? htmlHecho(ej, e) : `
            <div class="series">
              <div class="serie-fila serie-fila--cabecera" aria-hidden="true"><span>Serie</span><span>kg</span><span>Reps</span></div>
              <div data-series="${e}">${htmlSeries(ej, e)}</div>
            </div>
            <button type="button" class="boton boton--texto boton--icono" data-agregar-serie="${e}">+ Añadir serie</button>`}
          </section>`;
        }).join("")}
        <div class="sesion__pie">
          <button type="button" class="boton boton--texto" data-descartar>Descartar</button>
          <button type="submit" class="boton boton--primario">Guardar sesión</button>
        </div>
      </form>`;
  }

  function abrirSesion(d) {
    const borrador = borradorDe(d);
    sesion = borrador || nuevaSesion(d);
    pintarSesion();
    dialogoSesion.showModal();
    if (borrador) aviso(borrador.fecha === hoyISO() ? "Recuperamos lo que llevabas" : `Recuperamos lo que anotaste el ${U.diaMes(borrador.fecha)}. Revisa la fecha.`);
    const primero = dialogoSesion.querySelector('input[data-campo="reps"]');
    if (primero) primero.focus();
  }

  function terminarSesion() {
    borrarBorrador();
    sesion = null;
    dialogoSesion.close();
  }

  function guardarSesion() {
    const fecha = $("#sesion-fecha").value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) { aviso("Elige una fecha válida"); return; }
    const dia = plan.rutina.dias[sesion.dia];
    const ejercicios = sesion.ejercicios.map((ej, e) => ({
      id: ej.id,
      nombre: dia.ejercicios[e].nombre,
      ...(dia.ejercicios[e].movilidad ? { movilidad: true } : {}),
      series: ej.series
        .map((s) => ({ kg: parseFloat(s.kg), reps: parseInt(s.reps, 10) }))
        .filter((s) => s.reps > 0 && s.reps <= 200)
        .map((s) => ({ kg: s.kg > 0 && s.kg <= 1000 ? s.kg : null, reps: s.reps })),
    })).filter((ej) => ej.series.length);
    if (!ejercicios.length) { aviso(dia.ejercicios.every((b) => b.movilidad) ? "Marca al menos un ejercicio" : "Anota las repeticiones de al menos una serie"); return; }
    // Sin el peso no se puede calcular el objetivo de la próxima vez.
    const sinPeso = ejercicios.filter((ej) => !ej.movilidad && ej.series.every((s) => !s.kg) && llevaPeso(ej.id, ej.nombre)).map((ej) => ej.nombre);
    if (sinPeso.length && !confirm(`No anotaste los kilos en: ${sinPeso.join(", ")}. Sin ese dato la app no sabrá cuándo subirte el peso. ¿Guardar así?`)) return;
    const nueva = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      fecha, dia: dia.titulo, creada: new Date().toISOString(), ejercicios,
    };
    const soloMovilidad = ejercicios.every((ej) => ej.movilidad);
    const conPrevio = ejercicios.filter((ej) => !ej.movilidad).map((ej) => [S.ultima(ej.id), ej]).filter(([previo]) => previo);
    const mejoras = conPrevio.filter(([previo, ej]) => S.supera(previo, ej)).length;
    if (!S.agregar(nueva)) { aviso("No se pudo guardar: el navegador no tiene espacio o no lo permite. Tu borrador sigue aquí.", true); return; }
    terminarSesion();
    pintarRutina();
    window.NM.app.dibujarCargas();
    aviso(soloMovilidad ? "Movilidad completada" : conPrevio.length
      ? `Sesión guardada · progresaste en ${mejoras} de ${conPrevio.length} ejercicios`
      : "Sesión guardada: ya tienes tu punto de partida");
  }

  function iniciarSesiones() {
    dialogoSesion.addEventListener("input", (ev) => {
      const t = ev.target;
      if (!sesion) return;
      if (t.id === "sesion-fecha") sesion.fecha = t.value;
      else if (t.dataset.campo) {
        sesion.ejercicios[t.dataset.e].series[t.dataset.s][t.dataset.campo] = t.value;
        if (t.dataset.objetivo) t.classList.toggle("cumplida", Number(t.value) >= Number(t.dataset.objetivo));
      }
      guardarBorrador();
    });
    dialogoSesion.addEventListener("click", (ev) => {
      if (ev.target === dialogoSesion || ev.target.closest("[data-cerrar-sesion]")) { dialogoSesion.close(); return; }
      const ver = ev.target.closest(".ej-sesion__ver");
      if (ver) { window.NM.app.abrirDetalle(ver.dataset.id, ver.dataset.nombre); return; }
      const hecho = ev.target.closest("[data-hecho]");
      if (hecho) {
        const e = Number(hecho.dataset.hecho);
        const ej = sesion.ejercicios[e];
        const reps = (plan.rutina.dias[sesion.dia].ejercicios[e].reps.match(/\d+/g) || ["1"]).pop();
        const marcar = !ej.series.every((s) => s.reps);
        ej.series.forEach((s) => { s.reps = marcar ? reps : ""; });
        guardarBorrador();
        hecho.setAttribute("aria-pressed", String(marcar));
        hecho.textContent = marcar ? "✓ Hecho" : "Marcar como hecho";
        return;
      }
      const agregar = ev.target.closest("[data-agregar-serie]");
      if (agregar) {
        const e = Number(agregar.dataset.agregarSerie);
        const series = sesion.ejercicios[e].series;
        series.push({ kg: series.length ? series[series.length - 1].kg : "", reps: "" });
        guardarBorrador();
        $(`[data-series="${e}"]`, dialogoSesion).innerHTML = htmlSeries(sesion.ejercicios[e], e);
        const nuevos = dialogoSesion.querySelectorAll(`[data-e="${e}"][data-campo="reps"]`);
        nuevos[nuevos.length - 1].focus();
        return;
      }
      if (ev.target.closest("[data-descartar]") && confirm("¿Descartar lo anotado en esta sesión?")) terminarSesion();
    });
    dialogoSesion.addEventListener("submit", (ev) => { ev.preventDefault(); guardarSesion(); });
    dialogoSesion.addEventListener("close", () => {
      if (sesion && plan.rutina.dias[sesion.dia] && borradorDe(sesion.dia)) aviso("Guardado como borrador");
      sesion = null;
      pintarRutina(); // actualiza la sesión que toca (a medias o siguiente)
    });
  }

  // ---------- Dieta ----------
  const MACROS = [
    ["kcal", "Calorías", "kcal"],
    ["proteina", "Proteína", "g"],
    ["carbohidratos", "Carbohidratos", "g"],
    ["grasas", "Grasas", "g"],
  ];
  const sumar = (alimentos) => Object.fromEntries(MACROS.map(([k]) => [k, alimentos.reduce((s, a) => s + (a[k] || 0), 0)]));
  const fmt = (n) => Math.round(n).toLocaleString("es");

  let editandoDieta = false;
  let edDieta = null;

  // Las notas son texto plano: los renglones en mayúsculas pasan a títulos y los «- » o «1. » a listas.
  function htmlNotas(texto) {
    let html = "", lista = "";
    const cerrar = () => { if (lista) html += `</${lista}>`; lista = ""; };
    for (const linea of String(texto).split(/\r?\n/).map((l) => l.trim())) {
      const punto = linea.match(/^(-|\d+[.)]) +(.+)$/);
      if (punto) {
        const tipo = punto[1] === "-" ? "ul" : "ol";
        if (lista !== tipo) { cerrar(); html += `<${tipo}>`; lista = tipo; }
        html += `<li>${esc(punto[2])}</li>`;
        continue;
      }
      cerrar();
      if (!linea) continue;
      const titulo = linea.length > 3 && linea === linea.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(linea);
      html += titulo ? `<h3>${esc(linea.charAt(0) + linea.slice(1).toLowerCase())}</h3>` : `<p>${esc(linea)}</p>`;
    }
    cerrar();
    return html;
  }

  function pintarDieta() {
    const cont = $("#dieta-vista");
    if (!cont) return;
    $("#dieta-acciones").hidden = editandoDieta;
    $("#diario").hidden = editandoDieta;
    if (editandoDieta) return;
    const dieta = plan ? plan.dieta : null;
    const hayObjetivos = dieta && MACROS.some(([k]) => dieta.objetivos[k] != null);
    if (!dieta || (!dieta.comidas.length && !dieta.notas && !hayObjetivos)) {
      cont.innerHTML = `
        <div class="panel vacio-plan">
          <h2>Aún no tienes dieta</h2>
          <p>La armamos juntos en el chat según tus datos, gustos y horarios, y la cargas con <strong>Importar plan</strong> en la sección Rutina. También puedes crearla tú con <strong>Editar plan</strong>.</p>
        </div>`;
      return;
    }
    const total = sumar(dieta.comidas.flatMap((c) => c.alimentos));
    const hayDatos = dieta.comidas.some((c) => c.alimentos.some((a) => a.kcal != null));
    cont.innerHTML = `
      <div class="metricas metricas--4">
        ${MACROS.map(([k, etiqueta, u]) => {
          const obj = dieta.objetivos[k];
          return `<div class="metrica">
            <p class="metrica__etiqueta">${etiqueta}</p>
            <p class="metrica__valor">${obj != null ? fmt(obj) : "—"}<small>${u}</small></p>
            ${hayDatos ? `<p class="metrica__detalle">El ejemplo suma ${fmt(total[k])}\u00a0${u}</p>` : ""}
          </div>`;
        }).join("")}
      </div>
      ${dieta.notas ? `<div class="panel notas-plan"><h2>Guía</h2>${htmlNotas(dieta.notas)}</div>` : ""}
      ${dieta.comidas.length ? '<h2 class="comidas__titulo">Comidas</h2>' : ""}
      <div class="comidas">
        ${dieta.comidas.map((c) => {
          const t = sumar(c.alimentos);
          return `
          <article class="panel comida">
            <header class="comida__cabecera">
              <h3>${esc(c.nombre)}</h3>
              ${c.hora ? `<span class="etiqueta">${esc(c.hora)}</span>` : ""}
            </header>
            <ul class="alimentos">
              ${c.alimentos.map((a) => `
                <li>
                  <span class="alimento__nombre">${esc(a.nombre)}${a.cantidad ? ` <em>${esc(a.cantidad)}</em>` : ""}</span>
                  ${a.kcal != null ? `<span class="alimento__macros">${fmt(a.kcal)} kcal${a.proteina != null ? ` · ${fmt(a.proteina)} g P` : ""}</span>` : ""}
                </li>`).join("")}
            </ul>
            ${c.alimentos.some((a) => a.kcal != null) ? `<p class="comida__total">${fmt(t.kcal)} kcal · P ${fmt(t.proteina)} g · C ${fmt(t.carbohidratos)} g · G ${fmt(t.grasas)} g</p>` : ""}
            ${c.notas ? `<p class="bloque__nota">${esc(c.notas)}</p>` : ""}
          </article>`;
        }).join("")}
      </div>`;
  }

  function pintarEditorDieta() {
    const o = edDieta.objetivos;
    $("#dieta-vista").innerHTML = `
      <form class="editor" id="editor-dieta">
        <div class="panel">
          <h2>Objetivos diarios</h2>
          <div class="editor__macros">
            ${MACROS.map(([k, etiqueta, u]) => `
              <label class="selector"><span>${etiqueta} (${u})</span>
                <input type="number" min="0" inputmode="decimal" value="${o[k] ?? ""}" data-obj="${k}">
              </label>`).join("")}
          </div>
        </div>
        ${edDieta.comidas.map((c, m) => `
          <section class="panel editor__dia">
            <div class="editor__dia-cabecera">
              <div class="editor__comida-datos">
                <label class="selector"><span>Comida ${m + 1}</span><input type="text" value="${esc(c.nombre)}" data-m="${m}" data-campo="nombre" maxlength="60"></label>
                <label class="selector"><span>Hora</span><input type="text" value="${esc(c.hora)}" data-m="${m}" data-campo="hora" maxlength="20" placeholder="7:00"></label>
              </div>
              <div class="acciones-fila">
                <button type="button" class="icono-btn" data-accion="subir-comida" data-m="${m}" aria-label="Subir comida">${ICONOS.arriba}</button>
                <button type="button" class="icono-btn" data-accion="bajar-comida" data-m="${m}" aria-label="Bajar comida">${ICONOS.abajo}</button>
                <button type="button" class="icono-btn icono-btn--peligro" data-accion="borrar-comida" data-m="${m}" aria-label="Borrar comida">${ICONOS.borrar}</button>
              </div>
            </div>
            <div class="alimentos-editor">
              <div class="alimento-fila alimento-fila--cabecera" aria-hidden="true">
                <span>Alimento</span><span>Cantidad</span><span>kcal</span><span>P</span><span>C</span><span>G</span><span></span>
              </div>
              ${c.alimentos.map((a, i) => `
                <div class="alimento-fila">
                  <input type="text" value="${esc(a.nombre)}" data-m="${m}" data-i="${i}" data-campo="nombre" aria-label="Alimento" placeholder="Alimento">
                  <input type="text" value="${esc(a.cantidad)}" data-m="${m}" data-i="${i}" data-campo="cantidad" aria-label="Cantidad" placeholder="100 g">
                  ${["kcal", "proteina", "carbohidratos", "grasas"].map((k) => `
                    <input type="number" min="0" step="0.1" inputmode="decimal" value="${a[k] ?? ""}" data-m="${m}" data-i="${i}" data-campo="${k}" aria-label="${k}">`).join("")}
                  <button type="button" class="icono-btn icono-btn--peligro" data-accion="borrar-alimento" data-m="${m}" data-i="${i}" aria-label="Quitar alimento">${ICONOS.borrar}</button>
                </div>`).join("")}
            </div>
            <button type="button" class="boton boton--icono" data-accion="agregar-alimento" data-m="${m}">+ Añadir alimento</button>
            <label class="selector"><span>Notas de la comida <em>opcional</em></span>
              <input type="text" value="${esc(c.notas)}" data-m="${m}" data-campo="notas" maxlength="300">
            </label>
          </section>`).join("")}
        <button type="button" class="boton" data-accion="agregar-comida">+ Añadir comida</button>
        <div class="panel">
          <label class="selector"><span>Notas generales (suplementos, agua, comidas libres…)</span>
            <textarea rows="4" data-campo="notas-dieta">${esc(edDieta.notas)}</textarea>
          </label>
        </div>
        <div class="editor__pie">
          <button type="button" class="boton boton--texto" data-accion="cancelar">Cancelar</button>
          <button type="submit" class="boton boton--primario">Guardar dieta</button>
        </div>
      </form>`;
  }

  function editarDieta() {
    editandoDieta = true;
    edDieta = copia((plan || planVacio()).dieta);
    if (!edDieta.comidas.length) edDieta.comidas.push({ nombre: "Desayuno", hora: "", notas: "", alimentos: [] });
    pintarDieta();
    pintarEditorDieta();
  }

  function terminarEdicionDieta() {
    editandoDieta = false;
    edDieta = null;
    pintarDieta();
  }

  function iniciarDieta() {
    $("#editar-dieta").addEventListener("click", editarDieta);
    const cont = $("#dieta-vista");
    cont.addEventListener("input", (ev) => {
      if (!editandoDieta) return;
      const t = ev.target;
      if (t.dataset.obj) { edDieta.objetivos[t.dataset.obj] = t.value; return; }
      const c = t.dataset.campo;
      if (c === "notas-dieta") { edDieta.notas = t.value; return; }
      if (!c) return;
      const comida = edDieta.comidas[t.dataset.m];
      if (t.dataset.i != null) comida.alimentos[t.dataset.i][c] = t.value;
      else comida[c] = t.value;
    });
    cont.addEventListener("submit", (ev) => {
      ev.preventDefault();
      // Quita filas de alimento vacías antes de guardar.
      edDieta.comidas.forEach((c) => { c.alimentos = c.alimentos.filter((a) => String(a.nombre).trim()); });
      const ok = guardarPlan({ ...(plan || planVacio()), dieta: edDieta });
      terminarEdicionDieta();
      if (ok) aviso("Dieta guardada");
    });
    cont.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-accion]");
      if (!b || !editandoDieta) return;
      const m = Number(b.dataset.m), i = Number(b.dataset.i);
      const comidas = edDieta.comidas;
      switch (b.dataset.accion) {
        case "cancelar":
          if (confirm("¿Salir sin guardar los cambios?")) terminarEdicionDieta();
          return;
        case "agregar-comida": comidas.push({ nombre: `Comida ${comidas.length + 1}`, hora: "", notas: "", alimentos: [] }); break;
        case "borrar-comida":
          if (!confirm(`¿Borrar «${comidas[m].nombre}»?`)) return;
          comidas.splice(m, 1);
          break;
        case "subir-comida": mover(comidas, m, -1); break;
        case "bajar-comida": mover(comidas, m, 1); break;
        case "agregar-alimento":
          comidas[m].alimentos.push({ nombre: "", cantidad: "", kcal: null, proteina: null, carbohidratos: null, grasas: null });
          pintarEditorDieta();
          cont.querySelector(`[data-m="${m}"][data-i="${comidas[m].alimentos.length - 1}"][data-campo="nombre"]`).focus();
          return;
        case "borrar-alimento": comidas[m].alimentos.splice(i, 1); break;
        default: return;
      }
      pintarEditorDieta();
    });
  }

  // ---------- Importar / exportar plan ----------
  // Importa un plan ya leído. Puede traer solo la rutina o solo la dieta: la
  // otra parte se conserva.
  function importarDatos(datos) {
    if (!datos || datos.tipo !== "nm-plan") throw new Error("tipo");
    const traeRutina = Boolean(datos.rutina && typeof datos.rutina === "object");
    const traeDieta = Boolean(datos.dieta && typeof datos.dieta === "object");
    if (!traeRutina && !traeDieta) throw new Error("vacío");
    const nuevo = limpiarPlan({
      rutina: traeRutina ? datos.rutina : plan && plan.rutina,
      dieta: traeDieta ? datos.dieta : plan && plan.dieta,
    });
    const partes = [
      traeRutina && `rutina de ${nuevo.rutina.dias.length} días`,
      traeDieta && `dieta de ${nuevo.dieta.comidas.length} comidas`,
    ].filter(Boolean).join(" y ");
    const reemplaza = plan && ((traeRutina && plan.rutina.dias.length) || (traeDieta && plan.dieta.comidas.length));
    if (reemplaza && !confirm(`Vas a cargar ${partes}. Reemplazará lo que tienes ahora en esa parte; lo demás y tu historial de cargas se mantienen. ¿Continuar?`)) return;
    if (guardarPlan(nuevo)) aviso(`Importado: ${partes}`);
  }

  // Enlace directo: index.html?plan=planes/archivo.json carga ese plan desde la
  // propia web. Solo acepta archivos de la carpeta planes/.
  async function importarDesdeEnlace() {
    const params = new URLSearchParams(location.search);
    const ruta = params.get("plan");
    if (!ruta) return;
    params.delete("plan");
    const resto = params.toString();
    history.replaceState(null, "", `${location.pathname}${resto ? `?${resto}` : ""}#rutina`);
    if (!/^planes\/[\w.-]+\.json$/.test(ruta)) { aviso("Ese enlace de plan no es válido"); return; }
    try {
      const respuesta = await fetch(ruta, { cache: "no-store" });
      if (!respuesta.ok) throw new Error(String(respuesta.status));
      importarDatos(await respuesta.json());
    } catch {
      aviso("No se pudo cargar el plan del enlace");
    }
  }

  // Carga automática: si este dispositivo aún no tiene rutina o dieta, trae la
  // publicada en planes/actual.json. Se hace una sola vez por parte, para no
  // reponer algo que la persona borró a propósito.
  async function cargarPlanPublicado() {
    if (!/^https?:$/.test(location.protocol)) return;
    const hecho = almacen.leer("nm.plan.auto", {});
    const hayDieta = plan && (plan.dieta.comidas.length || plan.dieta.notas || MACROS.some(([k]) => plan.dieta.objetivos[k] != null));
    const falta = {
      rutina: !hecho.rutina && !(plan && plan.rutina.dias.length),
      dieta: !hecho.dieta && !hayDieta,
    };
    if (!falta.rutina && !falta.dieta) return;
    try {
      const actual = await (await fetch("planes/actual.json", { cache: "no-store" })).json();
      const partes = {};
      for (const parte of ["rutina", "dieta"]) {
        const archivo = actual[parte];
        if (!falta[parte] || !/^[\w.-]+\.json$/.test(archivo || "")) continue;
        const datos = await (await fetch(`planes/${archivo}`, { cache: "no-store" })).json();
        if (datos && datos.tipo === "nm-plan" && datos[parte]) partes[parte] = datos[parte];
      }
      if (!Object.keys(partes).length) return;
      guardarPlan({ rutina: partes.rutina || (plan && plan.rutina), dieta: partes.dieta || (plan && plan.dieta) });
      almacen.guardar("nm.plan.auto", { ...hecho, ...Object.fromEntries(Object.keys(partes).map((k) => [k, true])) });
      aviso("Cargamos tu plan");
    } catch {
      // Sin conexión o sin plan publicado: la app sigue como estaba.
    }
  }

  function iniciarImportacion() {
    $("#exportar-plan").addEventListener("click", () => {
      if (!plan) { aviso("Aún no hay plan para exportar"); return; }
      U.descargarJSON(plan, `plan-nm-${hoyISO()}.json`);
    });
    $("#importar-plan").addEventListener("change", async (ev) => {
      const archivo = ev.target.files[0];
      ev.target.value = "";
      if (!archivo) return;
      try {
        importarDatos(JSON.parse(await archivo.text()));
      } catch {
        aviso("Ese archivo no es un plan válido");
      }
    });
  }

  // Ajustes de sobrecarga progresiva
  function pintarAjustes() {
    $("#prog-paso").value = ajustes.paso;
    $("#prog-maximo").value = ajustes.maximo;
  }
  function fijarAjustes(nuevos) {
    const paso = parseFloat(nuevos && nuevos.paso), maximo = parseFloat(nuevos && nuevos.maximo);
    ajustes = {
      paso: paso > 0 && paso <= 50 ? paso : AJUSTES_INICIALES.paso,
      maximo: maximo > 0 && maximo <= 500 ? maximo : AJUSTES_INICIALES.maximo,
    };
    almacen.guardar("nm.progresion", ajustes);
    pintarAjustes();
    pintarRutina();
  }
  $("#progresion").addEventListener("change", (ev) => {
    if (!ev.target.matches("#prog-paso, #prog-maximo")) return;
    fijarAjustes({ paso: $("#prog-paso").value, maximo: $("#prog-maximo").value });
    aviso("Ajustes guardados");
  });
  pintarAjustes();

  iniciarRutina();
  iniciarSesiones();
  iniciarDieta();
  iniciarImportacion();
  pintarRutina();
  pintarDieta();
  importarDesdeEnlace().then(cargarPlanPublicado);

  window.NM.plan = {
    obtener: () => plan,
    reemplazar: (p) => { if (p && p.tipo === "nm-plan") guardarPlan(p); },
    repintar: pintarRutina,
    ajustes: () => ajustes,
    fijarAjustes,
  };
})();
