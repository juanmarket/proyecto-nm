// Qué se mide en cada ejercicio y con qué límites. Lo que se dice está en tecnica-correcciones.js.
//
// senal(c, i):  número que crece hacia el punto de mayor esfuerzo; de ahí salen las repeticiones.
// minimo:       cuánto debe cambiar la señal para contar como repetición.
// primero:      "sube" si la repetición empieza levantando la carga, "baja" si empieza bajándola.
// punto:        punto que se sigue para el trazo y la velocidad.
// ejes:         medidas en vivo, numeradas sobre el video.
// pruebas:      lo que se califica. Cada una tiene:
//   escala      [bien, mal]: con «bien» o mejor da 100 puntos; con «mal» o peor, 0.
//   mira(c,i,l) medida en un instante; tipo dice en qué momento cuenta:
//     pico      en el punto de mayor esfuerzo        base     al empezar o terminar (el mejor de los dos)
//     limite    en toda la repetición                cambio   cuánto varía durante la repetición
//     sube      cuánto crece desde el inicio         retorno  cuánto crece al empezar el regreso
//     tiempo    duración de una fase (usa valor)
//   en          partes del cuerpo que se pintan de verde, amarillo o rojo.
//   gira        [pivote, punto]: guía punteada, girando ese hueso hasta donde estaría bien.
//   nivel, eje  otras guías: una altura, o la línea del torso.
//   base        de dónde sale el criterio (si no, se busca en POR_QUE por id).
//
// El criterio viene de estudios o guías. Los números exactos son de esta app: se ajustaron
// midiendo a personas reales haciendo bien y mal cada ejercicio (ver data/referencia.js), y
// donde no hay videos libres son puntos de partida razonables. No son una norma médica.
(function () {
  "use strict";

  const medio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  // ---------- Medidas compartidas ----------
  const codo = (c, i, l) => c.ang("hombro", "codo", "muneca", i, l);
  const rodilla = (c, i, l) => c.ang("cadera", "rodilla", "tobillo", i, l);
  const cadera = (c, i, l) => c.ang("hombro", "cadera", "rodilla", i, l);
  const torso = (c, i, l) => c.torso(i, l);
  const brazo = (c, i, l) => c.brazo(i, l);
  const muslo = (c, i, l) => c.muslo(i, l);
  const apertura = (c, i, l) => c.apertura(i, l);
  // Altura del talón respecto a la punta del pie (cm); crece cuando se despega.
  const talon = (c, i, l) => (c.p("punta", i, l).y - c.p("talon", i, l).y) * c.cm;
  // Distancia del codo a la línea hombro–cadera; positivo = detrás de la espalda (cm).
  const codoAtras = (c, i, l) => {
    const s = c.p("hombro", i, l), h = c.p("cadera", i, l), e = c.p("codo", i, l);
    const largo = Math.hypot(h.x - s.x, h.y - s.y) || 1, tx = (h.x - s.x) / largo, ty = (h.y - s.y) / largo;
    return ((e.x - s.x) * -ty * c.dir + (e.y - s.y) * tx * c.dir) * c.cm;
  };
  // Distancia de la muñeca al hombro en vertical, positiva hacia arriba (cm).
  const manoSobreHombro = (c, i, l) => (c.p("hombro", i, l).y - c.p("muneca", i, l).y) * c.cm;
  const ambos = (fn) => (c, i) => (fn(c, i, "I") + fn(c, i, "D")) / 2;

  // ---------- Comprobaciones que se repiten ----------
  const bajada = (bien = 1, mal = 0.4) => ({
    id: "bajada", nombre: "Bajada controlada", unidad: "s", escala: [bien, mal], peso: 0.7, tipo: "tiempo",
    valor: (c, r) => r.bajada,
  });
  const extension = (bien, mal) => ({
    id: "extension", nombre: "Extensión completa", unidad: "°", escala: [bien, mal], usa: ["codo", "muneca"],
    tipo: "base", mira: codo, en: ["brazo", "antebrazo"], gira: ["codo", "muneca"],
  });
  const torsoQuieto = (bien, mal) => ({
    id: "torso", nombre: "Espalda quieta", unidad: "°", escala: [bien, mal], usa: ["cadera"], peso: 1.5,
    tipo: "cambio", mira: torso, en: ["torso"], gira: ["cadera", "hombro"],
  });
  const talones = {
    id: "talones", nombre: "Talón apoyado", unidad: "cm", escala: [3.5, 7], usa: ["talon", "punta"], peso: 1.5,
    tipo: "sube", mira: talon, en: ["pie"], gira: ["punta", "talon"],
  };

  const ejesBrazo = [
    { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c, i, l) },
    { nombre: "Brazo vs. vertical", en: "hombro", unidad: "°", signo: true, valor: (c, i, l) => c.brazo(i, l) },
    { nombre: "Inclinación del torso", en: "cadera", unidad: "°", signo: true, valor: (c, i, l) => c.torso(i, l) },
  ];
  const ejesPierna = [
    { nombre: "Rodilla", en: "rodilla", unidad: "°", valor: (c, i, l) => rodilla(c, i, l) },
    { nombre: "Cadera", en: "cadera", unidad: "°", valor: (c, i, l) => cadera(c, i, l) },
    { nombre: "Inclinación del torso", en: "hombro", unidad: "°", signo: true, valor: (c, i, l) => c.torso(i, l) },
    { nombre: "Muslo vs. horizontal", en: "tobillo", unidad: "°", signo: true, valor: (c, i, l) => c.muslo(i, l) },
  ];
  const muneca = (c, i, l) => c.p("muneca", i, l);
  const DE_LADO = "Pon el celular de lado a ti, a la altura de la cintura y a unos 2–3 metros. Debe verse todo tu cuerpo durante toda la serie.";
  const DE_FRENTE = "Pon el celular frente a ti, a la altura del pecho y a unos 2–3 metros. Deben verse la cadera y las manos en todo momento, también arriba.";
  const DE_LADO_BANCO = "Pon el celular a un lado del banco, a la altura del banco y a unos 2–3 metros, con todo tu cuerpo en la imagen y sin nada que tape el brazo.";

  // ---------- Curl ----------
  const pruebasCurl = [
    extension(155, 130),
    {
      id: "arriba", nombre: "Subida completa", unidad: "°", escala: [62, 90], usa: ["codo", "muneca"],
      tipo: "pico", mira: codo, en: ["antebrazo"], gira: ["codo", "muneca"],
    },
    {
      id: "codo-quieto", nombre: "Codo pegado al costado", unidad: "°", escala: [22, 45], usa: ["codo", "hombro"], peso: 1.5,
      tipo: "cambio", mira: brazo, en: ["brazo"], gira: ["hombro", "codo"],
    },
    torsoQuieto(7, 20),
    {
      id: "hombro", nombre: "Hombro lejos de la oreja", unidad: "cm", escala: [6, 12], usa: ["hombro", "cadera"],
      tipo: "cambio", mira: (c, i, l) => (c.p("cadera", i, l).y - c.p("hombro", i, l).y) * c.cm, en: ["torso"],
    },
    bajada(),
  ];

  const LISTA = [
    {
      id: "press-banca", nombre: "Press banca con mancuernas", ids: ["0289"], vista: "lado", grabar: DE_LADO_BANCO,
      primero: "baja", minimo: 35, fases: ["Arriba", "Bajar", "Fondo", "Subir"], usa: ["hombro", "codo", "muneca"],
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c, i, l), punto: muneca,
      ejes: [
        { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c, i, l) },
        { nombre: "Antebrazo vs. vertical", en: "muneca", unidad: "°", valor: (c, i, l) => c.antebrazo(i, l) },
        { nombre: "Altura de la mano", en: "hombro", unidad: "cm", valor: (c, i, l) => manoSobreHombro(c, i, l) },
      ],
      pruebas: [
        {
          id: "fondo", nombre: "Baja lo suficiente", unidad: "°", escala: [92, 120], usa: ["codo", "muneca"], peso: 1.5,
          tipo: "pico", mira: codo, en: ["brazo", "antebrazo"],
        },
        extension(152, 130),
        {
          id: "antebrazo", nombre: "Muñeca sobre el codo", unidad: "°", escala: [14, 32], usa: ["codo", "muneca"],
          tipo: "pico", mira: (c, i, l) => c.antebrazo(i, l), en: ["antebrazo"], gira: ["codo", "muneca"],
        },
        {
          id: "cadera", nombre: "Cadera en el banco", unidad: "cm", escala: [3, 9], usa: ["cadera", "hombro"],
          // Solo la cadera: el hombro se mueve al empujar y daría falsas alarmas.
          tipo: "sube", mira: (c, i, l) => -c.p("cadera", i, l).y * c.cm, en: ["torso"], gira: ["hombro", "cadera"],
        },
        bajada(1.2, 0.5),
      ],
    },
    {
      id: "sentadilla", nombre: "Sentadilla", ids: ["1760", "0413"], vista: "lado", grabar: DE_LADO,
      primero: "baja", minimo: 40, fases: ["Arriba", "Bajar", "Fondo", "Subir"], usa: ["cadera", "rodilla", "tobillo"],
      senalNombre: "Flexión de la rodilla", senalUnidad: "°", senal: (c, i, l) => 180 - rodilla(c, i, l), punto: (c, i, l) => c.p("cadera", i, l),
      ejes: ejesPierna,
      pruebas: [
        {
          id: "fondo", nombre: "Profundidad", unidad: "°", escala: [12, 38], usa: ["cadera", "rodilla"], peso: 1.5,
          tipo: "pico", mira: muslo, en: ["muslo"], gira: ["rodilla", "cadera"],
        },
        talones,
        {
          id: "torso", nombre: "Pecho arriba", unidad: "°", escala: [50, 68], usa: ["hombro", "cadera"],
          tipo: "limite", mira: torso, en: ["torso"], gira: ["cadera", "hombro"],
        },
        {
          id: "cadera-pecho", nombre: "Cadera y pecho suben juntos", unidad: "°", escala: [8, 22], usa: ["hombro", "cadera"],
          tipo: "retorno", mira: torso, en: ["torso"], gira: ["cadera", "hombro"],
        },
        {
          id: "extension", nombre: "Termina de pie", unidad: "°", escala: [160, 142], usa: ["cadera", "rodilla", "tobillo"],
          tipo: "base", mira: rodilla, en: ["muslo", "tibia"], gira: ["rodilla", "cadera"],
        },
        bajada(),
      ],
    },
    {
      id: "remo-mancuerna", nombre: "Remo a una mano", ids: ["0292"], vista: "lado",
      grabar: "Pon el celular del lado del brazo que rema, a la altura del banco y a unos 2–3 metros. Debe verse todo tu cuerpo.",
      primero: "sube", minimo: 30, fases: ["Abajo", "Subir", "Apretar", "Bajar"], usa: ["hombro", "codo", "muneca"],
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c, i, l), punto: muneca,
      ejes: ejesBrazo,
      pruebas: [
        {
          id: "codo-arriba", nombre: "Codo a la altura de la espalda", unidad: "cm", cero: ["por encima", "por debajo"], escala: [0, -12], usa: ["codo", "hombro", "cadera"], peso: 1.5,
          tipo: "pico", mira: codoAtras, en: ["brazo"], gira: ["hombro", "codo"],
        },
        extension(150, 125),
        torsoQuieto(9, 24),
        bajada(),
      ],
    },
    {
      id: "rumano", nombre: "Peso muerto rumano", ids: ["1459"], vista: "lado", grabar: DE_LADO,
      nota: "La cámara no ve la curva de la espalda: revísala tú en el video, sobre todo al fondo.",
      primero: "baja", minimo: 30, fases: ["Arriba", "Bajar", "Fondo", "Subir"], usa: ["hombro", "cadera", "rodilla"],
      senalNombre: "Flexión de la cadera", senalUnidad: "°", senal: (c, i, l) => 180 - cadera(c, i, l), punto: muneca,
      ejes: [
        { nombre: "Cadera", en: "cadera", unidad: "°", valor: (c, i, l) => cadera(c, i, l) },
        { nombre: "Rodilla", en: "rodilla", unidad: "°", valor: (c, i, l) => rodilla(c, i, l) },
        { nombre: "Inclinación del torso", en: "hombro", unidad: "°", signo: true, valor: (c, i, l) => c.torso(i, l) },
      ],
      pruebas: [
        {
          id: "recorrido", nombre: "Recorrido de la bisagra", unidad: "°", escala: [58, 35], usa: ["hombro", "cadera"], peso: 1.5,
          tipo: "pico", mira: torso, en: ["torso"], gira: ["cadera", "hombro"],
        },
        {
          id: "rodillas", nombre: "Bisagra, no sentadilla", unidad: "°", escala: [138, 112], usa: ["rodilla", "tobillo"], peso: 1.5,
          tipo: "limite", mira: rodilla, en: ["muslo", "tibia"], gira: ["rodilla", "cadera"],
        },
        {
          id: "cerca", nombre: "Peso cerca de las piernas", unidad: "cm", escala: [14, 30], usa: ["muneca", "tobillo"],
          tipo: "pico", mira: (c, i, l) => (c.p("muneca", i, l).x - medio(c.p("talon", i, l), c.p("punta", i, l)).x) * c.dir * c.cm,
          en: ["brazo", "antebrazo"], gira: ["hombro", "muneca"],
        },
        {
          id: "extension", nombre: "Cadera extendida arriba", unidad: "°", escala: [163, 145], usa: ["hombro", "cadera", "rodilla"],
          tipo: "base", mira: cadera, en: ["torso", "muslo"], gira: ["cadera", "hombro"],
        },
        bajada(1.2, 0.5),
      ],
    },
    {
      id: "curl-predicador", nombre: "Curl predicador", ids: ["0372"], vista: "lado", grabar: DE_LADO_BANCO,
      primero: "sube", minimo: 40, fases: ["Abajo", "Subir", "Apretar", "Bajar"], usa: ["hombro", "codo", "muneca"],
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c, i, l), punto: muneca,
      ejes: ejesBrazo,
      pruebas: [
        extension(148, 122),
        { ...pruebasCurl[1], escala: [68, 95] },
        {
          id: "codo-quieto", nombre: "Brazo apoyado", unidad: "°", escala: [9, 24], usa: ["codo", "hombro"], peso: 1.5,
          tipo: "cambio", mira: brazo, en: ["brazo"], gira: ["hombro", "codo"],
        },
        torsoQuieto(7, 20),
        bajada(1.2, 0.5),
      ],
    },
    {
      id: "curl", nombre: "Curl de pie", ids: ["0294", "0313", "0285"], vista: "lado", grabar: DE_LADO,
      primero: "sube", minimo: 40, fases: ["Abajo", "Subir", "Apretar", "Bajar"], usa: ["hombro", "codo", "muneca"],
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c, i, l), punto: muneca,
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
      senalNombre: "Movimiento de la cadera", senalUnidad: "°", senal: (c, i, l) => cadera(c, i, l), punto: (c, i, l) => c.p("cadera", i, l),
      ejes: [
        { nombre: "Rodilla", en: "rodilla", unidad: "°", valor: (c, i, l) => rodilla(c, i, l) },
        { nombre: "Tibia vs. vertical", en: "tobillo", unidad: "°", valor: (c, i, l) => c.tibia(i, l) },
      ],
      pruebas: [
        {
          id: "tibia", nombre: "Tibias verticales arriba", unidad: "°", escala: [14, 32], usa: ["rodilla", "tobillo"],
          tipo: "pico", mira: (c, i, l) => c.tibia(i, l), en: ["tibia"], gira: ["tobillo", "rodilla"],
        },
        {
          id: "pausa", nombre: "Pausa arriba", unidad: "s", escala: [0.4, 0.1], peso: 0.5, tipo: "tiempo", valor: (c, r) => r.pausa,
        },
        bajada(1, 0.4),
      ],
    },
    {
      id: "press-hombro", nombre: "Press sentado de hombros", ids: ["0404", "0405"], vista: "frente", grabar: DE_FRENTE,
      nota: "De frente no se ve si arqueas la espalda al empujar. Si te duele la espalda baja, grábate también de lado y míralo.",
      primero: "sube", minimo: 16, fases: ["Abajo", "Subir", "Arriba", "Bajar"], usa: ["hombroI", "hombroD", "munecaI", "munecaD"],
      senalNombre: "Altura de las manos", senalUnidad: "cm", senal: (c, i) => ambos(manoSobreHombro)(c, i), punto: muneca,
      ejes: [
        { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c, i, l) },
        { nombre: "Mano sobre el hombro", en: "muneca", unidad: "cm", signo: true, valor: (c, i, l) => manoSobreHombro(c, i, l) },
        { nombre: "Diferencia entre manos", en: "hombro", unidad: "cm", valor: (c, i) => Math.abs(c.p("munecaI", i).y - c.p("munecaD", i).y) * c.cm },
      ],
      pruebas: [
        {
          id: "arriba", nombre: "Extensión arriba", unidad: "%", escala: [86, 68], usa: ["munecaI", "munecaD"],
          tipo: "pico", mira: (c, i) => (ambos(manoSobreHombro)(c, i) / (c.altura * 0.332)) * 100, en: ["brazo", "antebrazo"],
          nivel: (c, i) => alturaHombros(c, i) - (c.altura * 0.332 * 0.86) / c.cm,
        },
        {
          id: "fondo", nombre: "Baja lo suficiente", unidad: "cm", escala: [20, 36], usa: ["munecaI", "munecaD"], peso: 1.5,
          tipo: "base", mira: ambos(manoSobreHombro), en: ["brazo", "antebrazo"], nivel: (c, i) => alturaHombros(c, i) - 20 / c.cm,
        },
        {
          id: "parejo", nombre: "Las dos manos a la misma altura", unidad: "cm", escala: [5, 13], usa: ["munecaI", "munecaD"],
          tipo: "limite", mira: (c, i) => Math.abs((c.p("munecaI", i).y - c.p("munecaD", i).y) - (c.p("hombroI", i).y - c.p("hombroD", i).y)) * c.cm,
          en: ["manos"], nivel: (c, i) => (c.p("munecaI", i).y + c.p("munecaD", i).y) / 2,
        },
        {
          id: "ladeo", nombre: "Cuerpo sin irse de lado", unidad: "°", escala: [5, 14], usa: ["caderaI", "caderaD"],
          tipo: "cambio", mira: ladeo, en: ["torso"], eje: true,
        },
        bajada(),
      ],
    },
    {
      id: "remo-banda", nombre: "Remo con banda", ids: ["c-remo-con-banda"], vista: "lado", grabar: DE_LADO,
      primero: "sube", minimo: 30, fases: ["Estirado", "Tirar", "Apretar", "Volver"], usa: ["hombro", "codo", "muneca"],
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c, i, l), punto: muneca,
      ejes: ejesBrazo,
      pruebas: [
        {
          id: "codo-atras", nombre: "Codos detrás del torso", unidad: "cm", cero: ["por detrás", "por delante"], escala: [3, -8], usa: ["codo", "hombro", "cadera"], peso: 1.5,
          tipo: "pico", mira: codoAtras, en: ["brazo"], gira: ["hombro", "codo"],
        },
        {
          id: "pausa", nombre: "Pausa de 1 segundo atrás", base: ["entrenador", "Tu entrenador pide aguantar un segundo con los codos atrás en este ejercicio."], unidad: "s", escala: [0.8, 0.2], tipo: "tiempo", valor: (c, r) => r.pausa,
        },
        extension(150, 125),
        torsoQuieto(8, 22),
        { ...bajada(1, 0.4), nombre: "Regreso controlado" },
      ],
    },
    {
      id: "lateral", nombre: "Elevación lateral", ids: ["0334"], vista: "frente", grabar: DE_FRENTE,
      primero: "sube", minimo: 28, fases: ["Abajo", "Subir", "Arriba", "Bajar"], usa: ["hombroI", "hombroD", "codoI", "codoD"],
      senalNombre: "Apertura de los brazos", senalUnidad: "°", senal: (c, i) => ambos(apertura)(c, i), punto: muneca,
      ejes: [
        { nombre: "Brazo vs. torso", en: "hombro", unidad: "°", valor: (c, i, l) => c.apertura(i, l) },
        { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c, i, l) },
        { nombre: "Ladeo del torso", en: "cadera", unidad: "°", valor: (c, i) => Math.abs(ladeo(c, i)) },
      ],
      pruebas: [
        {
          id: "altura", nombre: "Llega a la altura del hombro", unidad: "°", escala: [76, 52], usa: ["codoI", "codoD"], peso: 1.5,
          tipo: "pico", mira: ambos(apertura), miraLado: apertura, en: ["brazo"], gira: ["hombro", "codo"],
        },
        {
          id: "exceso", nombre: "Sin pasarte del hombro", unidad: "°", escala: [102, 125], usa: ["codoI", "codoD"],
          tipo: "pico", mira: ambos(apertura), miraLado: apertura, en: ["brazo"], gira: ["hombro", "codo"],
        },
        {
          id: "impulso", nombre: "Sin impulso", unidad: "cm", escala: [3, 8], usa: ["caderaI", "caderaD"], peso: 1.5,
          tipo: "cambio", mira: (c, i) => alturaHombros(c, i) * c.cm, en: ["torso"],
        },
        {
          id: "parejo", nombre: "Los dos brazos a la misma altura", unidad: "°", escala: [9, 24], usa: ["codoI", "codoD"],
          tipo: "pico", mira: (c, i) => Math.abs(c.apertura(i, "I") - c.apertura(i, "D")), en: ["brazo"],
        },
        bajada(),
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
      senalNombre: "Ascenso de los hombros", senalUnidad: "cm", senal: (c, i) => -ambos(manoSobreHombro)(c, i),
      punto: (c, i) => medio(c.p("hombroI", i), c.p("hombroD", i)),
      ejes: [
        { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c, i, l) },
        { nombre: "Mentón vs. barra", en: "muneca", unidad: "cm", signo: true, valor: (c, i) => menton(c, i) },
        { nombre: "Ladeo del torso", en: "cadera", unidad: "°", valor: (c, i) => Math.abs(ladeo(c, i)) },
      ],
      pruebas: [
        {
          ...extension(150, 122),
          usa: ["codoI", "codoD", "munecaI", "munecaD"], mira: ambos(codo), gira: null,
        },
        {
          id: "menton", nombre: "Mentón a la barra", unidad: "cm", cero: ["por encima", "por debajo"], escala: [0, -13], usa: ["munecaI", "munecaD"], peso: 1.5,
          tipo: "pico", mira: menton, en: ["brazo", "antebrazo"], nivel: (c, i) => (c.p("munecaI", i).y + c.p("munecaD", i).y) / 2,
        },
        {
          id: "ladeo", nombre: "Cuerpo recto al subir", unidad: "°", escala: [5, 14], usa: ["caderaI", "caderaD"],
          tipo: "cambio", mira: ladeo, en: ["torso"], eje: true, // el cambio, no el valor: así no importa si el celular está torcido
        },
        {
          id: "balanceo", nombre: "Sin balanceo", unidad: "cm", escala: [12, 32], usa: ["caderaI", "caderaD"],
          tipo: "cambio", mira: (c, i) => medio(c.p("caderaI", i), c.p("caderaD", i)).x * c.cm, en: ["torso"],
        },
        bajada(),
      ],
    },
    {
      id: "flexion", nombre: "Flexiones de pecho", ids: ["0662"], vista: "lado",
      grabar: "Pon el celular de lado a ti, cerca del piso y a unos 2–3 metros. Debe verse todo tu cuerpo, de la cabeza a los pies.",
      primero: "baja", minimo: 35, fases: ["Arriba", "Bajar", "Fondo", "Subir"], usa: ["hombro", "codo", "muneca"],
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c, i, l), punto: (c, i, l) => c.p("hombro", i, l),
      ejes: [
        { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c, i, l) },
        { nombre: "Línea del cuerpo", en: "cadera", unidad: "°", valor: (c, i, l) => c.ang("hombro", "cadera", "tobillo", i, l) },
      ],
      pruebas: [
        {
          id: "fondo", nombre: "Baja lo suficiente", unidad: "°", escala: [95, 125], usa: ["codo", "muneca"], peso: 1.5,
          tipo: "pico", mira: codo, en: ["brazo", "antebrazo"],
        },
        extension(152, 130),
        {
          id: "cuerpo-recto", nombre: "Cuerpo en línea recta", unidad: "°", escala: [12, 30], usa: ["hombro", "cadera", "rodilla"], peso: 1.5,
          tipo: "limite", mira: (c, i, l) => Math.abs(cadenaRecta(c, i, l)), en: ["torso", "muslo"], gira: ["rodilla", "cadera"],
        },
        bajada(0.9, 0.3),
      ],
    },
    {
      id: "triceps", nombre: "Extensión de tríceps sobre la cabeza", ids: ["2188", "0430"], vista: "lado",
      grabar: "Pon el celular de lado a ti, a la altura del pecho y a unos 2–3 metros. Debe verse la mancuerna también cuando estiras los brazos arriba.",
      primero: "baja", minimo: 35, fases: ["Arriba", "Bajar", "Fondo", "Subir"], usa: ["hombro", "codo", "muneca"],
      nota: "Abajo, la cabeza tapa el codo y la cámara puede perderlo. En esas repeticiones no se califica el codo.",
      // Un brazo no gira más de 60° en este ejercicio: si lo parece, el codo se perdió detrás de la cabeza.
      confiable: (c, r) => r.rango((i, l) => brazoArriba(c, i, l)) <= 60,
      senalNombre: "Flexión del codo", senalUnidad: "°", senal: (c, i, l) => 180 - codo(c, i, l), punto: muneca,
      ejes: [
        { nombre: "Codo", en: "codo", unidad: "°", valor: (c, i, l) => codo(c, i, l) },
        { nombre: "Brazo vs. techo", en: "hombro", unidad: "°", signo: true, valor: brazoArriba },
        { nombre: "Inclinación del torso", en: "cadera", unidad: "°", signo: true, valor: (c, i, l) => c.torso(i, l) },
      ],
      pruebas: [
        {
          id: "fondo", nombre: "Baja lo suficiente", unidad: "°", escala: [85, 112], usa: ["codo", "muneca"], peso: 1.5, tapado: true,
          tipo: "pico", mira: codo, en: ["antebrazo"], gira: ["codo", "muneca"],
        },
        extension(150, 125),
        {
          id: "codo-quieto", nombre: "Codo quieto junto a la cabeza", unidad: "°", escala: [15, 38], usa: ["codo", "hombro"], peso: 1.5, tapado: true,
          tipo: "cambio", mira: brazoArriba, en: ["brazo"], gira: ["hombro", "codo"],
        },
        torsoQuieto(8, 22),
        { ...bajada(), tapado: true },
      ],
    },
    {
      id: "remo-inclinado", nombre: "Remo inclinado de pie", ids: ["0293"], vista: "lado", grabar: DE_LADO,
      nota: "La cámara no ve la curva de la espalda: revísala tú en el video.",
    },
  ];

  // ---------- Medidas y grupos usados arriba ----------
  // Brazo por encima de la cabeza: 0 = apunta al techo, positivo hacia adelante.
  function brazoArriba(c, i, l) {
    const s = c.p("hombro", i, l), e = c.p("codo", i, l);
    return Math.atan2((e.x - s.x) * c.dir, s.y - e.y) * (180 / Math.PI);
  }
  function descenso(c, i) {
    const h = (c.p("cadera", i, "I").y + c.p("cadera", i, "D").y) / 2;
    return -(Math.max(c.p("tobillo", i, "I").y, c.p("tobillo", i, "D").y) - h) * c.cm;
  }
  const alturaHombros = (c, i) => (c.p("hombroI", i).y + c.p("hombroD", i).y) / 2;
  // Inclinación lateral del torso visto de frente (grados con signo).
  function ladeo(c, i) {
    const h = medio(c.p("caderaI", i), c.p("caderaD", i)), s = medio(c.p("hombroI", i), c.p("hombroD", i));
    return Math.atan2(s.x - h.x, h.y - s.y) * (180 / Math.PI);
  }
  // Hombro, cadera y rodilla en línea: 0 = recto, positivo = cadera arriba, negativo = cadera hundida.
  function cadenaRecta(c, i, l) {
    const s = c.p("hombro", i, l), h = c.p("cadera", i, l), k = c.p("rodilla", i, l);
    const linea = s.y + ((k.y - s.y) * (h.x - s.x)) / ((k.x - s.x) || 1);
    return (180 - c.ang("hombro", "cadera", "rodilla", i, l)) * (h.y <= linea ? 1 : -1);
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
        id: "fondo", nombre: "Profundidad", unidad: "°", escala: [18, 42], usa: ["cadera", "rodilla"], peso: 1.5,
        tipo: "pico", mira: muslo, en: ["muslo"], gira: ["rodilla", "cadera"],
      },
      { ...talones, nombre: "Talón de adelante apoyado" },
      {
        id: "torso", nombre: "Pecho arriba", unidad: "°", escala: [32, 52], usa: ["hombro", "cadera"],
        tipo: "limite", mira: torso, en: ["torso"], gira: ["cadera", "hombro"],
      },
      {
        id: "extension", nombre: "Termina de pie", unidad: "°", escala: [155, 135], usa: ["cadera", "rodilla", "tobillo"],
        tipo: "base", mira: rodilla, en: ["muslo", "tibia"], gira: ["rodilla", "cadera"],
      },
      bajada(1.2, 0.5),
    ];
  }

  // Fotos de ejemplo guardadas en la app: carpeta y cuál de las dos es el inicio.
  const FOTOS = {
    "press-banca": ["Dumbbell_Bench_Press", 1],
    "sentadilla": ["Goblet_Squat", 0],
    "remo-mancuerna": ["One-Arm_Dumbbell_Row", 0],
    "rumano": ["Stiff-Legged_Dumbbell_Deadlift", 0],
    "curl-predicador": ["Two-Arm_Dumbbell_Preacher_Curl", 0],
    "curl": ["Hammer_Curls", 0],
    "bulgara": ["Split_Squat_with_Dumbbells", 0],
    "hip-thrust": ["Barbell_Hip_Thrust", 0],
    "press-hombro": ["Seated_Dumbbell_Press", 1],
    "lateral": ["Side_Lateral_Raise", 0],
    "zancada": ["Dumbbell_Rear_Lunge", 0],
    "press-inclinado": ["Incline_Dumbbell_Press", 1],
    "sentadilla-lenta": ["Goblet_Squat", 0],
    "dominada": ["Pullups", 0],
    "triceps": ["Seated_Triceps_Press", 1],
  };
  LISTA.forEach((e) => { e.foto = FOTOS[e.id]; });

  // Variantes que comparten medidas con otro ejercicio.
  const por = (id) => LISTA.find((e) => e.id === id);
  const completar = (id, base, cambios) => Object.assign(por(id), { ...por(base), ...por(id), ...cambios });
  completar("press-inclinado", "press-banca", {});
  completar("remo-inclinado", "remo-mancuerna", {
    pruebas: [{
      id: "inclinacion", nombre: "Torso bien inclinado", unidad: "°", escala: [40, 18], usa: ["hombro", "cadera"], peso: 1,
      tipo: "limite", mira: torso, en: ["torso"], gira: ["cadera", "hombro"],
    }, ...por("remo-mancuerna").pruebas],
  });
  completar("sentadilla-lenta", "sentadilla", {
    pruebas: por("sentadilla").pruebas.map((q) => (q.id === "bajada"
      ? { ...bajada(2.5, 1.2), nombre: "Bajada de 3 segundos", peso: 1.5, base: ["entrenador", "Tu entrenador pide bajar en 3 segundos en este ejercicio."] }
      : q)),
  });

  // ---------- De dónde sale cada criterio ----------
  // Qué tan sólido es: "estudio" (investigación), "guia" (guías y práctica habitual de entrenadores),
  // "app" (sentido común de esta app) o "entrenador" (lo pide la rutina).
  const RECORRIDO = "En los estudios, el recorrido completo da resultados iguales o algo mejores que quedarse a medias, sobre todo cuando el músculo se estira bien.";
  const IMPULSO = "Se recomienda evitar el impulso para que trabaje el músculo que buscas. No hay estudios que digan cuánto movimiento es demasiado.";
  const POR_QUE = {
    bajada: ["estudio", "No hay un tiempo mágico: el músculo crece parecido con repeticiones de 0,5 a 8 segundos. Lo que se recomienda es que tú frenes el peso, no que caiga solo."],
    extension: ["estudio", RECORRIDO], arriba: ["estudio", RECORRIDO], fondo: ["estudio", RECORRIDO], recorrido: ["estudio", RECORRIDO],
    "codo-arriba": ["guia", "Llevar el codo hasta el torso completa el tirón. Es la forma habitual de enseñar el remo."],
    "codo-atras": ["guia", "Llevar los codos detrás del torso completa el tirón. Es la forma habitual de enseñar el remo."],
    menton: ["guia", "Las guías de entrenadores piden llegar con el mentón a la barra y luego estirar los brazos del todo."],
    altura: ["guia", "La elevación lateral se enseña subiendo hasta la altura del hombro."],
    exceso: ["app", "Pasar del hombro no está probado como malo; aquí se marca para que todas tus repeticiones sean iguales."],
    torso: ["guia", IMPULSO], impulso: ["guia", IMPULSO], balanceo: ["guia", IMPULSO], "cadera-pecho": ["guia", "Si la cadera sube antes que el pecho, la espalda termina haciendo parte del trabajo de las piernas."],
    "codo-quieto": ["guia", "Las guías piden dejar el codo al lado del cuerpo y mover solo el antebrazo."],
    hombro: ["app", "Si el hombro sube con el peso, parte del trabajo se va del bíceps."],
    cadera: ["guia", "Las guías piden mantener la cadera contra el banco y los pies firmes."],
    antebrazo: ["app", "Con la muñeca sobre el codo, la fuerza va directo a la mancuerna y no la gastas en sostenerla."],
    talones: ["guia", "Todo el pie apoyado da una base estable. Es una revisión habitual al enseñar sentadilla."],
    rodillas: ["guia", "Es lo que separa una bisagra de cadera de una sentadilla: la rodilla casi no se dobla."],
    cerca: ["guia", "Cuanto más lejos queda el peso del cuerpo, más carga recibe la espalda baja."],
    tibia: ["guia", "Bret Contreras, que popularizó el ejercicio, recomienda tibias verticales arriba."],
    pausa: ["app", "Una pausa corta confirma que controlas el peso arriba. No está probado que haga crecer más."],
    "cuerpo-recto": ["guia", "Las guías piden una línea recta de los hombros a los pies durante toda la flexión."],
    inclinacion: ["guia", "Si te enderezas, el tirón deja de ir a la espalda y pasa al trapecio y los brazos."],
    parejo: ["app", "Compara tu lado izquierdo con el derecho para que ninguno haga de más."],
    ladeo: ["app", "Compara tu lado izquierdo con el derecho para que ninguno haga de más."],
  };
  [["sentadilla", "torso"], ["sentadilla-lenta", "torso"], ["bulgara", "torso"], ["zancada", "torso"]].forEach(([id, prueba]) => {
    por(id).pruebas.find((q) => q.id === prueba).base = ["guia", "Inclinarse es normal y depende de tus proporciones; por eso el límite es amplio. Solo se marca cuando te vas mucho hacia adelante."];
  });
  ["sentadilla", "sentadilla-lenta", "bulgara", "zancada", "rumano"].forEach((id) => {
    por(id).pruebas.find((q) => q.id === "extension").base = ["app", "Terminar arriba marca bien dónde acaba cada repetición y hace que todas valgan igual."];
  });
  const RESPALDO = { estudio: "Con estudios", guia: "Práctica de entrenadores", app: "Criterio de la app", entrenador: "Lo pide tu entrenador" };
  const baseDe = (q) => { const [tipo, texto] = q.base || POR_QUE[q.id]; return { respaldo: RESPALDO[tipo], texto }; };
  const FUENTES = [
    ["Recorrido completo o parcial: revisión de estudios (2021)", "https://pubmed.ncbi.nlm.nih.gov/34170576/"],
    ["Recorrido y crecimiento muscular: revisión de estudios (2023)", "https://doaj.org/article/99e86b317bec40f5abc2f0008358737e"],
    ["Duración de la repetición: revisión de estudios (2015)", "https://pubmed.ncbi.nlm.nih.gov/25601394/"],
    ["Técnica para ganar músculo: resumen de la evidencia (2023)", "https://pmc.ncbi.nlm.nih.gov/articles/PMC10801605/"],
    ["Pérdida de velocidad en la serie: revisión de estudios (2022)", "https://pmc.ncbi.nlm.nih.gov/articles/PMC8762534/"],
    ["Curl, guía del American Council on Exercise", "https://www.acefitness.org/resources/everyone/exercise-library/70/bicep-curl/"],
    ["Press de pecho, guía del American Council on Exercise", "https://www.acefitness.org/resources/everyone/exercise-library/5/chest-press/"],
    ["Dominada supina, guía del American Council on Exercise", "https://www.acefitness.org/resources/everyone/exercise-library/190/chin-ups/"],
    ["Hip thrust, guía de Bret Contreras", "https://bretcontreras.com/how-to-hip-thrust/"],
    ["Precisión del modelo que ve tu cuerpo (2026)", "https://www.jmir.org/2026/1/e91609/PDF"],
  ];

  const POR_EJERCICIO = new Map();
  LISTA.forEach((e) => e.ids.forEach((id) => POR_EJERCICIO.set(id, e)));

  window.NM = window.NM || {};
  window.NM.tecnicas = { _: { ladeo, cadenaRecta, brazoArriba, torso, brazo, codo, codoAtras }, LISTA, FUENTES, por, baseDe, deEjercicio: (id) => POR_EJERCICIO.get(id) || null };
})();
