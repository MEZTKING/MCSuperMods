/**
 * Minecraft's text files as lists of lines (ADR 0150 D5; B1227): `texts/splashes.txt`, the
 * title screen's yellow lines, and the other `.txt` files of `texts/` (the end poem). A change of
 * one is the whole file at Minecraft's own path in the `minecraft` namespace: the game reads only
 * the highest pack's file (verify at implementation, the spike B1223), so the change starts as a
 * copy of Minecraft's lines, which the user edits, adds to and takes from.
 *
 * Pure. The splash's look is the title screen's (`splashScale`, `SPLASH_*`): yellow, turned 20
 * degrees and pulsing, as the title screen draws it.
 *
 * @packageDocumentation
 */

import type { MinecraftEntry } from '../../../minecraft-files/catalogue';

/** The `texts/` file the title screen picks its splash from. */
export const SPLASHES_FILE = 'splashes.txt';

/** Whether `entry` is a text file the line list edits (a `.txt` file of `texts/`). */
export function isLinesFile(entry: Pick<MinecraftEntry, 'role' | 'packPath'>): boolean {
  return entry.role === 'texts' && entry.packPath.endsWith('.txt');
}

/** Whether `entry` is the splash list. */
export function isSplashes(entry: Pick<MinecraftEntry, 'packPath'>): boolean {
  return entry.packPath.endsWith(`/${SPLASHES_FILE}`);
}

/** A text file's lines (UTF-8; `\r\n` read as `\n`; the end's empty line dropped). */
export function linesOf(bytes: Uint8Array): string[] {
  const text = new TextDecoder('utf-8').decode(bytes).replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** The file of `lines`: UTF-8, one line each, ending with a new line. */
export function fileOf(lines: readonly string[]): Uint8Array {
  const text =
    lines.length === 0 ? '' : `${lines.map((line) => line.replace(/[\r\n]/g, ' ')).join('\n')}\n`;
  return new TextEncoder().encode(text);
}

/** Whether two lists of lines are the same. */
export function sameLines(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((line, index) => line === b[index]);
}

/** The lines the user added and took out against Minecraft's, for the count line. */
export function linesDiff(
  minecraft: readonly string[],
  yours: readonly string[],
): { added: number; takenOut: number } {
  const theirs = new Set(minecraft);
  const mine = new Set(yours);
  return {
    added: yours.filter((line) => !theirs.has(line)).length,
    takenOut: minecraft.filter((line) => !mine.has(line)).length,
  };
}

/** The splash's colour (the title screen's yellow). */
export const SPLASH_COLOUR = '#ffff00';

/** How far the splash is turned, in degrees (to the left). */
export const SPLASH_TURN = -20;

/**
 * The splash's size at time `ms` for a line `width` GUI pixels wide, as the title screen works it
 * out: it pulses between 1.8 and 1.7 once a second (the sine's size, at its smallest twice), and a
 * longer line is drawn smaller, so every splash takes about the same room. `ms` `null` (reduced
 * motion) gives the still size at the pulse's largest.
 */
export function splashScale(width: number, ms: number | null): number {
  const pulse =
    ms === null ? 1.8 : 1.8 - Math.abs(Math.sin(((ms % 1000) / 1000) * Math.PI * 2) * 0.1);
  return (pulse * 100) / (width + 32);
}
