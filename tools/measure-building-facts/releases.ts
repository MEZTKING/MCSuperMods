/**
 * The block names of every earlier release, for the measuring tool (the B1112 spike, CQ3): fetched
 * from misode/mcmeta's per-release registries at run time and never written into the repository.
 * mcmeta starts at 1.14; the names of 1.13 come from the game's own flattening tables
 * (`Flattening.java`).
 *
 * Everything downloaded here is untrusted data: parsed, checked for shape, and only ever used as
 * block names in a scratch world.
 *
 * Only erasable TypeScript syntax and `node:` imports (run under plain `node`).
 */
import { fetchGitHubFile, parseJsonStrict } from '../shared/download.ts';

/** One release older than the target, with every block name it had. */
export interface Release {
  /** The release's name, for the log only. */
  id: string;
  dataVersion: number;
  /** Block ids with their namespace, sorted. */
  names: string[];
}

/** The data version of 1.13.2, the last release before mcmeta's registries begin. */
export const LAST_1_13_DATA_VERSION = 1631;
/** The data version of 1.18: from here a release is fed as a chunk, before it as a template. */
export const FIRST_CHUNK_ROUTE_DATA_VERSION = 2860;

const NAME = /^[a-z0-9_.-]+$/;

/**
 * Every release with a data version below `targetDataVersion` that mcmeta has registries for,
 * oldest first. Fails when mcmeta cannot be reached or a file is not what the tool expects: the
 * tool never substitutes another list.
 */
export async function fetchReleases(
  targetDataVersion: number,
  log: (message: string) => void,
): Promise<Release[]> {
  const versions = parseJsonStrict(
    (await fetchGitHubFile('misode/mcmeta', 'summary', 'versions/data.json', log)).text,
    'mcmeta versions',
  );
  if (!Array.isArray(versions)) throw new Error('mcmeta versions: not a list');
  const wanted: { id: string; dataVersion: number }[] = [];
  for (const entry of versions as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { id, type, data_version: dataVersion } = entry as Record<string, unknown>;
    if (type !== 'release' || typeof id !== 'string' || typeof dataVersion !== 'number') continue;
    if (!/^[0-9.]+$/.test(id)) throw new Error(`mcmeta versions: unexpected release id ${id}`);
    if (dataVersion > LAST_1_13_DATA_VERSION && dataVersion < targetDataVersion) {
      wanted.push({ id, dataVersion });
    }
  }
  wanted.sort((a, b) => a.dataVersion - b.dataVersion);
  if (wanted.length === 0) throw new Error('mcmeta versions: no release older than the target');
  const releases: Release[] = [];
  const queue = [...wanted];
  const worker = async (): Promise<void> => {
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      const { id, dataVersion } = next;
      const file = await fetchGitHubFile(
        'misode/mcmeta',
        `${id}-registries`,
        'block/data.json',
        log,
      );
      const names = parseJsonStrict(file.text, `mcmeta ${id} blocks`);
      if (!Array.isArray(names) || names.length < 500) {
        throw new Error(`mcmeta ${id} blocks: not a list of block names`);
      }
      for (const name of names as unknown[]) {
        if (typeof name !== 'string' || !NAME.test(name)) {
          throw new Error(`mcmeta ${id} blocks: ${JSON.stringify(name)} is not a block name`);
        }
      }
      releases.push({
        id,
        dataVersion,
        names: (names as string[]).map((name) => `minecraft:${name}`).sort(),
      });
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return releases.sort((a, b) => a.dataVersion - b.dataVersion);
}
