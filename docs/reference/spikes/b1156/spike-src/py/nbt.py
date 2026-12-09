"""Minimal NBT reader (throwaway, B1156)."""
import gzip, struct, zlib, io

def _read(buf, pos, t):
    if t == 1: return struct.unpack_from('>b', buf, pos)[0], pos + 1
    if t == 2: return struct.unpack_from('>h', buf, pos)[0], pos + 2
    if t == 3: return struct.unpack_from('>i', buf, pos)[0], pos + 4
    if t == 4: return struct.unpack_from('>q', buf, pos)[0], pos + 8
    if t == 5: return struct.unpack_from('>f', buf, pos)[0], pos + 4
    if t == 6: return struct.unpack_from('>d', buf, pos)[0], pos + 8
    if t == 7:
        n = struct.unpack_from('>i', buf, pos)[0]; pos += 4
        return ('B[]', bytes(buf[pos:pos + n])), pos + n
    if t == 8:
        n = struct.unpack_from('>H', buf, pos)[0]; pos += 2
        return buf[pos:pos + n].decode('utf-8', 'replace'), pos + n
    if t == 9:
        et = buf[pos]; n = struct.unpack_from('>i', buf, pos + 1)[0]; pos += 5
        out = []
        for _ in range(n):
            v, pos = _read(buf, pos, et); out.append(v)
        return out, pos
    if t == 10:
        d = {}
        while True:
            ct = buf[pos]; pos += 1
            if ct == 0: return d, pos
            n = struct.unpack_from('>H', buf, pos)[0]; pos += 2
            name = buf[pos:pos + n].decode('utf-8', 'replace'); pos += n
            v, pos = _read(buf, pos, ct); d[name] = v
    if t == 11:
        n = struct.unpack_from('>i', buf, pos)[0]; pos += 4
        return ('I[]', list(struct.unpack_from('>%di' % n, buf, pos))), pos + 4 * n
    if t == 12:
        n = struct.unpack_from('>i', buf, pos)[0]; pos += 4
        return ('L[]', list(struct.unpack_from('>%dq' % n, buf, pos))), pos + 8 * n
    raise ValueError('tag %d at %d' % (t, pos))

def parse(raw):
    t = raw[0]; n = struct.unpack_from('>H', raw, 1)[0]
    v, _ = _read(raw, 3 + n, t)
    return v

def load_file(path):
    raw = open(path, 'rb').read()
    if raw[:2] == b'\x1f\x8b': raw = gzip.decompress(raw)
    return parse(raw)
