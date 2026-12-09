# B1156 TQ8: reads region files (.mca) and decodes their chunks: zlib (2), gzip (1), none (3) and LZ4 (4), the last as
# the lz4-java block stream ("LZ4Block" frames). Written from the published formats (the region file layout and the
# LZ4 block format), not from the game's code. Usage: python3 -I region_lz4.py <a.mca> [<b.mca>] [--dump out.json]
import gzip
import json
import struct
import sys
import zlib

sys.path.insert(0, __import__('os').path.dirname(__file__))
import nbt  # noqa: E402

MAGIC = b'LZ4Block'
SEED = 0x9747B28C  # lz4-java's default seed for the block stream's checksum (verify at implementation)
P1, P2, P3, P4, P5 = 2654435761, 2246822519, 3266489917, 668265263, 374761393
M = 0xFFFFFFFF


def _rotl(x, r):
    return ((x << r) | (x >> (32 - r))) & M


def xxh32(data, seed=SEED):
    """XXH32 from its published specification."""
    n = len(data)
    i = 0
    if n >= 16:
        v = [(seed + P1 + P2) & M, (seed + P2) & M, seed & M, (seed - P1) & M]
        while i + 16 <= n:
            for k in range(4):
                lane = struct.unpack_from('<I', data, i + 4 * k)[0]
                v[k] = (_rotl((v[k] + lane * P2) & M, 13) * P1) & M
            i += 16
        h = (_rotl(v[0], 1) + _rotl(v[1], 7) + _rotl(v[2], 12) + _rotl(v[3], 18)) & M
    else:
        h = (seed + P5) & M
    h = (h + n) & M
    while i + 4 <= n:
        h = (_rotl((h + struct.unpack_from('<I', data, i)[0] * P3) & M, 17) * P4) & M
        i += 4
    while i < n:
        h = (_rotl((h + data[i] * P5) & M, 11) * P1) & M
        i += 1
    h ^= h >> 15
    h = (h * P2) & M
    h ^= h >> 13
    h = (h * P3) & M
    h ^= h >> 16
    return h


def lz4_block(src, size):
    """Decompresses one LZ4 block (the raw block format: tokens, literals, little-endian 2-byte offsets)."""
    out = bytearray()
    i = 0
    n = len(src)
    while i < n:
        token = src[i]
        i += 1
        lit = token >> 4
        if lit == 15:
            while True:
                b = src[i]
                i += 1
                lit += b
                if b != 255:
                    break
        out += src[i:i + lit]
        i += lit
        if i >= n:
            break
        off = src[i] | (src[i + 1] << 8)
        i += 2
        ml = token & 15
        if ml == 15:
            while True:
                b = src[i]
                i += 1
                ml += b
                if b != 255:
                    break
        ml += 4
        start = len(out) - off
        for k in range(ml):
            out.append(out[start + k])
    if len(out) != size:
        raise ValueError(f'lz4 block gave {len(out)} bytes, header said {size}')
    return bytes(out)


def lz4_stream(data):
    """Decodes an lz4-java block stream; returns (bytes, frames) where frames describe each frame's header."""
    out = bytearray()
    frames = []
    i = 0
    while i < len(data):
        if data[i:i + 8] != MAGIC:
            raise ValueError(f'no LZ4Block magic at {i}: {data[i:i + 8]!r}')
        token = data[i + 8]
        clen, dlen, check = struct.unpack_from('<iii', data, i + 9)
        method = token & 0xF0
        level = token & 0x0F
        body = data[i + 21:i + 21 + clen]
        frames.append({'at': i, 'token': f'0x{token:02x}', 'method': {0x10: 'raw', 0x20: 'lz4'}.get(method, hex(method)),
                       'compressionLevelBits': level, 'compressedLength': clen, 'decompressedLength': dlen,
                       'checksum': f'0x{check & 0xffffffff:08x}'})
        i += 21 + clen
        if dlen == 0:
            break  # the end frame
        piece = body if method == 0x10 else lz4_block(body, dlen)
        frames[-1]['checksumMatches'] = (xxh32(piece) & 0x0FFFFFFF) == (check & 0xFFFFFFFF)
        out += piece
    return bytes(out), frames, i


def chunks(path):
    raw = open(path, 'rb').read()
    for idx in range(1024):
        loc = struct.unpack_from('>I', raw, idx * 4)[0]
        ts = struct.unpack_from('>I', raw, 4096 + idx * 4)[0]
        if loc == 0:
            continue
        sector, count = loc >> 8, loc & 0xFF
        at = sector * 4096
        length, ctype = struct.unpack_from('>IB', raw, at)
        data = raw[at + 5:at + 4 + length]
        info = {'index': idx, 'x': idx % 32, 'z': idx // 32, 'sectorOffset': sector, 'sectorCount': count, 'byteOffset': at,
                'timestamp': ts, 'length': length, 'compressionType': ctype, 'payloadBytes': len(data)}
        if ctype == 4:
            plain, frames, used = lz4_stream(data)
            info['frames'] = frames
            info['streamBytesUsed'] = used
        elif ctype == 2:
            plain = zlib.decompress(data)
        elif ctype == 1:
            plain = gzip.decompress(data)
        elif ctype == 3:
            plain = data
        else:
            raise ValueError(f'type {ctype} at chunk {idx}')
        info['plainBytes'] = len(plain)
        yield info, plain


def strip(tag, drop=('LastUpdate', 'InhabitedTime')):
    if isinstance(tag, dict):
        return {k: strip(v, drop) for k, v in tag.items() if k not in drop}
    if isinstance(tag, list):
        return [strip(v, drop) for v in tag]
    return tag


if __name__ == '__main__':
    a = sys.argv[1]
    b = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else None
    dump = sys.argv[sys.argv.index('--dump') + 1] if '--dump' in sys.argv else None
    infos = []
    decoded_a = {}
    for info, plain in chunks(a):
        decoded_a[info['index']] = plain
        infos.append(info)
    report = {'file': a.split('/')[-1], 'chunks': len(infos), 'types': sorted({i['compressionType'] for i in infos}),
              'framesPerChunk': sorted({len(i.get('frames', [])) for i in infos}), 'first': infos[:2],
              'framesChecked': sum(1 for i in infos for f in i.get('frames', []) if 'checksumMatches' in f),
              'checksumsMatching': sum(1 for i in infos for f in i.get('frames', []) if f.get('checksumMatches')),
              'plainBytesMax': max(i['plainBytes'] for i in infos), 'tokens': sorted({f['token'] for i in infos for f in i.get('frames', [])}),
              'largestChunk': max(infos, key=lambda i: i['plainBytes'])}
    if b:
        same = differ = 0
        examples = []
        decoded_b = {info['index']: plain for info, plain in chunks(b)}
        for idx, plain in decoded_a.items():
            if idx not in decoded_b:
                continue
            ta, tb = strip(nbt.parse(plain)), strip(nbt.parse(decoded_b[idx]))
            if ta == tb:
                same += 1
            else:
                differ += 1
                if len(examples) < 3:
                    examples.append({'index': idx, 'keysDiffering': sorted(k for k in set(ta) | set(tb) if ta.get(k) != tb.get(k))})
        report['comparedWith'] = b.split('/')[-1]
        report['sameIgnoringLastUpdateAndInhabitedTime'] = same
        report['differ'] = differ
        report['differExamples'] = examples
    print(json.dumps(report, indent=1, default=str))
    if dump:
        json.dump(report, open(dump, 'w'), indent=1, default=str)
