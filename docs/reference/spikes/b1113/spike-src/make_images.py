"""B1113 spike (throwaway): the CQ13 test pictures, MSM's own, written into <data>/images/.

Usage: python3 make_images.py <data folder>
"""
import io
import struct
import sys
import zlib
from pathlib import Path

from PIL import Image

data = Path(sys.argv[1])
out = data / "images"
out.mkdir(parents=True, exist_ok=True)

# A 4096 x 4096 RGBA picture: smooth gradients, hard stripes and some see-through areas.
N = 4096
raw = bytearray(N * N * 4)
for y in range(N):
    row = y * N * 4
    for x in range(N):
        i = row + x * 4
        raw[i] = (x * 255) // (N - 1)
        raw[i + 1] = (y * 255) // (N - 1)
        raw[i + 2] = 255 if ((x // 64) + (y // 64)) % 2 else 40
        raw[i + 3] = 128 if (x // 512 == 3 and y // 512 == 3) else 255
(data / "rgba8-4096.rgba").write_bytes(raw)
img = Image.frombytes("RGBA", (N, N), bytes(raw))
img.save(out / "rgba8-4096.png", compress_level=6)
rgb = img.convert("RGB")
rgb.save(out / "rgb-4096-q90.jpg", quality=90)
rgb.save(out / "rgb-4096-q90-progressive.jpg", quality=90, progressive=True)

# Accuracy probes: four known pixels in a row.
probe = [(200, 100, 50, 128), (255, 0, 0, 255), (0, 0, 255, 0), (10, 20, 30, 1)]
small = Image.new("RGBA", (4, 1))
small.putdata(probe)
small.save(out / "probe-rgba.png")

# The same with a gAMA chunk saying gamma 1.0 (a colour-managed decoder would change the values).
buf = io.BytesIO()
small.save(buf, format="PNG")
png = buf.getvalue()
def chunk(kind, body):
    return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body) & 0xFFFFFFFF)
ihdr_end = 8 + 25
png_gamma = png[:ihdr_end] + chunk(b"gAMA", struct.pack(">I", 100000)) + png[ihdr_end:]
(out / "probe-rgba-gamma1.png").write_bytes(png_gamma)

# Palette with transparency, 16-bit RGBA, greyscale with alpha.
pal = Image.new("P", (4, 1))
pal.putpalette([200, 100, 50, 255, 0, 0, 0, 0, 255, 10, 20, 30] + [0] * (256 * 3 - 12))
pal.putdata([0, 1, 2, 3])
pal.info["transparency"] = bytes([128, 255, 0, 1])
pal.save(out / "probe-palette-trns.png", transparency=bytes([128, 255, 0, 1]))
grey = Image.new("LA", (4, 1))
grey.putdata([(200, 128), (255, 255), (0, 0), (10, 1)])
grey.save(out / "probe-grey-alpha.png")
# 16-bit: write by hand (PIL writes 16-bit RGB only through I;16 modes awkwardly).
rows = b""
for r, g, b, a in probe:
    rows += struct.pack(">HHHH", r * 257, g * 257, b * 257, a * 257)
ihdr = struct.pack(">IIBBBBB", 4, 1, 16, 6, 0, 0, 0)
png16 = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(b"\x00" + rows)) + chunk(b"IEND", b"")
(out / "probe-rgba16.png").write_bytes(png16)

# JPEG: an EXIF orientation 6 (turn 90 degrees clockwise) on a 64 x 32 picture, CMYK, greyscale.
wide = Image.new("RGB", (64, 32), (200, 100, 50))
for x in range(32):
    for y in range(32):
        wide.putpixel((x, y), (0, 0, 255))
exif = Image.Exif()
exif[0x0112] = 6
wide.save(out / "exif-orientation6-64x32.jpg", quality=95, exif=exif.tobytes())
wide.convert("CMYK").save(out / "cmyk-64x32.jpg", quality=95)
wide.convert("L").save(out / "grey-64x32.jpg", quality=95)
# A file that is not a picture.
(out / "not-a-picture.png").write_bytes(b"\x89PNG\r\n\x1a\nnot really")
print("written", sorted(p.name for p in out.iterdir()))

# Worst case for the decoders: 4096 x 4096 of noise (a photo-like JPEG and an incompressible PNG).
import random
rng = random.Random(1113)
noise = Image.frombytes("RGB", (N, N), rng.randbytes(N * N * 3))
noise.save(out / "noise-4096.png", compress_level=6)
noise.save(out / "noise-4096-q90.jpg", quality=90)
print("noise written")
