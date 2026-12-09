// B1156: compares Try it's redstone part shapes (B910's reading, packages/sim/src/blocks/shapes.ts) with the
// game's measured outline and collision shapes from the state sweep (states.json). Bundled with esbuild from the
// worktree's sources and run with node; never part of the product.
// Usage: node compare-b910.js <states.json> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { collisionBoxes, outlineBoxes } from '../../../wt-b1156/packages/sim/src/blocks/shapes';
import { redstoneFacts } from '../../../wt-b1156/packages/targets/mc-26.3/src/redstone';

type Box = readonly number[];
const [statesPath, outPath] = process.argv.slice(2) as [string, string];
const sweep = JSON.parse(readFileSync(statesPath, 'utf8'));
const shapes: Box[][] = sweep.shapes;

/** The cells (1/32 of a block, y from -1 to 2) a list of boxes fills. */
function cells(list: readonly Box[]): Set<number> {
  const out = new Set<number>();
  for (const b of list) {
    const q = b.map((v) => Math.round(v * 32));
    for (let x = q[0]!; x < q[3]!; x++)
      for (let y = q[1]!; y < q[4]!; y++)
        for (let z = q[2]!; z < q[5]!; z++) out.add(((x + 64) * 256 + (y + 64)) * 256 + (z + 64));
  }
  return out;
}
function same(a: readonly Box[], b: readonly Box[]): boolean {
  const ca = cells(a);
  const cb = cells(b);
  if (ca.size !== cb.size) return false;
  for (const c of ca) if (!cb.has(c)) return false;
  return true;
}
const px = (list: readonly Box[]) => list.map((b) => b.map((v) => Math.round(v * 16 * 1000) / 1000));

const result: Record<string, unknown> = {};
let total = 0;
let outlineOk = 0;
let collisionOk = 0;
for (const [family, part] of Object.entries(redstoneFacts.parts as Record<string, { blocks: string[] }>)) {
  for (const block of part.blocks) {
    const id = `minecraft:${block}`;
    const row = sweep.blocks[id];
    if (row === undefined) continue;
    const props: [string, string[]][] = row.properties;
    const facts = { type: 'prop', vanillaPart: { family, block } };
    let n = 0;
    let o = 0;
    let c = 0;
    const misses: unknown[] = [];
    row.states.forEach((s: { outline: number; collision: number }, index: number) => {
      const properties: Record<string, string> = {};
      let rest = index;
      for (let i = props.length - 1; i >= 0; i--) {
        const [name, values] = props[i]!;
        properties[name] = values[rest % values.length]!;
        rest = Math.floor(rest / values.length);
      }
      const state = { name: id, properties };
      const simOutline = outlineBoxes(facts as never, state);
      const simCollision = collisionBoxes(facts as never, state);
      const okO = same(simOutline, shapes[s.outline]!);
      const okC = same(simCollision, shapes[s.collision]!);
      n++;
      if (okO) o++;
      if (okC) c++;
      if ((!okO || !okC) && misses.length < 4) {
        misses.push({
          properties,
          ...(okO ? {} : { simOutline: px(simOutline), gameOutline: px(shapes[s.outline]!) }),
          ...(okC ? {} : { simCollision: px(simCollision), gameCollision: px(shapes[s.collision]!) }),
        });
      }
    });
    total += n;
    outlineOk += o;
    collisionOk += c;
    result[id] = { family, states: n, outlineMatches: o, collisionMatches: c, ...(misses.length ? { firstMisses: misses } : {}) };
  }
}
writeFileSync(
  outPath,
  `${JSON.stringify({ note: 'pixels (1/16) in firstMisses; shapes compared as filled 1/32 cells', total, outlineOk, collisionOk, blocks: result }, null, 1)}\n`,
);
console.log(`states ${total}, outline matches ${outlineOk}, collision matches ${collisionOk}`);
