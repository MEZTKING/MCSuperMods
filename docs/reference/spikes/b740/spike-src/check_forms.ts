// B740 spike: every game-logic line of the spike pack, checked by MSM's offline Spyglass per target (errors and
// warnings). Lines that are the spike mod's instrumentation (`b740 ...`) are dropped first. Read-only use of the
// repository's @msm/schemas source and vendored target data; writes only into the spike's results folder.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const REPO = process.env.B740_REPO as string;
const B = process.env.B740_SCRATCH as string;
const { createMcfunctionService } = await import(`${REPO}/packages/schemas/src/mcfunction/index.ts`);
const read = async (f: string) => JSON.parse(await readFile(f, 'utf8'));
const walk = async (d: string, out: string[] = []) => {
  for (const e of await readdir(d, { withFileTypes: true })) {
    if (e.isDirectory()) await walk(join(d, e.name), out);
    else out.push(join(d, e.name));
  }
  return out;
};
const out: Record<string, unknown> = {};
for (const [folder, v] of [['mc-26.3', '26.3'], ['mc-26.4', '26.4']]) {
  const vend = `${REPO}/packages/targets/${folder}/vendor`;
  const version = (await read(`${vend}/mcmeta/version.json`)).id;
  const service = await createMcfunctionService(
    { commands: await read(`${vend}/mcmeta/commands.json`), blocks: await read(`${vend}/mcmeta/blocks.json`), registries: await read(`${vend}/mcmeta/registries.json`) },
    { mcVersion: version, mcdocSymbols: await read(`${vend}/vanilla-mcdoc/symbols.json`) },
  );
  const root = `${B}/packs/${v}/b740/data/b740`;
  const ids = async (kind: string, ext: string) =>
    (await walk(`${root}/${kind}`)).map((f) => 'b740:' + f.slice(root.length + kind.length + 2).replace(ext, ''));
  const fnDir = `${root}/function`;
  const files = await walk(fnDir);
  const load = await readFile(`${fnDir}/load.mcfunction`, 'utf8');
  const projectIds = {
    function: await ids('function', '.mcfunction'),
    loot_table: await ids('loot_table', '.json'),
    advancement: await ids('advancement', '.json'),
    dialog: await ids('dialog', '.json'),
    structure: await ids('structure', '.nbt'),
    objective: [...load.matchAll(/scoreboard objectives add (\S+)/g)].map((m) => m[1]),
    team: [...load.matchAll(/team add (\S+)/g)].map((m) => m[1]),
  };
  const res: Record<string, string[]> = {};
  let lines = 0;
  for (const f of files.sort()) {
    const text = (await readFile(f, 'utf8')).split('\n').map((l) => (l.startsWith('b740 ') || l.startsWith('$b740 ') || l.includes(' run b740 ') ? '' : l)).join('\n');
    lines += text.split('\n').filter((l) => l.trim()).length;
    let problems: { severity: string; line: number; message: string }[];
    try {
      problems = await service.check(text, { projectIds });
    } catch (e) {
      res[f.slice(fnDir.length + 1)] = [`THROWS: ${String(e).slice(0, 200)}`];
      continue;
    }
    const bad = problems.filter((p) => p.severity !== 'info').map((p) => `${p.severity} ${p.line + 1}: ${p.message} | ${text.split('\n')[p.line]?.slice(0, 160)}`);
    if (bad.length) res[f.slice(fnDir.length + 1)] = bad;
  }
  out[v] = { checkedFiles: files.length, checkedLines: lines, problems: res };
}
await writeFile(`${B}/results/spyglass-forms.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2).slice(0, 20000));
