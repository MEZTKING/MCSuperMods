/**
 * **Fill it in for me** for the project's description (ADR 0152 D6): Markdown drafted from the
 * model of **What this mod does** (ADR 0151 D8): what the mod adds by group with names, how to
 * get them (its recipes and drops, as the model words them), what it changes, the world
 * generation, the Minecraft version, Fabric API when a Fabric version is sent, a credit line
 * for each brought-in pack or mod whose licence asks for one, and "Made with MCSuperMods.".
 * Pure: the model is built by the caller.
 *
 * @packageDocumentation
 */

import { licenceFamily, type PublishRoute } from '@msm/interop';
import type { SourceRecord } from '../../bring-in/source-record';
import { licenceWords } from '../licence';

/** The last line of every description draft. */
export const MADE_WITH = 'Made with MCSuperMods.';

/** A line of the page as the draft reads it (`whats-in-mod/model.ts`'s `ModLine`). */
interface ModLine {
  readonly name: string;
  readonly sentence?: string;
}

/** A group of lines (`ModGroup`). */
interface ModGroup {
  readonly label: string;
  readonly lines: readonly ModLine[];
}

/** What the draft reads of **What this mod does**'s model (`WhatsInModModel`). */
export interface DescriptionModel {
  readonly summary: string;
  readonly adds: readonly ModGroup[];
  readonly recipes: readonly ModLine[];
  readonly drops: readonly ModLine[];
  readonly changesMinecraft: readonly ModLine[];
  readonly worldgen: readonly ModGroup[];
  readonly sources: readonly SourceRecord[];
}

/** The most lines a group lists before "and N more". */
const MAX_LINES = 30;

/** What {@link descriptionDraft} reads besides the model. */
export interface DescriptionInput {
  /** The Minecraft version the mod is for. */
  mcVersion: string;
  /** The routes ticked: a Fabric mod needs Fabric API. */
  routes: readonly PublishRoute[];
}

function list(lines: readonly ModLine[], sentence = false): string {
  const shown = lines
    .slice(0, MAX_LINES)
    .map((line) =>
      sentence && line.sentence !== undefined
        ? `- **${line.name}**: ${line.sentence}`
        : `- ${line.name}`,
    );
  if (lines.length > MAX_LINES) shown.push(`- and ${lines.length - MAX_LINES} more`);
  return shown.join('\n');
}

function groups(heading: string, from: readonly ModGroup[]): string | null {
  const parts = from
    .filter((group) => group.lines.length > 0)
    .map((group) => `### ${group.label}\n\n${list(group.lines)}`);
  return parts.length === 0 ? null : `## ${heading}\n\n${parts.join('\n\n')}`;
}

/** Whether a source's licence asks for credit: every licence but public domain. */
function asksForCredit(source: SourceRecord): boolean {
  return licenceFamily(source.licence.id) !== 'public-domain';
}

function creditLine(source: SourceRecord): string {
  const by = source.authors.length === 0 ? '' : ` by ${source.authors.join(', ')}`;
  const name = source.link === undefined ? source.name : `[${source.name}](${source.link})`;
  const licence =
    source.licence.id !== undefined
      ? ` (${licenceWords(source.licence.id)})`
      : source.licence.name !== undefined
        ? ` (${source.licence.name})`
        : '';
  return `- Uses ${name}${by}${licence}.`;
}

/** The draft of the description, as Markdown; see the module comment. */
export function descriptionDraft(model: DescriptionModel, input: DescriptionInput): string {
  const empty = model.summary === 'Nothing in it yet.';
  const parts = [empty ? 'Say here what your mod adds or changes.' : model.summary];
  const adds = groups('What it adds', model.adds);
  if (adds !== null) parts.push(adds);
  const how = [...model.recipes, ...model.drops].filter((line) => line.sentence !== undefined);
  if (how.length > 0) parts.push(`## How to get them\n\n${list(how, true)}`);
  if (model.changesMinecraft.length > 0) {
    parts.push(`## What it changes in Minecraft\n\n${list(model.changesMinecraft)}`);
  }
  const worldgen = groups('World generation', model.worldgen);
  if (worldgen !== null) parts.push(worldgen);
  const needs = [`- Minecraft ${input.mcVersion}`];
  if (input.routes.includes('fabric-mod')) needs.push('- Fabric Loader and Fabric API');
  if (input.routes.includes('neoforge-mod')) needs.push('- NeoForge');
  parts.push(`## What you need\n\n${needs.join('\n')}`);
  const credits = model.sources.filter(asksForCredit).map(creditLine);
  if (credits.length > 0) parts.push(`## Credits\n\n${credits.join('\n')}`);
  parts.push(MADE_WITH);
  return `${parts.join('\n\n')}\n`;
}
