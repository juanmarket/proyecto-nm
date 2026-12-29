# Design

Sistema visual de Proyecto NM. El público y los principios están en `PRODUCT.md`; los valores viven en `css/estilos.css` (`:root`).

## Color

Fondo blanco, tinta negra y un solo color de marca: amarillo `#fdda24`.

| Token | Valor | Uso |
|---|---|---|
| `--blanco` | `#ffffff` | Fondo |
| `--negro` | `#131313` | Logo, panel de foco, texto sobre amarillo |
| `--tinta` / `--tenue` | `#1d1c1b` / `#5c5a57` | Texto principal / secundario |
| `--amarillo` | `#fdda24` | Acción principal, selección, dato clave |
| `--amarillo-suave` | `#fff6c9` | Fondos de apoyo |
| `--exito` / `--alerta` / `--aviso-texto` | `#0b7345` / `#bf1f2b` / `#7a4f00` | Estados |

El amarillo es relleno o trazo con borde negro, **nunca texto sobre blanco** (contraste de 1,4:1). Como texto solo se usa sobre negro.

## Jerarquía

1. **Un foco por pantalla:** la foto con la sesión que toca (Rutina), los anillos (Dieta) o el promedio semanal (Progreso). Foto a pantalla completa o panel negro (`.panel--foco`).
2. **Una acción primaria** en amarillo, de 56 px de alto.
3. **El resto en vidrio blanco**, con el detalle plegado hasta que se pide.

## Cuadrícula

Todo el espacio es múltiplo de 8 px (`--e-1` a `--e-8`); 4 px (`--e-05`) solo como medio paso. Controles de 40, 48 o 56 px. Radios de 8, 16, 24 y 32.

## Tipografía

Fuente del sistema. Escala fija, sin tamaños intermedios. Cuanto más grande, más apretada.

| Tamaño / interlínea | Uso |
|---|---|
| 56 / 56 | Título de la sesión, dato principal |
| 40 / 40 | Título de sección |
| 32 / 32 | Datos |
| 24 / 32 | Títulos de diálogo |
| 20 / 24 | Subtítulos, series y repeticiones |
| 16 / 24 | Cuerpo |
| 14 / 20 | Secundario |
| 12 / 16 | Rótulos y navegación |

## Vidrio en capas

| Capa | Dónde | Cómo |
|---|---|---|
| 1 | Paneles de contenido | Blanco al 72 %, sin desenfoque, sombra mínima |
| 2 | Lo que flota: navegación, tarjeta sobre la foto, barra de guardar | Blanco al 74 %, desenfoque de 24 px, sombra media |
| 3 | Diálogos | Blanco al 90 %, desenfoque de 40 px, sombra profunda y fondo atenuado |

Nunca se apila vidrio claro sobre vidrio claro: dentro de un panel se usa gris plano. La cabecera se desvanece en vez de cortar con una línea.

## Luz ambiental

Dos focos cálidos fijos detrás de todo (`body::before` y `::after`). Cambian de sitio con la sección (`body[data-seccion]`). Sobre la foto principal entra otra luz por la esquina superior derecha.

## Imagen

La foto del primer ejercicio de la sesión va de borde a borde, por debajo de la cabecera, en blanco y negro. La ficha del ejercicio abre con su foto a todo el ancho, en color. Las fotos de progreso se ven a pantalla completa.

## Logo

Trazado en `scripts/construir_iconos.py`, que genera el SVG y los PNG. El monograma solo (`logo.svg`) para tamaños pequeños; con el nombre para el icono del celular.

## Entrenador

El informe de técnica es un panel negro único: video con el esqueleto, fases, repeticiones y curva. Las líneas del cuerpo dicen cómo va cada parte en ese instante: verde `#35d07f` bien, amarillo casi, rojo `#ff4b4b` corregir (más gruesa y con su aviso escrito, para no depender solo del color), blanco sin calificar. La punteada verde es hasta dónde debería ir; solo una corrección a la vez. Amarillo también para la curva y los números; blanco translúcido para lo secundario. Los números del video (1, 2, 3) coinciden con los de la lista. Cada estado lleva signo, palabra y color, y al tocarlo dice su límite y de dónde sale. Sin nota cuando la cámara está mal puesta.

Cada corrección dice tres cosas en este orden: qué hacer en una frase corta, **qué pasó** (lado, dirección y medida en la peor repetición) y **qué hacer** para arreglarlo, con el botón «Ver el momento». Nada de frases que no digan qué parte del cuerpo mover. Las medidas con signo se escriben «11 cm por debajo», nunca «-11 cm».

«Tú y la referencia» va en panel claro: tu figura en tinta sólida y la referencia punteada en verde `#12a05c`, con el largo de tus propios huesos. Cada diferencia se lee primero en palabras («mucho más doblada») y después en grados. Siempre dice de cuántas personas sale la referencia, o que es una sola foto.

## Movimiento y accesibilidad

Respuesta al presionar en 100 ms; estados en 160 ms; entradas en 240 a 260 ms, sin rebote. Se respetan `prefers-reduced-motion`, `prefers-reduced-transparency` y `prefers-contrast`. Texto con contraste mínimo de 4,5:1.
