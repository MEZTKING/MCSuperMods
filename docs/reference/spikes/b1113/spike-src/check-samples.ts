/** B1113 spike (throwaway): reads every sample back (CQ14). Usage: node check-samples.mjs <samples>. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readGlb, readObj, readStlBinary, readStlText, voxelise } from './models.ts';
import { importStructureFile } from './structures-internals.ts';

const dir = process.argv[2] as string;
const read = (name: string) => new Uint8Array(readFileSync(join(dir, name)));
for (const [name, format] of [['cottage.nbt', 'nbt'], ['cottage.schem', 'schem']] as const) {
  const result = importStructureFile({ name, bytes: read(name) }, 'sample', format, { targetDataVersion: 5023 });
  const data = result.elements[0]?.data as { blocks: unknown[]; block_entities?: unknown[] } | undefined;
  console.log(name, data?.blocks.length, data?.block_entities?.length, result.problems.map((p) => p.code));
}
for (const [name, reader] of [
  ['cottage.stl', readStlBinary],
  ['cottage-text.stl', readStlText],
  ['cottage.obj', readObj],
  ['cottage.glb', readGlb],
] as const) {
  const soup = reader(read(name));
  console.log(name, soup.length / 9, 'triangles', voxelise(soup, 16));
}
