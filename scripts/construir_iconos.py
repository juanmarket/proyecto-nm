"""Genera el logo (SVG) y los iconos (PNG) de la app a partir de su trazado.

Uso:  python scripts/construir_iconos.py   (requiere Pillow)
"""

import json
from pathlib import Path

from PIL import Image, ImageDraw

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "img" / "iconos"
NEGRO, BLANCO, AMARILLO = "#131313", "#ffffff", "#fdda24"

# Trazado en un lienzo de 512 x 512.
FORMAS = [
    (BLANCO, [(129, 160), (78, 350), (149.5, 293), (127, 294.5), (146.2, 224), (200, 291), (152, 190)]),
    (BLANCO, [(152.5, 250), (211.5, 341), (224, 341)]),
    (BLANCO, [(293, 181), (279.3, 231), (309, 288.5), (378, 237), (354, 341), (389, 341), (431, 160), (323.2, 240.4)]),
    (AMARILLO, [(297, 120), (225.5, 177), (247.9, 175), (221.5, 276), (152, 190), (199, 289), (238.5, 341)]),
    (AMARILLO, [(143, 159.5), (156, 159.5), (214.5, 249)]),
    (AMARILLO, [(275, 249), (272.5, 261), (302, 320), (357.5, 268), (304.5, 306.5)]),
    (AMARILLO, [(438, 127), (327.5, 221), (433.5, 142.5)]),
]

# "PROYECTO NM" con trazos: mayúsculas de y=374 a y=394.
A, B, M = 374, 394, 384


def arco(cx, cy, rx, ry, a0, a1, n=24):
    from math import cos, radians, sin
    return [(cx + rx * cos(radians(a0 + (a1 - a0) * i / n)), cy + ry * sin(radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def letra_p(x):
    return [[(x, B + 2), (x, A)], [(x, A), (x + 9, A)] + arco(x + 9, A + 6.5, 7, 6.5, -90, 90) + [(x, A + 13)]]


TEXTO = [
    *letra_p(79),
    *letra_p(107), [(116, A + 13), (123.5, B + 2)],
    [*arco(145, M, 11, 10, 0, 360, 48)],
    [(162, A - 2), (171.5, M + 2), (181, A - 2)], [(171.5, M + 2), (171.5, B + 2)],
    [(211, A), (196, A), (196, B), (211.5, B)], [(196, M), (209, M)],
    [*arco(230, M, 11, 10, -42, -318, 40)],
    [(247, A), (268, A)], [(257.5, A), (257.5, B + 2)],
    [*arco(286.5, M, 11, 10, 0, 360, 48)],
    [(326, B + 2), (326, A), (341, B), (341, A - 2)],
    [(359, B + 2), (359, A), (370, M + 5), (381, A), (381, B + 2)],
]
GROSOR = 4


def encuadre(escala, cx, cy):
    """Escala el trazado y centra el punto (cx, cy) en el lienzo."""
    return lambda p: (256 + (p[0] - cx) * escala, 256 + (p[1] - cy) * escala)


COMPLETO = encuadre(1, 256, 256)            # tal como el diseño original
MONOGRAMA = encuadre(1.16, 258, 235)        # sin texto, para tamaños pequeños
SEGURO = encuadre(0.86, 258, 258)           # deja margen para el recorte de Android


def png(lado, mover, texto, redondo):
    n = lado * 8 if lado < 256 else lado * 4
    k = n / 512
    im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, n - 1, n - 1), radius=112 * k if redondo else 0, fill=NEGRO)
    en = lambda pts: [tuple(v * k for v in mover(p)) for p in pts]
    for color, pts in FORMAS:
        d.polygon(en(pts), fill=color)
    if texto:
        g = GROSOR * k * (mover((1, 0))[0] - mover((0, 0))[0])
        for linea in TEXTO:
            d.line(en(linea), fill=BLANCO, width=round(g), joint="curve")
    return im.resize((lado, lado), Image.LANCZOS)


def svg(mover, texto):
    f = lambda pts: " ".join(f"{x:.1f},{y:.1f}" for x, y in map(mover, pts))
    cuerpo = "".join(f'<polygon fill="{c}" points="{f(p)}"/>' for c, p in FORMAS)
    if texto:
        cuerpo += f'<g fill="none" stroke="{BLANCO}" stroke-width="{GROSOR}" stroke-linejoin="round">' + "".join(
            f'<polyline points="{f(t)}"/>' for t in TEXTO) + "</g>"
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="{NEGRO}"/>{cuerpo}</svg>\n'


def main():
    SALIDA.mkdir(parents=True, exist_ok=True)
    (SALIDA / "logo.svg").write_text(svg(MONOGRAMA, False), encoding="utf-8", newline="\n")
    (SALIDA / "logo-completo.svg").write_text(svg(COMPLETO, True), encoding="utf-8", newline="\n")
    png(32, MONOGRAMA, False, True).save(SALIDA / "icono-32.png")
    png(180, COMPLETO, True, False).convert("RGB").save(SALIDA / "icono-180.png")  # iOS redondea solo
    png(192, COMPLETO, True, True).save(SALIDA / "icono-192.png")
    png(512, COMPLETO, True, True).save(SALIDA / "icono-512.png")
    png(512, SEGURO, True, False).convert("RGB").save(SALIDA / "icono-512-maskable.png")

    ruta = RAIZ / "manifest.webmanifest"
    m = json.loads(ruta.read_text(encoding="utf-8"))
    m["background_color"] = m["theme_color"] = "#ffffff"
    ruta.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print("Iconos listos en", SALIDA.relative_to(RAIZ))


if __name__ == "__main__":
    main()
