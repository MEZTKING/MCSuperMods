/**
 * **Add something to this game** (B732): the mechanics the game does not have yet, in the
 * Studio's order, each with what it adds, and roles and a lobby when the game has none. A
 * mechanic is added with the defaults most games start from, using the mod's own teams, areas,
 * kits and the game's roles where it needs them. A mechanic is offered only once its section
 * file lists it (`./offered.ts`, B741).
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { Section } from '../../worldgen/parts';
import { listOf } from '../games-model';
import { At, type GameParts } from './fields';
import {
  LOBBY_DEFAULT,
  MECHANIC_WORDS,
  mechanicContext,
  mechanicDefault,
  missingMechanics,
  roleDefault,
} from './game-model';
import { MECHANIC_OFFERED } from './offered';

/** **Add something to this game**. */
export function AddSomething(props: { parts: GameParts }) {
  const { parts } = props;
  const missing = missingMechanics(parts.game).filter((type) => MECHANIC_OFFERED[type]);
  const count = listOf(parts.game.mechanics).length;
  const extras = [
    ...(listOf(parts.game.roles).length === 0
      ? [
          {
            id: 'roles',
            name: 'Roles',
            adds: 'Players are dealt parts, such as a runner and hunters.',
            add: () => parts.set(['roles'], [roleDefault([])]),
          },
        ]
      : []),
    ...(parts.game.lobby === undefined
      ? [
          {
            id: 'lobby',
            name: 'A lobby',
            adds: 'A place where players wait before a round.',
            add: () => parts.set(['lobby'], { ...LOBBY_DEFAULT }),
          },
        ]
      : []),
  ];
  if (missing.length === 0 && extras.length === 0) return null;
  return (
    <Section
      title="Add something to this game"
      testId="game-add"
      why="Each adds a part with settings that work at once; change them after."
    >
      <At field="mechanics[].type">
        <ul className="flex flex-col gap-1.5" data-testid="game-add-list">
          {missing.map((type) => (
            <li key={type} className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={buttonClass}
                data-testid={`game-add-${type}`}
                onClick={() =>
                  parts.set(
                    ['mechanics', count],
                    mechanicDefault(type, mechanicContext(parts.studio.project, parts.game)),
                  )
                }
              >
                <Plus size={14} aria-hidden />
                {MECHANIC_WORDS[type].name}
              </button>
              <span className="text-muted text-xs">{MECHANIC_WORDS[type].adds}</span>
            </li>
          ))}
          {extras.map((extra) => (
            <li key={extra.id} className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={buttonClass}
                data-testid={`game-add-${extra.id}`}
                onClick={extra.add}
              >
                <Plus size={14} aria-hidden />
                {extra.name}
              </button>
              <span className="text-muted text-xs">{extra.adds}</span>
            </li>
          ))}
        </ul>
      </At>
    </Section>
  );
}
