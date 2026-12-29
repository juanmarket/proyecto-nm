// Motor de técnica: convierte los puntos del cuerpo de cada cuadro en señales
// limpias, repeticiones, tiempos, velocidades y comprobaciones con puntaje.
// Es matemática pura (no toca la página), así sirve igual para video y en vivo.
(function () {
  "use strict";

  const FPS = 30;
  const BORDE = 0.04; // parte del recorrido que se toma como «quieto» al inicio, arriba y al final
  const GRADOS = 180 / Math.PI;

  // Índices del modelo de pose de Google (33 puntos). I = izquierda, D = derecha.
  const PUNTOS = {
    nariz: 0, orejaI: 7, orejaD: 8, bocaI: 9, bocaD: 10,
    hombroI: 11, hombroD: 12, codoI: 13, codoD: 14, munecaI: 15, munecaD: 16,
    caderaI: 23, caderaD: 24, rodillaI: 25, rodillaD: 26, tobilloI: 27, tobilloD: 28,
    talonI: 29, talonD: 30, puntaI: 31, puntaD: 32,
  };

  // ---------- Estadística y filtros ----------
  function percentil(lista, q) {
    const v = lista.filter(Number.isFinite).sort((a, b) => a - b);
    if (!v.length) return NaN;
    const k = (v.length - 1) * q, b = Math.floor(k);
    return v[b] + (v[Math.min(b + 1, v.length - 1)] - v[b]) * (k - b);
  }
  const mediana = (lista) => percentil(lista, 0.5);
  const promedio = (lista) => {
    const v = lista.filter(Number.isFinite);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
  };
  const limitar = (n, a, b) => Math.max(a, Math.min(b, n));

  // Quita saltos aislados (mediana de 5) y suaviza sin retraso (gaussiana simétrica).
  const NUCLEO = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => Math.exp(-(k * k) / (2 * 1.8 * 1.8)));
  function suavizar(a) {
    const n = a.length, m = new Float64Array(n), s = new Float64Array(n);
    const v = new Float64Array(5);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 5; k++) {
        const x = a[Math.max(0, Math.min(n - 1, i + k - 2))];
        let q = k;
        while (q > 0 && v[q - 1] > x) { v[q] = v[q - 1]; q--; }
        v[q] = x;
      }
      m[i] = v[2];
    }
    for (let i = 0; i < n; i++) {
      let suma = 0, peso = 0;
      for (let k = -4; k <= 4; k++) {
        if (i + k < 0 || i + k >= n) continue;
        suma += m[i + k] * NUCLEO[k + 4];
        peso += NUCLEO[k + 4];
      }
      s[i] = suma / peso;
    }
    return s;
  }

  const USADOS = new Set(Object.values(PUNTOS));

  // Lleva los cuadros (a ritmo irregular) a 30 por segundo.
  // cuadros: [{ t: segundos, p: [[x, y, visibilidad] × 33] en píxeles }]
  function remuestrear(cuadros) {
    const t0 = cuadros[0].t, n = Math.max(2, Math.floor((cuadros[cuadros.length - 1].t - t0) * FPS) + 1);
    const X = [], Y = [], V = [];
    for (let j = 0; j < 33; j++) {
      if (!USADOS.has(j)) { X.push(null); Y.push(null); V.push(null); continue; }
      const x = new Float64Array(n), y = new Float64Array(n), v = new Float64Array(n);
      let k = 0;
      for (let i = 0; i < n; i++) {
        const t = t0 + i / FPS;
        while (k < cuadros.length - 2 && cuadros[k + 1].t < t) k++;
        const a = cuadros[k], b = cuadros[Math.min(k + 1, cuadros.length - 1)];
        const hueco = b.t - a.t;
        const f = hueco > 0 ? limitar((t - a.t) / hueco, 0, 1) : 0;
        x[i] = a.p[j][0] + (b.p[j][0] - a.p[j][0]) * f;
        y[i] = a.p[j][1] + (b.p[j][1] - a.p[j][1]) * f;
        // Un hueco largo sin detectar a la persona no se da por medido.
        v[i] = hueco > 0.5 ? 0 : a.p[j][2] + (b.p[j][2] - a.p[j][2]) * f;
      }
      X.push(suavizar(x)); Y.push(suavizar(y)); V.push(v);
    }
    return { n, t0, X, Y, V };
  }

  // ---------- Contexto con las medidas del cuerpo ----------
  function crearContexto(cuadros, alturaCm) {
    const { n, t0, X, Y, V } = remuestrear(cuadros);
    const c = { n, t0, fps: FPS, X, Y, V, lado: "D", dir: 1, altura: alturaCm };

    const indice = (nombre, lado) => PUNTOS[nombre] ?? PUNTOS[nombre + (lado || c.lado)];
    c.indice = indice;
    c.p = (nombre, i, lado) => { const j = indice(nombre, lado); return { x: X[j][i], y: Y[j][i] }; };
    c.vis = (nombre, a = 0, b = n - 1, lado) => {
      const v = V[indice(nombre, lado)], lista = [];
      const paso = Math.max(1, Math.floor((b - a) / 60));
      for (let i = a; i <= b; i += paso) lista.push(v[i]);
      return mediana(lista);
    };
    c.dist = (a, b, i, lado) => { const p = c.p(a, i, lado), q = c.p(b, i, lado); return Math.hypot(p.x - q.x, p.y - q.y); };
    // Ángulo interior en b (codo, rodilla, cadera…).
    c.ang = (a, b, d, i, lado) => {
      const p = c.p(a, i, lado), q = c.p(b, i, lado), r = c.p(d, i, lado);
      const u = Math.atan2(p.y - q.y, p.x - q.x) - Math.atan2(r.y - q.y, r.x - q.x);
      const g = Math.abs(u * GRADOS) % 360;
      return g > 180 ? 360 - g : g;
    };
    // Inclinación del torso: 0 = vertical, 90 = horizontal, positivo hacia adelante.
    c.torso = (i, lado) => {
      const h = c.p("cadera", i, lado), s = c.p("hombro", i, lado);
      return Math.atan2((s.x - h.x) * c.dir, h.y - s.y) * GRADOS;
    };
    // Brazo respecto a la vertical: 0 = colgando, positivo hacia adelante.
    c.brazo = (i, lado) => {
      const s = c.p("hombro", i, lado), e = c.p("codo", i, lado);
      return Math.atan2((e.x - s.x) * c.dir, e.y - s.y) * GRADOS;
    };
    // Brazo respecto al torso, visto de frente: 0 = pegado, 90 = a la altura del hombro.
    c.apertura = (i, lado) => {
      const s = c.p("hombro", i, lado), e = c.p("codo", i, lado);
      return Math.abs(Math.atan2(Math.abs(e.x - s.x), e.y - s.y) * GRADOS);
    };
    c.antebrazo = (i, lado) => {
      const e = c.p("codo", i, lado), m = c.p("muneca", i, lado);
      return Math.abs(Math.atan2(m.x - e.x, e.y - m.y) * GRADOS);
    };
    c.tibia = (i, lado) => {
      const a = c.p("tobillo", i, lado), k = c.p("rodilla", i, lado);
      return Math.abs(Math.atan2(k.x - a.x, a.y - k.y) * GRADOS);
    };
    // Muslo respecto a la horizontal: 0 = paralelo, positivo = cadera más alta que la rodilla.
    c.muslo = (i, lado) => {
      const h = c.p("cadera", i, lado), k = c.p("rodilla", i, lado);
      return Math.atan2(k.y - h.y, Math.abs(k.x - h.x)) * GRADOS;
    };

    // Vista: ancho de hombros medido en perpendicular al torso, contra el largo del torso.
    const razones = [];
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 90))) {
      const hI = c.p("hombro", i, "I"), hD = c.p("hombro", i, "D"), kI = c.p("cadera", i, "I"), kD = c.p("cadera", i, "D");
      const tx = (kI.x + kD.x - hI.x - hD.x) / 2, ty = (kI.y + kD.y - hI.y - hD.y) / 2, largo = Math.hypot(tx, ty) || 1;
      razones.push(Math.abs((hI.x - hD.x) * -ty + (hI.y - hD.y) * tx) / largo / largo);
    }
    c.razonVista = mediana(razones);
    c.vista = c.razonVista > 0.55 ? "frente" : c.razonVista < 0.38 ? "lado" : "diagonal";
    return c;
  }

  // Centímetros por píxel. Compara el largo de los segmentos del cuerpo con las
  // proporciones humanas promedio (Drillis y Contini) para la estatura indicada.
  function calibrar(c, lado) {
    const largos = (a, b) => {
      const v = [];
      for (let i = 0; i < c.n; i += 2) v.push(c.dist(a, b, i, lado));
      return percentil(v, 0.85);
    };
    const partes = [["hombro", "cadera", 0.288], ["cadera", "rodilla", 0.245], ["rodilla", "tobillo", 0.246], ["hombro", "codo", 0.186], ["codo", "muneca", 0.146]];
    let px = 0, proporcion = 0;
    for (const [a, b, k] of partes) {
      if (c.vis(a, 0, c.n - 1, lado) < 0.5 || c.vis(b, 0, c.n - 1, lado) < 0.5) continue;
      px += largos(a, b);
      proporcion += k;
    }
    return px > 0 ? (c.altura * proporcion) / px : NaN;
  }

  // Hacia dónde mira la persona en la imagen: 1 = derecha, -1 = izquierda.
  function direccion(c) {
    const pies = [], cara = [];
    for (let i = 0; i < c.n; i += 3) {
      for (const l of ["I", "D"]) pies.push(c.p("punta", i, l).x - c.p("talon", i, l).x);
      cara.push(c.p("nariz", i).x - (c.p("orejaI", i).x + c.p("orejaD", i).x) / 2);
    }
    const piesVisibles = Math.max(c.vis("punta", 0, c.n - 1, "I"), c.vis("punta", 0, c.n - 1, "D")) > 0.5;
    const d = piesVisibles ? mediana(pies) : mediana(cara);
    return d < 0 ? -1 : 1;
  }

  // ---------- Repeticiones ----------
  // Recorre la señal y guarda máximos y mínimos separados al menos por `umbral`.
  function extremos(u, umbral) {
    const lista = [];
    let min = 0, max = 0, sentido = 0;
    for (let i = 1; i < u.length; i++) {
      if (u[i] > u[max]) max = i;
      if (u[i] < u[min]) min = i;
      if (sentido >= 0 && u[max] - u[i] > umbral) {
        if (sentido === 0 && min < max) lista.push({ i: min, alto: false });
        lista.push({ i: max, alto: true });
        sentido = -1; min = i;
      } else if (sentido <= 0 && u[i] - u[min] > umbral) {
        lista.push({ i: min, alto: false });
        sentido = 1; max = i;
      }
    }
    // Lo que queda pendiente al final del video.
    if (sentido === 1) lista.push({ i: max, alto: true });
    else if (sentido === -1) lista.push({ i: min, alto: false });
    return lista;
  }

  function repeticiones(c, u, ej) {
    const ex = extremos(u, ej.minimo);
    let reps = [];
    for (let k = 0; k < ex.length; k++) {
      if (!ex[k].alto || k === 0) continue;
      const a = ex[k - 1].i, pico = ex[k].i;
      let b = ex[k + 1] ? ex[k + 1].i : pico;
      if (!ex[k + 1]) for (let i = pico; i < c.n; i++) if (u[i] < u[b]) b = i;
      const sube = u[pico] - u[a], baja = u[pico] - u[b];
      if (baja < sube * 0.6) continue; // quedó a medias
      // «cerrada»: ya dejó de bajar, o ya empezó la siguiente aunque bajara menos.
      // En vivo solo se cuenta y corrige entonces; antes, la bajada estaría a medias.
      // Inicio, sostén y final sin contar los ratos quietos entre repeticiones.
      let ini = a, fin = b, p0 = pico, p1 = pico;
      while (ini < pico && u[ini + 1] <= u[a] + sube * BORDE) ini++;
      for (let i = pico; i <= b; i++) if (u[i] <= u[b] + baja * BORDE) { fin = i; break; }
      for (let i = ini; i <= pico; i++) if (u[i] >= u[pico] - sube * BORDE) { p0 = i; break; }
      while (p1 < fin && u[p1 + 1] >= u[pico] - baja * BORDE) p1++;
      reps.push({ a, b, ini, pico, fin, p0, p1, amplitud: Math.min(sube, baja), cerrada: Boolean(ex[k + 2]) || (baja >= sube * 0.85 && c.n - 1 - b >= FPS * 0.25) });
    }
    // Fuera: movimientos de preparación (mucho más cortos que el resto, demasiado
    // rápidos o lentos, o caminando).
    const tipica = mediana(reps.map((r) => r.amplitud));
    reps = reps.filter((r) => {
      const dura = (r.fin - r.ini) / FPS;
      const pasos = Math.abs(c.p("cadera", r.ini).x - c.p("cadera", r.fin).x) * c.cm;
      return r.amplitud >= tipica * 0.5 && dura >= 0.5 && dura <= 15 && pasos < 25;
    });
    return reps;
  }

  // ---------- Análisis completo ----------
  function puntuar(valor, [bien, mal]) {
    return Math.round(limitar((valor - mal) / (bien - mal), 0, 1) * 100);
  }
  const estadoDe = (puntos) => (puntos >= 80 ? "bien" : puntos >= 45 ? "regular" : "corregir");

  // Resultado de una comprobación en toda la repetición, según el momento en que cuenta.
  function medir(q, c, r) {
    if (q.valor) return q.valor(c, r);
    const mira = (i, l) => q.mira(c, i, l), [bien, mal] = q.escala;
    if (q.tipo === "pico") return r.en(mira, r.pico);
    if (q.tipo === "base") return Math[bien > mal ? "max" : "min"](r.en(mira, r.ini), r.en(mira, r.fin));
    if (q.tipo === "limite") return bien > mal ? r.min(mira) : r.max(mira);
    if (q.tipo === "sube") return Math.max(0, r.max(mira) - mira(r.ini, r.lado));
    if (q.tipo === "retorno") return Math.max(0, r.max(mira, r.p1, mitadDelRegreso(r)) - r.en(mira, r.pico));
    return r.rango(mira); // cambio
  }
  const mitadDelRegreso = (r) => Math.round(r.p1 + (r.fin - r.p1) * 0.5);

  // Punto de partida para medir cuánto se movió algo: como empezó o, si varía hacia los
  // dos lados, el extremo más cercano a como empezó. Así, donde más se aleja, coincide con la nota.
  function referencia(q, c, r) {
    r.refs = r.refs || {};
    if (r.refs[q.id] === undefined) {
      const mira = (i, l) => q.mira(c, i, l);
      if (q.tipo === "retorno") r.refs[q.id] = r.en(mira, r.pico);
      else {
        const v0 = mira(r.ini, r.lado);
        if (q.tipo === "sube") r.refs[q.id] = v0;
        else { const a = r.min(mira), b = r.max(mira); r.refs[q.id] = Math.abs(v0 - a) <= Math.abs(v0 - b) ? a : b; }
      }
    }
    return r.refs[q.id];
  }

  // Cuadro donde mejor se ve lo que midió la comprobación: para explicarlo y mostrarlo.
  function momento(q, c, r) {
    if (q.tipo === "pico") return r.pico;
    if (!q.mira) return q.id === "pausa" ? r.pico : Math.round((r.pico < (r.ini + r.fin) / 2 ? r.p1 + r.fin : r.ini + r.p0) / 2);
    const mira = (i) => q.mira(c, i, r.lado), [bien, mal] = q.escala;
    if (q.tipo === "base") return (mira(r.ini) >= mira(r.fin)) === (bien > mal) ? r.ini : r.fin;
    const ref = q.tipo === "limite" ? 0 : referencia(q, c, r);
    const cuanto = (i) => { const v = mira(i) - ref; return q.tipo === "cambio" ? Math.abs(v) : bien > mal ? -v : v; };
    const [a, b] = q.tipo === "retorno" ? [r.p1, mitadDelRegreso(r)] : [r.ini, r.fin];
    let mejor = a;
    for (let i = a; i <= b; i++) if (cuanto(i) > cuanto(mejor)) mejor = i;
    return mejor;
  }

  // cuadros: puntos por cuadro; ej: definición del ejercicio; opciones: { altura }
  // Nadie baja un peso en 0,1 segundos ni gira la espalda 200° en una repetición: es el
  // detector, que perdió una articulación por un instante. Se calla en vez de corregir eso.
  const QUIETAS = ["torso", "cuerpo-recto", "ladeo", "codo-quieto", "cadera-pecho"];
  const imposible = (q, v) => (q.unidad === "s" && v < 0.2) || (QUIETAS.includes(q.id) && q.unidad === "°" && v > 90);

  function analizar(cuadros, ej, opciones) {
    if (!cuadros || cuadros.length < 10) return { error: "sin-persona" };
    const c = crearContexto(cuadros, opciones.altura || 170);
    c.dir = direccion(c);

    // Lado que se mide: el que mejor se ve y más se mueve.
    if (ej.vista === "lado") {
      const candidatos = ["I", "D"].map((l) => {
        c.lado = l;
        c.cm = calibrar(c, l);
        const s = [];
        for (let i = 0; i < c.n; i += 2) s.push(ej.senal(c, i));
        const visible = Math.min(...ej.usa.map((p) => c.vis(p)));
        return { l, visible, mueve: percentil(s, 0.95) - percentil(s, 0.05) };
      });
      const [i, d] = candidatos;
      const parejos = Math.min(i.mueve, d.mueve) > Math.max(i.mueve, d.mueve) * 0.7;
      const nota = (x) => x.visible * (parejos ? 1 : x.mueve);
      c.lado = nota(i) >= nota(d) ? "I" : "D";
    } else {
      c.lado = c.vis("muneca", 0, c.n - 1, "I") >= c.vis("muneca", 0, c.n - 1, "D") ? "I" : "D";
    }
    c.cm = calibrar(c, c.lado);
    c.visible = Math.min(...ej.usa.map((p) => c.vis(p)));
    if (!Number.isFinite(c.cm)) return { error: "sin-cuerpo" };

    const u = new Float64Array(c.n);
    for (let i = 0; i < c.n; i++) u[i] = ej.senal(c, i);
    const reps = repeticiones(c, u, ej);

    // Pierna que trabaja, cuando cambia según la repetición.
    if (ej.pierna && reps.length) {
      reps.forEach((r) => { r.lado = ej.pierna(c, r.pico); });
      const izquierdas = reps.filter((r) => r.lado === "I").length;
      c.lado = izquierdas * 2 >= reps.length ? "I" : "D";
    }

    const seg = (a, b) => (b - a) / FPS;
    reps.forEach((r, k) => {
      r.n = k + 1;
      r.lado = r.lado || c.lado;
      r.t = { ini: c.t0 + r.ini / FPS, p0: c.t0 + r.p0 / FPS, p1: c.t0 + r.p1 / FPS, fin: c.t0 + r.fin / FPS };
      r.pausa = seg(r.p0, r.p1);
      // «primero» dice si el ejercicio empieza subiendo la carga o bajándola.
      const f1 = [r.ini, r.p0], f2 = [r.p1, r.fin];
      const [sube, baja] = ej.primero === "sube" ? [f1, f2] : [f2, f1];
      r.subida = seg(...sube);
      r.bajada = seg(...baja);
      const P = (i) => { const q = ej.punto(c, i, r.lado); return { x: q.x * c.cm, y: q.y * c.cm }; };
      const A = P(sube[0]), B = P(sube[1]);
      r.recorrido = Math.hypot(A.x - B.x, A.y - B.y);
      r.velocidad = r.subida > 0 ? r.recorrido / 100 / r.subida : 0;
      r.maxima = 0;
      for (let i = sube[0] + 1; i < sube[1]; i++) {
        const a = P(i - 1), b = P(i + 1);
        r.maxima = Math.max(r.maxima, Math.hypot(a.x - b.x, a.y - b.y) / 100 * (FPS / 2));
      }
      // Ayudas para las comprobaciones.
      r.en = (fn, i) => promedio([i - 1, i, i + 1].map((k2) => fn(limitar(k2, 0, c.n - 1), r.lado)));
      r.lista = (fn, a = r.ini, b = r.fin) => { const v = []; for (let i = a; i <= b; i++) v.push(fn(i, r.lado)); return v; };
      r.max = (fn, a, b) => percentil(r.lista(fn, a, b), 0.98);
      r.min = (fn, a, b) => percentil(r.lista(fn, a, b), 0.02);
      r.rango = (fn, a, b) => r.max(fn, a, b) - r.min(fn, a, b);

      // Hay ejercicios donde el cuerpo tapa una articulación: esas medidas se callan, no se inventan.
      const fiable = r.fiable = !ej.confiable || ej.confiable(c, r);
      r.pruebas = ej.pruebas.map((q) => {
        const visible = (fiable || !q.tapado) && (q.usa || []).every((p) => c.vis(p, r.ini, r.fin, r.lado) >= 0.45);
        const valor = visible ? medir(q, c, r) : NaN;
        if (!Number.isFinite(valor) || imposible(q, valor)) return { id: q.id, nombre: q.nombre, valor: null, puntos: null, estado: "sin-medir" };
        const puntos = puntuar(valor, q.escala);
        return { id: q.id, nombre: q.nombre, valor, unidad: q.unidad, puntos, estado: estadoDe(puntos), i: momento(q, c, r) };
      });
      const medidas = r.pruebas.map((x, j) => ({ ...x, peso: ej.pruebas[j].peso || 1 })).filter((x) => x.puntos !== null);
      const pesos = medidas.reduce((s, x) => s + x.peso, 0);
      // Con menos de la mitad de las medidas no hay nota: sería engañosa.
      const posibles = ej.pruebas.reduce((s, q) => s + (q.peso || 1), 0);
      r.puntos = pesos >= posibles / 2 ? Math.round(medidas.reduce((s, x) => s + x.puntos * x.peso, 0) / pesos) : null;
    });

    // Si la cámara perdió el cuerpo en más de un tercio de la serie, no se califica ni se corrige nada.
    if (reps.filter((r) => r.fiable).length < reps.length * 2 / 3) {
      reps.forEach((r) => {
        r.puntos = null;
        r.pruebas = r.pruebas.map(({ id, nombre }) => ({ id, nombre, valor: null, puntos: null, estado: "sin-medir" }));
      });
    }

    // Resumen por comprobación en toda la serie.
    const resumen = ej.pruebas.map((q, j) => {
      const v = reps.map((r) => ({ ...r.pruebas[j], n: r.n })).filter((x) => x.puntos !== null);
      if (!v.length) return { id: q.id, nombre: q.nombre, puntos: null };
      const [bien, mal] = q.escala;
      const peor = v.reduce((a, b) => ((bien > mal ? b.valor < a.valor : b.valor > a.valor) ? b : a));
      return {
        id: q.id, nombre: q.nombre, peso: q.peso || 1, unidad: q.unidad, regla: q,
        // La repetición donde más se notó: { n, valor, i }
        peor: { n: peor.n, valor: peor.valor, i: peor.i },
        puntos: Math.round(promedio(v.map((x) => x.puntos))), valor: promedio(v.map((x) => x.valor)),
        fallan: v.filter((x) => x.estado !== "bien").length, de: v.length,
      };
    });
    const vistaMal = ej.vista === "lado" ? c.razonVista > 0.44 : c.razonVista < 0.52;
    const conNota = reps.filter((r) => r.puntos !== null);

    // Cuánto más lenta fue la última repetición que la mejor de las primeras.
    let perdida = null;
    const cerradas = reps.filter((r) => r.velocidad > 0);
    if (cerradas.length >= 4) {
      const mejor = Math.max(...cerradas.slice(0, 3).map((r) => r.velocidad));
      perdida = Math.round((1 - cerradas[cerradas.length - 1].velocidad / mejor) * 100);
    }

    return {
      c, ej, u, reps, resumen, vistaMal, perdida,
      visible: c.visible,
      puntos: conNota.length && !vistaMal ? Math.round(promedio(conNota.map((r) => r.puntos))) : null,
      corregir: resumen.filter((q) => q.puntos !== null && q.puntos < 80).sort((a, b) => (100 - b.puntos) * b.peso - (100 - a.puntos) * a.peso).slice(0, 3),
      bien: resumen.filter((q) => q.puntos !== null && q.puntos >= 80).sort((a, b) => b.puntos - a.puntos),
    };
  }

  // Velocidad del punto seguido en un cuadro (m/s, positiva hacia arriba).
  function velocidadEn(an, i) {
    const { c, ej } = an;
    const a = ej.punto(c, limitar(i - 1, 0, c.n - 1), c.lado), b = ej.punto(c, limitar(i + 1, 0, c.n - 1), c.lado);
    return ((a.y - b.y) * c.cm / 100) * (FPS / 2);
  }
  const indiceEn = (an, t) => limitar(Math.round((t - an.c.t0) * FPS), 0, an.c.n - 1);

  window.NM = window.NM || {};
  window.NM.motor = { analizar, crearContexto, puntuar, estadoDe, mitadDelRegreso, referencia, velocidadEn, indiceEn, PUNTOS, FPS, _: { extremos, suavizar, percentil } };
})();
