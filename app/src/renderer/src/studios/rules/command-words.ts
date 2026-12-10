/**
 * A Run a command step in plain words (B1199, ADR 0148 D1): the chip and the rule's sentence say
 * what the command does ("Moves every mob and thing to whoever runs it"), the way the Command
 * blocks tab does (`components/command-builder/sentence.ts`); the command itself is edited in the
 * chip's own editor and listed in the card's More options.
 *
 * Pure: no React.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { commandSentence } from '../../components/command-builder/sentence';
import { asObject, type JsonObject } from './rules-model';

/** The step whose `command` slot holds a command line. */
export const RUN_COMMAND_STEP = 'run_command';

/** The command line of a `command` value: its text pieces joined (a reading inside is left out). */
export function commandLine(value: Json | undefined): string {
  if (typeof value === 'string') return value;
  if (!Array.isArray(value)) return '';
  return value.map((piece) => (typeof piece === 'string' ? piece : '')).join('');
}

/** What a command does, in words, without the closing full stop. */
export function commandChipWords(value: Json | undefined): string {
  return commandSentence(commandLine(value)).replace(/\.$/, '');
}

/** Every command line of the Run a command steps in `value` (at any depth), in order. */
export function commandLinesIn(value: Json | undefined): string[] {
  const out: string[] = [];
  const visit = (node: Json | undefined): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    const object = asObject(node);
    if (object === undefined) return;
    if (object.step === RUN_COMMAND_STEP && object.command !== undefined) {
      const line = commandLine(object.command);
      if (line !== '') out.push(line);
    }
    for (const child of Object.values(object)) visit(child);
  };
  visit(value);
  return out;
}

/** Marks the words of a command in a sentence, so {@link plainRuleSentence} can find them. */
const MARK = '\u0000';

/** `rule` with each Run a command step's command replaced by its marked words. */
function withCommandWords(node: Json): Json {
  if (Array.isArray(node)) return node.map(withCommandWords);
  const object = asObject(node);
  if (object === undefined) return node;
  const out: JsonObject = {};
  for (const [key, child] of Object.entries(object)) out[key] = withCommandWords(child);
  if (object.step === RUN_COMMAND_STEP && commandLine(object.command) !== '') {
    const words = commandChipWords(object.command);
    out.command = [`${MARK}${words.charAt(0).toLowerCase()}${words.slice(1)}${MARK}`];
  }
  return out;
}

/**
 * The rule's sentence with each command said in words: `sentenceOf` is the plugin's sentence
 * maker; "run the command "tp …"" reads "run a command that moves …".
 */
export function plainRuleSentence(rule: JsonObject, sentenceOf: (rule: JsonObject) => string) {
  if (commandLinesIn(rule).length === 0) return sentenceOf(rule);
  const marked = sentenceOf(withCommandWords(rule) as JsonObject);
  return marked
    .replace(new RegExp(`the command "${MARK}([^${MARK}]*)${MARK}"`, 'g'), 'a command that $1')
    .replace(new RegExp(`"${MARK}([^${MARK}]*)${MARK}"`, 'g'), 'a command that $1')
    .replaceAll(MARK, '');
}
