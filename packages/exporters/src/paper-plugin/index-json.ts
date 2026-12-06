/**
 * `msm/paper/index.json` (ADR 0134 D2, B786): what the Paper runtime registers at bootstrap. The
 * format is agreed with the runtime's reader (B783, `engine-paper`'s `IndexReader`) through one
 * shared fixture, `engine-paper/src/test/resources/index-sample.json`, copied into
 * `packages/exporters/test/fixtures/paper/index-sample.json`; both sides test against it.
 *
 * ```text
 * {
 *   "commands": [ { "aliases": [..], "arguments": [ { "max"?, "min"?, "name", "optional"?, "type" } ],
 *                   "label", "namespace", "permission",
 *                   "runs": { "function": "<ns>:<path>" } | { "signal": "<ns>:<path>" } } ],
 *   "format": 1,
 *   "games": ["msm/<ns>/paper/<path>.json", ...],
 *   "minBuild": <the target's pinned Paper build>,
 *   "mod": "<mod id>",
 *   "namespaces": ["<ns>", ...],
 *   "pack": "msm_pack"
 * }
 * ```
 *
 * Keys are written sorted (`stableStringify`). `optional` is written only when true, `min` and
 * `max` only when given. A signal names the `msm:command` it came from.
 *
 * @packageDocumentation
 */

import type { JsonObject, OutputFile } from '@msm/plugin-api';
import type { PaperCommand } from './refusals';

/** The index's path in the plugin jar. */
export const PAPER_INDEX_PATH = 'msm/paper/index.json';

/** The index format this exporter writes. */
export const PAPER_INDEX_FORMAT = 1;

/** The folder at the jar's root that holds the data pack; the server names it `<mod id>/msm_pack`. */
export const PAPER_PACK_FOLDER = 'msm_pack';

/** The namespaces the index lists: every `data/<ns>/` and `msm/<ns>/` but `minecraft`, sorted. */
export function paperNamespaces(files: readonly Pick<OutputFile, 'path'>[]): string[] {
  const out = new Set<string>();
  for (const file of files) {
    const match = /^(?:data|msm)\/([^/]+)\//.exec(file.path);
    if (match?.[1] !== undefined && match[1] !== 'minecraft') out.add(match[1]);
  }
  return [...out].sort();
}

/**
 * The index as JSON.
 *
 * @param input - The mod id, the target's pinned build, the namespaces, the commands and the games'
 *   Paper settings files.
 */
export function paperIndexJson(input: {
  mod: string;
  minBuild: number;
  namespaces: readonly string[];
  commands: readonly PaperCommand[];
  games: readonly string[];
}): JsonObject {
  return {
    commands: input.commands.map((command) => ({
      aliases: [...command.aliases],
      arguments: command.arguments.map((argument) => ({ ...argument })),
      label: command.label,
      namespace: command.namespace,
      permission: command.permission,
      runs: { ...command.runs },
    })),
    format: PAPER_INDEX_FORMAT,
    games: [...input.games],
    minBuild: input.minBuild,
    mod: input.mod,
    namespaces: [...input.namespaces],
    pack: PAPER_PACK_FOLDER,
  };
}
