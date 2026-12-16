/**
 * `msm:story` lowered (B742; ADR 0132 D4, K30, GL23) on every built-in target: three
 * hand-written stories (`samples.ts`) with the pieces they name, every function line through
 * `@msm/schemas/mcfunction` with no error and no warning, every JSON file through its schema,
 * each step's own guard (K30: the parent alone does not gate), the reward and the people, and
 * `gamesGeneratedIds` against the files.
 */
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { createRegistryIndex, validateJson } from '@msm/schemas';
import { defaultFunctionUri } from '@msm/schemas/mcfunction';
import type { TargetBundle } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  gamesGeneratedIds,
  gamesKinds,
  STORY_KIND_LISTED,
  storyKind,
  storyNames,
} from '../../src/index';
import { lowerOn } from '../on-target';
import { projectIdsOf, textOf, toolsFor } from '../pieces-support';
import { madeUpWithoutDataForms, targetsWith, targetsWithout } from '../targets-with';
import { BELL, LOST_KEY, MATCH, STORY_EXTRA_IDS, STORY_PIECES, STORY_SAMPLES } from './samples';

/** Every piece and sample lowered, as the target's game reads them (converted on an older one). */
async function lowerAll(bundle: TargetBundle): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  for (const one of [...STORY_PIECES, ...STORY_SAMPLES.map((sample) => sample.element)]) {
    const kind = gamesKinds.find((entry) => entry.id === one.kind);
    if (kind === undefined) throw new Error(`no kind ${one.kind}`);
    out.push(...(await lowerOn(bundle.target, kind.lower(one, bundle.target))));
  }
  return out;
}

/** The ids of the advancements among `files`, sorted. */
function advancementIds(files: readonly OutputFile[], bundle: TargetBundle): string[] {
  const folder = bundle.target.folders.data.advancement;
  return files
    .flatMap((file) => {
      const match = new RegExp(`^data/([^/]+)/${folder}/(.+)\\.json$`).exec(file.path);
      return match === null ? [] : [`${match[1]}:${match[2]}`];
    })
    .sort();
}

const json = (files: readonly OutputFile[], path: string): JsonObject => {
  const file = files.find((one) => one.path === path);
  if (file === undefined) throw new Error(`no file ${path}`);
  return file.contents as JsonObject;
};

const lines = (files: readonly OutputFile[], path: string): string[] => {
  const file = files.find((one) => one.path === path);
  if (file === undefined) throw new Error(`no file ${path}`);
  return textOf(file)
    .split('\n')
    .filter((line) => line !== '');
};

describe('msm:story is listed', () => {
  it('is one of the plugin’s kinds', () => {
    expect(STORY_KIND_LISTED).toBe(true);
    expect(gamesKinds).toContain(storyKind);
  });
});

describe.each(
  targetsWith((target) => target.dataForms).map((bundle) => [bundle.target.id, bundle] as const),
)('msm:story lowered for %s', (_targetId, bundle) => {
  beforeAll(async () => {
    await toolsFor(bundle);
  });

  it('every function line passes the mcfunction checker with no error and no warning', async () => {
    const tools = await toolsFor(bundle);
    const all = await lowerAll(bundle);
    const folders = bundle.target.folders.data;
    const projectIds = projectIdsOf(all, folders, {
      ...STORY_EXTRA_IDS,
      advancement: advancementIds(all, bundle),
    });
    const found: string[] = [];
    let count = 0;
    for (const file of all.filter((entry) => entry.language === 'mcfunction')) {
      const match = /^data\/([^/]+)\/[^/]+\/(.+)\.mcfunction$/.exec(file.path);
      const [, namespace, path] = match as unknown as [string, string, string];
      count += textOf(file)
        .split('\n')
        .filter((line) => line.trim() !== '').length;
      const problems = await tools.mcfunction.check(textOf(file), {
        uri: defaultFunctionUri(namespace, path, folders.function),
        projectIds,
      });
      for (const problem of problems) {
        if (problem.severity === 'error' || problem.severity === 'warning') {
          found.push(`${file.path}:${problem.line + 1} ${problem.severity} ${problem.message}`);
        }
      }
    }
    expect(found).toEqual([]);
    expect(count).toBeGreaterThan(40);
  }, 180_000);

  it('every JSON file passes its schema with no error and no unknown id', async () => {
    const tools = await toolsFor(bundle);
    const all = await lowerAll(bundle);
    // The project's own advancements (the steps' parents and guards) and the ids the samples
    // name, over vanilla's.
    const registries = createRegistryIndex({
      vanilla: tools.vanilla,
      project: {
        ...projectIdsOf(all, bundle.target.folders.data, STORY_EXTRA_IDS),
        advancement: advancementIds(all, bundle),
      },
    });
    for (const file of all.filter((entry) => entry.language === undefined)) {
      expect(file.schema, file.path).toBeDefined();
      const problems = validateJson(
        file.contents as Json,
        tools.schemas.resolveSchemaRef(file.schema as string),
        { registries },
      ).filter((problem) => problem.severity === 'error' || problem.code === 'schema.unknown-id');
      expect(problems, file.path).toEqual([]);
    }
  });

  it('writes each path once, but for tags that merge, all in the data pack', async () => {
    const seen = new Map<string, OutputFile[]>();
    for (const file of await lowerAll(bundle)) {
      expect(file.layer).toBe('datapack');
      seen.set(file.path, [...(seen.get(file.path) ?? []), file]);
    }
    for (const [path, files] of seen) {
      if (files.length > 1)
        expect(
          files.every((file) => file.merge === 'tag'),
          path,
        ).toBe(true);
    }
  });

  it('lowers the tab’s root, granted by the start and placing the people once', async () => {
    const files = await storyKind.lower(LOST_KEY, bundle.target);
    const adv = bundle.target.folders.data.advancement;
    const fn = bundle.target.folders.data.function;
    const root = json(files, `data/demo/${adv}/msm_games/story/lost_key/root.json`);
    expect(root.criteria).toEqual({ start: { trigger: 'minecraft:impossible' } });
    expect(root.display).toMatchObject({
      title: 'The lost key',
      background: 'minecraft:gui/advancements/backgrounds/stone',
      show_toast: false,
      announce_to_chat: false,
    });
    expect(root.parent).toBeUndefined();
    expect(lines(files, `data/demo/${fn}/msm_games/story/lost_key/start.mcfunction`)).toEqual([
      'advancement grant @s only demo:msm_games/story/lost_key/root start',
    ]);
    const started = lines(files, `data/demo/${fn}/msm_games/story/lost_key/started.mcfunction`);
    expect(started.slice(0, 3)).toEqual([
      'scoreboard players add #people demo.story.lost_key 0',
      'execute if score #people demo.story.lost_key matches 0 run function demo:msm_games/story/lost_key/place_people',
      'scoreboard players set #people demo.story.lost_key 1',
    ]);
    const people = lines(files, `data/demo/${fn}/msm_games/story/lost_key/place_people.mcfunction`);
    expect(people[0]).toBe('kill @e[tag=demo.story.lost_key]');
    expect(people[1]).toContain(
      'summon minecraft:villager 4.5 64 4.5 {Tags:["demo.story.lost_key","demo.story.lost_key.anna"],NoAI:1b,Silent:1b,Invulnerable:1b,PersistenceRequired:1b',
    );
    expect(people[2]).toContain(
      'summon minecraft:interaction 4.5 64 4.5 {Tags:["demo.story.lost_key","demo.story.lost_key.anna"],response:1b,width:1.0f,height:2.0f}',
    );
    // The signpost has no look: only the place a player talks to.
    expect(people.filter((line) => line.includes('lost_key.post'))).toHaveLength(1);
  });

  it('gives every step its own guard: the parent alone does not gate (K30)', async () => {
    const files = await storyKind.lower(LOST_KEY, bundle.target);
    const adv = bundle.target.folders.data.advancement;
    const fn = bundle.target.folders.data.function;
    const names = storyNames(LOST_KEY.id);
    const talk = json(files, `data/demo/${adv}/msm_games/story/lost_key/step/talk_to_anna.json`);
    expect(talk.parent).toBe(names.root);
    const criterion = (talk.criteria as JsonObject).talks_to as JsonObject;
    expect(JSON.stringify(criterion.conditions)).toContain(`"advancements":{"${names.root}":true}`);
    expect(JSON.stringify(criterion.conditions)).toContain(
      '{Tags:[\\"demo.story.lost_key.anna\\"]}',
    );
    const back = json(files, `data/demo/${adv}/msm_games/story/lost_key/step/back_to_anna.json`);
    expect(back.parent).toBe(names.step('beat_the_guard'));
    expect(JSON.stringify(back.criteria)).toContain(`"${names.step('beat_the_guard')}":true`);
    const tick = lines(files, `data/demo/${fn}/msm_games/story/lost_key/tick.mcfunction`);
    expect(tick).toContain(
      `execute as @a[tag=demo.area.tower,advancements={${names.step('talk_to_anna')}=true,${names.step('climb_the_tower')}=false}] run advancement grant @s only ${names.step('climb_the_tower')} enters_area`,
    );
    expect(tick).toContain(
      `execute as @a[advancements={${names.step('climb_the_tower')}=true,${names.step('find_the_key')}=false}] run execute if items entity @s container.* minecraft:tripwire_hook[minecraft:custom_data~{lost_key:1b}] run advancement grant @s only ${names.step('find_the_key')} has_item`,
    );
    const killed = lines(
      files,
      `data/demo/${fn}/msm_games/story/lost_key/step/beat_the_guard/killed.mcfunction`,
    );
    expect(killed).toEqual([
      `advancement revoke @s only ${names.kill('beat_the_guard')}`,
      `execute if entity @s[advancements={${names.step('find_the_key')}=true,${names.step('beat_the_guard')}=false}] run scoreboard players add @s demo.story.lost_key.beat_the_guard 1`,
      `execute if score @s demo.story.lost_key.beat_the_guard matches 3.. run advancement grant @s only ${names.step('beat_the_guard')} defeats`,
    ]);
  });

  it('writes the steps’ display and rewards as the steps say', async () => {
    const files = await storyKind.lower(LOST_KEY, bundle.target);
    const adv = bundle.target.folders.data.advancement;
    const fn = bundle.target.folders.data.function;
    const find = json(files, `data/demo/${adv}/msm_games/story/lost_key/step/find_the_key.json`);
    expect(find.display).toMatchObject({
      hidden: true,
      show_toast: true,
      announce_to_chat: false,
      icon: { id: 'minecraft:tripwire_hook' },
    });
    const beat = json(files, `data/demo/${adv}/msm_games/story/lost_key/step/beat_the_guard.json`);
    expect(beat.rewards).toEqual({
      experience: 50,
      loot: ['minecraft:chests/simple_dungeon'],
      function: 'demo:msm_games/story/lost_key/step/beat_the_guard/done',
    });
    expect(
      lines(files, `data/demo/${fn}/msm_games/story/lost_key/step/back_to_anna/done.mcfunction`),
    ).toEqual([
      'dialog show @s demo:thanks',
      'give @s minecraft:emerald 3',
      'function demo:story_end',
    ]);
    expect(
      lines(files, `data/demo/${fn}/msm_games/story/lost_key/step/climb_the_tower/done.mcfunction`),
    ).toEqual(['tp @s 10 80 10', 'function demo:msm_games/timer/clock/start']);
    const talk = lines(
      files,
      `data/demo/${fn}/msm_games/story/lost_key/person/anna/talk.mcfunction`,
    );
    expect(talk[0]).toBe('advancement revoke @s only demo:msm_games/story/lost_key/person/anna');
    expect(talk[1]).toBe(
      'dialog show @s {type:"minecraft:notice",title:"Anna",body:[{type:"minecraft:plain_message",contents:"I lost my key in the tower."},{type:"minecraft:plain_message",contents:"Can you find it?"}]}',
    );
  });

  it('starts at the first join, gives a first given step at the start and waits for another step', async () => {
    const files = await storyKind.lower(BELL, bundle.target);
    const adv = bundle.target.folders.data.advancement;
    const fn = bundle.target.folders.data.function;
    const names = storyNames(BELL.id);
    const join = json(files, `data/demo/${adv}/msm_games/story/quests/bell/first_join.json`);
    expect(join.rewards).toEqual({ function: names.fn('start') });
    expect(join.display).toBeUndefined();
    const started = lines(files, `data/demo/${fn}/msm_games/story/quests/bell/started.mcfunction`);
    expect(started.at(-1)).toBe(`function ${names.fn('step/welcome/give')}`);
    expect(
      lines(files, `data/demo/${fn}/msm_games/story/quests/bell/step/welcome/give.mcfunction`),
    ).toEqual([
      `execute if entity @s[advancements={${names.root}=true}] run advancement grant @s only ${names.step('welcome')} given`,
    ]);
    const tick = lines(files, `data/demo/${fn}/msm_games/story/quests/bell/tick.mcfunction`);
    expect(tick).toEqual([
      `execute as @a[advancements={${names.step('meet_the_ringer')}=true,${names.step('ring')}=true,${names.step('done')}=false}] run advancement grant @s only ${names.step('done')} finishes_step`,
    ]);
    const done = json(files, `data/demo/${adv}/msm_games/story/quests/bell/step/done.json`);
    expect(done.display).toMatchObject({ announce_to_chat: true });
    expect(done.rewards).toEqual({ experience: 10 });
    const people = lines(
      files,
      `data/demo/${fn}/msm_games/story/quests/bell/place_people.mcfunction`,
    );
    expect(people[1]).toContain('summon minecraft:pillager -2.5 70 2.5');
  });

  it('starts with the game’s round, starts again and counts one kill without a score', async () => {
    const files = await storyKind.lower(MATCH, bundle.target);
    const fn = bundle.target.folders.data.function;
    const names = storyNames(MATCH.id);
    const tick = lines(files, `data/demo/${fn}/msm_games/story/match/tick.mcfunction`);
    expect(tick[0]).toBe(
      `execute as @a[scores={demo.msm_game=1..},advancements={${names.root}=false}] run function ${names.fn('start')}`,
    );
    expect(lines(files, `data/demo/${fn}/msm_games/story/match/restart.mcfunction`)).toEqual([
      `advancement revoke @s from ${names.root}`,
      `function ${names.fn('start')}`,
    ]);
    expect(
      lines(files, `data/demo/${fn}/msm_games/story/match/step/first_blood/killed.mcfunction`),
    ).toEqual([
      `advancement revoke @s only ${names.kill('first_blood')}`,
      `execute if entity @s[advancements={${names.root}=true}] run advancement grant @s only ${names.step('first_blood')} defeats`,
    ]);
    expect(files.some((file) => file.path.endsWith('place_people.mcfunction'))).toBe(false);
  });

  it.each(STORY_SAMPLES.map((sample) => [sample.name, sample] as const))(
    'gamesGeneratedIds lists every id %s defines and no other',
    async (_name, sample) => {
      const files = await storyKind.lower(sample.element, bundle.target);
      const folders = bundle.target.folders.data;
      const ids = projectIdsOf(files, folders);
      const advancements = advancementIds(files, bundle);
      const generated = gamesGeneratedIds(sample.element);
      expect(generated.function).toEqual(ids.function);
      expect(generated['tag/function'] ?? []).toEqual(ids['tag/function'] ?? []);
      expect(generated.objective ?? []).toEqual(ids.objective ?? []);
      expect(generated.advancement).toEqual(advancements);
    },
  );
});

describe.each(
  [...targetsWithout((target) => target.dataForms), madeUpWithoutDataForms()].map(
    (bundle) => [bundle.target.id, bundle] as const,
  ),
)('msm:story on %s without data forms (ADR 0158 D9; made up since B1398)', (_targetId, bundle) => {
  it.each(STORY_SAMPLES.map((sample) => [sample.name, sample] as const))(
    '%s is refused in words',
    async (_name, sample) => {
      await expect(
        Promise.resolve().then(() => storyKind.lower(sample.element, bundle.target)),
      ).rejects.toThrow(
        /has no data form "[a-z_]+" \(plugin API 1\.33\.0\), so stories cannot be lowered for it/,
      );
    },
  );
});
