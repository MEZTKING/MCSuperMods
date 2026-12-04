/**
 * **Healing** (ADR 0132 D2; the `healing` mechanic of batch 2, B746): whether health comes back by
 * itself while a round is played (the game rule `natural_health_regeneration`, the B740 spike's
 * K31), and whether everyone's health shows under their name and in the player list (K24). Its
 * live view draws three practice players with their health where the game shows it, and follows
 * every edit.
 *
 * @packageDocumentation
 */

import { Heart } from 'lucide-react';
import { CheckField } from '../../blocks-items/parts';
import { Section } from '../../worldgen/parts';
import { At, type MechanicProps, mechanicPointer, mechanicSetter, TakeOut } from './fields';

/** Whether the Game Studio offers the mechanic: `true` since B746. */
export const LISTED = true;

const F = 'mechanics[healing]';

/** The live view's practice players and their health (in half hearts, 20 is full). */
export const HEALING_PLAYERS: readonly (readonly [string, number])[] = [
  ['Alex', 20],
  ['Sam', 13],
  ['Kai', 6],
];

/** **Healing**. */
export function HealingSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const natural = data.natural !== false;
  const underNames = data.under_names === true;
  const inList = data.in_list === true;
  const nothing = natural && !underNames && !inList;
  return (
    <Section
      title="Healing"
      testId="game-healing"
      why="Whether health comes back by itself, and where everyone’s health shows."
      more={<TakeOut {...props} label="Take healing out of this game" />}
    >
      <At field={`${F}.natural`} pointer={mechanicPointer(props, ['natural'])}>
        <CheckField
          label="Health comes back by itself when players are fed"
          checked={natural}
          testId="game-healing-natural"
          onChange={(checked) => set(['natural'], checked)}
        />
      </At>
      <At field={`${F}.under_names`}>
        <CheckField
          label="Show everyone’s health under their name"
          checked={underNames}
          testId="game-healing-under-names"
          onChange={(checked) => set(['under_names'], checked)}
        />
      </At>
      <At field={`${F}.in_list`}>
        <CheckField
          label="Show everyone’s health in the player list"
          checked={inList}
          testId="game-healing-in-list"
          onChange={(checked) => set(['in_list'], checked)}
        />
      </At>
      <div className="flex flex-col gap-2" data-testid="game-healing-live">
        <div className="flex flex-wrap gap-3">
          {HEALING_PLAYERS.map(([name, health]) => (
            <div
              key={name}
              className="flex min-w-20 flex-col items-center gap-0.5 rounded bg-[#2c3e50] px-2 py-1 text-white text-xs"
              data-testid="game-healing-player"
            >
              <span className="rounded bg-black/40 px-1">{name}</span>
              {underNames && (
                <span className="flex items-center gap-0.5" data-testid="game-healing-under-name">
                  {health}
                  <span className="sr-only"> health</span>
                  <Heart size={10} className="fill-[#e74c3c] text-[#e74c3c]" aria-hidden />
                </span>
              )}
            </div>
          ))}
        </div>
        {inList && (
          <table className="w-fit text-xs" data-testid="game-healing-list">
            <caption className="text-muted text-left">The player list</caption>
            <tbody>
              {HEALING_PLAYERS.map(([name, health]) => (
                <tr key={name}>
                  <td className="pr-4">{name}</td>
                  <td className="flex items-center gap-0.5 text-[#e74c3c]">
                    {Array.from({ length: Math.ceil(health / 2) }, (_, n) => (
                      <Heart
                        key={n}
                        size={9}
                        className={health - n * 2 >= 2 ? 'fill-[#e74c3c]' : 'fill-[#e74c3c]/40'}
                        aria-hidden
                      />
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="text-xs" data-testid="game-healing-words">
          {natural
            ? 'Health comes back by itself when players are fed, as in normal play.'
            : 'While a round is played, health does not come back by itself: only golden apples, potions and other healing work.'}
          {nothing ? ' This part changes nothing yet: turn off healing or show health.' : ''}
        </p>
      </div>
    </Section>
  );
}
