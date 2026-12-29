// Tú frente a la referencia: tu postura en el momento clave, con la postura de
// referencia encima. La referencia guarda solo ángulos (data/referencia.js, hecho por
// scripts/construir_referencia.cjs) y se dibuja con el largo de tus propios huesos,
// para comparar posiciones y no estaturas.
(function () {
  "use strict";

  const M = window.NM.motor, REF = window.REFERENCIA || {}, GRADOS = 180 / Math.PI;
  const de = (ej) => REF[ej.id] || null;

  // Huesos de un lado y puntos entre los que van.
  const HUESOS = { torso: ["cadera", "hombro"], brazo: ["hombro", "codo"], antebrazo: ["codo", "muneca"], muslo: ["cadera", "rodilla"], tibia: ["rodilla", "tobillo"] };
  // Hacia dónde es «adelante» (de lado) o «afuera» (de frente) para esa persona y ese lado.
  const sentido = (c, i, l, frente) => (frente ? Math.sign(c.p("hombro", i, l).x - c.p("hombro", i, l === "I" ? "D" : "I").x) || 1 : c.dir);
  // Dirección de cada hueso en grados, igual sin importar a qué lado mires.
  function angulos(c, i, l, frente) {
    const s = sentido(c, i, l, frente), o = {};
    for (const [n, [a, b]] of Object.entries(HUESOS)) {
      const p = c.p(a, i, l), q = c.p(b, i, l);
      o[n] = Math.atan2(q.y - p.y, (q.x - p.x) * s) * GRADOS;
    }
    return o;
  }

  // ---------- Medidas de la referencia ----------
  // «Los que lo hacen bien»: la mitad central de las personas medidas.
  function rango(ej, id) {
    const r = de(ej);
    return r && r.medidas && r.medidas[id] ? r.medidas[id] : null;
  }

  // ---------- Figuras ----------
  // El largo que tiene cada hueso en ese instante. Si el detector lo ve muy encogido, no baja
  // del 70 % de su largo normal: así las dos figuras difieren en ángulos y no en tamaño.
  function largos(c, r, i, l) {
    const o = {};
    for (const [n, [a, b]] of Object.entries(HUESOS)) {
      const v = [];
      for (let i = r.a; i <= r.b; i += 2) v.push(c.dist(a, b, i, l));
      const normal = M._.percentil(v, 0.85);
      o[n] = Math.min(normal, Math.max(c.dist(a, b, i, l), normal * 0.7));
    }
    return o;
  }
  const mover = (p, ang, largo, s, k = 1) => ({ x: p.x + Math.cos(ang / GRADOS) * largo * s * k, y: p.y + Math.sin(ang / GRADOS) * largo * k });

  function figuraRef(c, r, i, l, fig, { frente, ancla }) {
    const L = largos(c, r, i, l), s = sentido(c, i, l, frente), P = {};
    if (ancla === "hombro") { // solo el brazo; el codo se compara con la línea de TU espalda
      P.hombro = c.p("hombro", i, l);
      P.codo = mover(P.hombro, fig.brazoTorso === undefined ? fig.brazo : angulos(c, i, l, frente).torso + fig.brazoTorso, L.brazo, s);
      P.muneca = mover(P.codo, fig.antebrazo, L.antebrazo, s);
      return P;
    }
    if (ancla === "tobillo") {
      P.tobillo = c.p("tobillo", i, l);
      P.rodilla = mover(P.tobillo, fig.tibia, L.tibia, s, -1);
      P.cadera = mover(P.rodilla, fig.muslo, L.muslo, s, -1);
    } else P.cadera = c.p("cadera", i, l);
    P.hombro = frente ? c.p("hombro", i, l) : mover(P.cadera, fig.torso, L.torso, s);
    if (fig.brazo !== undefined) P.codo = mover(P.hombro, fig.brazo, L.brazo, s);
    if (fig.antebrazo !== undefined) P.muneca = mover(P.codo, fig.antebrazo, L.antebrazo, s);
    if (!frente && !P.rodilla) {
      P.rodilla = mover(P.cadera, fig.muslo, L.muslo, s);
      P.tobillo = mover(P.rodilla, fig.tibia, L.tibia, s);
    }
    return P;
  }

  function dibujo(an, r, i, clave) {
    const { c, ej } = an, ref = de(ej), frente = ej.vista === "frente", lados = frente ? ["I", "D"] : [r.lado];
    const nombres = frente ? ["cadera", "hombro", "codo", "muneca"] : ["tobillo", "rodilla", "cadera", "hombro", "codo", "muneca"];
    const mias = lados.map((l) => Object.fromEntries(nombres.concat(frente ? [] : ["talon", "punta"]).map((n) => [n, c.p(n, i, l)])));
    const otras = ref && ref.figura ? lados.map((l) => figuraRef(c, r, i, l, ref.figura[clave], { frente, ancla: ref.ancla })) : [];
    const cabeza = c.p("nariz", i);
    const todos = [...mias, ...otras].flatMap((f) => Object.values(f)).concat(cabeza);
    const xs = todos.map((p) => p.x), ys = todos.map((p) => p.y);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), lado = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) || 1;
    const k = 168 / lado, dx = (200 - (Math.max(...xs) - x0) * k) / 2, dy = (200 - (Math.max(...ys) - y0) * k) / 2;
    const T = (p) => `${((p.x - x0) * k + dx).toFixed(1)} ${((p.y - y0) * k + dy).toFixed(1)}`;
    const camino = (f, lista) => `M${lista.filter((n) => f[n]).map((n) => T(f[n])).join("L")}`;
    const pie = (f) => (f.talon ? `<path d="M${T(f.talon)}L${T(f.punta)}"/>` : "");
    const cuerpo = (fs, clase) => `<g class="${clase}">${fs.map((f) => `<path d="${camino(f, nombres)}"/>`).join("")}${frente ? `<path d="M${T(fs[0].hombro)}L${T(fs[1].hombro)}M${T(fs[0].cadera)}L${T(fs[1].cadera)}"/>` : ""}${pie(fs[0])}</g>`;
    const [cx, cy] = T(cabeza).split(" ");
    return `<svg viewBox="0 0 200 200" aria-hidden="true">${cuerpo(mias, "figura-tu")}<path class="figura-cuello" d="M${T(frente ? { x: (mias[0].hombro.x + mias[1].hombro.x) / 2, y: (mias[0].hombro.y + mias[1].hombro.y) / 2 } : mias[0].hombro)}L${cx} ${cy}"/><circle class="figura-cabeza" cx="${cx}" cy="${cy}" r="${Math.max(6, lado * k * 0.05).toFixed(1)}"/>${otras.length ? cuerpo(otras, "figura-ref") : ""}</svg>`;
  }

  // Diferencias en las articulaciones que importan en ese ejercicio.
  const ARTICULACIONES = { codo: ["brazo", "antebrazo"], rodilla: ["muslo", "tibia"], cadera: ["torso", "muslo"] };
  function interior(fig, [a, b], cadera) {
    const d = Math.abs((((fig[a] - fig[b]) % 360) + 540) % 360 - 180);
    return cadera ? d : 180 - d; // el torso va de la cadera hacia arriba y el muslo hacia abajo
  }
  function diferencias(an, r, i, clave) {
    const ref = de(an.ej), frente = an.ej.vista === "frente";
    if (!ref || !ref.figura) return [];
    const lados = frente ? ["I", "D"] : [r.lado];
    return ref.compara.map((n) => {
      const ang = (f) => interior(f, ARTICULACIONES[n], n === "cadera");
      const tu = lados.reduce((s, l) => s + ang(angulos(an.c, i, l, frente)), 0) / lados.length;
      return { nombre: n, tu: Math.round(tu), ref: Math.round(ang(ref.figura[clave])) };
    });
  }

  window.NM.comparar = { de, rango, dibujo, diferencias, angulos, interior, ARTICULACIONES };
})();
