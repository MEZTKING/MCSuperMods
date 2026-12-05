// B880 spike: every game-logic line of the spike pack, checked by MSM's offline Spyglass per target (errors and
// warnings). Lines that are the spike mod's instrumentation (`b880 ...`) are dropped first. Read-only use of the
// repository's @msm/schemas source and vendored target data; writes only into the spike's results folder.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const REPO = process.env.B880_REPO as string;
const B = process.env.B880_SCRATCH as string;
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
  // The spike's own pack, then the hand-written lines of the games' packs (merge.py, run_games.py): the held guards and
  // lobby choice, the series' hooks and the scoped selectors of two games at once.
  const PACKS: [string, string, string[]][] = [
    ['b880', 'b880', ['']],
    ['night_held', 'msm_night', ['night', 'msm_games/game/lifesteal/tick.mcfunction', 'msm_games/game/spleef/tick.mcfunction', 'msm_games/game/parkour/tick.mcfunction', 'msm_games/world_setup']],
    ['series_spleef', 'msm_sample_spleef', ['series', 'msm_games/game/spleef/finish.mcfunction', 'msm_games/game/spleef/begin.mcfunction']],
    ['scoped_spleef', 'msm_sample_spleef', ['msm_games/game/spleef', 'spleef']],
    ['scoped_parkour', 'msm_sample_parkour', ['msm_games/game/parkour', 'parkour']],
  ];
  const res: Record<string, string[]> = {};
  let lines = 0;
  let checked = 0;
  for (const [pack, ns, only] of PACKS) {
    const root = `${B}/packs/${v}/${pack}/data/${ns}`;
    const ids = async (kind: string, ext: string) => {
      try {
        return (await walk(`${root}/${kind}`)).map((f) => `${ns}:` + f.slice(root.length + kind.length + 2).replace(ext, ''));
      } catch {
        return [];
      }
    };
    const fnDir = `${root}/function`;
    const all = await walk(fnDir);
    const texts = await Promise.all(all.map((f) => readFile(f, 'utf8')));
    const joined = texts.join('\n');
    const projectIds = {
      function: await ids('function', '.mcfunction'),
      loot_table: await ids('loot_table', '.json'),
      advancement: await ids('advancement', '.json'),
      dialog: await ids('dialog', '.json'),
      structure: await ids('structure', '.nbt'),
      predicate: await ids('predicate', '.json'),
      recipe: await ids('recipe', '.json'),
      'tag/function': await ids('tags/function', '.json'),
      'worldgen/feature': await ids('worldgen/feature', '.json'),
      'worldgen/template_pool': await ids('worldgen/template_pool', '.json'),
      'worldgen/processor_list': await ids('worldgen/processor_list', '.json'),
      objective: [...joined.matchAll(/scoreboard objectives add (\S+)/g)].map((m) => m[1]),
      team: [...joined.matchAll(/team add (\S+)/g)].map((m) => m[1]),
    };
    const files = all.filter((f) => only.some((o) => f.slice(fnDir.length + 1).startsWith(o)));
    for (const f of files.sort()) {
      const text = (await readFile(f, 'utf8')).split('\n').map((l) => (l.startsWith('b880 ') || l.startsWith('$b880 ') || l.includes(' run b880 ') ? '' : l)).join('\n');
      lines += text.split('\n').filter((l) => l.trim() && !l.startsWith('#')).length;
      checked += 1;
      const key = `${pack}/${f.slice(fnDir.length + 1)}`;
      let problems: { severity: string; line: number; message: string }[];
      try {
        problems = await service.check(text, { projectIds });
      } catch (e) {
        res[key] = [`THROWS: ${String(e).slice(0, 200)}`];
        continue;
      }
      const bad = problems.filter((p) => p.severity !== 'info').map((p) => `${p.severity} ${p.line + 1}: ${p.message} | ${text.split('\n')[p.line]?.slice(0, 160)}`);
      if (bad.length) res[key] = bad;
    }
  }
  out[v] = { checkedFiles: checked, checkedLines: lines, problems: res };
}
await writeFile(`${B}/results/spyglass-forms.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2).slice(0, 20000));
