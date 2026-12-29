// Utilidades compartidas por todos los módulos.
(function () {
  "use strict";

  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ESCAPES[c]);
  const normalizar = (t) => String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const numero = (n, dec = 1) => n.toLocaleString("es", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const kgTxt = (n) => n.toLocaleString("es", { maximumFractionDigits: 2 });

  // [{kg:60,reps:10},{kg:60,reps:9}] -> "60 kg × 10, 9"
  function formatoSeries(series) {
    const pesos = new Set(series.map((s) => s.kg || 0));
    if (pesos.size === 1) {
      const kg = series[0].kg;
      const reps = series.map((s) => s.reps).join(", ");
      return kg ? `${kgTxt(kg)} kg × ${reps}` : `${reps} reps`;
    }
    return series.map((s) => (s.kg ? `${kgTxt(s.kg)} × ${s.reps}` : `${s.reps} reps`)).join(" · ");
  }

  // Fechas como "AAAA-MM-DD" en hora local.
  const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hoyISO = () => isoDe(new Date());
  function fechaDe(iso) {
    const [a, m, d] = iso.split("-").map(Number);
    return new Date(a, m - 1, d);
  }
  const fechaCorta = (iso) => fechaDe(iso).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });
  const diaMes = (iso) => fechaDe(iso).toLocaleDateString("es", { day: "numeric", month: "short" });
  function sumarDias(iso, n) {
    const f = fechaDe(iso);
    f.setDate(f.getDate() + n);
    return isoDe(f);
  }
  // Lunes de la semana a la que pertenece la fecha.
  function lunesDe(iso) {
    const f = fechaDe(iso);
    return sumarDias(iso, -((f.getDay() + 6) % 7));
  }

  // Como popover queda por encima de cualquier ventana o cámara abierta.
  const conPopover = "popover" in HTMLElement.prototype;
  let temporizadorAviso;
  function aviso(texto, error = false) {
    let el = $(".aviso");
    if (!el) {
      el = document.createElement("div");
      el.className = "aviso";
      el.setAttribute("role", "status");
      if (conPopover) el.popover = "manual";
    }
    // Una ventana modal deja inactivo lo que está fuera: el aviso va dentro de ella.
    const ventanas = document.querySelectorAll("dialog[open]");
    const casa = ventanas[ventanas.length - 1] || document.body;
    if (el.parentElement !== casa) casa.append(el);
    if (conPopover) {
      if (el.matches(":popover-open")) el.hidePopover();
      el.showPopover();
    }
    el.textContent = texto;
    requestAnimationFrame(() => el.classList.add("visible"));
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(() => {
      el.classList.remove("visible");
      temporizadorAviso = setTimeout(() => { if (conPopover && el.isConnected && el.matches(":popover-open")) el.hidePopover(); }, 300);
    }, error || texto.length > 45 ? 5000 : 2400);
  }

  // Pide al navegador que no borre los datos si falta espacio o pasan días sin abrir la app.
  let protegido = false;
  function proteger() {
    if (protegido || !navigator.storage || !navigator.storage.persist) return;
    protegido = true;
    navigator.storage.persist().catch(() => {});
  }

  const almacen = {
    leer(clave, def) {
      try { return JSON.parse(localStorage.getItem(clave)) ?? def; } catch { return def; }
    },
    guardar(clave, valor) {
      try {
        localStorage.setItem(clave, JSON.stringify(valor));
        proteger();
        return true;
      } catch {
        aviso("No se pudo guardar: el navegador no tiene espacio o no lo permite", true);
        return false;
      }
    },
  };

  function descargarJSON(datos, nombre) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000); // en iPhone la descarga espera a que la aceptes
  }

  const slug = (t) => normalizar(t).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  // Datos de un ejercicio de la biblioteca, o uno propio (id "c-...").
  const POR_ID = new Map((window.EJERCICIOS || []).map((e) => [e.id, e]));
  function ejercicio(id, nombre) {
    return POR_ID.get(id) || { id, nombre: nombre || id, propio: true, equipo: "", equipoEn: "", musculo: "", secundarios: [], pasos: [] };
  }

  // Fotos de ejemplo (inicio y fin del movimiento) de un ejercicio, si las hay.
  const FOTOS = window.FOTOS_EJERCICIOS || { mapa: {}, locales: [], local: "", remoto: "" };
  function fotos(id) {
    let carpeta = FOTOS.mapa[id];
    if (!carpeta) return null;
    const aprox = carpeta.startsWith("~");
    if (aprox) carpeta = carpeta.slice(1);
    const base = FOTOS.locales.includes(carpeta) ? FOTOS.local : FOTOS.remoto;
    return { inicio: `${base}${carpeta}/0.jpg`, fin: `${base}${carpeta}/1.jpg`, aprox };
  }
  // Las dos fotos alternándose. Si una no carga, el bloque se quita solo.
  function htmlFotos(id, nombre) {
    const f = fotos(id);
    if (!f) return "";
    return `
      <figure class="demo">
        <div class="demo__marco">
          <img src="${esc(f.inicio)}" alt="Posición inicial de ${esc(nombre)}" data-si-falla="quitar .demo">
          <img src="${esc(f.fin)}" alt="Posición final de ${esc(nombre)}" class="demo__fin" data-si-falla="quitar .demo">
          <span class="demo__fase" aria-hidden="true"><b>Inicio</b><b>Fin</b></span>
        </div>
        ${f.aprox ? '<figcaption>La foto muestra una variante parecida, no exactamente este ejercicio.</figcaption>' : ""}
      </figure>`;
  }

  // Una imagen que no carga quita su bloque, o le pone una clase: data-si-falla="quitar .demo".
  document.addEventListener("error", (ev) => {
    const orden = ev.target.dataset && ev.target.dataset.siFalla;
    if (!orden) return;
    const [accion, sel] = orden.split(" "), el = ev.target.closest(sel);
    if (!el) return;
    if (accion === "quitar") el.remove(); else el.classList.add(accion);
  }, true);

  // Con una cámara a pantalla completa abierta, el resto de la página no recibe foco.
  function aislar(el, activo) {
    [...document.body.children].forEach((x) => { if (x !== el && !x.classList.contains("aviso")) x.inert = activo; });
  }

  // Si otra pestaña guardó algo, esta tiene datos viejos: se recarga en cuanto no interrumpa.
  let atrasada = false;
  function ponerseAlDia() {
    if (atrasada && !$("dialog[open], #envivo:not([hidden]), #camara:not([hidden]), .informe, .analizando, .editor")) location.reload();
  }
  window.addEventListener("storage", (ev) => {
    if (!/^nm\.(plan|sesiones|progreso|progresion|diario|alimentos|tecnica)$/.test(ev.key || "")) return;
    atrasada = true;
    ponerseAlDia();
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) ponerseAlDia(); });
  window.addEventListener("hashchange", ponerseAlDia);

  const ICONOS = {
    cerrar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    arriba: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    abajo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    borrar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
  };

  window.NM = window.NM || {};
  window.NM.util = {
    $, esc, normalizar, numero, kgTxt, formatoSeries, hoyISO, fechaDe, fechaCorta, diaMes, sumarDias, lunesDe, aviso, almacen, proteger, aislar,
    descargarJSON, slug, ejercicio, fotos, htmlFotos, ICONOS,
  };
})();
