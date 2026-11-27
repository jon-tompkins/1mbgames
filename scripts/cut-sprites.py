"""Cut the unit and terrain sheets into one WebP atlas. Run locally, not in the game."""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT_IMG = ROOT / 'public' / 'sprites.webp'
OUT_TS = ROOT / 'src' / 'game' / 'sprite-frames.ts'

UNIT_NAMES = [
    'mortar', 'gatling', 'sniper', 'frost',
    'crumb', 'flak', 'sam', 'press',
    'scout', 'armor', 'boss3', 'shield',
    'walker', 'heavy', 'boss1', 'healer',
    'boss2', 'flyer', 'bomber', 'balloon',
    'gyro', 'jet',
]
TERRAIN_NAMES = [
    'tile-road', 'tile-grass', 'tile-road-b', 'tile-pebbles',
    'tree-l', 'tile-grass-b', 'corner', 'tree-m',
    'tile-grass-c', 'tree-s', 'bush', 'pine-a',
    'pine-b', 'rocks', 'crate-a', 'crate-b',
    'hay-a', 'hay-b', 'barrel-a', 'barrel-b',
    'tire-a', 'tire-b', 'tire-c', 'tire-d',
    'hulk',
]


def near_white(r, g, b, tol):
    return r >= tol and g >= tol and b >= tol and abs(r - g) < 22 and abs(g - b) < 22


def knock_out(im: Image.Image, tol=230) -> Image.Image:
    rgba = im.convert('RGBA')
    w, h = rgba.size
    pix = rgba.load()
    seen = bytearray(w * h)
    stack = [(x, 0) for x in range(w)] + [(x, h - 1) for x in range(w)]
    stack += [(0, y) for y in range(h)] + [(w - 1, y) for y in range(h)]
    while stack:
        x, y = stack.pop()
        if x < 0 or y < 0 or x >= w or y >= h:
            continue
        i = y * w + x
        if seen[i]:
            continue
        r, g, b, _a = pix[x, y]
        if not near_white(r, g, b, tol):
            continue
        seen[i] = 1
        pix[x, y] = (0, 0, 0, 0)
        stack.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    for y in range(h):
        for x in range(w):
            r, g, b, a = pix[x, y]
            if a == 0:
                continue
            mx, mn = max(r, g, b), min(r, g, b)
            if mx > 155 and mx - mn < 34 and (r + g + b) > 460:
                pix[x, y] = (0, 0, 0, 0)
                continue
            if near_white(r, g, b, 206):
                touch = any(
                    nx < 0 or ny < 0 or nx >= w or ny >= h or pix[nx, ny][3] == 0
                    for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1))
                )
                if touch:
                    pix[x, y] = (r, g, b, max(0, (255 - mx) * 5))
    return rgba


def boxes_of(im: Image.Image):
    w, h = im.size
    pix = im.load()
    seen = bytearray(w * h)
    found = []
    for y in range(h):
        for x in range(w):
            i = y * w + x
            if seen[i] or pix[x, y][3] < 30:
                continue
            stack = [(x, y)]
            seen[i] = 1
            minx = maxx = x
            miny = maxy = y
            area = 0
            while stack:
                cx, cy = stack.pop()
                area += 1
                minx, miny = min(minx, cx), min(miny, cy)
                maxx, maxy = max(maxx, cx), max(maxy, cy)
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if nx < 0 or ny < 0 or nx >= w or ny >= h:
                        continue
                    j = ny * w + nx
                    if seen[j] or pix[nx, ny][3] < 30:
                        continue
                    seen[j] = 1
                    stack.append((nx, ny))
            if area > 5000 and maxy - miny > 70:
                found.append((minx, miny, maxx + 1, maxy + 1))
    found.sort(key=lambda b: ((b[1] + b[3]) / 2 // 90, b[0]))
    return found


def boxes_of(im: Image.Image):
    w, h = im.size
    pix = im.load()
    seen = bytearray(w * h)
    found = []
    for y in range(h):
        for x in range(w):
            i = y * w + x
            if seen[i] or pix[x, y][3] < 30:
                continue
            stack = [(x, y)]
            seen[i] = 1
            minx = maxx = x
            miny = maxy = y
            area = 0
            while stack:
                cx, cy = stack.pop()
                area += 1
                minx, miny = min(minx, cx), min(miny, cy)
                maxx, maxy = max(maxx, cx), max(maxy, cy)
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if nx < 0 or ny < 0 or nx >= w or ny >= h:
                        continue
                    j = ny * w + nx
                    if seen[j] or pix[nx, ny][3] < 30:
                        continue
                    seen[j] = 1
                    stack.append((nx, ny))
            if area > 5000 and maxy - miny > 70:
                found.append((minx, miny, maxx + 1, maxy + 1))
    found.sort(key=lambda b: ((b[1] + b[3]) / 2 // 90, b[0]))
    return found


def trim(im: Image.Image) -> Image.Image:
    bbox = im.getbbox()
    return im.crop(bbox) if bbox else im


def limit(im: Image.Image, max_h: int) -> Image.Image:
    if im.height <= max_h:
        return im
    scale = max_h / im.height
    return im.resize((max(1, round(im.width * scale)), max_h), Image.Resampling.LANCZOS)


def tileable(im: Image.Image) -> Image.Image:
    w, h = im.size
    hw, hh = w // 2, h // 2
    out = Image.new('RGBA', (w, h))
    out.paste(im.crop((hw, hh, w, h)), (0, 0))
    out.paste(im.crop((0, hh, hw, h)), (w - hw, 0))
    out.paste(im.crop((hw, 0, w, hh)), (0, h - hh))
    out.paste(im.crop((0, 0, hw, hh)), (w - hw, h - hh))
    return out


def rust(im: Image.Image) -> Image.Image:
    im = im.copy()
    pix = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = pix[x, y]
            if a < 16:
                continue
            shade = (r + g + b) / 3
            pix[x, y] = (int(90 + shade * 0.45), int(42 + shade * 0.18), int(24 + shade * 0.08), a)
    return im


def pack(items, max_w=1024, pad=2):
    x = y = row_h = 0
    frames = {}
    placed = []
    for name, im in items:
        if x and x + im.width + pad > max_w:
            x = 0
            y += row_h + pad
            row_h = 0
        frames[name] = {'x': x, 'y': y, 'w': im.width, 'h': im.height}
        placed.append((x, y, im))
        x += im.width + pad
        row_h = max(row_h, im.height)
    atlas = Image.new('RGBA', (max_w, y + row_h), (0, 0, 0, 0))
    for px, py, im in placed:
        atlas.paste(im, (px, py), im)
    used = max(f['x'] + f['w'] for f in frames.values())
    return atlas.crop((0, 0, used, atlas.height)), frames


def main():
    units = knock_out(Image.open(ROOT / 'art' / 'sprites1.jpg'))
    terrain = knock_out(Image.open(ROOT / 'art' / 'terrain1.jpg'))
    ub = boxes_of(units)
    tb = boxes_of(terrain)
    print('units', len(ub), 'terrain', len(tb))
    if len(ub) != len(UNIT_NAMES) or len(tb) != len(TERRAIN_NAMES):
        raise SystemExit('unexpected sprite count')
    items = []
    for name, box in zip(UNIT_NAMES, ub):
        items.append((name, limit(trim(units.crop(box)), 120)))
    for name, box in zip(TERRAIN_NAMES, tb):
        sprite = trim(terrain.crop(box))
        if name == 'hulk':
            sprite = rust(sprite)
        cap = 96 if name.startswith('tile') or name == 'corner' else 110
        items.append((name, limit(sprite, cap)))
    grass = tileable(terrain.crop(tb[1]).crop((14, 8, tb[1][2] - tb[1][0] - 14, int((tb[1][3] - tb[1][1]) * 0.62))))
    road_src = terrain.crop(tb[0])
    cx, cy = road_src.width // 2, int(road_src.height * 0.34)
    road = tileable(road_src.crop((cx - 22, cy - 22, cx + 22, cy + 22)))
    items.append(('tex-grass', limit(grass, 96)))
    items.append(('tex-road', limit(road, 72)))
    # Banner shares the press art. A gold pip marks it in game.
    press = next(im for name, im in items if name == 'press')
    items.append(('banner', press.copy()))
    atlas, frames = pack(items)
    OUT_IMG.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(OUT_IMG, 'WEBP', quality=72, method=6)
    body = json.dumps(frames, separators=(',', ':'))
    OUT_TS.write_text('export const SPRITE_FRAMES = ' + body + ' as const\nexport type SpriteName = keyof typeof SPRITE_FRAMES\n')
    print('atlas', atlas.size, OUT_IMG.stat().st_size)


if __name__ == '__main__':
    main()
