import re
import sys
from math import hypot
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
TOKENS = (ROOT / "src/vendor/gridiron-1.0.1/tokens.css").read_text()
GRID = 96
WIDTH = 14
SPINE = [(78, 21), (33.6, 21), (23, 31.6), (23, 37.4), (33.6, 48),
         (62.4, 48), (73, 58.6), (73, 64.4), (62.4, 75), (18, 75)]
UPPER = [(0, 0), (96, 0), (96, 34), (57, 34), (41, 62), (0, 62)]
LOWER = [(96, 96), (96, 34), (62, 34), (46, 62), (0, 62), (0, 96)]


def token(name):
    return re.search(r"--" + name + r":(#[0-9a-f]{6})", TOKENS).group(1)


def side(points, offset):
    normals = []
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        length = hypot(bx - ax, by - ay)
        normals.append(((ay - by) / length, (bx - ax) / length))
    joined = [normals[0]]
    for (ax, ay), (bx, by) in zip(normals, normals[1:]):
        scale = 1 + ax * bx + ay * by
        joined.append(((ax + bx) / scale, (ay + by) / scale))
    joined.append(normals[-1])
    return [(x + nx * offset, y + ny * offset) for (x, y), (nx, ny) in zip(points, joined)]


OUTLINE = side(SPINE, WIDTH / 2) + side(SPINE, -WIDTH / 2)[::-1]


def draw(size, scale, path):
    big = size * 8
    unit = big / GRID

    def mask(points):
        image = Image.new("L", (big, big), 0)
        ImageDraw.Draw(image).polygon(
            [((48 + (x - 48) * scale) * unit, (48 + (y - 48) * scale) * unit) for x, y in points], fill=255)
        return image

    icon = Image.new("RGB", (size, size), token("color-bg-base"))
    letter = mask(OUTLINE)
    for half, color in ((UPPER, "color-accent"), (LOWER, "color-text")):
        part = ImageChops.multiply(letter, mask(half)).resize((size, size), Image.LANCZOS)
        icon.paste(token(color), (0, 0), part)
    icon.save(path, optimize=True)


out = Path(sys.argv[1])
draw(192, 1, out / "icon-192.png")
draw(512, 1, out / "icon-512.png")
draw(512, .82, out / "icon-maskable-512.png")
draw(180, 1, out / "apple-touch-icon.png")
