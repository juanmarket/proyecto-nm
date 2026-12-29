// Lo que el entrenador te dice cuando algo no sale bien.
//
// Cada comprobación (ver tecnica-ejercicios.js) tiene tres textos:
//   voz  frase corta para la cámara en vivo: se entiende sola, sin ver la pantalla.
//   que  qué pasó en tu repetición, con el lado, la dirección y la medida.
//   haz  qué hacer distinto en la próxima serie.
// Pueden ser texto fijo o una función de x: { c, i, l, ref, v, q } = medidas del cuerpo,
// cuadro, lado, punto de partida, valor medido y regla.
(function () {
  "use strict";

  const T = window.NM.tecnicas, M = window.NM.motor, F = T._;

  // ---------- Palabras ----------
  const n = (v) => String(Math.round(Math.abs(v)));
  const seg = (v) => { const t = Math.round(v * 10) / 10; return `${String(t).replace(".", ",")} ${t === 1 ? "segundo" : "segundos"}`; };
  const meta = (q) => q.escala[1] + (q.escala[0] - q.escala[1]) * 0.8; // donde empieza el verde
  const falta = (x) => n(Math.max(1, Math.abs(x.v - meta(x.q))));
  // «derecho» para el brazo, «derecha» para la mano: siempre el lado de la persona.
  const DE = { I: ["izquierdo", "izquierda"], D: ["derecho", "derecha"] };
  const haciaDonde = (x, mira) => (mira(x.c, x.i, x.l) - x.ref > 0 ? "hacia adelante" : "hacia atrás");
  const espalda = (x) => haciaDonde(x, F.torso);
  // Lado de la persona hacia el que se inclina el cuerpo, visto de frente o de espaldas.
  const ladoDelLadeo = ({ c, i, ref }) => ((F.ladeo(c, i) - ref) * (c.p("hombroI", i).x - c.p("hombroD", i).x) > 0 ? "I" : "D");
  // Mano más baja respecto a su hombro; brazo menos abierto.
  const manoBaja = ({ c, i }) => (c.p("munecaI", i).y - c.p("hombroI", i).y > c.p("munecaD", i).y - c.p("hombroD", i).y ? "I" : "D");
  const brazoBajo = ({ c, i }) => (c.apertura(i, "I") < c.apertura(i, "D") ? "I" : "D");
  const munecaHacia = ({ c, i, l }) => ((c.p("muneca", i, l).x - c.p("codo", i, l).x) * (c.p("cadera", i, l).x - c.p("hombro", i, l).x) > 0 ? "la cadera" : "la cabeza");
  const piesLejos = ({ c, i, l }) => (c.p("tobillo", i, l).x - c.p("rodilla", i, l).x) * (c.p("rodilla", i, l).x - c.p("hombro", i, l).x) > 0;
  const caderaHundida = ({ c, i, l }) => F.cadenaRecta(c, i, l) < 0;

  // ---------- Textos generales, por comprobación ----------
  const GENERAL = {
    bajada: {
      voz: "Baja más lento, cuenta uno, dos",
      que: (x) => `Bajaste en ${seg(x.v)}: muy rápido para que el músculo frene el peso.`,
      haz: "Cuenta «uno, dos» mientras bajas. Eres tú quien frena el peso, no la gravedad.",
    },
    extension: {
      voz: "Estira el codo abajo",
      que: (x) => `Abajo no estiraste el brazo: el codo quedó doblado, a ${n(x.v)}° (del todo recto son 180°).`,
      haz: "Antes de volver a subir, deja que el brazo se estire casi por completo.",
    },
    pausa: {
      voz: "Aguanta un momento arriba",
      que: (x) => `Arriba solo aguantaste ${seg(x.v)} antes de bajar.`,
      haz: "Quédate quieto arriba un instante, apretando, y después baja.",
    },
    talones: {
      voz: "Apoya los talones en el piso",
      que: (x) => `El talón se levantó unos ${n(x.v)} cm del piso.`,
      haz: "Reparte el peso en todo el pie. Si el tobillo no te da, baja un poco menos o pon un disco delgado debajo de los talones.",
    },
  };

  const ESPALDA = {
    voz: (x) => `La espalda se te va ${espalda(x)}, déjala quieta`,
    que: (x) => `Tu espalda se movió ${n(x.v)}° ${espalda(x)} para ayudar a mover el peso.`,
    haz: "Aprieta abdomen y glúteos antes de empezar y mueve solo los brazos. Si aún así te balanceas, baja el peso.",
  };
  const CODO_CURL = {
    voz: (x) => `El codo se te va ${haciaDonde(x, F.brazo)}, pégalo al costado`,
    que: (x) => `Tu codo ${DE[x.l][0]} se fue ${n(x.v)}° ${haciaDonde(x, F.brazo)}, así que el hombro hizo parte del trabajo.`,
    haz: "Pega el codo a las costillas y mueve solo el antebrazo, como si el codo fuera una bisagra fija.",
  };
  const SUBIDA_CURL = {
    voz: "Sube más la mancuerna, hasta apretar el bíceps",
    que: (x) => `Arriba te quedaste corto: el codo cerró hasta ${n(x.v)}° y le faltaron unos ${falta(x)}°.`,
    haz: "Sube hasta que la mancuerna quede cerca del hombro. Si no llegas, el peso es demasiado.",
  };
  const PECHO = {
    voz: "Levanta el pecho, te vas hacia adelante",
    que: (x) => `Tu espalda se inclinó ${n(x.v)}° hacia adelante, más de lo que conviene aquí (hasta ${n(meta(x.q))}°).`,
  };
  const DE_PIE = {
    voz: "Estira las rodillas al terminar de subir",
    que: (x) => `Arriba quedaste con la rodilla doblada, a ${n(x.v)}°.`,
    haz: "Termina cada repetición completamente de pie, apretando glúteos, y ahí sí baja otra vez.",
  };
  const MUSLO = {
    voz: "Baja más la cadera",
    que: (x) => `Te faltó bajar: en el punto más bajo, tu muslo quedó ${n(x.v)}° por encima de la horizontal.`,
  };

  const BANCA = {
    fondo: {
      voz: "Baja más la mancuerna, hasta la altura del pecho",
      que: (x) => `Bajaste a medias: el codo dobló hasta ${n(x.v)}° y le faltaron unos ${falta(x)}°.`,
      haz: "Baja hasta que las mancuernas queden a los lados del pecho, siempre que el hombro no te moleste.",
    },
    extension: {
      voz: "Estira los brazos arriba",
      que: (x) => `Arriba no terminaste de empujar: el codo quedó doblado, a ${n(x.v)}°.`,
      haz: "Empuja hasta dejar los brazos casi rectos, sin golpear las mancuernas entre sí.",
    },
    antebrazo: {
      voz: (x) => `La muñeca se va hacia ${munecaHacia(x)}, ponla encima del codo`,
      que: (x) => `Abajo, tu muñeca quedó corrida hacia ${munecaHacia(x)}: el antebrazo se inclinó ${n(x.v)}°.`,
      haz: "En el punto más bajo, la muñeca va justo encima del codo, con el antebrazo apuntando al techo.",
    },
    cadera: {
      voz: "Pega la cadera al banco",
      que: (x) => `Tu cadera se despegó unos ${n(x.v)} cm del banco al empujar.`,
      haz: "Pies firmes en el piso y glúteos apretados contra el banco toda la serie. Si se despega, baja el peso.",
    },
  };
  const SENTADILLA = {
    fondo: { ...MUSLO, haz: "Baja hasta que el muslo quede casi paralelo al piso, sin despegar los talones." },
    torso: { ...PECHO, haz: "Pega la mancuerna al pecho, codos hacia abajo, y siéntate entre las piernas en vez de doblarte." },
    "cadera-pecho": {
      voz: "Sube el pecho al mismo tiempo que la cadera",
      que: (x) => `Al empezar a subir, la cadera salió primero y tu pecho cayó ${n(x.v)}° más hacia adelante.`,
      haz: "Empuja el piso con los pies y piensa en subir el pecho primero. La cadera lo sigue.",
    },
    extension: DE_PIE,
  };
  const ZANCADA = {
    fondo: { ...MUSLO, haz: "Baja derecho, como un ascensor, hasta que el muslo de adelante quede casi paralelo al piso." },
    talones: {
      voz: "Apoya el talón de adelante",
      que: (x) => `El talón de adelante se levantó unos ${n(x.v)} cm del piso.`,
      haz: "Separa un poco más los pies y empuja el piso con todo el pie de adelante.",
    },
    torso: { ...PECHO, haz: "Una inclinación leve está bien. Mira al frente, abre el pecho y aprieta el abdomen." },
    extension: { ...DE_PIE, voz: "Estira la pierna de adelante al subir", haz: "Estira la pierna de adelante antes de la siguiente repetición." },
  };
  const REMO = {
    "codo-arriba": {
      voz: "Sube más el codo, hasta la altura de la espalda",
      que: (x) => `Tu codo ${DE[x.l][0]} se quedó unos ${n(x.v)} cm por debajo de la línea de la espalda.`,
      haz: "Lleva el codo hacia la cadera y hacia el techo, hasta pasar la espalda. Si no llega, baja el peso.",
    },
    extension: { ...GENERAL.extension, haz: "Abajo, deja que la mancuerna estire el brazo hasta sentir que la espalda se abre." },
    torso: {
      voz: "Deja la espalda quieta, mueve solo el brazo",
      que: (x) => `Tu espalda se movió ${n(x.v)}° durante la repetición: ${F.torso(x.c, x.i, x.l) - x.ref < 0 ? "te enderezaste" : "te agachaste"} para ayudar a subir el peso.`,
      haz: "Fija la espalda como si llevaras un vaso de agua encima y tira solo con el brazo. Si te mueves, baja el peso.",
    },
  };

  const POR_EJERCICIO = {
    "press-banca": BANCA,
    "press-inclinado": BANCA,
    sentadilla: SENTADILLA,
    "sentadilla-lenta": {
      ...SENTADILLA,
      bajada: {
        voz: "Baja más lento, cuenta hasta tres",
        que: (x) => `Bajaste en ${seg(x.v)} y tu entrenador pide 3.`,
        haz: "Cuenta «uno, dos, tres» y llega al fondo justo en el tres.",
      },
    },
    "remo-mancuerna": REMO,
    "remo-inclinado": {
      ...REMO,
      inclinacion: {
        voz: "Inclínate más, estás muy derecho",
        que: (x) => `Te enderezaste: tu espalda llegó a estar inclinada solo ${n(x.v)}°.`,
        haz: "Lleva la cadera atrás e inclina la espalda al menos a la mitad del camino hacia el piso. Quédate así toda la serie.",
      },
    },
    rumano: {
      recorrido: {
        voz: "Lleva la cadera más atrás y baja otro poco",
        que: (x) => `Bajaste poco: tu espalda se inclinó ${n(x.v)}° y la meta es llegar a unos ${n(meta(x.q))}°.`,
        haz: "Empuja la cadera hacia atrás, como cerrando una puerta con los glúteos, hasta sentir tirante la parte de atrás del muslo.",
      },
      rodillas: {
        voz: "Dobla menos las rodillas, la cadera va hacia atrás",
        que: (x) => `Doblaste la rodilla hasta ${n(x.v)}°: eso ya parece una sentadilla.`,
        haz: "Deja las rodillas apenas dobladas y quietas. Lo que se mueve es la cadera, hacia atrás.",
      },
      cerca: {
        voz: "Pega las mancuernas a las piernas",
        que: (x) => `Abajo, las mancuernas quedaron ${n(x.v)} cm por delante de la mitad del pie.`,
        haz: "Bájalas rozando los muslos y las espinillas. Lejos del cuerpo, el peso lo carga la espalda baja.",
      },
      extension: {
        voz: "Arriba, párate derecho y aprieta glúteos",
        que: (x) => `Arriba no terminaste de pararte: la cadera quedó a ${n(x.v)}° (derecho del todo son 180°).`,
        haz: "Termina derecho, apretando los glúteos, sin echarte hacia atrás.",
      },
    },
    curl: {
      arriba: SUBIDA_CURL, "codo-quieto": CODO_CURL, torso: ESPALDA,
      hombro: {
        voz: "Baja el hombro, aléjalo de la oreja",
        que: (x) => `Tu hombro se movió unos ${n(x.v)} cm hacia la oreja al subir la mancuerna.`,
        haz: "Baja los hombros antes de empezar y déjalos ahí. Si vuelven a subir, el peso es demasiado.",
      },
    },
    "curl-predicador": {
      arriba: SUBIDA_CURL,
      "codo-quieto": {
        voz: "Pega el brazo al apoyo",
        que: (x) => `Tu brazo se despegó del apoyo y giró ${n(x.v)}°.`,
        haz: "Deja la parte de atrás del brazo pegada al apoyo desde que bajas hasta que subes.",
      },
      torso: { ...ESPALDA, haz: "Pecho contra el banco toda la serie. Si necesitas echarte atrás para subir, baja el peso." },
      extension: { ...GENERAL.extension, haz: "Baja hasta estirar casi todo el brazo, frenando el peso hasta el final." },
    },
    bulgara: ZANCADA,
    zancada: ZANCADA,
    "hip-thrust": {
      tibia: {
        voz: (x) => (piesLejos(x) ? "Acerca los pies al banco" : "Aleja un poco los pies del banco"),
        que: (x) => `Arriba, tus pies quedaron muy ${piesLejos(x) ? "lejos" : "cerca"} del banco: la espinilla se inclinó ${n(x.v)}°.`,
        haz: (x) => `${piesLejos(x) ? "Acerca los pies al banco" : "Aleja los pies del banco"} medio paso. Arriba, la espinilla debe quedar recta hacia el techo.`,
      },
      pausa: { ...GENERAL.pausa, voz: "Aguanta arriba apretando glúteos", haz: "Aprieta los glúteos arriba, cuenta «uno» y baja." },
    },
    "press-hombro": {
      arriba: {
        voz: "Estira más los brazos arriba",
        que: (x) => `Arriba no terminaste de empujar: los codos quedaron doblados, a ${n((F.codo(x.c, x.i, "I") + F.codo(x.c, x.i, "D")) / 2)}°.`,
        haz: "Empuja hasta dejar los brazos casi rectos por encima de la cabeza, sin arquear la espalda.",
      },
      fondo: {
        voz: "Baja más las mancuernas, hasta las orejas",
        que: (x) => `Bajaste poco: tus manos se quedaron ${n(x.v)} cm por encima de los hombros.`,
        haz: "Baja hasta que las mancuernas lleguen a la altura de las orejas, si el hombro no te molesta.",
      },
      parejo: {
        voz: (x) => `Sube más la mano ${DE[manoBaja(x)][1]}`,
        que: (x) => `Tu mano ${DE[manoBaja(x)][1]} se quedó ${n(x.v)} cm más abajo que la otra.`,
        haz: "Sube y baja las dos mancuernas a la vez, al ritmo del brazo más débil. Mírate en la cámara o en un espejo.",
      },
      ladeo: {
        voz: (x) => `Te vas hacia tu ${DE[ladoDelLadeo(x)][1]}, endereza el cuerpo`,
        que: (x) => `Tu cuerpo se inclinó ${n(x.v)}° hacia tu ${DE[ladoDelLadeo(x)][1]} al empujar.`,
        haz: "Apoya los dos glúteos por igual y aprieta el abdomen. Si te sigues inclinando, baja el peso.",
      },
    },
    "remo-banda": {
      "codo-atras": {
        voz: "Lleva los codos más atrás de la espalda",
        que: (x) => (x.v < 0 ? `Tus codos se quedaron ${n(x.v)} cm por delante de la espalda.` : "Tus codos apenas llegaron a la línea de la espalda."),
        haz: "Tira hasta que los codos pasen la espalda, como si quisieras juntar los omóplatos.",
      },
      pausa: {
        voz: "Aguanta un segundo con los codos atrás",
        que: (x) => `Con los codos atrás aguantaste ${seg(x.v)} y tu entrenador pide 1.`,
        haz: "Con los codos atrás, cuenta «uno» completo antes de soltar.",
      },
      extension: { voz: "Estira los brazos adelante", que: (x) => `Adelante no estiraste los brazos: el codo quedó a ${n(x.v)}°.`, haz: "Deja que la banda te lleve las manos adelante hasta estirar los brazos, sin soltarte de golpe." },
      torso: { ...ESPALDA, haz: "Siéntate o párate firme y tira solo con los brazos. Si te echas atrás, usa una banda más suave." },
      bajada: { voz: "Vuelve más lento, frena la banda", que: (x) => `La banda te devolvió los brazos en ${seg(x.v)}, casi de golpe.`, haz: "Frena la banda al volver: cuenta «uno, dos». Ahí también trabaja la espalda." },
    },
    lateral: {
      altura: {
        voz: "Sube más los brazos, hasta la altura del hombro",
        que: (x) => `Te quedaste corto: tus brazos subieron a ${n(x.v)}° y la altura del hombro son 90°.`,
        haz: "Sube hasta que los codos queden a la altura de los hombros. Si no llegas, usa menos peso.",
      },
      exceso: {
        voz: "No subas tanto, para a la altura del hombro",
        que: (x) => `Subiste de más: tus brazos llegaron a ${n(x.v)}° y la altura del hombro son 90°.`,
        haz: "Frena cuando los codos lleguen a la altura de los hombros.",
      },
      impulso: {
        voz: "No te impulses con las piernas",
        que: (x) => `Tu cuerpo subió y bajó ${n(x.v)} cm para lanzar las mancuernas.`,
        haz: "Rodillas y espalda quietas; empieza cada repetición desde parado. Si necesitas impulso, baja el peso.",
      },
      parejo: {
        voz: (x) => `Sube más el brazo ${DE[brazoBajo(x)][0]}`,
        que: (x) => `Arriba, tu brazo ${DE[brazoBajo(x)][0]} se quedó ${n(x.v)}° más abajo que el otro.`,
        haz: "Sube los dos a la vez, hasta donde llegue el más débil.",
      },
    },
    dominada: {
      extension: {
        voz: "Baja hasta estirar los brazos",
        que: (x) => `Abajo no estiraste los brazos: los codos quedaron doblados, a ${n(x.v)}°.`,
        haz: "Baja hasta quedar casi colgado antes de la siguiente.",
      },
      menton: {
        voz: "Sube más, el mentón llega a la barra",
        que: (x) => `A tu mentón le faltaron unos ${n(x.v)} cm para llegar a la barra.`,
        haz: "Mejor menos repeticiones completas que muchas a medias. Una banda de ayuda sirve mientras ganas fuerza.",
      },
      ladeo: {
        voz: (x) => `Te vas hacia tu ${DE[ladoDelLadeo(x)][1]}, tira más con el otro brazo`,
        que: (x) => { const l = ladoDelLadeo(x); return `Tu cuerpo se inclinó ${n(x.v)}° hacia tu ${DE[l][1]}. Suele pasar cuando el brazo ${DE[l][0]} tira más que el ${DE[l === "I" ? "D" : "I"][0]}.`; },
        haz: "Agarra la barra con las manos a la misma distancia del centro y lleva los dos codos a las costillas a la vez.",
      },
      balanceo: {
        voz: "No te balancees, quédate quieto abajo",
        que: (x) => `Tu cadera se movió ${n(x.v)} cm de un lado a otro.`,
        haz: "Cruza los pies, aprieta el abdomen y no empieces la siguiente hasta estar quieto.",
      },
    },
    flexion: {
      fondo: {
        voz: "Baja más el pecho",
        que: (x) => `Bajaste a medias: el codo dobló hasta ${n(x.v)}° y le faltaron unos ${falta(x)}°.`,
        haz: "Baja hasta que el pecho quede a un puño del piso. Si no puedes, apoya las manos en un banco.",
      },
      extension: { voz: "Estira los brazos arriba", que: (x) => `Arriba no terminaste de empujar: el codo quedó doblado, a ${n(x.v)}°.`, haz: "Empuja el piso hasta dejar los brazos casi rectos." },
      "cuerpo-recto": {
        voz: (x) => (caderaHundida(x) ? "Sube la cadera, se te está hundiendo" : "Baja la cadera, la tienes muy arriba"),
        que: (x) => (caderaHundida(x) ? `Tu cadera se hundió: el cuerpo se dobló ${n(x.v)}° hacia el piso.` : `Tu cadera quedó muy arriba: el cuerpo se dobló ${n(x.v)}°.`),
        haz: "Aprieta abdomen y glúteos para que hombros, cadera y pies formen una sola línea.",
      },
    },
    triceps: {
      fondo: {
        voz: "Baja más la mancuerna detrás de la cabeza",
        que: (x) => `Bajaste a medias: el codo dobló hasta ${n(x.v)}° y le faltaron unos ${falta(x)}°.`,
        haz: "Baja la mancuerna detrás de la cabeza hasta sentir que el tríceps se estira.",
      },
      extension: { voz: "Estira los brazos arriba", que: (x) => `Arriba no terminaste: el codo quedó doblado, a ${n(x.v)}°.`, haz: "Sube hasta dejar los brazos casi rectos y aprieta el tríceps." },
      "codo-quieto": {
        voz: "Deja quietos los codos, junto a la cabeza",
        que: (x) => `Tu codo se movió ${n(x.v)}° ${haciaDonde(x, F.brazoArriba)}: el hombro hizo parte del trabajo.`,
        haz: "Los codos apuntan al techo y no se mueven; solo sube y baja el antebrazo.",
      },
      torso: ESPALDA,
    },
  };

  T.LISTA.forEach((e) => {
    e.pruebas = e.pruebas.map((q) => ({ ...q, ...GENERAL[q.id], ...(POR_EJERCICIO[e.id] || {})[q.id] }));
  });

  const decir = (parte) => (q, x) => (typeof q[parte] === "function" ? q[parte](x) : q[parte]);
  const voz = decir("voz"), que = decir("que"), haz = decir("haz");

  // Datos de una comprobación ya medida en una repetición, para explicarla.
  function caso(an, r, q, medida) {
    const ref = ["cambio", "sube", "retorno"].includes(q.tipo) ? M.referencia(q, an.c, r) : null;
    return { c: an.c, i: medida.i, l: r.lado, ref, v: medida.valor, q };
  }
  const explicar = (an, r, q, medida) => { const x = caso(an, r, q, medida); return { voz: voz(q, x), que: que(q, x), haz: haz(q, x) }; };

  window.NM.correcciones = { voz, explicar };
})();
