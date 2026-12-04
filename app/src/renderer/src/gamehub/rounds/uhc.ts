/**
 * UHC's practice round (ADR 0132 D10; B746): Alex, Sam and Kai play in the world where they
 * stand. Alex hits Kai (no health comes back by itself, so the hearts under Kai's name stay
 * down), Kai knocks Sam out, then Alex knocks Kai out, and Alex, the last one standing, wins.
 * The single life and the healing rules are the game's own.
 */

import type { RoundFacts } from './facts';
import type { RoundScript, RoundScriptStep } from './script';

/** Whether the round is registered: `true` since B746 lists the UHC starter. */
export const UHC_ROUND_LISTED = true;

export const UHC_ROUND: RoundScript = {
  type: 'uhc',
  starter: 'uhc',
  players: ['Alex', 'Sam', 'Kai'],
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const steps: RoundScriptStep[] = [
      { at: 0, action: { do: 'join', who: 'Alex' } },
      { at: 0, action: { do: 'join', who: 'Sam', at: { near: 'Alex', dx: 4 } } },
      { at: 0, action: { do: 'join', who: 'Kai', at: { near: 'Alex', dz: 4 } } },
    ];
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    let t = facts.round.countdown * 20 + 40;
    steps.push({ at: t, action: { do: 'walk', who: 'Alex', to: { near: 'Kai', dx: 1 } } });
    t += 40;
    steps.push({
      at: t,
      action: { do: 'hit', who: 'Alex', target: 'Kai' },
      caption: 'Alex hits Kai; no health comes back by itself',
    });
    t += 40;
    steps.push({ at: t, action: { do: 'walk', who: 'Kai', to: { near: 'Sam', dx: 1 } } });
    t += 40;
    steps.push({
      at: t,
      action: { do: 'knock_out', who: 'Sam', by: 'Kai' },
      caption: 'Kai knocks Sam out',
    });
    t += 20;
    steps.push({ at: t, action: { do: 'walk', who: 'Alex', to: { near: 'Kai', dx: -1 } } });
    t += 40;
    steps.push({
      at: t,
      action: { do: 'knock_out', who: 'Kai', by: 'Alex' },
      caption: 'Alex knocks Kai out',
    });
    return steps;
  },
};
