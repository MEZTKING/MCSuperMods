/**
 * The add-ons the server check loads (`--server`, B1445): MSM's sample and the library entries the
 * floor counts (those that export with nothing left out), each exported by the real exporter as
 * pack folders with UUIDs of its own; each library entry is built in a namespace of its own
 * (`msm_l<n>`) so several share one world and each line of the server's log names one.
 *
 * @packageDocumentation
 */

import { build } from '@msm/exporters/bedrock-addon';
import { addonFromFiles, type PackFiles } from './addon.ts';
import { gather, type ProjectContent, targetAddon } from './gather.ts';
import { fitOf, libraryEntries } from './library.ts';
import { readProject, SAMPLE_FOLDER } from './sample.ts';
import { type ServerAddon, uuidsFor } from './server.ts';

/** The sample's namespace. */
const SAMPLE_NAMESPACE = 'msm_sample_bedrock';
/** A pack's header version from its manifest (`1.0.0` when it has none). */
function versionOf(files: PackFiles | undefined): readonly [number, number, number] {
  const bytes = files?.get('manifest.json');
  if (bytes === undefined) return [1, 0, 0];
  const header = (JSON.parse(new TextDecoder().decode(bytes)) as { header?: { version?: unknown } })
    .header;
  const version = header?.version;
  return Array.isArray(version) && version.length === 3
    ? (version as [number, number, number])
    : [1, 0, 0];
}

async function exported(
  key: string,
  namespace: string,
  project: ProjectContent,
  targetId: string,
): Promise<{ addon: ServerAddon; fit: ReturnType<typeof fitOf> }> {
  const target = await targetAddon(targetId);
  const uuids = uuidsFor(`${targetId} ${key}`);
  const result = build(
    (
      await gather(project, target, {
        output: 'folders',
        uuids,
      })
    ).input,
  );
  const read = addonFromFiles(result.files, target.facts);
  return {
    addon: {
      key,
      namespace,
      uuids,
      version: versionOf(read.packs.behaviour ?? read.packs.resources),
      packs: read.packs,
    },
    fit: fitOf(result),
  };
}

/** The sample and the library entries the floor counts, exported on one target. */
export async function serverAddons(
  targetId: string,
  which: { sample: boolean; library: boolean },
): Promise<ServerAddon[]> {
  const out: ServerAddon[] = [];
  if (which.sample) {
    const project = await readProject(SAMPLE_FOLDER, "MSM's own sample.");
    out.push((await exported('sample', SAMPLE_NAMESPACE, project, targetId)).addon);
  }
  if (which.library) {
    const target = await targetAddon(targetId);
    const namespaceOf = (index: number): string => `msm_l${index + 1}`;
    const entries = await libraryEntries(target, namespaceOf);
    for (const [index, entry] of entries.entries()) {
      const { addon, fit } = await exported(entry.key, namespaceOf(index), entry.project, targetId);
      if (fit === 'whole' || fit === 'changes') out.push(addon);
    }
  }
  return out;
}
