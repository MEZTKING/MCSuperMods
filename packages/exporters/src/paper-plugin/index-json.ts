/**
 * `msm/paper/index.json` (ADR 0134 D2, B786; format 2 by ADR 0144 D5, B1102): what the Paper
 * runtime registers at bootstrap. The format is agreed with the runtime's reader (B783 and
 * B1100, `engine-paper`'s `IndexReader`) through shared fixtures,
 * `engine-paper/src/test/resources/index-sample.json` and
 * `packages/exporters/test/fixtures/paper/index-sample.json`; both sides test against them.
 *
 * ```text
 * {
 *   "commands": [ { "aliases": [..], "arguments": [ { "max"?, "min"?, "name", "optional"?, "type" } ],
 *                   "label", "namespace", "permission",
 *                   "runs": { "function": "<ns>:<path>" } | { "signal": "<ns>:<path>" }
 *                         | { "event": { "actions": [ { "type", ... } ], "id": "<ns>:<path>" } } } ],
 *   "format": 2,
 *   "games": ["msm/<ns>/paper/<path>.json", ...],
 *   "minBuild": <the target's pinned Paper build>,
 *   "mod": "<mod id>",
 *   "namespaces": ["<ns>", ...],
 *   "pack": "msm_pack",
 *   "scripts"?: ["msm/<ns>/script/rules/<book path>.js", ...]
 * }
 * ```
 *
 * Keys are written sorted (`stableStringify`). `optional` is written only when true, `min` and
 * `max` only when given, `scripts` only when the jar carries one (in path order). A signal names
 * the `msm:command` it came from; an event's actions are the definition's own, unchanged. The
 * runtime still reads format 1 (no `scripts`, no `event`).
 *
 * @packageDocumentation
 */

import type { JsonObject, OutputFile } from '@msm/plugin-api';
import { comparePaths } from '../zip';
import type { PaperCommand } from './refusals';

/** The index's path in the plugin jar. */
export const PAPER_INDEX_PATH = 'msm/paper/index.json';

/** The index format this exporter writes. */
export const PAPER_INDEX_FORMAT = 2;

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
 * @param input - The mod id, the target's pinned build, the namespaces, the commands, the games'
 *   Paper settings files and the scripts the jar carries (their paths in the jar).
 */
export function paperIndexJson(input: {
  mod: string;
  minBuild: number;
  namespaces: readonly string[];
  commands: readonly PaperCommand[];
  games: readonly string[];
  scripts?: readonly string[];
}): JsonObject {
  const scripts = [...(input.scripts ?? [])].sort(comparePaths);
  return {
    commands: input.commands.map((command) => ({
      aliases: [...command.aliases],
      arguments: command.arguments.map((argument) => ({ ...argument })),
      label: command.label,
      namespace: command.namespace,
      permission: command.permission,
      runs: structuredClone(command.runs),
    })),
    format: PAPER_INDEX_FORMAT,
    games: [...input.games],
    minBuild: input.minBuild,
    mod: input.mod,
    namespaces: [...input.namespaces],
    pack: PAPER_PACK_FOLDER,
    ...(scripts.length === 0 ? {} : { scripts }),
  };
}
