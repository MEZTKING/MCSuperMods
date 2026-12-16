// B1426 scratch: the sample add-on's files classified for the round trip, and text losslessness.
import { writeFile } from 'node:fs/promises';
import { build } from '@msm/exporters/bedrock-addon';
import { gather, targetAddon } from '../check-bedrock-addon/gather.ts';
import { readProject, SAMPLE_FOLDER } from '../check-bedrock-addon/sample.ts';
const out: Record<string, unknown> = {};
const dec = new TextDecoder('utf-8', { fatal: true });
for (const targetId of ['mc-26.3', 'mc-26.4']) {
  const addon = await targetAddon(targetId);
  const project = await readProject(SAMPLE_FOLDER, "MSM's own sample of everything an add-on carries.");
  const g = await gather(project, addon, { output: 'folders', msmVersion: '1.5.32' });
  const r = build(g.input);
  const rows: { pack: string; path: string; from: string; text: boolean; lossless: boolean; bytes: number }[] = [];
  const byPath = new Map(r.files.map((f) => [f.path, f.bytes]));
  for (const o of r.origins) {
    const file = [...byPath.entries()].find(([p]) => p.endsWith(`/${o.path}`) && p.includes(o.pack === 'behaviour' ? 'behaviour' : 'resources'));
    const bytes = file?.[1] ?? new Uint8Array();
    let text = false, lossless = false;
    try { const s = dec.decode(bytes); text = !/[\u0000-\u0008\u000e-\u001f]/.test(s); lossless = Buffer.compare(Buffer.from(new TextEncoder().encode(s)), Buffer.from(bytes)) === 0; } catch {}
    const from = 'element' in o.from ? `element:${(o.from as { element: { kind: string } }).element.kind}` : 'asset' in o.from ? 'asset' : JSON.stringify(o.from).slice(0, 40);
    rows.push({ pack: o.pack, path: o.path, from, text, lossless, bytes: bytes.byteLength });
  }
  const summary: Record<string, number> = {};
  for (const x of rows) { const k = `${x.pack} ${x.path.split('/')[0]} <- ${x.from} ${x.text ? 'text' : 'binary'}${x.text && !x.lossless ? ' LOSSY' : ''}`; summary[k] = (summary[k] ?? 0) + 1; }
  out[targetId] = { files: r.files.length, origins: rows.length, leftOutParts: r.plan.leftOut.length, elements: project.elements.length, planned: { goes: r.plan.goes.length, changes: r.plan.goesWithChanges.length }, summary, originKeys: [...new Set(r.origins.map((o) => Object.keys(o.from).join('+')))] };
}
await writeFile(process.argv[2] as string, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 4000));
