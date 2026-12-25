"""Draws the home screen icons (one ivory tile with a red diamond) with no extra libraries."""
import pathlib, struct, zlib

def inside(x, y, x0, y0, x1, y1, r):
    cx, cy = min(max(x, x0 + r), x1 - r), min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r

def color(u, v):
    if inside(u, v, .24, .14, .74, .82, .07):
        d = abs(u - .49) / .15 + abs(v - .48) / .22
        if d < .42: return (201, 138, 0)
        if d < 1: return (209, 47, 63)
        return (255, 253, 246)
    if inside(u, v, .28, .18, .78, .87, .07): return (28, 160, 150)
    return (int(20 + 25 * (1 - v)), int(32 + 60 * (1 - v)), int(48 + 60 * (1 - u)))

def png(size):
    rows = b''.join(b'\0' + b''.join(bytes(color((x + .5) / size, (y + .5) / size)) for x in range(size)) for y in range(size))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b'')

for s in (180, 512):
    pathlib.Path(__file__).with_name(f'icon-{s}.png').write_bytes(png(s))
