// Líneas de corrección sobre el video: cada parte del cuerpo se pinta según cómo
// va en ese instante (verde, amarillo, rojo) y una guía punteada verde muestra
// hasta dónde debería ir. Usa las mismas medidas y límites que la nota.
(function () {
  "use strict";

  const M = window.NM.motor, C = window.NM.correcciones;
  const COLOR = { bien: "#35d07f", regular: "#fdda24", corregir: "#ff4b4b" };
  const GROSOR = { bien: 5, regular: 5.5, corregir: 7 };
  const PESO = { bien: 1, regular: 2, corregir: 3 };
  const NEGRO = "#131313", SOMBRA = "rgba(19,19,19,0.7)";
  const ANTES = 5, DESPUES = 10; // cuadros que se sostiene en pantalla un resultado puntual

  // ---------- Qué líneas toca cada parte ----------
  const PARTES = {
    brazo: ["hombro", "codo"], antebrazo: ["codo", "muneca"], torso: ["hombro", "cadera"],
    muslo: ["cadera", "rodilla"], tibia: ["rodilla", "tobillo"], pie: ["talon", "punta"],
  };
  const HUESOS = Object.values(PARTES);
  const TRAVESANOS = [["hombroI", "hombroD"], ["caderaI", "caderaD"]];
  const clave = (a, b) => `${a}-${b}`;
  function lineasDe(parte, lados) {
    if (parte === "manos") return [clave("munecaI", "munecaD")];
    const [a, b] = PARTES[parte];
    const lista = lados.map((l) => clave(a + l, b + l));
    return parte === "torso" && lados.length === 2 ? lista.concat(TRAVESANOS.map(([p, q]) => clave(p, q))) : lista;
  }

  // Una línea puede servir a varias comprobaciones: gana la peor.
  function agrupar(juicios, ej, lado) {
    const lados = ej.vista === "frente" ? ["I", "D"] : [lado], lineas = new Map();
    juicios.forEach(({ q, estado }) => (q.en || []).forEach((parte) => lineasDe(parte, lados).forEach((k) => {
      if (!lineas.has(k) || PESO[estado] > PESO[lineas.get(k)]) lineas.set(k, estado);
    })));
    return lineas;
  }
  const juzgar = (q, valor) => M.estadoDe(M.puntuar(valor, q.escala));

  // ---------- Guía: hasta dónde debería ir ----------
  // Gira el hueso alrededor del pivote, de menos a más, hasta que la medida queda bien.
  function girar(c, i, l, q, ref) {
    const [a, b] = q.gira, jb = c.indice(b, l), o = c.p(a, i, l), x0 = c.X[jb][i], y0 = c.Y[jb][i];
    const mira = q.miraLado || q.mira, [bien, mal] = q.escala;
    const sirve = () => {
      const v = mira(c, i, l);
      if (ref !== null) return q.tipo === "cambio" ? Math.abs(v - ref) <= bien * 0.3 : v - ref <= bien * 0.3;
      return bien > mal ? v >= bien : v <= bien;
    };
    let fin = null;
    for (let g = 2; g <= 100 && !fin; g += 2) {
      for (const s of [1, -1]) {
        const r = (g * s * Math.PI) / 180, dx = x0 - o.x, dy = y0 - o.y;
        c.X[jb][i] = o.x + dx * Math.cos(r) - dy * Math.sin(r);
        c.Y[jb][i] = o.y + dx * Math.sin(r) + dy * Math.cos(r);
        if (sirve()) { fin = { x: c.X[jb][i], y: c.Y[jb][i] }; break; }
      }
    }
    c.X[jb][i] = x0; c.Y[jb][i] = y0;
    return fin && [o, fin];
  }
  function guiasDe(c, i, ej, lado, { q, ref = null }) {
    if (q.gira) return (ej.vista === "frente" ? ["I", "D"] : [lado]).map((l) => girar(c, i, l, q, ref)).filter(Boolean);
    if (q.nivel) {
      const y = q.nivel(c, i), a = c.p("munecaI", i).x, b = c.p("munecaD", i).x, m = Math.abs(a - b) * 0.15;
      return [[{ x: Math.min(a, b) - m, y }, { x: Math.max(a, b) + m, y }]];
    }
    if (q.eje && ref !== null) {
      const medio = (n) => ({ x: (c.p(n + "I", i).x + c.p(n + "D", i).x) / 2, y: (c.p(n + "I", i).y + c.p(n + "D", i).y) / 2 });
      const h = medio("cadera"), s = medio("hombro"), largo = Math.hypot(s.x - h.x, s.y - h.y) * 1.25, r = (ref * Math.PI) / 180;
      return [[h, { x: h.x + Math.sin(r) * largo, y: h.y - Math.cos(r) * largo }]];
    }
    return [];
  }

  // Lo que se dibuja: líneas con estado y la guía de la corrección más importante.
  function componer(c, i, ej, lado, juicios) {
    const malos = juicios.filter((j) => j.estado !== "bien").sort((a, b) => PESO[b.estado] - PESO[a.estado] || (b.q.peso || 1) - (a.q.peso || 1));
    let guias = [];
    for (const j of malos) { guias = guiasDe(c, i, ej, lado, j); if (guias.length) break; }
    const peor = malos.length && malos[0].estado === "corregir" ? malos[0] : null;
    return { lineas: agrupar(juicios, ej, lado), guias, voz: peor ? C.voz(peor.q, { c, i, l: lado, ref: peor.ref }) : "" };
  }
  const NADA = { lineas: new Map(), guias: [], voz: "" };

  // ---------- En el informe: se conoce la repetición completa ----------
  function enInforme(an, i) {
    if (an.vistaMal) return NADA;
    const { c, ej } = an;
    const r = an.reps.find((x) => i >= x.ini && i <= x.fin) || an.reps.find((x) => i >= x.ini - ANTES && i <= x.fin + DESPUES);
    if (!r) return NADA;
    const juicios = [], dentro = i >= r.ini && i <= r.fin;
    ej.pruebas.forEach((q, k) => {
      const final = r.pruebas[k].estado;
      if (final === "sin-medir" || !q.mira) return;
      const v = q.mira(c, i, r.lado), poner = (estado, ref = null) => juicios.push({ q, estado, ref });
      if (q.tipo === "pico") {
        if (i >= r.p0 - 2 && i <= r.p1 + DESPUES) poner(final);
        else if (dentro && i < r.p0 && juzgar(q, v) === "bien") poner("bien"); // ya llegó
      } else if (q.tipo === "base") {
        if (i <= r.ini + 2 || i >= r.fin - 2) poner(final);
      } else if (dentro && q.tipo === "limite") poner(juzgar(q, v));
      else if (dentro && q.tipo === "retorno") {
        if (i >= r.p1 && i <= M.mitadDelRegreso(r)) { const ref = M.referencia(q, c, r); poner(juzgar(q, Math.max(0, v - ref)), ref); }
      } else if (dentro) {
        const ref = M.referencia(q, c, r);
        poner(juzgar(q, q.tipo === "sube" ? Math.max(0, v - ref) : Math.abs(v - ref)), ref);
      }
    });
    return componer(c, i, ej, r.lado, juicios);
  }

  // ---------- En vivo: solo se conoce lo que va pasando ----------
  function seguidor(ej, altura) {
    const VENTANA = 0.45, SOSTENER = 0.9, FIRME = 0.1;
    let cola = [], dato = null, base = null, tope = null, fondo = null, vuelta = false;
    const puntuales = new Map(), firmes = new Map();

    const foto = (c, i, l, t, u) => ({ t, u, v: ej.pruebas.map((q) => (q.mira ? q.mira(c, i, l) : NaN)) });
    const fijar = (tipo, t, valor) => ej.pruebas.forEach((q, k) => {
      const v = valor(k, q);
      if (q.tipo === tipo && Number.isFinite(v)) puntuales.set(k, { estado: juzgar(q, v), hasta: t + SOSTENER });
    });

    return {
      // Lado, dirección y escala salen del último análisis, que mira más tiempo.
      calibrar(an) {
        if (dato && (dato.lado !== an.c.lado || dato.dir !== an.c.dir)) { base = null; vuelta = false; } // otro lado: se empieza de nuevo
        dato = { lado: an.c.lado, dir: an.c.dir, cm: an.c.cm, sirve: !an.vistaMal };
      },
      cuadro(t, p) {
        cola.push({ t, p });
        cola = cola.filter((x) => x.t > t - VENTANA);
        if (!dato || !dato.sirve || cola.length < 4) return NADA;
        const c = M.crearContexto(cola, altura), i = c.n - 1;
        Object.assign(c, dato);
        if (ej.pierna) c.lado = ej.pierna(c, i);
        const l = c.lado, u = ej.senal(c, i, l), ahora = foto(c, i, l, t, u);
        if (!Number.isFinite(u)) return NADA;

        // Reposo → esfuerzo → regreso, con la misma señal que cuenta repeticiones.
        if (!base || (!vuelta && (u < base.u || (u - base.u < ej.minimo * 0.25 && t - base.t > 1)))) { base = ahora; tope = ahora; }
        if (!vuelta && u > tope.u) tope = ahora;
        const alto = tope.u - base.u;
        if (!vuelta && alto > ej.minimo && tope.u - u > alto * 0.1) {
          vuelta = true; fondo = ahora;
          fijar("pico", t, (k) => tope.v[k]);
        } else if (vuelta) {
          if (u < fondo.u) fondo = ahora;
          const bajo = tope.u - fondo.u;
          if (bajo > alto * 0.6 && (u - fondo.u > alto * 0.1 || t - fondo.t > 0.3)) {
            const inicio = base;
            fijar("base", t, (k, q) => Math[q.escala[0] > q.escala[1] ? "max" : "min"](inicio.v[k], fondo.v[k]));
            vuelta = false; base = fondo; tope = ahora;
          } else if (u > tope.u) { vuelta = false; tope = ahora; } // siguió subiendo: aún no regresaba
        }

        const enMarcha = u - base.u > ej.minimo * 0.25, juicios = [];
        ej.pruebas.forEach((q, k) => {
          if (!q.mira || !(q.usa || []).every((n) => p[c.indice(n, l)][2] >= 0.45)) return;
          const v = ahora.v[k], fijo = puntuales.get(k);
          let estado = null, ref = null;
          if (fijo && t < fijo.hasta) estado = fijo.estado;
          else if (q.tipo === "pico") { if (!vuelta && enMarcha && juzgar(q, v) === "bien") estado = "bien"; }
          else if (q.tipo === "limite") estado = juzgar(q, v);
          else if (q.tipo === "cambio") { ref = base.v[k]; estado = juzgar(q, Math.abs(v - ref)); }
          else if (q.tipo === "sube") { ref = base.v[k]; estado = juzgar(q, Math.max(0, v - ref)); }
          else if (q.tipo === "retorno" && vuelta && u > tope.u - alto * 0.5) { ref = tope.v[k]; estado = juzgar(q, Math.max(0, v - ref)); }
          estado = firme(k, estado, t);
          if (estado) juicios.push({ q, estado, ref });
        });
        return componer(c, i, ej, l, juicios);
      },
    };

    // Evita parpadeos: un color nuevo tiene que mantenerse una décima de segundo.
    function firme(k, estado, t) {
      const f = firmes.get(k) || { estado: null, nuevo: null, desde: 0 };
      firmes.set(k, f);
      if (estado === f.estado) f.nuevo = estado;
      else if (estado !== f.nuevo) { f.nuevo = estado; f.desde = t; }
      else if (t - f.desde >= FIRME) f.estado = estado;
      return f.estado;
    }
  }

  // ---------- Dibujo ----------
  // punto(nombre) devuelve { x, y, v } en píxeles del video; k = escala, d = densidad.
  function dibujar(g, k, d, punto, { lado, deFrente, marcas = NADA }) {
    g.lineCap = "round";
    const trazo = (p, q, color, ancho, borde) => {
      g.beginPath(); g.moveTo(p.x * k, p.y * k); g.lineTo(q.x * k, q.y * k);
      if (borde) { g.strokeStyle = SOMBRA; g.lineWidth = (ancho + 3) * d; g.stroke(); }
      g.strokeStyle = color; g.lineWidth = ancho * d; g.stroke();
    };
    const linea = (a, b, fuerte) => {
      const p = punto(a), q = punto(b), estado = marcas.lineas.get(clave(a, b));
      if (!p || !q || Math.min(p.v, q.v) < 0.35) return;
      if (estado) trazo(p, q, COLOR[estado], GROSOR[estado], true);
      else trazo(p, q, fuerte ? "#fff" : "rgba(255,255,255,0.45)", fuerte ? 3 : 2, fuerte);
    };
    const otro = lado === "I" ? "D" : "I";
    HUESOS.forEach(([a, b]) => linea(a + otro, b + otro, deFrente));
    TRAVESANOS.forEach(([a, b]) => linea(a, b, deFrente));
    if (marcas.lineas.has("munecaI-munecaD")) linea("munecaI", "munecaD", false);
    HUESOS.forEach(([a, b]) => linea(a + lado, b + lado, true));
    marcas.guias.forEach(([p, q]) => {
      g.setLineDash([]); trazo(p, q, SOMBRA, 6, false);
      g.setLineDash([7 * d, 8 * d]); trazo(p, q, COLOR.bien, 4, false); g.setLineDash([]);
    });
    (deFrente ? ["I", "D"] : [lado]).forEach((l) => ["hombro", "codo", "muneca", "cadera", "rodilla", "tobillo"].forEach((n) => {
      const p = punto(n + l);
      if (!p || p.v < 0.35) return;
      g.beginPath(); g.arc(p.x * k, p.y * k, 4.5 * d, 0, Math.PI * 2);
      g.fillStyle = "#fff"; g.fill(); g.lineWidth = 2 * d; g.strokeStyle = NEGRO; g.stroke();
    }));
  }

  window.NM.lineas = { enInforme, seguidor, dibujar, COLOR };
})();
