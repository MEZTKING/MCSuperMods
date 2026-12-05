/**
 * What a round puts back, in plain words (B883, ADR 0132 D11): read from the game's lowered
 * `hand_back` functions (the round's own and each mechanic's), "When a round ends it puts back:
 * the border, 3 game rules, health under names." An endless game hands back only when it is
 * stopped. Nothing to put back reads `null`.
 *
 * @packageDocumentation
 */

/** A lowered function as **What it is made of** reads it. */
export interface HandBackFile {
  readonly path: string;
  readonly text?: string;
}

/** The display slots a round empties, in plain words. */
const SLOT_WORDS: Readonly<Record<string, string>> = Object.freeze({
  below_name: 'health under names',
  list: 'the player list',
  sidebar: 'the sidebar',
});

/** Whether `path` is a hand-back function (`…/hand_back.mcfunction`). */
export const isHandBack = (path: string): boolean => path.endsWith('/hand_back.mcfunction');

/** The things the hand-back functions put back, in the order the line says them. */
export function handBackParts(files: readonly HandBackFile[]): string[] {
  const text = files
    .filter((file) => isHandBack(file.path))
    .map((file) => file.text ?? '')
    .join('\n');
  const parts: string[] = [];
  if (/\bworldborder /.test(text)) parts.push('the border');
  const rules = new Set([...text.matchAll(/\bgamerule (\w+)/g)].map((m) => m[1]));
  if (rules.size > 0) parts.push(rules.size === 1 ? '1 game rule' : `${rules.size} game rules`);
  const slots = new Set(
    [...text.matchAll(/\bscoreboard objectives setdisplay (\S+)/g)].map((m) => m[1] as string),
  );
  for (const slot of [...slots].sort()) parts.push(SLOT_WORDS[slot] ?? `the ${slot} display`);
  if (/\bspawnpoint /.test(text)) parts.push('spawn points');
  if (/\bkill /.test(text)) parts.push('the things it made');
  if (/\bforceload remove /.test(text)) parts.push('the chunks it kept loaded');
  return parts;
}

/** The line **What it is made of** shows, or `null` when a round puts nothing back. */
export function handBackWords(files: readonly HandBackFile[], endless: boolean): string | null {
  const parts = handBackParts(files);
  if (parts.length === 0) return null;
  const when = endless ? 'When it is stopped it puts back' : 'When a round ends it puts back';
  return `${when}: ${parts.join(', ')}.`;
}
