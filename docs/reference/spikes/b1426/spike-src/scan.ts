// B1426 scratch: library fit per entry, left-out parts, planning times. Deleted after the spike.
import { serialize } from 'node:v8';
import { writeFile } from 'node:fs/promises';
import { plan } from '@msm/exporters/bedrock-addon';
import { libraryExamples, libraryStarters } from '@msm/plugin-library';
import type { Element } from '@msm/plugin-api';
import { gather, targetAddon, type ProjectContent } from '../check-bedrock-addon/gather.ts';
import { fitOf, libraryEntries } from '../check-bedrock-addon/library.ts';
import { readProject, SAMPLE_FOLDER } from '../check-bedrock-addon/sample.ts';

const out: Record<string, unknown> = {};
const ms = (a: number, b: number) => Math.round((b - a) * 10) / 10;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

for (const targetId of ['mc-26.3', 'mc-26.4']) {
  const t0 = performance.now();
  const addon = await targetAddon(targetId);
  const t1 = performance.now();
  const entries = await libraryEntries(addon);
  const rows: unknown[] = [];
  const parts: unknown[] = [];
  for (const entry of entries) {
    const g = await gather(entry.project, addon);
    const p = plan(g.input);
    const fit = fitOf({ plan: p } as never);
    const starter = libraryStarters.find((s) => `starter:${s.id}` === entry.key);
    const example = libraryExamples.find((e) => `example:${e.id}` === entry.key);
    rows.push({
      key: entry.key,
      fit,
      group: starter ? (starter.creator ? `flow:${starter.creator.group}` : `starter:${starter.category}`) : `example:${example?.category}`,
      kinds: [...new Set(entry.project.elements.map((e) => e.kind))].sort(),
      leftOutKinds: [...new Set(p.elements.filter((e) => e.status === 'left-out').map((e) => e.kind))].sort(),
    });
    for (const lo of p.leftOut) parts.push({ key: entry.key, kind: lo.element.kind, part: lo.part ?? null, reason: lo.reason, words: lo.words });
  }
  // sample
  const sample = await readProject(SAMPLE_FOLDER);
  const s0 = performance.now();
  const sg = await gather(sample, addon);
  const s1 = performance.now();
  plan(sg.input);
  const s2 = performance.now();
  const samplePlans: number[] = [];
  for (let i = 0; i < 10; i++) { const a = performance.now(); plan(sg.input); samplePlans.push(performance.now() - a); }
  // big project: library entries in distinct namespaces until >= 300 elements
  const elements: Element[] = [];
  const assets: ProjectContent['assets'][number][] = [];
  let n = 0;
  for (const starter of [...libraryStarters]) {
    if (elements.length >= 300) break;
    const values = Object.fromEntries((starter.parameters ?? []).map((one) => [one.id, one.default]));
    const ns = `big_${n++}`;
    const bundle = await starter.build({ namespace: ns, projectName: starter.title, target: addon.targetFacts, values });
    for (const e of bundle.elements) elements.push({ formatVersion: 1, id: e.id, kind: e.kind, data: e.data, meta: { createdAt: '2026-12-11T00:00:00.000Z' } } as Element);
    for (const a of bundle.assets) assets.push({ path: `assets/${a.namespace}/${a.path}`, bytes: a.bytes });
  }
  const big: ProjectContent = { name: 'Big', description: '', elements, assets };
  const b0 = performance.now();
  const bg = await gather(big, addon);
  const b1 = performance.now();
  const bp = plan(bg.input);
  const b2 = performance.now();
  const bigPlans: number[] = [];
  for (let i = 0; i < 10; i++) { const a = performance.now(); plan(bg.input); bigPlans.push(performance.now() - a); }
  const gathers: number[] = [];
  for (let i = 0; i < 5; i++) { const a = performance.now(); await gather(big, addon); gathers.push(performance.now() - a); }
  const sent = { elements: bg.input.elements };
  const c0 = performance.now();
  const bytes = serialize(sent);
  const c1 = performance.now();
  const jsonBytes = Buffer.byteLength(JSON.stringify(sent));
  const assetBytes = assets.reduce((s, a) => s + a.bytes.byteLength, 0);
  out[targetId] = {
    loadGroundColdMs: ms(t0, t1),
    library: { entries: rows.length, rows },
    leftOutParts: parts,
    sample: { elements: sample.elements.length, gatherMs: ms(s0, s1), firstPlanMs: ms(s1, s2), warmPlanMedianMs: Math.round(median(samplePlans) * 10) / 10 },
    big: {
      elements: elements.length, kinds: [...new Set(elements.map((e) => e.kind))].length, namespaces: n,
      planned: { goes: bp.goes.length, changes: bp.goesWithChanges.length, leftOut: bp.elements.filter((e) => e.status === 'left-out').length },
      firstGatherMs: ms(b0, b1), warmGatherMedianMs: Math.round(median(gathers) * 10) / 10,
      firstPlanMs: ms(b1, b2), warmPlanMedianMs: Math.round(median(bigPlans) * 10) / 10, warmPlanMaxMs: Math.round(Math.max(...bigPlans) * 10) / 10,
      structuredCloneBytes: bytes.byteLength, serialiseMs: ms(c0, c1), jsonBytes, assetBytes,
    },
  };
}
await writeFile(process.argv[2] ?? 'scan.json', JSON.stringify(out, null, 1));
console.log('done');
