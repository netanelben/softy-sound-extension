"""Draws the extension icons (peach rounded square with a soft white wave).
No dependencies: writes PNGs with zlib. Run: python3 tools/make_icons.py"""
import math
import os
import struct
import zlib

OUT = os.path.join(os.path.dirname(__file__), "..", "extension", "icons")
SS = 4  # supersampling for smooth edges

TOP = (255, 190, 160)
BOTTOM = (232, 120, 150)


def inside_rounded_rect(x, y, size, r):
    cx = min(max(x, r), size - r)
    cy = min(max(y, r), size - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def wave_dist(x, y, size):
    # distance from (x, y) to a gentle sine wave across the middle
    u = x / size
    if u < 0.2 or u > 0.8:
        ends = [(0.2 * size, wave_y(0.2, size)), (0.8 * size, wave_y(0.8, size))]
        return min(math.hypot(x - ex, y - ey) for ex, ey in ends)
    return abs(y - wave_y(u, size)) * 0.85


def wave_y(u, size):
    t = (u - 0.2) / 0.6
    return size * (0.52 - 0.11 * math.sin(t * 2 * math.pi) * math.sin(t * math.pi))


def pixel(x, y, size):
    if not inside_rounded_rect(x, y, size, size * 0.24):
        return (0, 0, 0, 0)
    t = y / size
    r, g, b = (round(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3))
    stroke = max(size * 0.085, 1.4)
    if wave_dist(x, y, size) <= stroke / 2:
        return (255, 255, 255, 255)
    return (r, g, b, 255)


def render(size):
    rows = []
    big = size * SS
    for py in range(size):
        row = bytearray([0])
        for px in range(size):
            acc = [0, 0, 0, 0]
            for sy in range(SS):
                for sx in range(SS):
                    c = pixel((px * SS + sx + 0.5) / SS, (py * SS + sy + 0.5) / SS, size)
                    a = c[3]
                    acc[0] += c[0] * a
                    acc[1] += c[1] * a
                    acc[2] += c[2] * a
                    acc[3] += a
            n = SS * SS
            a = acc[3] / n
            if acc[3]:
                row += bytes([round(acc[0] / acc[3]), round(acc[1] / acc[3]), round(acc[2] / acc[3]), round(a)])
            else:
                row += bytes([0, 0, 0, 0])
        rows.append(bytes(row))
    del big
    return png(size, size, b"".join(rows))


def png(w, h, raw):
    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for s in (16, 32, 48, 128):
        with open(os.path.join(OUT, f"icon{s}.png"), "wb") as f:
            f.write(render(s))
        print("wrote", s)
