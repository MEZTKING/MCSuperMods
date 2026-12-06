/**
 * `paper-plugin.yml` (ADR 0134 D2, B780 P4): written by the exporter, never taken from the runtime
 * jar. Exactly seven keys, in this order: `name` (the mod id: the server prefixes the plugin's
 * pack, its commands' namespace and its data folder with it), `version`, `main`, `bootstrapper`,
 * `api-version` (the target's `Target.paper.apiVersion`), `description` and `authors`.
 *
 * Every value is a double-quoted scalar (a JSON string is a valid YAML double-quoted scalar), so
 * `api-version` stays text and no name can break the file.
 *
 * @packageDocumentation
 */

/** The file's path at the jar's root. */
export const PAPER_PLUGIN_YML = 'paper-plugin.yml';

/** The Paper runtime's plugin class (`engine-paper`, B781). */
export const PAPER_MAIN_CLASS = 'dev.mcsupermods.paper.MsmPaperPlugin';

/** The Paper runtime's bootstrapper, the only place packs and commands are registered (P9). */
export const PAPER_BOOTSTRAPPER_CLASS = 'dev.mcsupermods.paper.MsmPaperBootstrap';

/** The keys written, in order (B780 P4). */
export const PAPER_PLUGIN_YML_KEYS: readonly string[] = Object.freeze([
  'name',
  'version',
  'main',
  'bootstrapper',
  'api-version',
  'description',
  'authors',
]);

/** What `paper-plugin.yml` says. */
export interface PaperPluginYml {
  name: string;
  version: string;
  apiVersion: string;
  description: string;
  authors: readonly string[];
}

const scalar = (value: string): string => JSON.stringify(value);

/**
 * The file's text: seven lines, `\n` line ends, a final newline.
 *
 * @param yml - The plugin's name, version, API version, description and authors.
 */
export function paperPluginYml(yml: PaperPluginYml): string {
  const lines = [
    `name: ${scalar(yml.name)}`,
    `version: ${scalar(yml.version)}`,
    `main: ${scalar(PAPER_MAIN_CLASS)}`,
    `bootstrapper: ${scalar(PAPER_BOOTSTRAPPER_CLASS)}`,
    `api-version: ${scalar(yml.apiVersion)}`,
    `description: ${scalar(yml.description)}`,
    `authors: [${yml.authors.map(scalar).join(', ')}]`,
  ];
  return `${lines.join('\n')}\n`;
}
