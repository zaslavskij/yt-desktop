#!/usr/bin/env python3
"""Генерирует placeholder icon.icns для electron-builder."""
import struct, zlib, os, subprocess, tempfile

ICONSET = os.path.join(tempfile.gettempdir(), 'yt-desktop.iconset')
OUT = os.path.join(os.path.dirname(__file__), '..', 'resources', 'icon.icns')

SIZES = [
    ('icon_16x16.png', 16),
    ('icon_16x16@2x.png', 32),
    ('icon_32x32.png', 32),
    ('icon_32x32@2x.png', 64),
    ('icon_128x128.png', 128),
    ('icon_128x128@2x.png', 256),
    ('icon_256x256.png', 256),
    ('icon_256x256@2x.png', 512),
    ('icon_512x512.png', 512),
    ('icon_512x512@2x.png', 1024),
]


def make_png(w, h, path):
    """Генерирует PNG с градиентом и белой стрелкой «загрузка»."""
    rows = []
    for y in range(h):
        row = b'\x00'  # filter: none
        for x in range(w):
            nx, ny = x / w, y / h
            r = int(20 + 80 * nx)
            g = int(20 + 30 * ny)
            b = int(80 + 60 * (1 - ny))
            # Белая стрелка вниз по центру
            cx, cy = w // 2, h // 2
            dx, dy = abs(x - cx), abs(y - cy)
            aw = w // 4  # half-width of arrow
            hit = False
            # Стержень
            if dx < aw // 4 and cy - aw // 2 < y < cy + aw // 4:
                hit = True
            # Наконечник (треугольник)
            if y >= cy + aw // 4 and y < cy + aw:
                spread = (y - (cy + aw // 4)) / (aw * 3 / 4)
                if dx < spread * aw // 2:
                    hit = True
            if hit:
                r, g, b = 255, 255, 255
            row += bytes([r, g, b, 255])
        rows.append(row)
    raw = b''.join(rows)

    def chunk(ct, d):
        c = ct + d
        return struct.pack('>I', len(d)) + c + struct.pack('>I', zlib.crc32(c) & 0xFFFFFFFF)

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(chunk(b'IHDR', ihdr))
        f.write(chunk(b'IDAT', zlib.compress(raw, 6)))
        f.write(chunk(b'IEND', b''))


def main():
    os.makedirs(ICONSET, exist_ok=True)
    print('Генерация PNG:')
    for name, sz in SIZES:
        p = os.path.join(ICONSET, name)
        make_png(sz, sz, p)
        print(f'  {name} ({sz}x{sz}) — {os.path.getsize(p)} bytes')

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    print(f'\niconutil → {OUT}')
    subprocess.run(['iconutil', '-c', 'icns', ICONSET, '-o', OUT], check=True)
    print(f'✓ Готово: {OUT} ({os.path.getsize(OUT)} bytes)')


if __name__ == '__main__':
    main()