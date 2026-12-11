/**
 * Structures: `.mcstructure` files through the host's writer (ADR 0155 D6, D8, A2, EL14;
 * ADR 0146 A8 and WL21; B1310).
 *
 * Each structure job of an element that goes is read against the measured block tables through
 * the assembler's resolver, one palette state at a time:
 *
 * - a block the resolver answers goes as the table says; when Bedrock's state comes back as
 *   another Java block (the table's nearest block), the blocks are counted and named;
 * - a block the resolver refuses (Bedrock has no such block, or, on the newer target, Bedrock has
 *   it only from a newer version than the paired one, A2) is written as air and named with the
 *   resolver's reason and words: never stood in for;
 * - a block of the project's own is written as air and named: the writer places Minecraft's
 *   blocks only, through the tables;
 * - a structure larger than the facts' largest size is left out whole (the plugin says so first).
 *
 * In `build` mode the job, with those palette states made air, goes through
 * {@link BedrockAddonInput.writeMcstructure} (main's adapter over `@msm/interop`'s writer, which
 * adds the paired version's palette version); in `plan` mode nothing is written.
 *
 * Owner: B1310.
 */

import type { BedrockLeftOut, BedrockLeftOutReason, BedrockStructureJob } from '@msm/plugin-api';
import { bedrockRef } from '@msm/plugin-api';
import type {
  BedrockAddonInput,
  BedrockPartContext,
  BedrockPartFile,
  BedrockPartResult,
  BedrockResolve,
} from '../index';

const AIR = 'minecraft:air';
/** The Java blocks that are nothing; they go as Bedrock's air without a word. */
const NOTHING = new Set(['minecraft:air', 'minecraft:cave_air', 'minecraft:void_air']);

/** The block of a Java state (`minecraft:oak_stairs[facing=east]` to `minecraft:oak_stairs`). */
function blockOf(state: string): string {
  const open = state.indexOf('[');
  const name = (open < 0 ? state : state.slice(0, open)).trim();
  return name.includes(':') ? name : `minecraft:${name}`;
}

/** What becomes of one palette state. */
type Fate =
  | { kind: 'goes' }
  | { kind: 'another'; block: string }
  | { kind: 'air'; reason: BedrockLeftOutReason; words: string };

/** One palette state's fate, through the resolver and the second measured table. */
function fateOf(state: string, input: BedrockAddonInput, resolve: BedrockResolve): Fate {
  const block = blockOf(state);
  if (NOTHING.has(block)) return { kind: 'goes' };
  const answer = resolve(bedrockRef('block_state', state, 'key'));
  if (!block.startsWith('minecraft:')) {
    if (!answer.ok) return { kind: 'air', reason: answer.reason, words: answer.words };
    return {
      kind: 'air',
      reason: 'not-yet',
      words: "Blocks of the project's own are not written into structures yet.",
    };
  }
  if (!answer.ok) return { kind: 'air', reason: answer.reason, words: answer.words };
  const key = String(answer.value);
  // A block entity chooses the Java block of these states (a bed's or banner's colour, a pot's
  // plant): the writer carries it, so what comes back is not read from the table alone.
  const bedrockBlock = blockOf(key);
  if (input.blockTables.blockEntityKinds.some((kind) => kind.blocks.includes(bedrockBlock))) {
    return { kind: 'goes' };
  }
  const back = input.blockTables.toJava[key];
  if (back !== undefined && blockOf(back) !== block)
    return { kind: 'another', block: blockOf(back) };
  return { kind: 'goes' };
}

const plural = (count: number): string => `${count} ${count === 1 ? 'block' : 'blocks'}`;

/** The structures part: every structure job of the elements that go. */
export function buildStructures(
  input: BedrockAddonInput,
  context: BedrockPartContext,
): BedrockPartResult {
  const files: BedrockPartFile[] = [];
  const leftOut: BedrockLeftOut[] = [];
  const fates = new Map<string, Fate>();
  const [mx = 0, my = 0, mz = 0] = input.facts.structures.maxSize;

  for (const file of context.structures) {
    const { job, element } = file;
    const [sx, sy, sz] = job.size;
    if (sx > mx || sy > my || sz > mz) {
      leftOut.push({
        element,
        reason: 'too-large',
        words: `It is ${sx} by ${sy} by ${sz} blocks, and Bedrock takes structures of at most ${mx} by ${my} by ${mz}.`,
      });
      continue;
    }

    // How many positions hold each palette state.
    const counts = new Array<number>(job.palette.length).fill(0);
    for (const index of job.blocks) if (index >= 0) counts[index] = (counts[index] ?? 0) + 1;

    const palette = job.palette.map((state) => state);
    // Changes by block, so two states of one block are one line.
    const changes = new Map<string, { fate: Exclude<Fate, { kind: 'goes' }>; count: number }>();
    job.palette.forEach((state, index) => {
      const count = counts[index] ?? 0;
      if (count === 0) return;
      let fate = fates.get(state);
      if (fate === undefined) {
        fate = fateOf(state, input, context.resolve);
        fates.set(state, fate);
      }
      if (fate.kind === 'goes') return;
      if (fate.kind === 'air') palette[index] = AIR;
      const key = `${blockOf(state)}|${fate.kind}`;
      const seen = changes.get(key);
      changes.set(key, { fate, count: (seen?.count ?? 0) + count });
    });

    for (const [key, { fate, count }] of [...changes].sort((a, b) =>
      a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0,
    )) {
      const block = key.slice(0, key.indexOf('|'));
      if (fate.kind === 'air') {
        leftOut.push({
          element,
          part: `its blocks of ${block}`,
          reason: fate.reason,
          words: `${plural(count)} of ${block} ${count === 1 ? 'becomes' : 'become'} air: ${fate.words}`,
        });
      } else {
        leftOut.push({
          element,
          part: `its blocks of ${block}`,
          reason: 'block-state',
          words: `${plural(count)} of ${block} ${count === 1 ? 'becomes' : 'become'} ${fate.block} on Bedrock, its nearest block.`,
        });
      }
    }

    const written: BedrockStructureJob = { ...job, palette };
    files.push({
      pack: file.pack,
      path: file.path,
      ...(context.mode === 'build' ? { bytes: input.writeMcstructure(written) } : {}),
      from: { element },
    });
  }
  return { files, leftOut };
}
