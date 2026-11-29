"""Generate simple, dependency-free PWA icons (generic check mark, no school logo)."""
import math
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public"
OUT.mkdir(parents=True, exist_ok=True)


def clamp(value):
    return max(0.0, min(1.0, value))


def segment_distance(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    length_sq = dx * dx + dy * dy
    t = clamp(((px - ax) * dx + (py - ay) * dy) / length_sq) if length_sq else 0.0
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def rounded_rect_coverage(px, py, size, radius):
    """Signed distance to a rounded square centred in the canvas."""
    half = size / 2
    qx = abs(px - half) - (half - radius)
    qy = abs(py - half) - (half - radius)
    outside = math.hypot(max(qx, 0.0), max(qy, 0.0))
    inside = min(max(qx, qy), 0.0)
    return clamp(0.5 - (outside + inside))  # 1 inside, 0 outside


def make_pixels(size, maskable=False):
    scale = 0.62 if maskable else 0.78
    s = size * scale
    x0 = (size - s) / 2
    y0 = (size - s) / 2
    r = size * (0.0 if maskable else 0.22)
    thickness = size * 0.075
    points = (
        (x0 + s * 0.22, y0 + s * 0.52),
        (x0 + s * 0.45, y0 + s * 0.74),
        (x0 + s * 0.80, y0 + s * 0.27),
    )
    background = (15, 118, 110)
    foreground = (255, 255, 255)
    rows = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            px, py = x + 0.5, y + 0.5
            bg_cov = (
                1.0
                if maskable
                else rounded_rect_coverage(px, py, size, r)
            )
            d = min(
                segment_distance(px, py, *points[0], *points[1]),
                segment_distance(px, py, *points[1], *points[2]),
            )
            fg_cov = clamp((thickness / 2 - d) / max(1.0, size / 512))
            fg_cov *= bg_cov
            channels = []
            for c in range(3):
                value = background[c] + (foreground[c] - background[c]) * fg_cov
                channels.append(int(round(value)))
            channels.append(int(round(255 * bg_cov)))
            row.extend(channels)
        rows.append(bytes(row))
    return rows


def write_png(path, size, maskable=False):
    rows = make_pixels(size, maskable)
    raw = b"".join(b"\x00" + row for row in rows)

    def chunk(tag, data):
        body = tag + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )
    path.write_bytes(png)
    print(f"wrote {path.name} ({size}x{size})")


write_png(OUT / "icon-192.png", 192)
write_png(OUT / "icon-512.png", 512)
write_png(OUT / "icon-maskable-192.png", 192, True)
write_png(OUT / "icon-maskable-512.png", 512, True)
write_png(OUT / "apple-touch-icon.png", 180)
