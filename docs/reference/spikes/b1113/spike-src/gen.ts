/**
 * B1113 spike (throwaway): writes the CQ15 projects and the CQ12 input files into a work folder
 * (never into the repository: they are about 25 MB).
 *
 * Usage: node gen.mjs <work folder> [blocks]
 *
 * - `project-500k/`: a project whose namespace `b1113` holds the building of `city.ts` split into
 *   48-cube `minecraft:structure_template` pieces (`structure/castle/piece_<i>_<j>_<k>`), printed
 *   exactly as `saveProject` prints them.
 * - `project-whole/`: the same blocks as one template (the stand-in for D2's assembled view).
 * - `building-500k.schem`: the whole building as a Sponge v3 file (the plugin's own writer).
 * - `dense-48.schem` and `project-dense/`: one full 48-cube (110,592 blocks).
 */

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stableStringify } from '@msm/core';
import type { Json } from '@msm/plugin-api';
import { readNbt, schemFromStructureTemplate, writeNbt } from './structures-internals.ts';
import { type Building, densePiece, makeCity, split } from './city.ts';

const work = process.argv[2];
if (work === undefined) throw new Error('Usage: gen.mjs <work folder> [blocks]');
const target = Number(process.argv[3] ?? 500_000);
const DATA_VERSION = 4671; // Any recent data version: the files are read by MSM only.

function templateData(b: { size: number[]; palette: string[]; blocks: number[][]; blockEntities: { pos: number[]; nbt: string }[] }): Json {
  const data: Record<string, Json> = {
    blocks: b.blocks as Json,
    palette: b.palette,
    size: b.size as Json,
  };
  if (b.blockEntities.length > 0) data.block_entities = b.blockEntities as unknown as Json;
  return data;
}

function elementFile(id: string, data: Json): string {
  return stableStringify({
    data,
    formatVersion: 1,
    id,
    kind: 'minecraft:structure_template',
    meta: { createdAt: '2026-12-09T00:00:00.000Z' },
  });
}

function writeProject(dir: string, elements: { path: string; data: Json }[]): number {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'msm.project.json'),
    stableStringify({
      formatVersion: 1,
      name: 'B1113 spike',
      namespaces: ['b1113'],
      plugins: ['msm.structures'],
      settings: {},
      targets: ['mc-26.3'],
    }),
  );
  let bytes = 0;
  for (const element of elements) {
    const file = join(dir, 'content', 'b1113', 'structure', `${element.path}.json`);
    mkdirSync(join(file, '..'), { recursive: true });
    const text = elementFile(`b1113:${element.path}`, element.data);
    bytes += Buffer.byteLength(text);
    writeFileSync(file, text);
  }
  return bytes;
}

function schemBytes(building: Building): Uint8Array {
  const { root } = schemFromStructureTemplate(
    {
      size: building.size,
      palette: building.palette,
      blocks: building.blocks,
      block_entities: building.blockEntities,
    },
    DATA_VERSION,
  );
  return writeNbt(root, 'gzip');
}

mkdirSync(work, { recursive: true });
let t = performance.now();
const building = makeCity(target);
const pieces = split(building);
const stats: Record<string, unknown> = {
  blocks: building.blocks.length,
  size: building.size,
  palette: building.palette.length,
  blockEntities: building.blockEntities.length,
  pieces: pieces.length,
  piecesBlocks: {
    min: Math.min(...pieces.map((p) => p.blocks.length)),
    max: Math.max(...pieces.map((p) => p.blocks.length)),
    mean: Math.round(building.blocks.length / pieces.length),
  },
  makeMs: Math.round(performance.now() - t),
};
t = performance.now();
stats.project500kBytes = writeProject(
  join(work, 'project-500k'),
  pieces.map((p) => ({ path: `castle/${p.name}`, data: templateData(p) })),
);
stats.project500kWriteMs = Math.round(performance.now() - t);
stats.projectWholeBytes = writeProject(join(work, 'project-whole'), [
  { path: 'castle_whole', data: templateData(building) },
]);
const largest = pieces.reduce((a, b) => (b.blocks.length > a.blocks.length ? b : a));
stats.largestPieceBytes = Buffer.byteLength(elementFile('b1113:castle/x', templateData(largest)));
stats.largestPieceBlocks = largest.blocks.length;
const dense = densePiece();
stats.dense48Bytes = writeProject(join(work, 'project-dense'), [
  { path: 'dense_48', data: templateData(dense) },
]);
t = performance.now();
const schem = schemBytes(building);
stats.schemWriteMs = Math.round(performance.now() - t);
stats.schemBytes = schem.length;
writeFileSync(join(work, 'building-500k.schem'), schem);
const denseSchem = schemBytes(dense);
stats.dense48SchemBytes = denseSchem.length;
writeFileSync(join(work, 'dense-48.schem'), denseSchem);
// Sanity: the schem reads back.
readNbt(schem);
console.log(JSON.stringify(stats, null, 2));
