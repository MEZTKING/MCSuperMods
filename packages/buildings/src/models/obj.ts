/**
 * Wavefront OBJ with its MTL (ADR 0145 D5), from the formats' descriptions: `v`, `vt` and `f`
 * lines (faces of any number of corners, fanned; indices from 1, negative ones from the end),
 * `usemtl` and `mtllib`; of a material its `Kd` colour and `map_Kd` picture. Curves, lines,
 * points, normals and smoothing groups are passed over.
 */
import { srgbToLinear } from '../colours';
import { note, refusal } from './codes';
import { FloatList, IntList } from './grow';
import { plainMaterial } from './material';
import { isSpace, lineEnd, readNumber, startsWith, utf8 } from './scan';
import type { ModelImage, ModelMaterial, ModelReadOptions, ModelReadResult } from './types';

/** `map_Kd` options and how many values follow each. */
const MAP_OPTIONS: Readonly<Record<string, number>> = {
  '-blendu': 1,
  '-blendv': 1,
  '-boost': 1,
  '-mm': 2,
  '-o': 3,
  '-s': 3,
  '-t': 3,
  '-texres': 1,
  '-clamp': 1,
  '-bm': 1,
  '-imfchan': 1,
  '-type': 1,
  '-cc': 1,
};

/** The names an OBJ file's `mtllib` lines give, in order, each once. */
export function objMaterialFiles(bytes: Uint8Array): string[] {
  const names: string[] = [];
  let at = 0;
  while (at < bytes.length) {
    const end = lineEnd(bytes, at);
    let i = at;
    while (i < end && isSpace(bytes[i] as number)) i += 1;
    if (bytes[i] === 109 && startsWith(bytes, i, 'mtllib') && isSpace(bytes[i + 6] as number)) {
      const name = utf8(bytes, i + 7, end).trim();
      if (name !== '' && !names.includes(name)) names.push(name);
    }
    at = end + 1;
  }
  return names;
}

interface ParsedMaterials {
  byName: Map<string, number>;
  materials: ModelMaterial[];
  images: ModelImage[];
}

function fileName(text: string): string {
  return text.trim().replace(/\\/g, '/');
}

/** Reads MTL text into materials and the pictures they name. */
function readMtl(bytes: Uint8Array, into: ParsedMaterials): void {
  const lines = utf8(bytes, 0, bytes.length).split('\n');
  let current: ModelMaterial | undefined;
  const imageByName = new Map(into.images.map((image, index) => [image.uri ?? '', index]));
  for (const raw of lines) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const space = line.search(/\s/);
    const word = (space < 0 ? line : line.slice(0, space)).toLowerCase();
    const rest = space < 0 ? '' : line.slice(space + 1).trim();
    if (word === 'newmtl') {
      current = plainMaterial(rest);
      if (!into.byName.has(rest)) {
        into.byName.set(rest, into.materials.length);
        into.materials.push(current);
      } else {
        current = undefined;
      }
      continue;
    }
    if (current === undefined) continue;
    if (word === 'kd') {
      const parts = rest.split(/\s+/).map(Number);
      const r = parts[0];
      if (r !== undefined && Number.isFinite(r)) {
        const g = Number.isFinite(parts[1]) ? (parts[1] as number) : r;
        const b = Number.isFinite(parts[2]) ? (parts[2] as number) : r;
        const linear = (value: number): number =>
          srgbToLinear(Math.min(1, Math.max(0, value)) * 255);
        current.colour = [linear(r), linear(g), linear(b)];
        current.hasColour = true;
      }
    } else if (word === 'map_kd') {
      const parts = rest.split(/\s+/);
      let i = 0;
      while (i < parts.length) {
        const option = MAP_OPTIONS[(parts[i] as string).toLowerCase()];
        if (option === undefined) break;
        if ((parts[i] as string).toLowerCase() === '-clamp' && parts[i + 1] === 'on') {
          current.wrapS = 'clamp';
          current.wrapT = 'clamp';
        }
        i += 1;
        // An option's later values may be left out (`-o`, `-s` and `-t` take one to three).
        let taken = 0;
        while (taken < option && i < parts.length - 1) {
          if (taken >= 1 && !Number.isFinite(Number(parts[i]))) break;
          i += 1;
          taken += 1;
        }
      }
      const name = fileName(parts.slice(i).join(' '));
      if (name !== '') {
        let image = imageByName.get(name);
        if (image === undefined) {
          image = into.images.length;
          into.images.push({ name, uri: name });
          imageByName.set(name, image);
        }
        current.image = image;
      }
    }
  }
}

/**
 * Reads an OBJ file.
 *
 * @param bytes - The file.
 * @param options - `files` answers the `.mtl` files the model names
 *   ({@link objMaterialFiles}); without them every surface is plain grey.
 */
export function readObj(bytes: Uint8Array, options: ModelReadOptions = {}): ModelReadResult {
  const problems: ModelReadResult['problems'] = [];
  const parsed: ParsedMaterials = { byName: new Map(), materials: [plainMaterial()], images: [] };
  const missing: string[] = [];
  for (const name of objMaterialFiles(bytes)) {
    const file = options.files?.(name) ?? options.files?.(fileName(name));
    if (file === undefined) missing.push(name);
    else readMtl(file, parsed);
  }
  // With a picture, the picture is the colour: tools write a `Kd` beside it that viewers ignore.
  for (const entry of parsed.materials) {
    if (entry.image >= 0) {
      entry.colour = [1, 1, 1];
      entry.hasColour = false;
    }
  }
  if (missing.length > 0) {
    problems.push(
      note(
        'buildings.model-missing-file',
        `The model's colours are in ${missing.join(', ')}, which is not beside it. Its surfaces are plain grey.`,
      ),
    );
  }

  const vertices = new FloatList(1 << 12);
  const texcoords = new FloatList(1 << 10);
  const positions = new FloatList(1 << 12);
  const uvs = new FloatList(1 << 10);
  const materialOf = new IntList(1 << 10);
  let material = 0;
  let anyUv = false;
  let badFaces = 0;
  /** A face's corners: a vertex and a texture coordinate each (three times the index, or -1). */
  let corners = new Int32Array(64);

  const end = bytes.length;
  let at = 0;
  while (at < end) {
    const stop = lineEnd(bytes, at);
    let i = at;
    at = stop + 1;
    while (i < stop && isSpace(bytes[i] as number)) i += 1;
    const first = bytes[i] as number;
    const second = bytes[i + 1] as number;
    if (first === 118 && (isSpace(second) || (second === 116 && isSpace(bytes[i + 2] as number)))) {
      // `v x y z` or `vt u v`.
      const texture = second === 116;
      const want = texture ? 2 : 3;
      const list = texture ? texcoords : vertices;
      i += texture ? 2 : 1;
      let got = 0;
      list.reserve(3);
      while (got < want) {
        while (i < stop && isSpace(bytes[i] as number)) i += 1;
        const from = i;
        while (i < stop && !isSpace(bytes[i] as number)) i += 1;
        list.data[list.length + got] = i === from ? 0 : readNumber(bytes, from, i);
        got += 1;
      }
      list.length += want;
    } else if (first === 102 && isSpace(second)) {
      // `f v/vt/vn ...`
      i += 1;
      let count = 0;
      const vertexCount = vertices.length / 3;
      const texCount = texcoords.length / 2;
      let bad = false;
      while (i < stop) {
        while (i < stop && isSpace(bytes[i] as number)) i += 1;
        if (i >= stop) break;
        const from = i;
        while (i < stop && !isSpace(bytes[i] as number)) i += 1;
        let slash = from;
        while (slash < i && bytes[slash] !== 47) slash += 1;
        let v = readNumber(bytes, from, slash);
        v = v < 0 ? vertexCount + v : v - 1;
        let vt = -1;
        if (slash < i) {
          let next = slash + 1;
          while (next < i && bytes[next] !== 47) next += 1;
          if (next > slash + 1) {
            vt = readNumber(bytes, slash + 1, next);
            vt = vt < 0 ? texCount + vt : vt - 1;
            if (!(vt >= 0 && vt < texCount) || !Number.isInteger(vt)) vt = -1;
          }
        }
        if (!(v >= 0 && v < vertexCount) || !Number.isInteger(v)) bad = true;
        if (count * 2 + 2 > corners.length) {
          const bigger = new Int32Array(corners.length * 2);
          bigger.set(corners);
          corners = bigger;
        }
        corners[count * 2] = v * 3;
        corners[count * 2 + 1] = vt < 0 ? -1 : vt * 2;
        count += 1;
      }
      if (bad || count < 3) {
        badFaces += 1;
        continue;
      }
      const v = vertices.data;
      const t = texcoords.data;
      for (let k = 1; k + 1 < count; k += 1) {
        for (const corner of [0, k, k + 1]) {
          const p = corners[corner * 2] as number;
          positions.push3(v[p] as number, v[p + 1] as number, v[p + 2] as number);
          const uv = corners[corner * 2 + 1] as number;
          if (uv < 0) {
            uvs.push2(Number.NaN, Number.NaN);
          } else {
            anyUv = true;
            // OBJ counts v from the bottom of the picture.
            uvs.push2(t[uv] as number, 1 - (t[uv + 1] as number));
          }
        }
        materialOf.push(material);
      }
    } else if (first === 117 && startsWith(bytes, i, 'usemtl') && isSpace(bytes[i + 6] as number)) {
      const name = utf8(bytes, i + 7, stop).trim();
      let index = parsed.byName.get(name);
      if (index === undefined) {
        // A material no file describes: plain grey under its name.
        index = parsed.materials.length;
        parsed.materials.push(plainMaterial(name));
        parsed.byName.set(name, index);
      }
      material = index;
    }
  }
  if (materialOf.length === 0) {
    return {
      problems: [...problems, refusal('buildings.model-empty', 'This model has no surfaces.')],
    };
  }
  if (badFaces > 0) {
    problems.push(
      note(
        'buildings.model-parts-left-out',
        `${badFaces.toLocaleString('en-GB')} of the model's surfaces name corners the file does not have and were left out.`,
      ),
    );
  }
  const mesh: ModelReadResult['mesh'] = {
    triangles: materialOf.length,
    positions: positions.done(),
    materialOf: materialOf.done(),
    materials: parsed.materials,
    images: parsed.images,
  };
  if (anyUv) mesh.uvs = uvs.done();
  return { mesh, problems };
}
