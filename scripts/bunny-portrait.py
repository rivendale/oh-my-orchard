"""Build the checked-in bunny still from its single-mesh GLB with numpy and libwebp."""
import ctypes as c
import json
from pathlib import Path
import struct
import zlib

import numpy as np

assets = Path(__file__).resolve().parents[1] / 'assets'
glb = (assets / 'models/characters/farmhand-bunny.glb').read_bytes()
end = 20 + struct.unpack_from('<I', glb, 12)[0]
views = json.loads(glb[20:end])['bufferViews']
image, indices, vertices = [
    glb[end+8+v['byteOffset']:end+8+v['byteOffset']+v['byteLength']] for v in views
]
webp = c.CDLL('libwebp.so.7')
webp.WebPDecodeRGB.restype = c.POINTER(c.c_uint8)
width, height = c.c_int(), c.c_int()
rgb = webp.WebPDecodeRGB(image, len(image), c.byref(width), c.byref(height))
texture = np.ctypeslib.as_array(rgb, (height.value, width.value, 3))

# Orthographic front view with a soft key light from the upper left.
size = 768
points = np.frombuffer(vertices, '<f4').reshape(-1, 8).astype(float)
points[:, :2] = size * (.5 + points[:, :2] * [.96, -.96])
points[:, 3:5] *= [width.value-1, height.value-1]
points[:, 5] = .77 + .36 * np.maximum(0, points[:, 5:] @ [-.4, .5, .76])
depth = np.full((size, size), -np.inf)
pixels = np.zeros((size, size, 4), dtype=np.uint8)
for tri in points[np.frombuffer(indices, '<u2').reshape(-1, 3)]:
    xy = tri[:, :2]
    matrix = np.column_stack((xy, np.ones(3)))
    if abs(np.linalg.det(matrix)) < 1e-7:
        continue
    x0, y0 = np.ceil(xy.min(0)).astype(int)
    x1, y1 = np.floor(xy.max(0)).astype(int)
    y, x = np.mgrid[y0:y1+1, x0:x1+1]
    weights = np.stack((x, y, np.ones_like(x)), -1) @ np.linalg.inv(matrix)
    z, u, v, light = np.moveaxis(weights @ tri[:, 2:6], -1, 0)
    hit = (weights.min(-1) >= 0) & (z > depth[y, x])
    at = y[hit], x[hit]
    depth[at] = z[hit]
    colors = texture[v[hit].round().astype(int), u[hit].round().astype(int)]
    pixels[at] = np.column_stack((np.minimum(255, colors * light[hit, None]), np.full(len(colors), 255)))

def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))

small = pixels.reshape(256, 3, 256, 3, 4).mean((1, 3)).astype('uint8')
rows = b''.join(b'\0' + row.tobytes() for row in small)
(assets / 'characters/farmhand-bunny.png').write_bytes(
    b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 256, 256, 8, 6, 0, 0, 0))
    + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b''))
