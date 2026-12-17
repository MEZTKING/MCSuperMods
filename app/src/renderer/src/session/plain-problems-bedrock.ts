/**
 * The plain words of **Export for Bedrock…** (ADR 0155 D10; B1317): one sentence for each
 * `bedrock.*` problem code of `@msm/exporters` (B1303), and one for each reason a part is left
 * out or changed on the way (`BedrockLeftOutReason`, the closed list of the plugin API): the
 * host's sentence beside the lowering's own. No ids or paths: the thing is named by its display
 * name, and the problem's message stays under Show details. A chunk of its own, merged into
 * `PLAIN_PROBLEMS` by `plain-problems.ts` once that module loads, so it stays out of the first
 * paint (ADR 0126 D4). With them, the words of a mod made for Bedrock's own two codes (ADR 0160
 * D3): `bedrock.left-out` and `bedrock.identifier`, whose messages are already plain sentences.
 *
 * @packageDocumentation
 */

import type { BedrockLeftOut, BedrockLeftOutReason } from '@msm/plugin-api';
import { entry, type PlainProblemEntry } from './plain-problems';

/** The entries of the Bedrock export's problems, keyed by problem code. */
export const BEDROCK_PLAIN_PROBLEMS: Readonly<Record<string, PlainProblemEntry>> = {
  'bedrock.no-facts': entry(
    () =>
      'MCSuperMods cannot make a Bedrock add-on for this version of Minecraft. Move your mod to a version that has one.',
  ),
  'bedrock.part-failed': entry(
    () =>
      'Part of the Bedrock add-on (its pictures, words, sounds or structures) could not be written, so what it holds is left out. Export again.',
  ),
  'bedrock.unsafe-path': entry(
    (t) => `${t} could not be placed in the Bedrock add-on, so it is left out.`,
  ),
  'bedrock.path-conflict': entry(
    () =>
      'Two parts of the Bedrock add-on wrote the same file, so only the first is kept. A picture or sound may be missing on Bedrock.',
  ),
  'bedrock.icon-unreadable': entry(
    (t) =>
      `The pack picture of ${t} could not be read, so both Bedrock packs show MCSuperMods' own icon.`,
  ),
  'bedrock.nothing-goes': entry(
    (t) =>
      `Nothing in ${t} goes to Bedrock yet, so the add-on holds only its two empty packs. Left out says why for each thing.`,
  ),
  // A mod made for Bedrock (ADR 0160 D3, B1436): the message is the sentence, made by
  // `bedrock-project/notes.ts` from the plan's own words.
  'bedrock.left-out': { own: true, words: (t) => `Bedrock leaves out part of ${t}.` },
  'bedrock.identifier': {
    own: true,
    words: (t) => `The name of ${t} does not keep to Bedrock's rules.`,
  },
};

/** One sentence for each reason something is left out of the add-on or changed on the way. */
export const BEDROCK_REASON_WORDS: Readonly<Record<BedrockLeftOutReason, string>> = {
  'not-yet': 'MCSuperMods cannot make this for Bedrock yet.',
  'java-only': 'Only Minecraft Java has this.',
  'needs-code':
    'Bedrock makes this kind of block or item only with code, which the add-on has not.',
  'no-runtime': 'This needs the MCSuperMods mod, which Bedrock cannot run.',
  'no-component': 'Bedrock has no setting that does this.',
  'no-twin': 'Bedrock has nothing that works the same way.',
  'no-command': 'A command in it is not on Bedrock, so the whole function is left out.',
  macro: 'It has lines that fill in values as they run, which Bedrock functions cannot do.',
  'missing-name': 'It names a block, item, picture or sound that Bedrock does not have.',
  'not-in-paired-version':
    'Bedrock has this only in a newer version than the one the add-on is made for.',
  'not-checked': 'MCSuperMods has not checked this name on Bedrock yet.',
  'minecraft-content': "It changes Minecraft's own things, which a Bedrock add-on cannot do.",
  'minecraft-body': "It uses one of Minecraft's own mob bodies, which an add-on cannot borrow.",
  'identifier-clash':
    "Its name on Bedrock is the same as another thing's or one of Bedrock's own. Give it another name.",
  'identifier-changed': 'Its name had letters Bedrock does not take, so they were changed.',
  'out-of-range': 'A number in it is outside what Bedrock allows, so it was brought inside.',
  'too-large': 'It is bigger than Bedrock allows.',
  'block-state': 'Bedrock does not get this setting of the block.',
  'data-value': 'It uses an item Bedrock tells apart by a number, which this place cannot hold.',
  language: 'Bedrock does not have this language.',
  formatting: 'Bedrock cannot show some of the colours or styles of this text.',
  'structure-entity': 'Mobs and things inside a building do not go with it to Bedrock.',
  unused: 'Nothing that goes to Bedrock uses it, so it is not included.',
};

/** The sentence of a left-out line: the lowering's own words, else its reason's. */
export function bedrockLeftOutWords(line: Pick<BedrockLeftOut, 'reason' | 'words'>): string {
  return line.words.trim() === '' ? BEDROCK_REASON_WORDS[line.reason] : line.words;
}
