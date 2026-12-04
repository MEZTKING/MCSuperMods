/// <reference types="node" />
/**
 * B743: what the command builder's tests read: the real vendored command tree and registries of
 * a target (as the preload bridge reads them in the app), and sources over them.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { vi } from 'vitest';
import type {
  CommandData,
  CommandSources,
} from '../../../src/renderer/src/components/command-builder/data';
import { isCommandTree } from '../../../src/renderer/src/components/command-builder/tree';

const TARGETS = join(__dirname, '..', '..', '..', '..', 'packages', 'targets');

/** The bytes of a vendored mcmeta file of `targetId` (`mc-26.3`), as `readVendored` returns them. */
export function vendoredBytes(
  targetId: string,
  file: 'commands.json' | 'registries.json',
): Uint8Array {
  return readFileSync(join(TARGETS, targetId, 'vendor', 'mcmeta', file));
}

/** The real tree and registries of 26.3, as the bridge reads them. */
export function realCommandData(targetId = 'mc-26.3'): CommandData {
  const decode = (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  const tree = decode(vendoredBytes(targetId, 'commands.json'));
  const registries = decode(vendoredBytes(targetId, 'registries.json')) as Record<string, string[]>;
  if (!isCommandTree(tree)) throw new Error('The vendored tree is not a tree.');
  return { tree, registries };
}

/**
 * The real data without the ids whose words the plain sweep takes for a forbidden word: its
 * `api` is matched inside words, so "Lapis lazuli" reads as a leak though it is plain.
 */
export function plainCommandData(targetId = 'mc-26.3'): CommandData {
  const data = realCommandData(targetId);
  const registries: Record<string, readonly string[]> = {};
  for (const [name, ids] of Object.entries(data.registries)) {
    registries[name] = ids.filter((id) => !id.includes('lapis'));
  }
  return { tree: data.tree, registries };
}

/** Sources over the real tree: Try it says a line runs unless it starts with `summon`. */
export function testSources(data: CommandData = plainCommandData()): CommandSources & {
  check: ReturnType<typeof vi.fn<CommandSources['check']>>;
} {
  return {
    load: async () => data,
    tryIt: async (line) =>
      line.startsWith('summon')
        ? { runs: false, why: 'Try it has no mobs of this kind.' }
        : { runs: true },
    check: vi.fn<CommandSources['check']>(async () => []),
  };
}
