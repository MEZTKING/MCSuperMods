// B740 spike: writes command block structures with MSM's own structure lowering (the SNBT `block_entities` of a
// `minecraft:structure_template` element through `structureTemplateToNbt` and `writeNbt`), one file per target.
// Read-only use of the repository's source; writes only into the spike's packs folder.
import { mkdir, writeFile } from 'node:fs/promises';
const REPO = process.env.B740_REPO as string;
const B = process.env.B740_SCRATCH as string;
const { structureTemplateToNbt } = await import(`${REPO}/packages/plugins/structures/src/nbt/structure-template.ts`);
const { writeNbt } = await import(`${REPO}/packages/plugins/structures/src/nbt/binary.ts`);
const log = (t: string) => `b740 log \\"${t}\\"`;
const templates: Record<string, unknown> = {
  // An impulse block (always active) running a chain of two, the first conditional on it; ids in the SNBT.
  cb_with_id: {
    size: [3, 1, 1],
    palette: [
      'minecraft:command_block[conditional=false,facing=east]',
      'minecraft:chain_command_block[conditional=true,facing=east]',
      'minecraft:chain_command_block[conditional=false,facing=east]',
    ],
    blocks: [[0, 0, 0, 0], [1, 0, 0, 1], [2, 0, 0, 2]],
    block_entities: [
      { pos: [0, 0, 0], nbt: `{id:"minecraft:command_block",Command:"${log('S0 from a structure, with id')}",auto:1b}` },
      { pos: [1, 0, 0], nbt: `{id:"minecraft:command_block",Command:"${log('S1 conditional chain in a structure')}",auto:1b}` },
      { pos: [2, 0, 0], nbt: `{id:"minecraft:command_block",Command:"${log('S2 chain in a structure')}",auto:1b}` },
    ],
  },
  // The same without `id` in the SNBT.
  cb_no_id: {
    size: [1, 1, 1],
    palette: ['minecraft:command_block[conditional=false,facing=east]'],
    blocks: [[0, 0, 0, 0]],
    block_entities: [{ pos: [0, 0, 0], nbt: `{Command:"${log('N0 from a structure, no id')}",auto:1b}` }],
  },
};
for (const [v, dataVersion] of [['26.3', 5023], ['26.4', 5127]] as const) {
  const dir = `${B}/packs/${v}/b740/data/b740/structure`;
  await mkdir(dir, { recursive: true });
  for (const [name, data] of Object.entries(templates)) {
    const bytes = writeNbt(structureTemplateToNbt(data, dataVersion), 'gzip');
    await writeFile(`${dir}/${name}.nbt`, bytes);
    console.log('wrote', v, name, bytes.length);
  }
}
