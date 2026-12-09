/**
 * The building-level exports (ADR 0145 D3, D12; B1121), loaded on demand with the rest of
 * `./building`: every building of the lowered files as one Sponge schematic, one Litematica
 * schematic, or its pieces as vanilla structure files. The whole-building writers work on typed
 * arrays in `./formats` (ADR 0145 A5), which loads here by `import()` when a building is exported.
 */
import type { ExporterInput } from '@msm/plugin-api';
import type { StructureOutput } from './exporters';
import { type BuildingVec3, loweredBuildings } from './lowering/building';

/** What a building-level exporter writes. */
export type BuildingExport = 'schem' | 'litematic' | 'pieces';

/**
 * Runs a building-level exporter over the lowered files: every building as one Sponge schematic
 * (`<ns>/<path>.schem`) or one Litematica schematic (`<ns>/<path>.litematic`), its pieces joined,
 * or its pieces as they are (`<ns>/<piece path>.nbt`). A project without a building gets the info
 * `structures.nothing-to-export`; a building whose piece has no structure file, or whose pieces
 * cannot be read or written, an error and no file.
 *
 * @param what - Which export.
 * @param input - The exporter's input.
 * @param structures - The structure files among the input's files (`structureOutputs`). The
 *   caller passes them, so this file takes nothing but types from `./exporters`: a module both
 *   this chunk and the plugin's entry import by value is split out of the entry's chunk, with
 *   everything it imports, and that costs first paint.
 */
export async function exportBuildings(
  what: BuildingExport,
  input: ExporterInput,
  structures: readonly StructureOutput[],
): Promise<void> {
  const buildings = loweredBuildings(input.files, input.target);
  if (buildings.length === 0) {
    input.problems.report({
      severity: 'info',
      code: 'structures.nothing-to-export',
      message: 'The project has no buildings to export.',
    });
    return;
  }
  const outputs = new Map(structures.map((output) => [output.name.replace('/', ':'), output.file]));
  for (const building of buildings) {
    const pieces: { name: string; path: string; offset: BuildingVec3; file: Uint8Array }[] = [];
    let missing = false;
    for (const piece of building.pieces) {
      const file = outputs.get(piece.structure);
      if (file === undefined) {
        missing = true;
        input.problems.report({
          severity: 'error',
          code: 'structures.export-failed',
          message: `${building.id} could not be exported whole: its piece ${piece.structure} is not in the project.`,
        });
        continue;
      }
      pieces.push({
        name: piece.structure,
        path: `${piece.structure.replace(':', '/')}.nbt`,
        offset: piece.offset,
        file: file.contents,
      });
    }
    if (what === 'pieces') {
      for (const piece of pieces) await input.sink.writeFile(piece.path, piece.file);
      continue;
    }
    if (missing) continue;
    const { writeBuildingFile } = await import('./formats/building-export');
    const written = writeBuildingFile(what, building.size, pieces, {
      dataVersion: input.target.dataVersion,
      name: building.id,
    });
    for (const problem of written.problems) input.problems.report(problem);
    if (written.bytes === undefined) continue;
    await input.sink.writeFile(`${building.id.replace(':', '/')}.${what}`, written.bytes);
  }
}
