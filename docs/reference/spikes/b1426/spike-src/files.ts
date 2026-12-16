// B1426 scratch: the files MSM's library exports write, by pack, folder and ending.
import { writeFile } from 'node:fs/promises';
import { build } from '@msm/exporters/bedrock-addon';
import { gather, targetAddon } from '../check-bedrock-addon/gather.ts';
import { libraryEntries } from '../check-bedrock-addon/library.ts';
const out: Record<string, unknown> = {};
for (const targetId of ['mc-26.4']) {
  const addon = await targetAddon(targetId);
  const t: Record<string, { files: number; bytes: number; max: number; entries: Set<string> }> = {};
  for (const entry of await libraryEntries(addon)) {
    const r = build((await gather(entry.project, addon, { output: 'folders' })).input);
    for (const f of r.files) {
      const parts = f.path.split('/');
      if (parts.length < 2) continue;
      const pack = parts[0].endsWith('behaviour') ? 'behaviour' : 'resources';
      const folder = parts.length > 2 ? parts[1] : '(root)';
      const end = parts[parts.length - 1].replace(/^[^.]*/, '') || '(none)';
      const k = `${pack} ${folder} ${end}`;
      t[k] ??= { files: 0, bytes: 0, max: 0, entries: new Set() };
      t[k].files++; t[k].bytes += f.bytes.byteLength; t[k].max = Math.max(t[k].max, f.bytes.byteLength); t[k].entries.add(entry.key);
    }
  }
  out[targetId] = Object.fromEntries(Object.entries(t).sort().map(([k, v]) => [k, { files: v.files, bytes: v.bytes, max: v.max, entries: v.entries.size }]));
}
await writeFile(process.argv[2] as string, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 0));
