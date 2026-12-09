/**
 * B1114 spike (throwaway): checks the twelve plans against the schema, generates them, writes
 * two pictures of each and their block counts. Run: node docs/reference/spikes/b1114/spike-src/pictures.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate } from './generate.ts';
import { REFERENCES } from './plans.ts';
import { renderPng } from './render.ts';
import { buildingPlan } from './schema.ts';

const out = fileURLToPath(new URL('../results/', import.meta.url));
mkdirSync(`${out}pictures`, { recursive: true });

const rows: unknown[] = [];
for (const ref of REFERENCES) {
  const parsed = buildingPlan.safeParse(ref.plan);
  if (!parsed.success) throw new Error(`${ref.id}: ${JSON.stringify(parsed.error.issues)}`);
  const t0 = performance.now();
  const g = generate(parsed.data);
  const ms = performance.now() - t0;
  const again = generate(parsed.data);
  const same = JSON.stringify([...g.blocks]) === JSON.stringify([...again.blocks]);
  for (const view of ['front_right', 'back_left'] as const)
    writeFileSync(`${out}pictures/${ref.id}-${view}.png`, renderPng(g.blocks, view));
  rows.push({
    id: ref.id,
    description: ref.description,
    planCharacters: JSON.stringify(ref.plan).length,
    masses: ref.plan.masses.length,
    blocks: g.stats.blocks,
    size: g.stats.size,
    byId: g.stats.byId,
    generateMs: Math.round(ms * 10) / 10,
    sameBlocksTwice: same,
    verdict: '',
  });
  writeFileSync(`${out}plans/${ref.id}.json`, `${JSON.stringify(ref.plan, null, 2)}\n`);
}

// The proposed growth: the windmill with sails (not in D6's extras).
const windmill = REFERENCES.find((r) => r.id === '12-windmill-tower');
if (windmill) {
  const g = generate(windmill.plan, { sails: [{ length: 9, face: 'front' }] });
  for (const view of ['front_right', 'back_left'] as const)
    writeFileSync(`${out}pictures/12b-windmill-with-sails-${view}.png`, renderPng(g.blocks, view));
  rows.push({ id: '12b-windmill-with-sails (proposed extra)', blocks: g.stats.blocks, size: g.stats.size });
}

writeFileSync(`${out}references.json`, `${JSON.stringify(rows, null, 2)}\n`);
console.log(JSON.stringify(rows.map((r) => [(r as { id: string }).id, (r as { blocks: number }).blocks, (r as { generateMs?: number }).generateMs])));
