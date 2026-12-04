/**
 * What the command builder reads (B743): the target's command tree and its registries (the
 * vendored `mcmetaCommands` and `mcmetaRegistries`, through the preload's `targets.readVendored`,
 * read once per target), whether Try it runs a line (`@msm/sim`'s `lineSupport`, read only, from
 * the Function editor's gutter reader, loaded on demand) and the offline function
 * checker's problems (the platform's `mcfunction.check`, ADR 0014: Spyglass stays in main).
 *
 * The builder takes these as {@link CommandSources}, so tests pass their own.
 *
 * @packageDocumentation
 */

import type { McfunctionProblem } from '../../../../shared/platform';
import { type CommandNode, isCommandTree } from './tree';

/** The tree and the registries of one target. */
export interface CommandData {
  readonly tree: CommandNode;
  /** Vanilla ids per registry, without their namespace (`item` → `bread`, …). */
  readonly registries: Readonly<Record<string, readonly string[]>>;
}

/** Whether Try it runs a line, and why not. */
export interface TryItMark {
  readonly runs: boolean;
  readonly why?: string;
}

/** Where the builder gets what it reads. */
export interface CommandSources {
  /** The target's tree and registries, or `null` when they cannot be read. */
  load(targetId: string): Promise<CommandData | null>;
  /** Whether Try it runs `line`. */
  tryIt(line: string): Promise<TryItMark>;
  /** The offline checker's problems of `line` on `targetId` (none when there is no checker). */
  check(
    targetId: string,
    line: string,
    projectIds: Record<string, string[]>,
  ): Promise<readonly McfunctionProblem[]>;
}

const decoder = new TextDecoder();
const cache = new Map<string, Promise<CommandData | null>>();

/** The preload bridge, when there is one. */
function bridge(): Window['msm'] | undefined {
  return (
    (globalThis as { msm?: Window['msm'] }).msm ??
    (globalThis.window as Partial<Window> | undefined)?.msm
  );
}

async function readJson(
  targetId: string,
  key: 'mcmetaCommands' | 'mcmetaRegistries',
): Promise<unknown> {
  const msm = bridge();
  if (msm === undefined) throw new Error('The MSM preload bridge is missing.');
  return JSON.parse(decoder.decode(await msm.targets.readVendored(targetId, key))) as unknown;
}

async function loadFromBridge(targetId: string): Promise<CommandData | null> {
  try {
    const [tree, registries] = await Promise.all([
      readJson(targetId, 'mcmetaCommands'),
      readJson(targetId, 'mcmetaRegistries'),
    ]);
    if (!isCommandTree(tree) || typeof registries !== 'object' || registries === null) return null;
    const ids: Record<string, readonly string[]> = {};
    for (const [name, list] of Object.entries(registries)) {
      if (Array.isArray(list))
        ids[name] = list.filter((id): id is string => typeof id === 'string');
    }
    return { tree, registries: ids };
  } catch {
    return null;
  }
}

/** The sources of the app: the bridge, the simulation's reader and main's checker. */
export const APP_COMMAND_SOURCES: CommandSources = {
  load(targetId) {
    let entry = cache.get(targetId);
    if (entry === undefined) {
      entry = loadFromBridge(targetId);
      cache.set(targetId, entry);
      // A failed read is tried again next time.
      void entry.then((data) => {
        if (data === null && cache.get(targetId) === entry) cache.delete(targetId);
      });
    }
    return entry;
  },
  async tryIt(line) {
    // The Function editor's gutter reader: the same chunk, so `@msm/sim` is split only once.
    const { SIM_LINE_READER } = await import('../function-editor/line-support');
    const support = SIM_LINE_READER.support(line);
    return support.runs
      ? { runs: true }
      : { runs: false, ...(support.why === undefined ? {} : { why: support.why }) };
  },
  async check(targetId, line, projectIds) {
    const msm = bridge();
    if (msm?.mcfunction === undefined) return [];
    return msm.mcfunction.check(targetId, line, {
      uri: 'file:///msm/data/msm_command_builder/function/line.mcfunction',
      projectIds,
    });
  },
};
