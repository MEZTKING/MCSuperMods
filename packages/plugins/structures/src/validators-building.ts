/**
 * The building checks and the entry counts (ADR 0145 D2, as amended by A2 and A3; B1121), loaded
 * on demand with the rest of `./building`. Codes `buildings.*`:
 *
 * - `piece-missing` (error): a piece names a structure template that is not in the project.
 * - `piece-too-large` (error): a piece over 32 blocks on an axis.
 * - `too-large` (warning): a building past 512 by 384 by 512 blocks, 500,000 blocks or 1,000
 *   pieces.
 * - `blocks-replaced` (info): how many blocks changed when the building was copied.
 *
 * {@link buildingEntryPatches} is the expander's work: a building's lowering sees only the
 * building, so the number of template entries of each piece is written on the lowered copy as
 * `generated_entries`, and the parts are cut by it.
 */
import type {
  Element,
  ExpansionInput,
  ExpansionResult,
  Problem,
  ValidationInput,
} from '@msm/plugin-api';
import type { BUILDING_KIND as BuildingKind } from './kinds/building';
import type { STRUCTURE_TEMPLATE_KIND as TemplateKind } from './kinds/structure-template';
import {
  BUILDING_LIMITS,
  BUILDING_PIECE_SIZE,
  FULL_PIECE_ENTRIES,
  readBuilding,
} from './lowering/building';

/**
 * The two kinds, as texts of this file's own rather than the constants: a module this chunk and
 * the plugin's entry both import by value is split out of the entry's chunk with everything it
 * imports, and that costs first paint. The types keep each equal to its constant.
 */
const BUILDING_KIND: typeof BuildingKind = 'msm:building';
const STRUCTURE_TEMPLATE_KIND: typeof TemplateKind = 'minecraft:structure_template';

/** The four checks, by the last word of their codes. */
export type BuildingCheck = 'piece-missing' | 'piece-too-large' | 'too-large' | 'blocks-replaced';

type Obj = Record<string, unknown>;

const isObj = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const whole = (value: number): string => value.toLocaleString('en-GB');

const templatesOf = (elements: readonly Element[]): Map<string, Obj> =>
  new Map(
    elements
      .filter((element) => element.kind === STRUCTURE_TEMPLATE_KIND)
      .map((element) => [element.id, isObj(element.data) ? element.data : {}]),
  );

/** The entries of a template: one a block it lists. */
const entriesOf = (template: Obj | undefined): number | undefined =>
  template !== undefined && Array.isArray(template.blocks) ? template.blocks.length : undefined;

/**
 * One of the building checks over the project.
 *
 * @param input - The project's elements.
 * @param check - Which check.
 * @returns Its problems, in the buildings' order.
 */
export function buildingProblems(
  input: Pick<ValidationInput, 'elements'>,
  check: BuildingCheck,
): Problem[] {
  const templates = templatesOf(input.elements);
  const problems: Problem[] = [];
  for (const element of input.elements) {
    if (element.kind !== BUILDING_KIND) continue;
    const building = readBuilding(element.data);
    const data = isObj(element.data) ? element.data : {};
    // A piece's place in the saved list, which may hold entries the reader left out.
    const listed = Array.isArray(data.pieces) ? data.pieces : [];
    const at = (structure: string): number =>
      listed.findIndex((piece) => isObj(piece) && piece.structure === structure);
    if (check === 'piece-missing' || check === 'piece-too-large') {
      const seen = new Set<string>();
      for (const piece of building.pieces) {
        if (seen.has(piece.structure)) continue;
        seen.add(piece.structure);
        const template = templates.get(piece.structure);
        const path = `/pieces/${at(piece.structure)}/structure`;
        if (check === 'piece-missing') {
          if (template !== undefined) continue;
          problems.push({
            severity: 'error',
            code: 'buildings.piece-missing',
            elementId: element.id,
            elementKind: element.kind,
            path,
            message: `${element.id}: the piece ${piece.structure} is not in the project, so the building cannot be placed whole. Copy the building again, or take the piece out of it.`,
          });
          continue;
        }
        const size = template !== undefined && Array.isArray(template.size) ? template.size : [];
        if (!size.some((axis) => typeof axis === 'number' && axis > BUILDING_PIECE_SIZE)) continue;
        problems.push({
          severity: 'error',
          code: 'buildings.piece-too-large',
          elementId: element.id,
          elementKind: element.kind,
          path,
          message: `${element.id}: the piece ${piece.structure} is ${size.join(' by ')} blocks. A piece of a building is at most ${BUILDING_PIECE_SIZE} blocks each way, so that it is placed in one go; copy the building again to cut it into pieces.`,
        });
      }
    } else if (check === 'too-large') {
      const [x, y, z] = building.size;
      const [maxX, maxY, maxZ] = BUILDING_LIMITS.size;
      const warn = (path: string, message: string): void => {
        problems.push({
          severity: 'warning',
          code: 'buildings.too-large',
          elementId: element.id,
          elementKind: element.kind,
          path,
          message: `${element.id}: ${message} A building this large is slow to place and to show.`,
        });
      };
      if (x > maxX || y > maxY || z > maxZ) {
        warn(
          '/size',
          `the building is ${x} by ${y} by ${z} blocks, past ${maxX} by ${maxY} by ${maxZ}.`,
        );
      }
      let blocks = 0;
      for (const piece of building.pieces) blocks += entriesOf(templates.get(piece.structure)) ?? 0;
      if (blocks > BUILDING_LIMITS.blocks) {
        warn(
          '/pieces',
          `the building has ${whole(blocks)} blocks, past ${whole(BUILDING_LIMITS.blocks)}.`,
        );
      }
      if (listed.length > BUILDING_LIMITS.pieces) {
        warn(
          '/pieces',
          `the building has ${whole(listed.length)} pieces, past ${whole(BUILDING_LIMITS.pieces)}.`,
        );
      }
    } else {
      const replaced = Array.isArray(data.replaced) ? data.replaced : [];
      let count = 0;
      let kinds = 0;
      for (const entry of replaced) {
        if (!isObj(entry) || typeof entry.count !== 'number' || !(entry.count > 0)) continue;
        count += entry.count;
        kinds += 1;
      }
      if (count === 0) continue;
      problems.push({
        severity: 'info',
        code: 'buildings.blocks-replaced',
        elementId: element.id,
        elementKind: element.kind,
        path: '/replaced',
        message: `${element.id}: ${whole(count)} ${count === 1 ? 'block was' : 'blocks were'} changed when the building was copied (${whole(kinds)} ${kinds === 1 ? 'kind' : 'kinds'} of block the target does not have as the source wrote ${kinds === 1 ? 'it' : 'them'}).`,
      });
    }
  }
  return problems;
}

/**
 * `{ elementKind }` of an element whose id another element shares, else nothing (ADR 0156 D6):
 * a patch names its kind only where the id alone is not enough. Kept here, not imported, as the
 * building's code shares no module with the entry.
 */
function kindIfShared(
  elements: readonly Element[],
): (element: Element) => { elementKind?: string } {
  const count = new Map<string, number>();
  for (const element of elements) count.set(element.id, (count.get(element.id) ?? 0) + 1);
  return (element) => ((count.get(element.id) ?? 0) > 1 ? { elementKind: element.kind } : {});
}

/**
 * The entry counts of every building's pieces, as patches on the buildings' lowered copies:
 * `generated_entries`, one number a piece in the saved list's order (the blocks the piece's
 * template lists; a full piece's count for a piece that is not in the project or cannot be read).
 *
 * @param input - The project's elements.
 * @returns One patch a building with at least one piece, and no problems.
 */
export function buildingEntryPatches(input: Pick<ExpansionInput, 'elements'>): ExpansionResult {
  const templates = templatesOf(input.elements);
  const patches: ExpansionResult['patches'] = [];
  const kindOf = kindIfShared(input.elements);
  for (const element of input.elements) {
    if (element.kind !== BUILDING_KIND) continue;
    const pieces =
      isObj(element.data) && Array.isArray(element.data.pieces) ? element.data.pieces : [];
    if (pieces.length === 0) continue;
    patches.push({
      elementId: element.id,
      ...kindOf(element),
      path: ['generated_entries'],
      value: pieces.map(
        (piece) =>
          entriesOf(
            isObj(piece) && typeof piece.structure === 'string'
              ? templates.get(piece.structure)
              : undefined,
          ) ?? FULL_PIECE_ENTRIES,
      ),
      origin: { elementId: element.id, ...kindOf(element), pointer: '/pieces' },
    });
  }
  return { patches, problems: [] };
}
