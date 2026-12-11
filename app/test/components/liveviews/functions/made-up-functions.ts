/**
 * MSM's own made-up functions for the What runs when tests (B1249): a data pack written here, with
 * the folder names of the default target's facts (never typed), and no file of anyone else's.
 */

import type { TargetFacts } from '@msm/plugin-api';
import { defaultTargetId, targetFacts } from '@msm/targets';
import type { FunctionGraphInput } from '../../../../src/renderer/src/liveviews/functions/starters';

/** The default target's facts. */
export function facts(): TargetFacts {
  return targetFacts(defaultTargetId) as TargetFacts;
}

/** The folders the made-up pack is written in. */
export function folders(): {
  fn: string;
  tags: string;
  advancement: string;
  enchantment: string;
  dialog: string;
} {
  const data = facts().folders.data as unknown as Record<string, string>;
  return {
    fn: data.function as string,
    tags: data.tags as string,
    advancement: data.advancement as string,
    enchantment: data.enchantment as string,
    dialog: data.dialog as string,
  };
}

/** A pack being written: functions, tags and the rest by id. */
export class MadeUpPack {
  readonly files: Record<string, string> = {};
  readonly templates: Record<string, unknown> = {};

  fn(id: string, ...lines: string[]): this {
    const [ns, path] = id.split(':') as [string, string];
    this.files[`data/${ns}/${folders().fn}/${path}.mcfunction`] = lines.join('\n');
    return this;
  }

  functionTag(id: string, values: string[]): this {
    const [ns, path] = id.split(':') as [string, string];
    const { tags, fn } = folders();
    this.files[`data/${ns}/${tags}/${fn}/${path}.json`] = JSON.stringify({ values });
    return this;
  }

  json(folder: keyof ReturnType<typeof folders>, id: string, value: unknown): this {
    const [ns, path] = id.split(':') as [string, string];
    this.files[`data/${ns}/${folders()[folder]}/${path}.json`] = JSON.stringify(value);
    return this;
  }

  template(id: string, command: string): this {
    this.templates[id] = {
      block_entities: [
        { pos: [0, 0, 0], nbt: `{id:"minecraft:command_block",Command:"${command}",auto:1b}` },
      ],
    };
    return this;
  }

  input(): FunctionGraphInput {
    return { files: { ...this.files }, templates: { ...this.templates } };
  }
}

/** A pack with every starter of D9, a loop, an unreached function and a macro line. */
export function everyStarter(): MadeUpPack {
  return new MadeUpPack()
    .functionTag('minecraft:load', ['demo:setup'])
    .functionTag('minecraft:tick', ['#demo:every_tick'])
    .functionTag('demo:every_tick', ['demo:tick/main'])
    .fn('demo:setup', '# Makes the scores the game uses', 'scoreboard objectives add points dummy')
    .fn(
      'demo:tick/main',
      'execute as @a run function demo:tick/player',
      'schedule function demo:later 20t',
      'execute if score #on points matches 1 run function demo:ping',
    )
    .fn('demo:tick/player', 'say hello')
    .fn('demo:later', 'say later')
    .fn('demo:ping', 'function demo:pong')
    .fn('demo:pong', 'execute if score #on points matches 1 run function demo:ping')
    .fn('demo:reward', 'give @s minecraft:diamond 1')
    .json('advancement', 'demo:first_star', {
      criteria: { go: { trigger: 'minecraft:tick' } },
      display: { title: 'First star', description: 'x', icon: { id: 'minecraft:stone' } },
      rewards: { function: 'demo:reward' },
    })
    .fn('demo:on_hit', 'say hit')
    .json('enchantment', 'demo:spark', {
      effects: {
        'minecraft:post_attack': [
          {
            effect: { type: 'minecraft:run_function', function: 'demo:on_hit' },
            enchanted: 'attacker',
            affected: 'victim',
          },
        ],
      },
    })
    .fn('demo:pick', 'say picked')
    .json('dialog', 'demo:menu', {
      type: 'minecraft:notice',
      title: 'Menu',
      action: {
        label: 'Go',
        action: { type: 'minecraft:run_command', command: 'function demo:pick' },
      },
    })
    .fn('demo:button', 'say pressed')
    .template('demo:tower', 'function demo:button')
    .fn('demo:caller', '$function $(name)')
    .fn('demo:forgotten', 'function demo:orphan')
    .fn('demo:orphan', 'say nobody');
}
