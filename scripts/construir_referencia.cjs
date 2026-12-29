// Arma data/referencia.js: cómo se ve el ejercicio bien hecho, medido con el mismo
// detector y el mismo motor de la app, para que la comparación sea justa.
//
//   node scripts/construir_referencia.cjs <carpeta-con-posturas> <fotos.json>
//
// Fuente de los videos (no se guardan ni se publican aquí): Sai Prashanth y otros,
// Mendeley Data, DOI 10.17632/kgbb3yn47p.2, CC BY 4.0. Cada postura es el JSON
// { w, h, cuadros: [{ t, p }] } que entrega NM.pose para un video «good» del conjunto.
const fs = require("fs"), path = require("path"), vm = require("vm");
const [, , carpeta, fotos] = process.argv, RAIZ = path.join(__dirname, "..");
global.window = global; window.NM = {};
for (const f of ["tecnica-motor", "tecnica-ejercicios", "tecnica-correcciones", "tecnica-comparar"]) {
  vm.runInThisContext(fs.readFileSync(path.join(RAIZ, "js", `${f}.js`), "utf8"), { filename: f });
}
const { motor: M, tecnicas: T, comparar: C } = NM, p = M._.percentil;
const VIDEOS = { squat: "sentadilla", back: "remo-inclinado", bicep_curl: "curl", bicep: "curl", shoulder: "press-hombro", push_up: "flexion", tricep: "triceps" };
const COMPARA = { sentadilla: ["rodilla", "cadera"], "remo-inclinado": ["codo"], curl: ["codo"], "press-hombro": ["codo"], flexion: ["codo", "cadera"], triceps: ["codo"], "press-banca": ["codo"], "remo-mancuerna": ["codo"], lateral: [], dominada: ["codo"] };
const ANCLA = { sentadilla: "tobillo", "remo-inclinado": "hombro", curl: "tobillo", flexion: "tobillo", triceps: "tobillo" };
// Medidas donde los voluntarios no son ejemplo: todos bajan rápido y casi todos se ayudan con la espalda al remar.
const OMITIR = { "*": ["bajada"], "remo-inclinado": ["torso", "inclinacion"] };
// Y para la postura de referencia del remo, solo cuentan quienes dejan la espalda casi quieta.
const ADMITE = { "remo-inclinado": (x) => x.medidas.torso <= 20 };
const red = (v, d = 0) => { const k = 10 ** d; return Math.round(v * k) / k; };
// Ángulos: se promedian como direcciones, no como números (359° y 1° están juntos).
const medioAngulo = (v) => red(Math.atan2(v.reduce((s, a) => s + Math.sin(a * Math.PI / 180), 0), v.reduce((s, a) => s + Math.cos(a * Math.PI / 180), 0)) * 180 / Math.PI);
const juntar = (figs) => Object.fromEntries(Object.keys(figs[0]).map((h) => [h, medioAngulo(figs.map((f) => f[h]))]));
const deCabeza = (q) => { const m = (a, b, k) => (q[a][k] + q[b][k]) / 2, dy = m(23, 24, 1) - m(11, 12, 1); return dy < -0.6 * Math.hypot(m(23, 24, 0) - m(11, 12, 0), dy); };

const personas = {}, fuera = [];
for (const f of fs.readdirSync(carpeta)) {
  const m = f.match(/^subject_(\d+)_(.+)_good_\w+\.mp4\.json$/), ej = m && T.por(VIDEOS[m[2]]);
  if (!ej) continue;
  const d = JSON.parse(fs.readFileSync(path.join(carpeta, f)));
  const cuadros = d.cuadros.map((c) => ({ t: c.t, p: c.p.map((q) => q || [0, 0, 0]) })).filter((c) => !deCabeza(c.p));
  const an = M.analizar(cuadros, ej, { altura: 170 });
  // Fuera los videos donde no se ve bien o casi no hay repeticiones: medirían otra cosa.
  if (an.error || an.vistaMal || an.reps.length < 3 || an.visible < 0.6 || cuadros.length < d.cuadros.length * 0.8) { fuera.push(f); continue; }
  const frente = ej.vista === "frente", lados = frente ? ["I", "D"] : null;
  const fig = (campo) => juntar(an.reps.flatMap((r) => (lados || [r.lado]).map((l) => C.angulos(an.c, r[campo], l, frente))));
  (personas[ej.id] = personas[ej.id] || []).push({
    quien: m[1], reps: an.reps.length, ini: fig("ini"), pico: fig("pico"),
    medidas: Object.fromEntries(an.resumen.filter((q) => q.puntos !== null).map((q) => [q.id, p(an.reps.map((r) => r.pruebas.find((x) => x.id === q.id).valor).filter((x) => x !== null), 0.5)])),
  });
}

// Si el detector siguió a otra persona del fondo, la postura no se parece a la de nadie más.
const lejos = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
for (const [id, lista] of Object.entries(personas)) {
  const tipo = { ini: juntar(lista.map((x) => x.ini)), pico: juntar(lista.map((x) => x.pico)) };
  personas[id] = lista.filter((x) => { const raro = ["torso", "brazo"].some((h) => lejos(x.ini[h], tipo.ini[h]) > 50); const no = ADMITE[id] && !ADMITE[id](x); if (raro || no) fuera.push(`${id}#${x.quien}(${raro ? "postura" : "regla"})`); return !raro && !no; });
}

const salida = {};
for (const [id, lista] of Object.entries(personas)) {
  const medidas = {};
  T.por(id).pruebas.forEach((q) => {
    const v = lista.map((x) => x.medidas[q.id]).filter(Number.isFinite), d = q.unidad === "s" ? 1 : 0;
    if (v.length >= 8 && ![...OMITIR["*"], ...(OMITIR[id] || [])].includes(q.id)) medidas[q.id] = [red(p(v, 0.25), d), red(p(v, 0.75), d)];
  });
  const figura = { ini: juntar(lista.map((x) => x.ini)), pico: juntar(lista.map((x) => x.pico)) };
  // En la sentadilla cada quien lleva los brazos donde sostiene el peso: no son parte de la técnica.
  if (id === "sentadilla") for (const f of Object.values(figura)) { delete f.brazo; delete f.antebrazo; }
  // Al remar cada quien se inclina distinto: la referencia es solo el brazo, medido contra la espalda.
  if (id === "remo-inclinado") figura.pico.brazoTorso = figura.pico.brazo - figura.pico.torso;
  salida[id] = { fuente: "personas", n: new Set(lista.map((x) => x.quien)).size, reps: lista.reduce((s, x) => s + x.reps, 0), ancla: ANCLA[id] || "cadera", compara: COMPARA[id], figura, medidas };
}

// Donde no hay videos libres, la postura sale de las fotos de ejemplo tomadas de lado o de frente.
const FOTOS = { "press-banca": ["Dumbbell_Bench_Press", 1, 0], "remo-mancuerna": ["One-Arm_Dumbbell_Row", 0, 1, "I"], lateral: ["Side_Lateral_Raise", 0, 1], dominada: ["Pullups", 0, 1] };
const F = fotos ? JSON.parse(fs.readFileSync(fotos)) : {};
for (const [id, [dir, ini, pico, lado]] of Object.entries(FOTOS)) {
  const ej = T.por(id), frente = ej.vista === "frente", figura = {};
  for (const [campo, k] of [["ini", ini], ["pico", pico]]) {
    const q = F[`${dir}/${k}`].p, c = M.crearContexto(Array.from({ length: 12 }, (_, t) => ({ t: t / 30, p: q })), 170);
    c.dir = (c.p("nariz", 0).x - (c.p("orejaI", 0).x + c.p("orejaD", 0).x) / 2) < 0 ? -1 : 1;
    if (id === "press-banca") c.dir = Math.sign(c.p("cadera", 0, "I").x - c.p("hombro", 0, "I").x);
    figura[campo] = juntar((frente ? ["I", "D"] : [lado || "I"]).map((l) => C.angulos(c, 5, l, frente)));
  }
  // En esta foto el codo va más doblado de lo que se enseña: solo sirve la altura del brazo.
  if (id === "lateral") { delete figura.ini.antebrazo; delete figura.pico.antebrazo; }
  salida[id] = { fuente: "foto", ancla: "cadera", compara: COMPARA[id], figura };
}

const texto = `// Generado por scripts/construir_referencia.cjs. No editar a mano.\n// Posturas y rangos de personas haciendo bien cada ejercicio. Videos originales: Sai Prashanth\n// y otros, Mendeley Data, DOI 10.17632/kgbb3yn47p.2, CC BY 4.0 (aquí solo hay medidas nuestras).\nwindow.REFERENCIA = ${JSON.stringify(salida)};\n`;
fs.writeFileSync(path.join(RAIZ, "data", "referencia.js"), texto);
for (const [id, r] of Object.entries(salida)) console.log(id, r.fuente, r.n || "", r.reps || "", JSON.stringify(r.medidas || {}), "\n  ", JSON.stringify(r.figura.ini), JSON.stringify(r.figura.pico));
console.log("fuera", fuera.join(" "));
