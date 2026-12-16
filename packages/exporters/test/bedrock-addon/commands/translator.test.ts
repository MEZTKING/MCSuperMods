/**
 * The command translator (ADR 0155 D13 and A10, B1309): each form row of the command table
 * carried with its expected Bedrock line, on both targets; what is not carried and why; whole
 * functions only, the first three lines that do not carry named; a function that runs one that
 * does not go is left out too.
 */
import { defaultTargetId } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { translateFunction } from '../../../src/bedrock-addon/parts/commands/index';
import { bedrockTargets } from '../../targets-with';
import { EXAMPLES } from './examples';
import { functionElement, inputOf, settingOf, translate } from './support';

const TARGETS = bedrockTargets().map((bundle) => bundle.target.id);

/** A line that does not carry: its reason and words. */
async function notCarried(
  line: string,
  id = defaultTargetId,
): Promise<{ reason: string; words: string }> {
  const out = translate(await settingOf(id), line);
  if ('text' in out) throw new Error(`carried: ${out.text}`);
  return out;
}

/** A project of functions, each translated as the assembler asks. */
async function project(
  functions: Readonly<Record<string, readonly string[]>>,
): Promise<Record<string, ReturnType<typeof translateFunction>>> {
  const setting = await settingOf();
  const elements = Object.entries(functions).map(([id, lines]) => functionElement(id, lines));
  const input = await inputOf(setting, elements);
  return Object.fromEntries(
    elements.map((element) => [
      element.id,
      translateFunction((element.data as { lines: string[] }).lines, input, {
        path: element.id,
        resolve: setting.resolve,
      }),
    ]),
  );
}

describe('the form rows (ADR 0155 D13)', () => {
  it('has an example for every form row of both targets', async () => {
    for (const id of TARGETS) {
      const { facts } = await settingOf(id);
      const forms = facts.commands.rows.filter(
        (row) => row.bedrock !== null && row.java.includes(' '),
      );
      expect(forms.map((row) => row.java).sort()).toEqual(Object.keys(EXAMPLES).sort());
    }
  });

  it.each(
    TARGETS.flatMap((id) =>
      Object.entries(EXAMPLES).map(([row, [java, bedrock]]) => [id, row, java, bedrock]),
    ),
  )('%s: %s', async (id, _row, java, bedrock) => {
    expect(translate(await settingOf(id), java)).toEqual({ text: bedrock });
  });
});

describe('the rewrites (ADR 0155 A10)', () => {
  it('writes an item with no data value by its name alone', async () => {
    expect(translate(await settingOf(), 'give @s minecraft:cobweb')).toEqual({
      text: 'give @s web',
    });
  });

  it('clears any data value of an item whose Bedrock name has no others', async () => {
    expect(translate(await settingOf(), 'clear @a stone')).toEqual({ text: 'clear @a stone -1' });
  });

  it('writes the default of an optional slot Bedrock needs', async () => {
    expect(translate(await settingOf(), 'effect clear')).toEqual({ text: 'effect @s clear' });
  });

  it('places a bare block in the state Java gives it, its states written out', async () => {
    const out = translate(await settingOf(), 'setblock 0 64 0 oak_stairs');
    expect(out).toEqual({
      text: 'setblock 0 64 0 oak_stairs ["minecraft:corner"="none","upside_down_bit"=false,"weirdo_direction"=3]',
    });
  });

  it('reads a property at its default as Java does', async () => {
    const setting = await settingOf();
    expect(translate(setting, 'setblock 0 64 0 oak_stairs[facing=north,half=top]')).toEqual(
      translate(setting, 'setblock 0 64 0 oak_stairs[half=top]'),
    );
  });

  it('keeps a selector argument Bedrock has under its own name', async () => {
    expect(
      translate(
        await settingOf(),
        'kill @e[x=0,y=64,z=0,dx=5,dy=5,dz=5,level=2..,gamemode=!creative,x_rotation=-90..0,scores={a=1..},name="Bob",limit=3,sort=furthest]',
      ),
    ).toEqual({
      text: 'kill @e[x=0,y=64,z=0,dx=5,dy=5,dz=5,lm=2,m=!creative,rxm=-90,rx=0,scores={a=1..},name="Bob",c=-3]',
    });
  });

  it('writes plain words, a selector and the named colours and styles as rawtext', async () => {
    const out = translate(
      await settingOf(),
      'tellraw @a ["",{"text":"Winner: ","color":"green","bold":true},{"selector":"@p[distance=..3]"},"!"]',
    );
    expect(out).toEqual({
      text: 'tellraw @a {"rawtext":[{"text":"§a§lWinner: §r"},{"selector":"@p[r=3]"},{"text":"!"}]}',
    });
  });

  it("plays a project sound by its Bedrock name, without Java's source", async () => {
    const setting = await settingOf();
    expect(translate(setting, 'playsound demo:boar.grunt')).toEqual({
      text: 'playsound demo.boar.grunt @s',
    });
    expect(translate(setting, 'playsound demo:golem/hum master')).toEqual({
      text: 'playsound demo.golem.hum @s',
    });
    expect(translate(setting, 'playsound demo:golem/hum record @p 1 64 -3 1')).toEqual({
      text: 'playsound demo.golem.hum @p 1 64 -3 1',
    });
  });

  it('joins a line that ends with a backslash to the next, and keeps comments', async () => {
    const out = await project({ 'demo:a': ['# Start', 'say one \\', '  two', ''] });
    expect(out['demo:a']).toEqual({ lines: ['# Start', 'say one two', ''] });
  });
});

describe('what is not carried (ADR 0155 D13, A10)', () => {
  it('leaves out a macro line, and the function with it', async () => {
    const out = await project({ 'demo:m': ['say hi', '$say $(name)'] });
    expect(out['demo:m']).toEqual({
      leftOut: [{ line: 2, reason: 'macro', words: 'Bedrock has no macro lines.' }],
    });
  });

  it('refuses an NBT argument', async () => {
    expect(await notCarried('summon minecraft:pig ~ ~ ~ {NoAI:1b}')).toEqual({
      reason: 'no-command',
      words: "Bedrock's commands take no NBT data.",
    });
  });

  it('refuses item components', async () => {
    expect(await notCarried('give @s minecraft:diamond_sword[damage=5]')).toEqual({
      reason: 'no-command',
      words: "Bedrock's commands take no item components or NBT data.",
    });
  });

  it('refuses a tellraw with a click event', async () => {
    expect(
      await notCarried(
        'tellraw @a {"text":"Click","click_event":{"action":"run_command","command":"/say hi"}}',
      ),
    ).toEqual({ reason: 'no-command', words: "Bedrock's text has no click or hover actions." });
  });

  it('refuses text Bedrock cannot underline', async () => {
    expect(await notCarried('tellraw @a {"text":"Hi","underlined":true}')).toEqual({
      reason: 'formatting',
      words: "Bedrock's text has no underline or strikethrough.",
    });
  });

  it('refuses a selector argument Bedrock lacks', async () => {
    expect(await notCarried('kill @e[nbt={OnGround:1b}]')).toEqual({
      reason: 'no-command',
      words: "Bedrock's target selectors have no nbt.",
    });
  });

  it('names a root Bedrock lacks', async () => {
    expect(await notCarried('team add red')).toEqual({
      reason: 'no-command',
      words: 'Bedrock has no /team command.',
    });
  });

  it("names a part of /execute Bedrock lacks (A10's store, on, summon, data, predicate)", async () => {
    for (const [line, part] of [
      ['execute store result score @s x run say hi', 'store'],
      ['execute on attacker run say hi', 'on'],
      ['execute summon minecraft:pig run say hi', 'summon'],
      ['execute if data storage demo:s a run say hi', 'if data'],
      ['execute as @a unless predicate demo:p run say hi', 'unless predicate'],
    ]) {
      expect(await notCarried(line as string)).toEqual({
        reason: 'no-command',
        words: `Bedrock's /execute has no "${part}".`,
      });
    }
  });

  it('leaves place template out: no row turns it into /structure load', async () => {
    expect(await notCarried('place template demo:house 0 64 0')).toEqual({
      reason: 'no-command',
      words: `Bedrock's /place has no "template".`,
    });
  });

  it('names a use of a root Bedrock has in other forms', async () => {
    expect(await notCarried('scoreboard players get @s x')).toEqual({
      reason: 'no-command',
      words: 'This use of /scoreboard has no Bedrock form.',
    });
  });

  it('refuses a function tag', async () => {
    expect(await notCarried('function #demo:all')).toEqual({
      reason: 'no-twin',
      words: 'Bedrock has no function tags.',
    });
  });

  it("leaves out Minecraft's own sounds, not checked yet, and a volume above 1", async () => {
    expect(await notCarried('playsound minecraft:entity.pig.ambient neutral @a')).toEqual({
      reason: 'not-checked',
      words:
        "MSM has not checked Bedrock's name for Minecraft's sound minecraft:entity.pig.ambient yet.",
    });
    expect(await notCarried('playsound demo:boom block @a ~ ~ ~ 4')).toEqual({
      reason: 'no-command',
      words: "Bedrock's /playsound takes a volume from 0 to 1.",
    });
  });

  it('refuses a block only a later Bedrock has (on the snapshot target)', async () => {
    const late = await Promise.all(TARGETS.map(async (id) => [id, await settingOf(id)] as const));
    const found = late.find(([, one]) => one.facts.notInPairedVersion.blocks.length > 0);
    expect(found).toBeDefined();
    const [id, { facts }] = found as (typeof late)[number];
    const block = facts.notInPairedVersion.blocks[0] as string;
    expect((await notCarried(`setblock ~ ~ ~ ${block}`, id)).reason).toBe('not-in-paired-version');
  });
});

describe('whole functions only (ADR 0155 D13, vetoable default 3)', () => {
  it('leaves out a function with one bad line, naming that line', async () => {
    const out = await project({ 'demo:f': ['say one', 'team add red', 'say three'] });
    expect(out['demo:f']).toEqual({
      leftOut: [{ line: 2, reason: 'no-command', words: 'Bedrock has no /team command.' }],
    });
  });

  it('names the first three lines that do not carry', async () => {
    const out = await project({ 'demo:f': ['team a', 'team b', 'say ok', 'team c', 'team d'] });
    const left = out['demo:f'] as { leftOut: readonly { line: number }[] };
    expect(left.leftOut.map((one) => one.line)).toEqual([1, 2, 4]);
  });

  it('leaves out a function that runs one that does not go, through every caller', async () => {
    const out = await project({
      'demo:top': ['say top', 'function demo:middle'],
      'demo:middle': ['schedule function demo:bottom 1t'],
      'demo:bottom': ['data merge entity @s {}'],
      'demo:fine': ['function demo:other'],
      'demo:other': ['say fine'],
    });
    expect(out['demo:other']).toEqual({ lines: ['say fine'] });
    expect(out['demo:fine']).toEqual({ lines: ['function demo/other'] });
    expect(out['demo:middle']).toEqual({
      leftOut: [
        {
          line: 1,
          reason: 'missing-name',
          words: 'It runs a function that does not go to Bedrock.',
        },
      ],
    });
    expect(out['demo:top']).toEqual({
      leftOut: [
        {
          line: 2,
          reason: 'missing-name',
          words: 'It runs a function that does not go to Bedrock.',
        },
      ],
    });
  });

  it('leaves out a function that runs one the add-on does not have', async () => {
    const out = await project({
      'demo:a': ['function demo:gone'],
      'demo:b': ['function minecraft:x'],
      'minecraft:x': ['say x'],
    });
    for (const id of ['demo:a', 'demo:b']) {
      expect(out[id]).toEqual({
        leftOut: [
          {
            line: 1,
            reason: 'missing-name',
            words: 'It runs a function the add-on does not have.',
          },
        ],
      });
    }
  });

  it('carries functions that run each other', async () => {
    const out = await project({
      'demo:ping': ['function demo:pong'],
      'demo:pong': ['execute if entity @a run function demo:ping'],
    });
    expect(out['demo:ping']).toEqual({ lines: ['function demo/pong'] });
    expect(out['demo:pong']).toEqual({ lines: ['execute if entity @a run function demo/ping'] });
  });
});
