/**
 * Convert a world's mapping (B1145; ADR 0146 A2, A4): the block and item rows the converter
 * is handed for a Java world, from what the world holds. Pure.
 *
 * - A block of another namespace that the open project has becomes the vanilla block it looks
 *   like (the project gives the look); every other block and item of another namespace goes to
 *   the facts' stand-ins through the catch-all.
 * - A target whose blocks the converter's format lacks (a newer target) maps each of them it finds to the
 *   facts' stand-in, its listed properties passed through by name.
 * - The rows that drop a property the format lacks (a newer target's jukebox) come from the jobs process,
 *   over the measured tables.
 * - With a catch-all every mapped block's item gets an item row of its own: the converter asks
 *   the item catch-all before the block rows.
 *
 * @packageDocumentation
 */

import type { BlockMappingRow, ItemMappingRow, MappingCatchAll, WorldCounts } from '@msm/interop';
import type { ConversionFacts } from '@msm/plugin-api';
import type { ConvertWorldMappingRow, ConvertWorldProjectBlock } from '../../shared/convert-world';

/** The namespace of the game's own blocks. */
const VANILLA = 'minecraft';

/** What the mapping comes to. */
export interface PlannedMapping {
  blocks: BlockMappingRow[];
  items: ItemMappingRow[];
  catchAll: MappingCatchAll | null;
  /** The rows the dialog lists, most first. */
  shown: ConvertWorldMappingRow[];
}

/** Every block the counts hold, with how many (over every dimension). */
export function blockTotals(counts: WorldCounts): Map<string, number> {
  const totals = new Map<string, number>();
  for (const dimension of counts.dimensions) {
    for (const [block, count] of Object.entries(dimension.blocks)) {
      totals.set(block, (totals.get(block) ?? 0) + count);
    }
  }
  return totals;
}

const namespaceOf = (id: string): string => {
  const colon = id.indexOf(':');
  return colon === -1 ? VANILLA : id.slice(0, colon);
};

/**
 * The mapping of a Java world's converter run.
 *
 * @param counts - The source's counts.
 * @param facts - The facts of the target that reads the source.
 * @param projectBlocks - The open project's blocks, with the vanilla block each looks like.
 * @param dropped - The rows that drop a property the converter's format lacks.
 */
export function planMapping(
  counts: WorldCounts,
  facts: ConversionFacts,
  projectBlocks: readonly ConvertWorldProjectBlock[],
  dropped: readonly BlockMappingRow[],
): PlannedMapping {
  const totals = blockTotals(counts);
  const looks = new Map(projectBlocks.map((block) => [block.id, block.look]));
  const blocks: BlockMappingRow[] = [];
  const items: ItemMappingRow[] = [];
  const shown: ConvertWorldMappingRow[] = [];
  let foreign = false;
  const replaceFacts = facts.formats.copyFixes.includes('stand_in_blocks');
  for (const [block, count] of [...totals].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (namespaceOf(block) !== VANILLA) {
      foreign = true;
      const look = looks.get(block) ?? null;
      if (look !== null) {
        blocks.push({ from: block, to: look });
        items.push({ from: block, to: look });
        shown.push({ from: block, to: look, count, reason: 'project' });
      } else {
        shown.push({ from: block, to: facts.standIns.unknownBlock, count, reason: 'unknown-mod' });
      }
      continue;
    }
    const standIn = replaceFacts ? facts.standIns.blocks[block] : undefined;
    if (standIn === undefined) continue;
    blocks.push({ from: block, to: standIn.to, pass: standIn.states.length > 0 ? 'all' : 'none' });
    items.push({ from: block, to: standIn.to });
    shown.push({ from: block, to: standIn.to, count, reason: 'stand-in' });
  }
  const droppedBlocks = new Set<string>();
  for (const row of dropped) {
    blocks.push(row);
    if (!droppedBlocks.has(row.from)) {
      droppedBlocks.add(row.from);
      shown.push({
        from: row.from,
        to: row.to,
        count: totals.get(row.from) ?? 0,
        reason: 'property',
      });
    }
  }
  shown.sort((a, b) => b.count - a.count || (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  return {
    blocks,
    items,
    catchAll: foreign
      ? { block: facts.standIns.unknownBlock, item: facts.standIns.unknownItem }
      : null,
    shown,
  };
}
