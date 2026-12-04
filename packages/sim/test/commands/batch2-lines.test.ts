/**
 * Batch 2's game lines in Try it (B744, ADR 0132 GL15 to GL26): each form the eight batch 2
 * types write runs against the area as the game runs it.
 */
import { describe, expect, it } from 'vitest';
import { type CatalogueTarget, LocalWorldSource } from '../../src/index.js';
import { FAKE_TARGET, testFiles } from '../blocks/helpers.js';

const TARGET = {
  ...FAKE_TARGET,
  folders: {
    ...FAKE_TARGET.folders,
    data: { tags: 'tags', function: 'function', advancement: 'advancement' },
  },
} as unknown as CatalogueTarget;

function area() {
  const files = new Map<string, string>([...testFiles()]);
  files.set('data/fx/function/later.mcfunction', 'scoreboard players set #later n 1\n');
  files.set(
    'data/fx/advancement/a.json',
    JSON.stringify({
      criteria: {
        one: { trigger: 'minecraft:impossible' },
        two: { trigger: 'minecraft:impossible' },
      },
    }),
  );
  const source = new LocalWorldSource({ files, target: TARGET, seed: 1, logLimit: 100_000 });
  source.chat('/scoreboard objectives add n dummy');
  return { source, chat: (line: string) => source.chat(line) };
}

describe('batch 2 lines', () => {
  it('schedules a function in ticks', () => {
    const { source, chat } = area();
    expect(chat('/schedule function fx:later 3t').answer).toEqual([
      'Scheduled function fx:later in 3 ticks.',
    ]);
    source.tick();
    source.tick();
    expect(source.functions.state.score('#later', 'n')).toBeUndefined();
    source.tick();
    source.tick();
    expect(source.functions.state.score('#later', 'n')).toBe(1);
  });

  it('grants and revokes one criterion, and from an advancement', () => {
    const { chat } = area();
    expect(chat('/advancement grant @s only fx:a one').answer).toEqual([
      "Granted criterion 'one' of advancement [fx:a] to Player.",
    ]);
    expect(chat('/advancement revoke @s only fx:a one').result).toBe('ran');
    expect(chat('/advancement grant @s from fx:a').answer).toEqual([
      'Granted the advancement [fx:a] to Player.',
    ]);
  });

  it('sets the world border damage and warning', () => {
    const { source, chat } = area();
    expect(chat('/worldborder damage amount 2').result).toBe('ran');
    expect(chat('/worldborder damage buffer 3').result).toBe('ran');
    expect(chat('/worldborder warning distance 4').result).toBe('ran');
    expect(chat('/worldborder warning time 20').result).toBe('ran');
    const border = source.functions.state.games.border;
    // B740: the warning time counts ticks without the `s` suffix (kept here in seconds).
    expect([border.damage, border.buffer, border.warningDistance, border.warningTime]).toEqual([
      2, 3, 4, 1,
    ]);
  });

  it('fills an outline, shows titles, stores a random value and aligns', () => {
    const { source, chat } = area();
    expect(chat('/fill 1 1 1 3 3 3 test:cube outline').answer).toEqual([
      'Successfully filled 26 blocks.',
    ]);
    expect(source.world.get({ x: 2, y: 2, z: 2 })).toBeNull();
    expect(chat('/title @s title {"text":"Hi"}').answer).toEqual(['Title: Hi']);
    expect(chat('/title @s subtitle "Sub"').answer).toEqual(['Subtitle: Sub']);
    chat('/execute store result score #r n run random value 1..6');
    const rolled = source.functions.state.score('#r', 'n') ?? 0;
    expect(rolled >= 1 && rolled <= 6).toBe(true);
    chat(
      '/execute positioned 2.7 1 2.2 if block ~ ~ ~ test:cube align xz run setblock ~ ~3 ~ test:cube',
    );
    expect(source.world.get({ x: 2, y: 4, z: 2 })?.name).toBe('test:cube');
  });

  it('tests whether a position is loaded (the area is)', () => {
    const { chat } = area();
    expect(chat('/execute if loaded 2 1 2 run say yes').answer).toEqual(['[Player] yes']);
    expect(chat('/execute if loaded 500 1 2 run say no').result).toBe('error');
  });

  it('keeps a fixed number format per holder', () => {
    const { source, chat } = area();
    chat('/scoreboard players display numberformat #a n fixed "x"');
    expect(source.functions.state.holderDisplays.get('n\n#a')?.numberFormat).toBeDefined();
  });

  it('opens an inline dialog written by a macro, with its words', () => {
    const { source, chat } = area();
    chat(
      '/dialog show @s {type:"minecraft:notice",title:"Shop",body:{type:"minecraft:plain_message",contents:"You have 3 coins"}}',
    );
    expect(source.functions.state.dialog?.id).toBe('inline');
    expect(
      source.lines.some(
        (line) => line.text.includes('"Shop"') && line.text.includes('You have 3 coins'),
      ),
    ).toBe(true);
  });
});
