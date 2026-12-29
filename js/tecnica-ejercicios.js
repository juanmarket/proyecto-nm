// Qué se mide en cada ejercicio y con qué límites.
//
// senal(c, i):  número que crece hacia el punto de mayor esfuerzo; de ahí salen las repeticiones.
// minimo:       cuánto debe cambiar la señal para contar como repetición.
// primero:      "sube" si la repetición empieza levantando la carga, "baja" si empieza bajándola.
// punto:        punto que se sigue para el trazo y la velocidad.
// ejes:         medidas en vivo, numeradas sobre el video.
// pruebas:      escala [bien, mal]: con «bien» o mejor da 100 puntos; con «mal» o peor, 0.
//
// Los límites son puntos de partida razonables para fuerza en casa, no una norma médica.
(function () {
  "use strict";

  const medio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  // ---------- Medidas compartidas ----------
  const codo = (c) => (i, l) => c.ang("hombro", "codo", "muneca", i, l);
  const rodilla = (c) => (i, l) => c.ang("cadera", "rodilla", "tobillo", i, l);
  const cadera = (c) => (i, l) => c.ang("hombro", "cadera", "rodilla", i, l);

  // Cuánto se despega el talón respecto al inicio de la repetición (cm).
  const talon = (c, r) => (i, l) => {
    const sube = (nombre) => c.p(nombre, r.ini, l).y - c.p(nombre, i, l).y;
    return (sube("talon") - sube("punta")) * c.cm;
  };
  // Distancia del codo a la línea hombro–cadera; positivo = detrás de la espalda (cm).
  const codoAtras = (c) => (i, l) => {
    const s = c.p("hombro", i, l), h = c.p("cadera", i, l), e = c.p("codo", i, l);
    const largo = Math.hypot(h.x - s.x, h.y - s.y) || 1, tx = (h.x - s.x) / largo, ty = (h.y - s.y) / largo;
    return ((e.x - s.x) * -ty * c.dir + (e.y - s.y) * tx * c.dir) * c.cm;
  };
  // Distancia de la muñeca al hombro en vertical, positiva hacia arriba (cm).
  const manoSobreHombro = (c) => (i, l) => (c.p("hombro", i, l).y - c.p("muneca", i, l).y) * c.cm;
  const ambos = (fn) => (i) => (fn(i, "I") + fn(i, "D")) / 2;

  // ---------- Comprobaciones que se repiten ----------
  const bajada = (bien = 1.2, mal = 0.5, consejo) => ({
    id: "bajada", nombre: "Bajada controlada", unidad: "s", escala: [bien, mal], peso: 1,
    valor: (c, r) => r.bajada, voz: "Baja más lento",
    consejo: consejo || "Baja más lento: cuenta «uno, dos» en cada bajada. Es la mitad del estímulo y ahí es donde más se pierde el control.",
  });
  const extension = (bien, mal, consejo, voz) => ({
    id: "extension", nombre: "Extensión completa", unidad: "°", escala: [bien, mal], usa: ["codo", "muneca"], consejo, voz,
    valor: (c, r) => Math.max(r.en(codo(c), r.ini), r.en(codo(c), r.fin)),
  });
  const torsoQuieto = (bien, mal, consejo, voz = "No te balancees") => ({
    id: "torso", nombre: "Torso quieto", unidad: "°", escala: [bien, mal], usa: ["cadera"], peso: 1.5, consejo, voz,
    valor: (c, r) => r.rango((i, l) => c.torso(i, l)),
  });
  const talones = {
    id: "talones", nombre: "Talón apoyado", unidad: "cm", escala: [2.5, 6], usa: ["talon", "punta"], peso: 1.5,
    valor: (c, r) => Math.max(0, r.max(talon(c, r))), voz: "Talones al piso",
    consejo: "El talón se despega. Reparte el peso en todo el pie y, si te falta tobillo, baja un poco menos o pon un disco delgado bajo los talones.",
  };

  const ejesBrazo = [
    { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c)(i, l) },
    { nombre: "Brazo vs. vertical", en: "hombro", unidad: "°", signo: true, valor: (c, i, l) => c.brazo(i, l) },
    { nombre: "Inclinación del torso", en: "cadera", unidad: "°", signo: true, valor: (c, i, l) => c.torso(i, l) },
  ];
  const ejesPierna = [
    { nombre: "Rodilla", en: "rodilla", unidad: "°", valor: (c, i, l) => rodilla(c)(i, l) },
    { nombre: "Cadera", en: "cadera", unidad: "°", valor: (c, i, l) => cadera(c)(i, l) },
    { nombre: "Inclinación del torso", en: "hombro", unidad: "°", signo: true, valor: (c, i, l) => c.torso(i, l) },
    { nombre: "Muslo vs. horizontal", en: "tobillo", unidad: "°", signo: true, valor: (c, i, l) => c.muslo(i, l) },
  ];
  const muneca = (c, i, l) => c.p("muneca", i, l);
  const DE_LADO = "Pon el celular de lado a ti, a la altura de la cintura y a unos 2–3 metros. Debe verse todo tu cuerpo durante toda la serie.";
  const DE_FRENTE = "Pon el celular frente a ti, a la altura del pecho y a unos 2–3 metros. Deben verse la cadera y las manos en todo momento, también arriba.";
  const DE_LADO_BANCO = "Pon el celular a un lado del banco, a la altura del banco y a unos 2–3 metros, con todo tu cuerpo en la imagen y sin nada que tape el brazo.";

  // ---------- Curl ----------
  const pruebasCurl = [
    extension(155, 130, "No estás estirando el brazo abajo. Baja hasta que el codo quede casi recto antes de volver a subir.", "Estira abajo"),
    {
      id: "arriba", nombre: "Subida completa", unidad: "°", escala: [62, 90], usa: ["codo", "muneca"], voz: "Sube más",
      valor: (c, r) => r.en(codo(c), r.pico),
      consejo: "Te quedas corto arriba. Sube hasta apretar el bíceps; si no llegas, el peso es demasiado.",
    },
    {
      id: "codo-quieto", nombre: "Codo quieto", unidad: "°", escala: [15, 38], usa: ["codo", "hombro"], peso: 1.5, voz: "Codo quieto",
      valor: (c, r) => r.rango((i, l) => c.brazo(i, l)),
      consejo: "El codo se adelanta y el hombro hace parte del trabajo. Déjalo pegado al costado; solo se mueve el antebrazo.",
    },
    torsoQuieto(7, 20, "Te ayudas con la espalda para subir. Aprieta abdomen y glúteos; si aún te balanceas, baja el peso."),
    {
      id: "hombro", nombre: "Hombro abajo", unidad: "cm", escala: [3, 8], usa: ["hombro", "cadera"], voz: "Hombros abajo",
      valor: (c, r) => r.rango((i, l) => (c.p("cadera", i, l).y - c.p("hombro", i, l).y) * c.cm),
      consejo: "El hombro sube con la mancuerna. Mantenlo lejos de la oreja durante toda la repetición.",
    },
    bajada(1.2, 0.5),
  ];

  const LISTA = [
    {
      id: "press-banca", nombre: "Press banca con mancuernas", ids: ["0289"], vista: "lado", grabar: DE_LADO_BANCO,
      primero: "baja", minimo: 35, fases: ["Arriba", "Bajar", "Fondo", "Subir"], usa: ["hombro", "codo", "muneca"],
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c)(i, l), punto: muneca,
      ejes: [
        { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c)(i, l) },
        { nombre: "Antebrazo vs. vertical", en: "muneca", unidad: "°", valor: (c, i, l) => c.antebrazo(i, l) },
        { nombre: "Altura de la mano", en: "hombro", unidad: "cm", valor: (c, i, l) => manoSobreHombro(c)(i, l) },
      ],
      pruebas: [
        {
          id: "fondo", nombre: "Baja lo suficiente", unidad: "°", escala: [92, 120], usa: ["codo", "muneca"], peso: 1.5, voz: "Baja más",
          valor: (c, r) => r.en(codo(c), r.pico),
          consejo: "Te quedas a mitad de camino. Baja hasta que las mancuernas queden a la altura del pecho, siempre que el hombro no moleste.",
        },
        { ...extension(152, 130, "No terminas arriba. Extiende casi por completo los brazos en cada repetición.", "Extiende arriba") },
        {
          id: "antebrazo", nombre: "Muñeca sobre el codo", unidad: "°", escala: [14, 32], usa: ["codo", "muneca"], voz: "Muñeca sobre el codo",
          valor: (c, r) => r.en((i, l) => c.antebrazo(i, l), r.pico),
          consejo: "Abajo, el antebrazo queda inclinado. Mantén la muñeca justo encima del codo para que empuje el pecho y no sufra la muñeca.",
        },
        {
          id: "cadera", nombre: "Cadera en el banco", unidad: "cm", escala: [3, 9], usa: ["cadera", "hombro"], voz: "Cadera abajo",
          valor: (c, r) => r.rango((i, l) => (c.p("hombro", i, l).y - c.p("cadera", i, l).y) * c.cm),
          consejo: "La cadera se despega al empujar. Pies firmes, glúteos apretados y siempre en contacto con el banco.",
        },
        bajada(1.3, 0.5),
      ],
    },
    {
      id: "sentadilla", nombre: "Sentadilla goblet", ids: ["1760"], vista: "lado", grabar: DE_LADO,
      primero: "baja", minimo: 40, fases: ["Arriba", "Bajar", "Fondo", "Subir"], usa: ["cadera", "rodilla", "tobillo"],
      senalNombre: "Flexión de la rodilla", senalUnidad: "°", senal: (c, i, l) => 180 - rodilla(c)(i, l), punto: (c, i, l) => c.p("cadera", i, l),
      ejes: ejesPierna,
      pruebas: [
        {
          id: "fondo", nombre: "Profundidad", unidad: "°", escala: [12, 38], usa: ["cadera", "rodilla"], peso: 1.5, voz: "Baja más",
          valor: (c, r) => r.en((i, l) => c.muslo(i, l), r.pico),
          consejo: "Falta profundidad. Baja hasta que el muslo quede casi paralelo al piso, sin perder el control ni despegar los talones.",
        },
        talones,
        {
          id: "torso", nombre: "Pecho arriba", unidad: "°", escala: [45, 65], usa: ["hombro", "cadera"], voz: "Pecho arriba",
          valor: (c, r) => r.max((i, l) => c.torso(i, l)),
          consejo: "Te inclinas mucho hacia adelante. Pega la mancuerna al pecho, codos hacia abajo y baja «entre» las piernas.",
        },
        {
          id: "cadera-pecho", nombre: "Cadera y pecho suben juntos", unidad: "°", escala: [8, 22], usa: ["hombro", "cadera"], voz: "Sube el pecho",
          valor: (c, r) => Math.max(0, r.max((i, l) => c.torso(i, l), r.p1, Math.round(r.p1 + (r.fin - r.p1) * 0.5)) - r.en((i, l) => c.torso(i, l), r.pico)),
          consejo: "Al subir, la cadera se adelanta al pecho y la espalda termina el trabajo. Piensa en empujar el piso y subir el pecho primero.",
        },
        {
          id: "extension", nombre: "Termina de pie", unidad: "°", escala: [160, 142], usa: ["cadera", "rodilla", "tobillo"], voz: "Termina de pie",
          valor: (c, r) => Math.max(r.en(rodilla(c), r.ini), r.en(rodilla(c), r.fin)),
          consejo: "No terminas la subida. Estira las rodillas y aprieta glúteos antes de la siguiente.",
        },
        bajada(1.5, 0.6),
      ],
    },
    {
      id: "remo-mancuerna", nombre: "Remo a una mano", ids: ["0292"], vista: "lado",
      grabar: "Pon el celular del lado del brazo que rema, a la altura del banco y a unos 2–3 metros. Debe verse todo tu cuerpo.",
      primero: "sube", minimo: 30, fases: ["Abajo", "Subir", "Apretar", "Bajar"], usa: ["hombro", "codo", "muneca"],
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c)(i, l), punto: muneca,
      ejes: ejesBrazo,
      pruebas: [
        {
          id: "codo-arriba", nombre: "Codo a la altura de la espalda", unidad: "cm", escala: [0, -12], usa: ["codo", "hombro", "cadera"], peso: 1.5, voz: "Sube el codo",
          valor: (c, r) => r.en(codoAtras(c), r.pico),
          consejo: "El codo no llega a la línea de la espalda. Tira hasta que quede al menos a la altura del torso; si no puedes, baja el peso.",
        },
        extension(150, 125, "Abajo no estiras el brazo. Deja que la mancuerna baje hasta sentir el estiramiento en la espalda.", "Estira abajo"),
        torsoQuieto(9, 24, "Giras o levantas el tronco para subir la mancuerna. Espalda quieta, como si llevaras un vaso de agua encima."),
        bajada(1.2, 0.5),
      ],
    },
    {
      id: "rumano", nombre: "Peso muerto rumano", ids: ["1459"], vista: "lado", grabar: DE_LADO,
      nota: "La cámara no ve la curva de la espalda: revísala tú en el video, sobre todo al fondo.",
      primero: "baja", minimo: 30, fases: ["Arriba", "Bajar", "Fondo", "Subir"], usa: ["hombro", "cadera", "rodilla"],
      senalNombre: "Flexión de la cadera", senalUnidad: "°", senal: (c, i, l) => 180 - cadera(c)(i, l), punto: muneca,
      ejes: [
        { nombre: "Cadera", en: "cadera", unidad: "°", valor: (c, i, l) => cadera(c)(i, l) },
        { nombre: "Rodilla", en: "rodilla", unidad: "°", valor: (c, i, l) => rodilla(c)(i, l) },
        { nombre: "Inclinación del torso", en: "hombro", unidad: "°", signo: true, valor: (c, i, l) => c.torso(i, l) },
      ],
      pruebas: [
        {
          id: "recorrido", nombre: "Recorrido de la bisagra", unidad: "°", escala: [58, 35], usa: ["hombro", "cadera"], peso: 1.5, voz: "Baja un poco más",
          valor: (c, r) => r.en((i, l) => c.torso(i, l), r.pico),
          consejo: "Bajas poco. Lleva la cadera atrás hasta notar tensión clara en la parte de atrás del muslo, sin redondear la espalda.",
        },
        {
          id: "rodillas", nombre: "Bisagra, no sentadilla", unidad: "°", escala: [138, 112], usa: ["rodilla", "tobillo"], peso: 1.5, voz: "Cadera atrás",
          valor: (c, r) => r.min(rodilla(c)),
          consejo: "Doblas demasiado las rodillas y se vuelve sentadilla. Déjalas apenas flexionadas y manda la cadera hacia atrás.",
        },
        {
          id: "cerca", nombre: "Peso cerca de las piernas", unidad: "cm", escala: [14, 30], usa: ["muneca", "tobillo"], voz: "Peso pegado a las piernas",
          valor: (c, r) => r.en((i, l) => (c.p("muneca", i, l).x - medio(c.p("talon", i, l), c.p("punta", i, l)).x) * c.dir * c.cm, r.pico),
          consejo: "Las mancuernas se alejan y cargan la espalda baja. Deslízalas pegadas a los muslos y las espinillas.",
        },
        {
          id: "extension", nombre: "Cadera extendida arriba", unidad: "°", escala: [163, 145], usa: ["hombro", "cadera", "rodilla"], voz: "Aprieta glúteos arriba",
          valor: (c, r) => Math.max(r.en(cadera(c), r.ini), r.en(cadera(c), r.fin)),
          consejo: "No terminas de extender la cadera. Arriba, aprieta glúteos y queda totalmente derecho.",
        },
        bajada(1.5, 0.6),
      ],
    },
    {
      id: "curl-predicador", nombre: "Curl predicador", ids: ["0372", "2188"], vista: "lado", grabar: DE_LADO_BANCO,
      primero: "sube", minimo: 40, fases: ["Abajo", "Subir", "Apretar", "Bajar"], usa: ["hombro", "codo", "muneca"],
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c)(i, l), punto: muneca,
      ejes: ejesBrazo,
      pruebas: [
        extension(148, 122, "No bajas del todo. Estira el brazo hasta casi recto, sin soltar el peso de golpe.", "Estira abajo"),
        { ...pruebasCurl[1], escala: [68, 95] },
        {
          id: "codo-quieto", nombre: "Brazo apoyado", unidad: "°", escala: [9, 24], usa: ["codo", "hombro"], peso: 1.5, voz: "Brazo pegado al banco",
          valor: (c, r) => r.rango((i, l) => c.brazo(i, l)),
          consejo: "El brazo se despega del predicador. Mantenlo pegado al apoyo de principio a fin.",
        },
        torsoQuieto(7, 20, "Te echas hacia atrás para subir. Pecho contra el banco; si no sale, baja el peso."),
        bajada(1.5, 0.6),
      ],
    },
    {
      id: "curl", nombre: "Curl de pie", ids: ["0294", "0313", "0285"], vista: "lado", grabar: DE_LADO,
      primero: "sube", minimo: 40, fases: ["Abajo", "Subir", "Apretar", "Bajar"], usa: ["hombro", "codo", "muneca"],
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c)(i, l), punto: muneca,
      ejes: ejesBrazo, pruebas: pruebasCurl,
    },
    {
      id: "bulgara", nombre: "Sentadilla búlgara", ids: ["0410"], vista: "lado", grabar: DE_LADO,
      primero: "baja", minimo: 13, fases: ["Arriba", "Bajar", "Fondo", "Subir"], usa: ["cadera", "rodilla"],
      senalNombre: "Descenso de la cadera", senalUnidad: "cm", senal: (c, i) => descenso(c, i), punto: (c, i) => medio(c.p("cadera", i, "I"), c.p("cadera", i, "D")),
      pierna: (c, i) => (c.p("tobillo", i, "I").y >= c.p("tobillo", i, "D").y ? "I" : "D"),
      ejes: ejesPierna, pruebas: pruebasZancada(),
    },
    {
      id: "hip-thrust", nombre: "Hip thrust con barra", ids: ["c-hip-thrust-con-barra", "3562", "1409"], vista: "lado", grabar: DE_LADO_BANCO,
      nota: "Los discos tapan la cadera desde este ángulo, así que no se califica si extiendes del todo arriba. Míralo tú en el video.",
      primero: "sube", minimo: 25, fases: ["Abajo", "Subir", "Apretar", "Bajar"], usa: ["hombro", "cadera", "rodilla"],
      senalNombre: "Movimiento de la cadera", senalUnidad: "°", senal: (c, i, l) => cadera(c)(i, l), punto: (c, i, l) => c.p("cadera", i, l),
      ejes: [
        { nombre: "Rodilla", en: "rodilla", unidad: "°", valor: (c, i, l) => rodilla(c)(i, l) },
        { nombre: "Tibia vs. vertical", en: "tobillo", unidad: "°", valor: (c, i, l) => c.tibia(i, l) },
      ],
      pruebas: [
        {
          id: "tibia", nombre: "Tibias verticales arriba", unidad: "°", escala: [14, 32], usa: ["rodilla", "tobillo"], voz: "Ajusta los pies",
          valor: (c, r) => r.en((i, l) => c.tibia(i, l), r.pico),
          consejo: "Arriba la tibia no queda vertical. Mueve los pies: más cerca si trabajan los isquios, más lejos si trabajan los muslos.",
        },
        {
          id: "pausa", nombre: "Pausa arriba", unidad: "s", escala: [0.4, 0.1], peso: 0.5, valor: (c, r) => r.pausa, voz: "Aguanta arriba",
          consejo: "Haz una pausa corta arriba, apretando glúteos, antes de bajar.",
        },
        bajada(1, 0.4),
      ],
    },
    {
      id: "press-hombro", nombre: "Press sentado de hombros", ids: ["0404", "0405"], vista: "frente", grabar: DE_FRENTE,
      primero: "sube", minimo: 16, fases: ["Abajo", "Subir", "Arriba", "Bajar"], usa: ["hombroI", "hombroD", "munecaI", "munecaD"],
      senalNombre: "Altura de las manos", senalUnidad: "cm", senal: (c, i) => ambos(manoSobreHombro(c))(i), punto: muneca,
      ejes: [
        { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c)(i, l) },
        { nombre: "Mano sobre el hombro", en: "muneca", unidad: "cm", signo: true, valor: (c, i, l) => manoSobreHombro(c)(i, l) },
        { nombre: "Diferencia entre manos", en: "hombro", unidad: "cm", valor: (c, i) => Math.abs(c.p("munecaI", i).y - c.p("munecaD", i).y) * c.cm },
      ],
      pruebas: [
        {
          id: "arriba", nombre: "Extensión arriba", unidad: "%", escala: [86, 68], usa: ["munecaI", "munecaD"], voz: "Extiende arriba",
          valor: (c, r) => (r.en(ambos(manoSobreHombro(c)), r.pico) / (c.altura * 0.332)) * 100,
          consejo: "No terminas arriba. Extiende los brazos casi por completo, sin arquear la espalda.",
        },
        {
          id: "fondo", nombre: "Baja lo suficiente", unidad: "cm", escala: [20, 36], usa: ["munecaI", "munecaD"], peso: 1.5, voz: "Baja más",
          valor: (c, r) => Math.min(r.en(ambos(manoSobreHombro(c)), r.ini), r.en(ambos(manoSobreHombro(c)), r.fin)),
          consejo: "Bajas poco. Lleva las mancuernas hasta la altura de las orejas o el mentón, en el rango que controles.",
        },
        {
          id: "parejo", nombre: "Los dos brazos parejos", unidad: "cm", escala: [5, 13], usa: ["munecaI", "munecaD"], voz: "Brazos parejos",
          valor: (c, r) => r.max((i) => Math.abs((c.p("munecaI", i).y - c.p("munecaD", i).y) - (c.p("hombroI", i).y - c.p("hombroD", i).y)) * c.cm),
          consejo: "Un brazo se adelanta al otro. Sube al ritmo del más débil.",
        },
        {
          id: "ladeo", nombre: "Torso centrado", unidad: "°", escala: [5, 14], usa: ["caderaI", "caderaD"], voz: "No te ladees",
          valor: (c, r) => r.rango((i) => ladeo(c, i)),
          consejo: "Te ladeas para subir. Glúteos firmes en el banco y abdomen apretado.",
        },
        bajada(1.2, 0.5),
      ],
    },
    {
      id: "remo-banda", nombre: "Remo con banda", ids: ["c-remo-con-banda"], vista: "lado", grabar: DE_LADO,
      primero: "sube", minimo: 30, fases: ["Estirado", "Tirar", "Apretar", "Volver"], usa: ["hombro", "codo", "muneca"],
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c)(i, l), punto: muneca,
      ejes: ejesBrazo,
      pruebas: [
        {
          id: "codo-atras", nombre: "Codos detrás del torso", unidad: "cm", escala: [3, -8], usa: ["codo", "hombro", "cadera"], peso: 1.5, voz: "Codos atrás",
          valor: (c, r) => r.en(codoAtras(c), r.pico),
          consejo: "Los codos no pasan el torso. Llévalos atrás hasta juntar las escápulas.",
        },
        {
          id: "pausa", nombre: "Pausa de 1 segundo atrás", unidad: "s", escala: [0.8, 0.2], valor: (c, r) => r.pausa, voz: "Aguanta un segundo",
          consejo: "Tu entrenador pide una pausa de un segundo con los codos atrás. Aguanta antes de volver.",
        },
        extension(150, 125, "No estiras los brazos al volver. Deja que la banda te lleve las manos adelante, con control.", "Estira los brazos"),
        torsoQuieto(8, 22, "Te echas hacia atrás para tirar. Torso quieto; si no puedes, usa una banda más suave."),
        { ...bajada(1, 0.4, "La banda te devuelve de golpe. Frena el regreso: ahí también se trabaja."), nombre: "Regreso controlado", voz: "Vuelve más lento" },
      ],
    },
    {
      id: "lateral", nombre: "Elevación lateral", ids: ["0334"], vista: "frente", grabar: DE_FRENTE,
      primero: "sube", minimo: 28, fases: ["Abajo", "Subir", "Arriba", "Bajar"], usa: ["hombroI", "hombroD", "codoI", "codoD"],
      senalNombre: "Apertura de los brazos", senalUnidad: "°", senal: (c, i) => ambos((k, l) => c.apertura(k, l))(i), punto: muneca,
      ejes: [
        { nombre: "Brazo vs. torso", en: "hombro", unidad: "°", valor: (c, i, l) => c.apertura(i, l) },
        { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c)(i, l) },
        { nombre: "Ladeo del torso", en: "cadera", unidad: "°", valor: (c, i) => Math.abs(ladeo(c, i)) },
      ],
      pruebas: [
        {
          id: "altura", nombre: "Llega a la altura del hombro", unidad: "°", escala: [76, 52], usa: ["codoI", "codoD"], peso: 1.5, voz: "Sube más",
          valor: (c, r) => r.en(ambos((i, l) => c.apertura(i, l)), r.pico),
          consejo: "Te quedas corto. Sube hasta que el codo quede a la altura del hombro; si no llegas, usa menos peso.",
        },
        {
          id: "exceso", nombre: "Sin pasarte del hombro", unidad: "°", escala: [102, 125], usa: ["codoI", "codoD"], voz: "No subas tanto",
          valor: (c, r) => r.en(ambos((i, l) => c.apertura(i, l)), r.pico),
          consejo: "Subes por encima del hombro y el trapecio toma el trabajo. Para cuando el codo llegue a la altura del hombro.",
        },
        {
          id: "impulso", nombre: "Sin impulso", unidad: "cm", escala: [3, 8], usa: ["caderaI", "caderaD"], peso: 1.5, voz: "Sin impulso",
          valor: (c, r) => r.rango((i) => medio(c.p("hombroI", i), c.p("hombroD", i)).y * c.cm),
          consejo: "Usas el cuerpo para lanzar las mancuernas. Rodillas y tronco quietos; baja el peso si hace falta.",
        },
        {
          id: "parejo", nombre: "Los dos brazos parejos", unidad: "°", escala: [9, 24], usa: ["codoI", "codoD"], voz: "Brazos parejos",
          valor: (c, r) => Math.abs(r.en((i) => c.apertura(i, "I") - c.apertura(i, "D"), r.pico)),
          consejo: "Un brazo sube más que el otro. Mírate de frente y sube al ritmo del más débil.",
        },
        bajada(1.2, 0.5),
      ],
    },
    {
      id: "zancada", nombre: "Zancada atrás", ids: ["0381"], vista: "lado", grabar: DE_LADO,
      primero: "baja", minimo: 13, fases: ["Arriba", "Bajar", "Fondo", "Subir"], usa: ["cadera", "rodilla"],
      senalNombre: "Descenso de la cadera", senalUnidad: "cm", senal: (c, i) => descenso(c, i), punto: (c, i) => medio(c.p("cadera", i, "I"), c.p("cadera", i, "D")),
      pierna: (c, i) => (c.p("tobillo", i, "I").x * c.dir >= c.p("tobillo", i, "D").x * c.dir ? "I" : "D"),
      ejes: ejesPierna, pruebas: pruebasZancada(),
    },
    {
      id: "press-inclinado", nombre: "Press inclinado con mancuernas", ids: ["0314"], vista: "lado", grabar: DE_LADO_BANCO,
    },
    {
      id: "sentadilla-lenta", nombre: "Sentadilla goblet con bajada lenta", ids: ["c-sentadilla-goblet-con-bajada-lenta"], vista: "lado", grabar: DE_LADO,
    },
    {
      id: "dominada", nombre: "Dominadas", ids: ["0652", "1326", "0017"], vista: "frente",
      grabar: "Pon el celular detrás o frente a ti, a unos 3 metros. Deben verse las manos en la barra y la cadera durante toda la serie.",
      primero: "sube", minimo: 16, fases: ["Colgado", "Subir", "Arriba", "Bajar"], usa: ["hombroI", "hombroD", "munecaI", "munecaD"],
      senalNombre: "Ascenso de los hombros", senalUnidad: "cm", senal: (c, i) => -ambos(manoSobreHombro(c))(i),
      punto: (c, i) => medio(c.p("hombroI", i), c.p("hombroD", i)),
      ejes: [
        { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c)(i, l) },
        { nombre: "Mentón vs. barra", en: "muneca", unidad: "cm", signo: true, valor: (c, i) => menton(c, i) },
        { nombre: "Ladeo del torso", en: "cadera", unidad: "°", valor: (c, i) => Math.abs(ladeo(c, i)) },
      ],
      pruebas: [
        extension(150, 122, "Abajo no estiras los brazos. Baja hasta quedar casi colgado antes de la siguiente.", "Estira abajo"),
        {
          id: "menton", nombre: "Mentón a la barra", unidad: "cm", escala: [0, -13], usa: ["munecaI", "munecaD"], peso: 1.5, voz: "Sube más",
          valor: (c, r) => r.en((i) => menton(c, i), r.pico),
          consejo: "El mentón no llega a la barra. Mejor menos repeticiones completas, o usa una banda de ayuda.",
        },
        {
          id: "parejo", nombre: "Subes parejo", unidad: "°", escala: [5, 14], usa: ["caderaI", "caderaD"], voz: "Sube parejo",
          valor: (c, r) => r.rango((i) => ladeo(c, i)), // el cambio, no el valor: así no importa si el celular está torcido
          consejo: "Subes de lado. Tira con los dos brazos por igual y lleva los codos hacia las costillas.",
        },
        {
          id: "balanceo", nombre: "Sin balanceo", unidad: "cm", escala: [12, 32], usa: ["caderaI", "caderaD"], voz: "Sin balanceo",
          valor: (c, r) => r.rango((i) => medio(c.p("caderaI", i), c.p("caderaD", i)).x * c.cm),
          consejo: "El cuerpo se balancea. Cruza los pies, aprieta el abdomen y empieza cada repetición desde quieto.",
        },
        bajada(1.2, 0.5),
      ],
    },
  ];

  // ---------- Medidas y grupos usados arriba ----------
  function descenso(c, i) {
    const h = (c.p("cadera", i, "I").y + c.p("cadera", i, "D").y) / 2;
    return -(Math.max(c.p("tobillo", i, "I").y, c.p("tobillo", i, "D").y) - h) * c.cm;
  }
  // Inclinación lateral del torso visto de frente (grados con signo).
  function ladeo(c, i) {
    const h = medio(c.p("caderaI", i), c.p("caderaD", i)), s = medio(c.p("hombroI", i), c.p("hombroD", i));
    return Math.atan2(s.x - h.x, h.y - s.y) * (180 / Math.PI);
  }
  // El mentón queda más o menos tan abajo de la boca como la boca de la nariz.
  function menton(c, i) {
    const boca = (c.p("bocaI", i).y + c.p("bocaD", i).y) / 2;
    const y = boca + (boca - c.p("nariz", i).y) * 0.9;
    return ((c.p("munecaI", i).y + c.p("munecaD", i).y) / 2 - y) * c.cm;
  }
  function pruebasZancada() {
    return [
      {
        id: "fondo", nombre: "Profundidad", unidad: "°", escala: [18, 42], usa: ["cadera", "rodilla"], peso: 1.5, voz: "Baja más",
        valor: (c, r) => r.en((i, l) => c.muslo(i, l), r.pico),
        consejo: "Falta profundidad. Baja hasta que el muslo de adelante quede casi paralelo al piso, según tu control.",
      },
      { ...talones, nombre: "Talón de adelante apoyado", voz: "Talón al piso", consejo: "El talón de adelante se despega. Da un paso más largo y empuja el piso con todo el pie." },
      {
        id: "torso", nombre: "Torso firme", unidad: "°", escala: [32, 52], usa: ["hombro", "cadera"], voz: "Pecho arriba",
        valor: (c, r) => r.max((i, l) => c.torso(i, l)),
        consejo: "Te vas hacia adelante. Una inclinación leve está bien, pero mantén el pecho abierto y el abdomen firme.",
      },
      {
        id: "extension", nombre: "Termina de pie", unidad: "°", escala: [155, 135], usa: ["cadera", "rodilla", "tobillo"], voz: "Termina de pie",
        valor: (c, r) => Math.max(r.en(rodilla(c), r.ini), r.en(rodilla(c), r.fin)),
        consejo: "No terminas la subida. Estira la pierna de adelante antes de la siguiente repetición.",
      },
      bajada(1.3, 0.5),
    ];
  }

  // Variantes que comparten medidas con otro ejercicio.
  const por = (id) => LISTA.find((e) => e.id === id);
  const completar = (id, base, cambios) => Object.assign(por(id), { ...por(base), ...por(id), ...cambios });
  completar("press-inclinado", "press-banca", {});
  completar("sentadilla-lenta", "sentadilla", {
    pruebas: por("sentadilla").pruebas.map((q) => (q.id === "bajada"
      ? { ...bajada(2.5, 1.2, "Tu entrenador pide bajar en 3 segundos. Cuenta «uno, dos, tres» hasta el fondo."), nombre: "Bajada de 3 segundos", peso: 1.5 }
      : q)),
  });

  const POR_EJERCICIO = new Map();
  LISTA.forEach((e) => e.ids.forEach((id) => POR_EJERCICIO.set(id, e)));

  window.NM = window.NM || {};
  window.NM.tecnicas = { LISTA, por, deEjercicio: (id) => POR_EJERCICIO.get(id) || null };
})();
