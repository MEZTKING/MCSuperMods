/**
 * Hide and seek's practice round (ADR 0132 D10; B748): Alex, Sam and Kai wait in the lobby; when
 * the round starts the game deals one seeker and two hiders, each hider emptied, invisible and
 * disguised. The hiders run off while the seeker is held by the head start; then the seeker walks
 * to the first hider and finds them the first way the game allows (a hit or a click on the
 * disguise, an arrow, a hit on the hider), and finds the last one the same way, or by an arrow
 * when the game allows arrows. Every hider found, the seekers win. The roles, the head start, the
 * countdown and the ways of finding are the game's own.
 */

import { mechanicOf, type RoundFacts, type WorldPos } from './facts';
import {
  numberIn,
  type PlayerRef,
  type RoundScript,
  type RoundScriptStep,
  type ScriptAction,
} from './script';

/** Whether the round is registered: `true` since B748 lists the Hide and seek starter. */
export const HIDE_AND_SEEK_ROUND_LISTED = true;

/** How far the hiders run from the lobby (blocks). */
const RUN_OFF = 6;

/** Ticks a walk of a few blocks takes, with time to stop. */
const WALK = 60;

const text = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value !== '' ? value : fallback;

/** The ways a hider is found, as the game's disguise lists them. */
function foundByOf(disguise: unknown): readonly string[] {
  const list = (disguise as { found_by?: unknown } | undefined)?.found_by;
  return Array.isArray(list) ? list.filter((one): one is string => typeof one === 'string') : [];
}

/** The thing a seeker hits or clicks to find a hider: the interaction, or a mob's own body. */
function lookOf(disguise: unknown): string {
  const data = disguise as { as?: unknown; mob?: unknown } | undefined;
  return data?.as === 'mob' ? text(data.mob, 'minecraft:interaction') : 'minecraft:interaction';
}

/** The step that finds `hider` by `seeker`, the first way the game allows, with its words. */
export function findStep(
  disguise: unknown,
  seeker: PlayerRef,
  hider: PlayerRef,
  prefer?: 'arrow',
): { readonly action: ScriptAction; readonly caption: string } {
  const ways = foundByOf(disguise);
  const look = lookOf(disguise);
  const mob = look !== 'minecraft:interaction';
  if (prefer === 'arrow' && ways.includes('arrow')) {
    return {
      action: { do: 'shoot', who: seeker, target: hider },
      caption: 'An arrow finds the last hider',
    };
  }
  if (ways.includes('hit')) {
    return {
      action: { do: 'hit_thing', who: seeker, type: look },
      caption: mob ? 'The seeker hits the mob: a hider is found' : 'The seeker hits the disguise',
    };
  }
  if (ways.includes('use') && !mob) {
    return {
      action: { do: 'use_thing', who: seeker, type: 'minecraft:interaction' },
      caption: 'The seeker clicks the disguise',
    };
  }
  if (ways.includes('arrow')) {
    return {
      action: { do: 'shoot', who: seeker, target: hider },
      caption: 'An arrow finds a hider',
    };
  }
  return {
    action: { do: 'hit', who: seeker, target: hider },
    caption: 'The seeker hits a hider',
  };
}

/** The places a headless round fits: the lobby and where the hiders run to. */
export function hideFocus(facts: RoundFacts): readonly WorldPos[] {
  const lobby = facts.lobbySpawn;
  if (lobby === undefined) return [];
  return [
    lobby,
    [lobby[0] + RUN_OFF + 1, lobby[1], lobby[2]],
    [lobby[0], lobby[1], lobby[2] - RUN_OFF - 1],
  ];
}

export const HIDE_AND_SEEK_ROUND: RoundScript = {
  type: 'hide_and_seek',
  starter: 'hide-and-seek',
  players: ['Alex', 'Sam', 'Kai'],
  focus: hideFocus,
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const disguise = mechanicOf(facts, 'disguise');
    const headStart = mechanicOf(facts, 'head_start');
    const hider = text(disguise?.role, facts.roles.at(-1) ?? 'hider');
    const seeker = text(disguise?.seeker_role, facts.roles[0] ?? 'seeker');
    const held = text(headStart?.held, '') === seeker ? numberIn(headStart, 'seconds', 0) : 0;
    const lobby = facts.lobbySpawn;
    const at = (dx: number) =>
      lobby === undefined ? {} : { at: { pos: [lobby[0] + dx, lobby[1], lobby[2]] as WorldPos } };
    const steps: RoundScriptStep[] = [
      { at: 0, action: { do: 'join', who: 'Alex', ...at(0) } },
      { at: 0, action: { do: 'join', who: 'Sam', ...at(1) } },
      { at: 0, action: { do: 'join', who: 'Kai', ...at(-1) } },
    ];
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    const playing = facts.round.countdown * 20 + 20;
    const first: PlayerRef = { role: hider, index: 0 };
    const second: PlayerRef = { role: hider, index: 1 };
    steps.push({
      at: playing + 10,
      action: { do: 'walk', who: first, to: { near: first, dx: RUN_OFF } },
      caption:
        held > 0 ? 'The hiders run off while the seeker waits' : 'The hiders run off to hide',
    });
    steps.push({
      at: playing + 10,
      action: { do: 'walk', who: second, to: { near: second, dx: 0, dz: -RUN_OFF } },
    });
    steps.push({ at: playing + 10 + WALK, action: { do: 'stop', who: first } });
    steps.push({ at: playing + 10 + WALK, action: { do: 'stop', who: second } });
    // Once the head start is over, the seeker walks to the first hider and finds them.
    let t = Math.max(playing + 10 + WALK, playing + held * 20) + 30;
    const seekerRef: PlayerRef = { role: seeker, index: 0 };
    steps.push({
      at: t,
      action: { do: 'walk', who: seekerRef, to: { near: first, dx: 1 } },
      caption: 'The seeker looks for a disguise that moved',
    });
    t += WALK;
    steps.push({ at: t, action: { do: 'stop', who: seekerRef } });
    t += 10;
    const firstFind = findStep(disguise, seekerRef, first);
    steps.push({ at: t, ...firstFind });
    // The last hider: by an arrow when the game allows arrows, else walked to and found.
    t += 30;
    const last: PlayerRef = { role: hider, index: 0 };
    if (!foundByOf(disguise).includes('arrow')) {
      steps.push({ at: t, action: { do: 'walk', who: seekerRef, to: { near: last, dx: 1 } } });
      t += WALK;
      steps.push({ at: t, action: { do: 'stop', who: seekerRef } });
      t += 10;
    }
    steps.push({ at: t, ...findStep(disguise, seekerRef, last, 'arrow') });
    return steps;
  },
};
