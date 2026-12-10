/**
 * MSM's own made-up functions for the performance check's tests (B1289): a target shape with
 * the folders the reading needs, and files from a plain list of paths and texts.
 */
import type { SimFiles } from '../../src/index.js';
import type { PerfTarget } from '../../src/perf/read.js';

/** Folders as the targets name them, with no game rule defaults (a target without them). */
export const NO_DEFAULTS: PerfTarget = {
  folders: {
    data: {
      function: 'function',
      tags: 'tags',
      advancement: 'advancement',
      enchantment: 'enchantment',
      dialog: 'dialog',
    },
  },
};

/** The same folders with the game's limits as a target gives them. */
export const WITH_DEFAULTS: PerfTarget = {
  ...NO_DEFAULTS,
  gameRules: {
    defaults: { max_block_modifications: 32_768, max_command_sequence_length: 65_536 },
  },
};

/** Lowered files: `ns:path` keys become function files, other keys are paths as given. */
export function files(entries: Readonly<Record<string, string | object>>): SimFiles {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(entries)) {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    if (key.includes('/')) out.set(key, text);
    else {
      const [ns, path] = key.split(':') as [string, string];
      out.set(`data/${ns}/function/${path}.mcfunction`, text);
    }
  }
  return out;
}

/** The function tag file of `#ns:path`. */
export const tag = (id: string): string => {
  const [ns, path] = id.split(':') as [string, string];
  return `data/${ns}/tags/function/${path}.json`;
};

/** `#minecraft:tick` and `#minecraft:load` with these members. */
export const ticks = (...values: string[]): Record<string, object> => ({
  [tag('minecraft:tick')]: { values },
});
export const loads = (...values: string[]): Record<string, object> => ({
  [tag('minecraft:load')]: { values },
});
