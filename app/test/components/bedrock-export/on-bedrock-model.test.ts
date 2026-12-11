/**
 * The On Bedrock tab's pure workings (ADR 0155 D12; B1313): the status line's three states, the
 * part view of each kind, a block's faces and its drawn cube, an item's components, a recipe's
 * slots, a loot table's pools, a function side by side, the words and sounds of a lowering, the
 * animations a mob plays, and the asker dropping a stale answer. Made-up answers only.
 */
import type { BedrockLeftOut, BedrockLowering } from '@msm/plugin-api';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  blockLook,
  componentWords,
  FULL_BLOCK,
  facePictures,
  flipbookTicks,
  fullBlockGeometry,
  functionRows,
  geometryFile,
  languageLines,
  lineWords,
  ON_BEDROCK_DEBOUNCE_MS,
  partOf,
  playedAnimations,
  poolWords,
  previewAsker,
  recipeSlots,
  soundsOf,
  statusOf,
  statusWords,
} from '../../../src/renderer/src/components/bedrock-export/on-bedrock-model';
import type { BedrockExportPreviewAnswer } from '../../../src/shared/bedrock-export';

type Answer = Extract<BedrockExportPreviewAnswer, { ok: true }>;

const lamp = { id: 'ruby_mod:ruby_lamp', kind: 'msm:block' };

function answer(
  status: 'goes' | 'changes' | 'left-out' | 'carried',
  leftOut: BedrockLeftOut[] = [],
): Answer {
  return {
    ok: true,
    element: { ...lamp, name: 'Ruby lamp', bedrockId: lamp.id, part: 'blocks', status },
    files: [],
    leftOut,
  };
}

describe('the status line', () => {
  it('says each of its states in words', () => {
    expect(statusWords(statusOf(answer('goes')))).toBe('Goes to Bedrock');
    const glow: BedrockLeftOut = {
      element: lamp,
      part: 'its glow',
      reason: 'no-component',
      words: 'Bedrock has no glow for it.',
    };
    const changes = statusOf(answer('changes', [glow]));
    expect(statusWords(changes)).toBe('Goes with changes');
    expect(changes).toEqual({ kind: 'changes', lines: [glow] });
    expect(lineWords(glow)).toBe('Its glow: Bedrock has no glow for it.');
    const whole: BedrockLeftOut = { element: lamp, reason: 'needs-code', words: 'It needs code.' };
    const left = statusOf(answer('left-out', [glow, whole]));
    expect(statusWords(left)).toBe('Left out');
    expect(left).toEqual({ kind: 'left-out', lines: [whole, glow] });
    expect(statusWords(statusOf(answer('carried')))).toBe('Goes with the things that use it');
    expect(statusOf({ ...answer('goes'), element: null })).toEqual({ kind: 'missing' });
  });

  it('gives each kind its part view', () => {
    expect(partOf('msm:block')).toBe('block');
    expect(partOf('msm:entity')).toBe('mob');
    expect(partOf('minecraft:function')).toBe('function');
    expect(partOf('minecraft:structure_template')).toBe('structure');
    expect(partOf('minecraft:tag/function')).toBe('files');
  });
});

describe('a block', () => {
  const kiln = {
    'minecraft:block': {
      components: {
        'minecraft:geometry': FULL_BLOCK,
        'minecraft:material_instances': {
          '*': { texture: 'ruby_mod:block_kiln_side' },
          up: { texture: 'ruby_mod:block_kiln_top' },
          down: 'up',
          south: { texture: 'ruby_mod:block_kiln_front' },
        },
      },
    },
  };

  it('reads each face’s picture, following an instance that names another', () => {
    const look = blockLook(kiln);
    expect(look?.geometry).toBe(FULL_BLOCK);
    expect(look?.faces).toEqual({
      up: 'ruby_mod:block_kiln_top',
      down: 'ruby_mod:block_kiln_top',
      north: 'ruby_mod:block_kiln_side',
      south: 'ruby_mod:block_kiln_front',
      east: 'ruby_mod:block_kiln_side',
      west: 'ruby_mod:block_kiln_side',
    });
    if (look === null) throw new Error('no look');
    const pictures = facePictures(look);
    expect(pictures).toEqual([
      'ruby_mod:block_kiln_top',
      'ruby_mod:block_kiln_side',
      'ruby_mod:block_kiln_front',
    ]);
    const geometry = fullBlockGeometry(look, pictures) as {
      'minecraft:geometry': {
        description: { texture_width: number };
        bones: { cubes: { uv: Record<string, { uv: number[] }> }[] }[];
      }[];
    };
    const [only] = geometry['minecraft:geometry'];
    expect(only?.description.texture_width).toBe(48);
    const uv = only?.bones[0]?.cubes[0]?.uv;
    expect(uv?.up?.uv).toEqual([0, 0]);
    expect(uv?.north?.uv).toEqual([16, 0]);
    expect(uv?.south?.uv).toEqual([32, 0]);
  });

  it('finds a geometry of its own among the files', () => {
    const geo = {
      format_version: '1.12.0',
      'minecraft:geometry': [{ description: { identifier: 'geometry.ruby_mod.table' }, bones: [] }],
    };
    const files = [
      {
        pack: 'resources' as const,
        path: 'models/blocks/table.geo.json',
        text: JSON.stringify(geo),
      },
    ];
    expect(geometryFile(files, 'geometry.ruby_mod.table')).toEqual(geo);
    expect(geometryFile(files, 'geometry.other')).toBeUndefined();
  });

  it('reads a moving picture’s frame time, one tick when unset', () => {
    expect(flipbookTicks({ animation: { frametime: 4 } })).toBe(4);
    expect(flipbookTicks({ animation: {} })).toBe(1);
  });
});

describe('items, recipes and loot', () => {
  it('says an item’s components, but its name and icon', () => {
    expect(
      componentWords({
        components: {
          'minecraft:max_stack_size': 1,
          'minecraft:icon': 'ruby_mod:item_ruby',
          'minecraft:hand_equipped': true,
          'minecraft:durability': { max_durability: 1561 },
        },
      }),
    ).toEqual(['Durability: max durability 1561', 'Hand equipped', 'Max stack size: 1']);
  });

  it('gives a recipe’s slots with Bedrock’s names, the result last', () => {
    expect(
      recipeSlots({
        'minecraft:recipe_shaped': {
          key: { R: { item: 'ruby_mod:ruby' }, S: { tag: 'minecraft:planks' } },
          result: { item: 'ruby_mod:ruby_block', count: 2 },
        },
      }),
    ).toEqual([
      { slot: 'R', name: 'ruby_mod:ruby' },
      { slot: 'S', name: '#minecraft:planks' },
      { slot: 'result', name: 'ruby_mod:ruby_block × 2' },
    ]);
    expect(
      recipeSlots({
        'minecraft:recipe_furnace': { input: 'minecraft:redstone_ore', output: 'ruby_mod:ruby' },
      }),
    ).toEqual([
      { slot: 'input', name: 'minecraft:redstone_ore' },
      { slot: 'result', name: 'ruby_mod:ruby' },
    ]);
  });

  it('says a loot table’s pools', () => {
    expect(
      poolWords({
        pools: [
          { rolls: 1, entries: [{ type: 'item', name: 'ruby_mod:ruby_lamp' }] },
          {
            rolls: { min: 1, max: 3 },
            conditions: [{ condition: 'random_chance', chance: 0.5 }],
            entries: [{ type: 'item', name: 'ruby_mod:ruby', weight: 3, functions: [{}] }],
          },
        ],
      }),
    ).toEqual([
      'Pool 1: one roll of ruby lamp.',
      'Pool 2: 1 to 3 rolls of ruby (weight 3), changed once when 1 check passes.',
    ]);
  });
});

describe('a function side by side', () => {
  const java = ['say Hello', 'give @p minecraft:diamond 1', '# a note'];

  it('marks each line goes or changed when the function goes', () => {
    const rows = functionRows(java, 'say Hello\ngive @p diamond\n# a note\n', []);
    expect(rows.map((row) => [row.java, row.bedrock, row.mark])).toEqual([
      ['say Hello', 'say Hello', 'goes'],
      ['give @p minecraft:diamond 1', 'give @p diamond', 'changed'],
      ['# a note', '# a note', 'goes'],
    ]);
  });

  it('marks the lines that do not carry when it is left out, with their reasons', () => {
    const rows = functionRows(java, undefined, [
      { element: lamp, reason: 'no-command', words: 'It does not carry.' },
      { element: lamp, part: 'line 2', reason: 'no-command', words: 'Bedrock has no form of it.' },
    ]);
    expect(rows.map((row) => [row.line, row.mark, row.words])).toEqual([
      [1, 'unchecked', undefined],
      [2, 'left-out', 'Bedrock has no form of it.'],
      [3, 'unchecked', undefined],
    ]);
  });
});

describe('words, sounds and mobs', () => {
  const lowering: BedrockLowering = {
    files: [],
    entries: [
      { kind: 'language', pack: 'resources', code: 'en_US', key: 'a', text: 'Ruby' },
      { kind: 'language', pack: 'resources', code: 'de_DE', key: 'a', text: 'Rubin' },
      {
        kind: 'sound',
        event: 'ruby_mod.boar.grunt',
        definition: { sounds: [{ name: 'assets/ruby_mod/sounds/boar/grunt.ogg' }] },
      },
    ],
    leftOut: [],
  };

  it('gives each language’s words and each sound with its first file', () => {
    expect(languageLines(lowering)).toEqual([
      { code: 'de_DE', lines: ['Rubin'] },
      { code: 'en_US', lines: ['Ruby'] },
    ]);
    expect(soundsOf(lowering)).toEqual([
      {
        event: 'ruby_mod.boar.grunt',
        files: 1,
        file: { namespace: 'ruby_mod', path: 'boar/grunt' },
      },
    ]);
  });

  it('names the walk and idle animations a mob plays', () => {
    const client = {
      'minecraft:client_entity': {
        description: {
          animations: {
            idle: 'animation.ruby_mod.boar.idle',
            walk: 'animation.ruby_mod.boar.walk',
            move: 'controller.animation.ruby_mod.boar.move',
          },
        },
      },
    };
    expect(playedAnimations(client, ['attack', 'idle', 'walk'])).toEqual(['walk', 'idle']);
    expect(playedAnimations(undefined, ['idle'])).toEqual([]);
  });
});

describe('asking main', () => {
  afterEach(() => vi.useRealTimers());

  it('asks at once, waits after an edit, and drops an answer a newer ask overtook', async () => {
    vi.useFakeTimers();
    const answers: string[] = [];
    const asker = previewAsker<string>(
      (value) => answers.push(value),
      () => {},
      () => 0,
    );
    let finishFirst: (value: string) => void = () => {};
    const first = vi.fn(() => new Promise<string>((resolve) => (finishFirst = resolve)));
    asker.ask(first);
    await vi.advanceTimersByTimeAsync(0);
    expect(first).toHaveBeenCalledOnce();

    const second = vi.fn(async () => 'second');
    asker.ask(second);
    await vi.advanceTimersByTimeAsync(ON_BEDROCK_DEBOUNCE_MS - 1);
    expect(second).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(second).toHaveBeenCalledOnce();
    finishFirst('first');
    await vi.advanceTimersByTimeAsync(0);
    expect(answers).toEqual(['second']);

    // Edits close together ask once.
    const third = vi.fn(async () => 'third');
    const fourth = vi.fn(async () => 'fourth');
    asker.ask(third);
    asker.ask(fourth);
    await vi.advanceTimersByTimeAsync(ON_BEDROCK_DEBOUNCE_MS);
    expect(third).not.toHaveBeenCalled();
    expect(answers).toEqual(['second', 'fourth']);
    asker.stop();
  });
});
