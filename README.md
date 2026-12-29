# Proyecto NM · Transformación física

App personal para seguir mi transformación: rutina, dieta, fotos de progreso, pesos y cargas.

## Cómo abrirla

- **Publicada:** https://juanmarket.github.io/proyecto-nm/ (GitHub Pages, repositorio público `juanmarket/proyecto-nm`). Es la que se usa en el celular; por ser `https`, la cámara funciona.
- **En el computador, sin internet:** doble clic en `index.html`. Ahí la cámara en vivo no está disponible; usa «Subir foto».
- **Cargar un plan con un enlace:** `https://juanmarket.github.io/proyecto-nm/?plan=planes/ARCHIVO.json` importa ese archivo de la carpeta `planes/`.

**Sin señal:** después de abrirla una vez con internet, la app abre sin conexión (`sw.js`). Con señal siempre pide la última versión.

Para publicar cambios: `git push` a la rama `main`; GitHub Pages se actualiza solo en uno o dos minutos.

En un dispositivo nuevo, la app carga sola la rutina y la dieta vigentes (las que indica `planes/actual.json`). Se puede añadir a la pantalla de inicio como una app.

Todo se guarda solo en el navegador donde la uses. Cada dispositivo tiene sus propios datos. Usa **Progreso → Descargar copia** de vez en cuando.

## Secciones

- **Rutina:** el plan de entrenamiento. Se edita con «Editar rutina» y se carga con «Importar plan». Cada día tiene «Registrar sesión» para anotar kg y repeticiones, con borrador automático.
- **Sobrecarga progresiva:** a partir de la última sesión, cada ejercicio muestra el objetivo de hoy (mismo peso con una repetición más, subir peso al completar el rango, bajar si no se llega al mínimo, aviso de estancamiento). El salto de peso y el peso máximo se ajustan en la sección Rutina. La lógica está en `sugerencia()` de `js/sesiones.js`.
- **Técnica (entrenador con cámara):** se graba o se sube una serie y la app dibuja el esqueleto, cuenta repeticiones, mide ángulos, tiempos y velocidad, pone nota y dice qué corregir. Pinta cada parte del cuerpo de verde, amarillo o rojo, marca con una línea punteada hasta dónde debería ir y explica de dónde sale cada criterio. También funciona en vivo, con conteo y correcciones por voz.
  - Cada ejercicio define desde dónde grabar y qué se revisa, en `js/tecnica-ejercicios.js`. Lo que se dice al corregir (qué pasó, con lado y medida, y qué hacer) está en `js/tecnica-correcciones.js`.
  - **Tú y la referencia:** compara tu postura con la de personas haciendo bien el ejercicio (`data/referencia.js`). En los ejercicios sin videos libres usa la foto de ejemplo, y el informe lo dice.
  - Todo se procesa en el dispositivo. La página tiene bloqueado el envío de datos a otros servidores (`connect-src` en `index.html`).
  - La primera vez descarga unos 21 MB; después queda guardado.
  - Límites: los centímetros se estiman con la estatura; no ve la curva de la espalda; si el video está en diagonal no pone nota. Sigue a una sola persona, así que no debe haber nadie más ni un espejo detrás. Los umbrales se ajustaron con esos mismos videos; no son una medición clínica.
- **Dieta:**
  - Contador diario: se anota lo que se come (desde «Mis alimentos», una comida del plan o una entrada rápida) y muestra cuánto falta para los objetivos de calorías y proteína. Incluye repetir entradas recientes y el promedio de los últimos 7 días.
  - «Mis alimentos»: tabla propia con valores por 100 g o mL y una porción práctica. Empieza con los 13 alimentos de la tabla nutricional del usuario y 6 genéricos estimados.
  - El plan: objetivos diarios, guía y comidas de ejemplo. Se edita con «Editar dieta».
- **Fotos:** frente, perfil y espalda. La cámara muestra la foto anterior de la misma pose en transparencia (opacidad ajustable), con guías y temporizador. Comparador antes/después deslizable o lado a lado.
- **Progreso:**
  - Peso: se registra a diario o varias veces por semana y se compara el **promedio de cada semana** (lunes a domingo). Muestra cambio frente a la semana anterior, ritmo en kg/semana y cambio total.
  - Medidas opcionales en cm: cintura, cadera, pecho, brazo y muslo.
  - Estadísticas: sesiones de la semana frente a los días de la rutina, promedio de sesiones, racha de semanas entrenando y tabla semana a semana.
  - Cargas por ejercicio, sesiones y copia de seguridad (incluye plan, sesiones y fotos).
- **Ejercicios:** 1.324 ejercicios en español con mapa muscular.
- **Fotos de ejemplo:** 275 ejercicios muestran dos fotos (inicio y fin) que se alternan en la ficha. Los de la rutina tienen además miniatura y sus fotos están copiadas en `img/ejercicios/`; el resto se carga desde GitHub.

## El plan (rutina + dieta)

El plan se arma en el chat con Claude y se entrega como un archivo `.json` que se carga con **Rutina → Importar plan**. Para pedir cambios, usa **Exportar plan** y comparte el archivo. Formato: ver el comentario al inicio de `js/plan.js`.

## Estructura

| Ruta | Qué es |
|---|---|
| `index.html`, `css/` | La web |
| `js/util.js` | Utilidades comunes |
| `js/app.js` | Navegación, biblioteca, progreso y copia de seguridad |
| `js/plan.js` | Rutina, dieta, editores y registro de sesiones |
| `js/diario.js` | Contador diario de calorías y macros, y tabla de alimentos |
| `js/fotos.js` | Cámara con foto anterior, galería y comparador |
| `js/sesiones.js` | Historial de cargas y aviso de subir peso |
| `js/tecnica.js` | Pantalla del entrenador: análisis, informe, modo en vivo e historial |
| `js/tecnica-motor.js` | Cálculos: ángulos, repeticiones, velocidad y notas (sin pantalla) |
| `js/tecnica-ejercicios.js` | Qué se mide en cada ejercicio, umbrales y consejos (editable) |
| `js/tecnica-correcciones.js` | Textos de cada corrección: qué pasó y qué hacer (editable) |
| `js/tecnica-lineas.js` | Líneas verdes, amarillas y rojas sobre el video |
| `js/tecnica-comparar.js` | Tu postura frente a la de referencia |
| `data/referencia.js` | Posturas y rangos de referencia; generado, no editar a mano |
| `scripts/construir_referencia.cjs` | Regenera `data/referencia.js` a partir de posturas ya medidas |
| `sw.js` | Permite abrir la app sin conexión. Al añadir un archivo a `index.html`, añadirlo también aquí |
| `js/tecnica-pose.js` | Carga MediaPipe y recorre el video |
| `vendor/mediapipe/` | MediaPipe Tasks Vision 0.10.35 y modelo Pose Landmarker Full. No actualizar a 1.x sin revisar: esas versiones envían estadísticas de uso a Google |
| `js/mapa.js` | Mapa muscular en SVG |
| `data/ejercicios.js` | Datos generados; no editar a mano |
| `scripts/construir_datos.py` | Regenera `data/ejercicios.js` |
| `scripts/nombres_es.json` | Nombres de ejercicios en español (editable) |
| `data/fotos.js` | Qué fotos corresponden a cada ejercicio; generado, no editar a mano |
| `scripts/construir_fotos.py` | Regenera `data/fotos.js` y descarga las fotos de la rutina |
| `scripts/fotos_manual.json` | Emparejamiento a mano de ejercicios con fotos (editable) |
| `img/ejercicios/` | Fotos de ejemplo de los ejercicios de la rutina |
| `planes/` | Archivos de rutina y dieta. `actual.json` dice cuáles son los vigentes |
| `PRODUCT.md`, `DESIGN.md` | Para quién es la app y su sistema visual (colores, vidrio, componentes) |
| `manifest.webmanifest`, `img/iconos/` | Datos e iconos para instalarla en el celular |
| `scripts/construir_iconos.py` | Dibuja el logo y genera todos los iconos (requiere Pillow) |
| `fuentes/` | Dataset original y su licencia |

Para regenerar los datos tras corregir una traducción:

```bash
python scripts/construir_datos.py
```

## Licencias

- Datos e instrucciones: [exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset), MIT, © 2026 Hasan Emir Yıldırım.
- **No** se incluyen las imágenes ni los GIFs de ese dataset: son © Gym visual y requieren licencia propia.
- Detección del cuerpo: [MediaPipe](https://github.com/google-ai-edge/mediapipe), Apache 2.0, © Google. Ver `vendor/mediapipe/LICENSE`.
- Fotos de ejemplo: [free-exercise-db](https://github.com/yuhonas/free-exercise-db), cuyos datos se publican bajo Unlicense. **Ojo con las fotos:** el propio proyecto advierte que no se debe asumir que sean de dominio público; no se sabe quién es el autor. Aquí se usan solo a modo personal; antes de darle otro uso a la app hay que reemplazarlas.
- Referencia de técnica: medidas propias obtenidas de los videos de Sai Prashanth y otros, [Mendeley Data, DOI 10.17632/kgbb3yn47p.2](https://doi.org/10.17632/kgbb3yn47p.2), CC BY 4.0. Los videos no se incluyen.
