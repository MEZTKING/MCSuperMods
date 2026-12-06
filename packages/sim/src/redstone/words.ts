/**
 * The plain words of What happened for redstone (plan brief B902): a part's name ("the oak
 * door") and one line for a change a player notices (a lamp lights, a door opens, a lever is
 * switched). Dust's strength, a repeater's or comparator's `powered` and other inner states have
 * no line; the view shows them.
 *
 * @packageDocumentation
 */

import type { BlockState } from '../types.js';

/** A block's name in words, with "the" ("the redstone lamp"). */
export function partName(name: string): string {
  const id = name.includes(':') ? name.slice(name.indexOf(':') + 1) : name;
  return `the ${id.replace(/_/g, ' ')}`;
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The line for a part's change, or `undefined` when a player would not notice it. */
export function plainLine(before: BlockState | null, after: BlockState | null): string | undefined {
  if (before === null || after === null || before.name !== after.name) return undefined;
  const name = capital(partName(after.name));
  const was = before.properties;
  const now = after.properties;
  if (was.lit !== now.lit && now.lit !== undefined && !after.name.endsWith('torch')) {
    return now.lit === 'true' ? `${name} lights up.` : `${name} goes out.`;
  }
  if (was.open !== now.open && now.open !== undefined) {
    if (now.half === 'upper') return undefined;
    return now.open === 'true' ? `${name} opens.` : `${name} shuts.`;
  }
  if (after.name.endsWith('lever') && was.powered !== now.powered) {
    return now.powered === 'true' ? `${name} is switched on.` : `${name} is switched off.`;
  }
  if (after.name.endsWith('button') && was.powered !== now.powered) {
    return now.powered === 'true' ? `${name} is pressed.` : `${name} pops back up.`;
  }
  if (
    after.name.endsWith('pressure_plate') &&
    (was.powered !== now.powered || (was.power === '0') !== (now.power === '0'))
  ) {
    const pressed = now.powered === 'true' || (now.power !== undefined && now.power !== '0');
    return pressed ? `${name} is pressed.` : `${name} rises.`;
  }
  if (after.name.endsWith('hopper') && was.enabled !== now.enabled) {
    return now.enabled === 'false' ? `${name} is locked.` : `${name} is unlocked.`;
  }
  return undefined;
}
