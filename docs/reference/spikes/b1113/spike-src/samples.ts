/**
 * B1113 spike (throwaway) for CQ14: MSM's own sample files, written into `../samples/`.
 *
 * One small cottage (9 by 8 by 9: stone floor, oak walls and door, glass windows, a stairs roof,
 * a chest with bread and a sign) as a vanilla structure (`.nbt`) and a Sponge v3 schematic
 * (`.schem`), both by `@msm/plugin-structures`' own writers, and the same cottage's shape as a
 * 3D model: binary and text STL, OBJ with its MTL and a 16 by 16 PNG texture, and GLB (positions
 * and indices only). Everything is generated here: no file is copied from anywhere.
 *
 * Usage: node samples.mjs <samples folder> <data version>
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { writeGlb, writeStlBinary, writeStlText } from './models.ts';
import { schemFromStructureTemplate, writeNbt } from './structures-internals.ts';
import { structureTemplateToNbt } from '../../../../../packages/plugins/structures/src/nbt/structure-template.ts';

const out = process.argv[2] as string;
const dataVersion = Number(process.argv[3]);
mkdirSync(out, { recursive: true });

// The cottage as a structure template.
const palette = [
  'minecraft:stone_bricks',
  'minecraft:oak_planks',
  'minecraft:glass_pane[east=false,north=true,south=true,waterlogged=false,west=false]',
  'minecraft:glass_pane[east=true,north=false,south=false,waterlogged=false,west=true]',
  'minecraft:oak_door[facing=south,half=lower,hinge=left,open=false,powered=false]',
  'minecraft:oak_door[facing=south,half=upper,hinge=left,open=false,powered=false]',
  'minecraft:spruce_stairs[facing=north,half=bottom,shape=straight,waterlogged=false]',
  'minecraft:spruce_stairs[facing=south,half=bottom,shape=straight,waterlogged=false]',
  'minecraft:spruce_planks',
  'minecraft:chest[facing=south,type=single,waterlogged=false]',
  'minecraft:oak_wall_sign[facing=south,waterlogged=false]',
];
const blocks: [number, number, number, number][] = [];
const W = 9;
const D = 9;
for (let x = 0; x < W; x += 1) for (let z = 0; z < D; z += 1) blocks.push([x, 0, z, 0]);
for (let y = 1; y <= 3; y += 1) {
  for (let x = 0; x < W; x += 1) {
    for (let z = 0; z < D; z += 1) {
      const edgeX = x === 0 || x === W - 1;
      const edgeZ = z === 0 || z === D - 1;
      if (!edgeX && !edgeZ) continue;
      if (z === D - 1 && x === 4 && y <= 2) {
        blocks.push([x, y, z, y === 1 ? 4 : 5]);
        continue;
      }
      if (y === 2 && !(edgeX && edgeZ) && (edgeX ? z : x) % 3 === 1) {
        blocks.push([x, y, z, edgeX ? 2 : 3]);
        continue;
      }
      blocks.push([x, y, z, 1]);
    }
  }
}
// A gable roof along x: stairs rising from both sides to a plank ridge at z = 4.
for (let step = 0; step <= 4; step += 1) {
  const y = 4 + step;
  for (let x = 0; x < W; x += 1) {
    if (step < 4) {
      blocks.push([x, y, step, 7]);
      blocks.push([x, y, D - 1 - step, 6]);
    } else blocks.push([x, y, 4, 8]);
  }
  // Gable ends.
  for (let z = step + 1; z < D - 1 - step; z += 1) {
    blocks.push([0, y, z, 1]);
    blocks.push([W - 1, y, z, 1]);
  }
}
blocks.push([1, 1, 1, 9], [4, 2, D - 2, 10]);
blocks.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
const template = {
  size: [W, 9, D] as [number, number, number],
  palette,
  blocks,
  block_entities: [
    {
      pos: [1, 1, 1] as [number, number, number],
      nbt: '{Items:[{Slot:0b,count:3,id:"minecraft:bread"}],id:"minecraft:chest"}',
    },
    {
      pos: [4, 2, D - 2] as [number, number, number],
      nbt: '{front_text:{messages:["\\"Made by MSM\\"","\\"\\"","\\"\\"","\\"\\""]},id:"minecraft:sign",is_waxed:0b}',
    },
  ],
};
writeFileSync(join(out, 'cottage.nbt'), writeNbt(structureTemplateToNbt(template, dataVersion), 'gzip'));
writeFileSync(
  join(out, 'cottage.schem'),
  writeNbt(schemFromStructureTemplate(template, dataVersion).root, 'gzip'),
);

// The cottage's shape as a mesh: a box (walls) and a gable roof (two slopes and two gables).
const positions: number[] = [];
const uvs: number[] = [];
const indices: number[] = [];
const WALL: [number, number, number] = [0.66, 0.5, 0.3];
const ROOF: [number, number, number] = [0.45, 0.3, 0.18];
function quad(a: number[], b: number[], c: number[], d: number[], _colour: number[], v: number): void {
  const base = positions.length / 3;
  positions.push(...a, ...b, ...c, ...d);
  // u across the texture, v picks the wall (bottom half) or the roof (top half).
  uvs.push(0, v + 0.5, 1, v + 0.5, 1, v, 0, v);
  indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
function tri(a: number[], b: number[], c: number[], _colour: number[], v: number): void {
  const base = positions.length / 3;
  positions.push(...a, ...b, ...c);
  uvs.push(0, v + 0.5, 1, v + 0.5, 0.5, v);
  indices.push(base, base + 1, base + 2);
}
const h = 4;
const r = 8.5;
quad([0, 0, 9], [9, 0, 9], [9, h, 9], [0, h, 9], WALL, 0.5);
quad([9, 0, 0], [0, 0, 0], [0, h, 0], [9, h, 0], WALL, 0.5);
quad([0, 0, 0], [0, 0, 9], [0, h, 9], [0, h, 0], WALL, 0.5);
quad([9, 0, 9], [9, 0, 0], [9, h, 0], [9, h, 9], WALL, 0.5);
quad([0, 0, 0], [9, 0, 0], [9, 0, 9], [0, 0, 9], WALL, 0.5);
quad([0, h, 9], [9, h, 9], [9, r, 4.5], [0, r, 4.5], ROOF, 0);
quad([9, h, 0], [0, h, 0], [0, r, 4.5], [9, r, 4.5], ROOF, 0);
tri([0, h, 0], [0, h, 9], [0, r, 4.5], WALL, 0.5);
tri([9, h, 9], [9, h, 0], [9, r, 4.5], WALL, 0.5);
const mesh = { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
const soup = new Float32Array(indices.length * 3);
indices.forEach((v, i) => soup.set(positions.slice(v * 3, v * 3 + 3), i * 3));
writeFileSync(join(out, 'cottage.stl'), writeStlBinary(soup));
writeFileSync(join(out, 'cottage-text.stl'), `${writeStlText(soup)}\n`);

// OBJ with an MTL naming a 16 by 16 PNG: top half roof brown, bottom half wall tan.
const obj = ['# MSM sample cottage (B1113), MIT', 'mtllib cottage.mtl', 'usemtl cottage'];
for (let i = 0; i < positions.length; i += 3) {
  obj.push(`v ${positions[i]} ${positions[i + 1]} ${positions[i + 2]}`);
}
for (let i = 0; i < uvs.length; i += 2) obj.push(`vt ${uvs[i]} ${1 - (uvs[i + 1] as number)}`);
for (let i = 0; i < indices.length; i += 3) {
  const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]].map((n) => (n as number) + 1);
  obj.push(`f ${a}/${a} ${b}/${b} ${c}/${c}`);
}
writeFileSync(join(out, 'cottage.obj'), `${obj.join('\n')}\n`);
writeFileSync(
  join(out, 'cottage.mtl'),
  '# MSM sample cottage (B1113), MIT\nnewmtl cottage\nKd 1 1 1\nmap_Kd cottage.png\n',
);
function png(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const table = new Int32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
  });
  const crc = (bytes: Uint8Array) => {
    let c = -1;
    for (const byte of bytes) c = (table[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
  const chunk = (kind: string, body: Uint8Array) => {
    const out = new Uint8Array(12 + body.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, body.length);
    out.set(new TextEncoder().encode(kind), 4);
    out.set(body, 8);
    view.setUint32(8 + body.length, crc(out.subarray(4, 8 + body.length)));
    return out;
  };
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const rows = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) rows.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (1 + width * 4) + 1);
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', new Uint8Array(deflateSync(rows))),
    chunk('IEND', new Uint8Array()),
  ];
  const total = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    total.set(p, o);
    o += p.length;
  }
  return total;
}
const texture = new Uint8Array(16 * 16 * 4);
for (let y = 0; y < 16; y += 1) {
  for (let x = 0; x < 16; x += 1) {
    const c = y < 8 ? ROOF : WALL;
    const shade = (x + y) % 4 === 0 ? 0.9 : 1;
    texture.set([...c.map((n) => Math.round(n * 255 * shade)), 255], (y * 16 + x) * 4);
  }
}
writeFileSync(join(out, 'cottage.png'), png(16, 16, texture));
// GLB: positions and indices (models.ts's writer); colours are in the OBJ's texture only.
writeFileSync(join(out, 'cottage.glb'), writeGlb(mesh));
console.log('samples written', { blocks: blocks.length, triangles: indices.length / 3 });
