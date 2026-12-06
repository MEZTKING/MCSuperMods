/**
 * **Add something to this game** (B732): the mechanics the game does not have yet, in the
 * Studio's order, each with what it adds, and roles and a lobby when the game has none. A
 * mechanic is added with the defaults most games start from, using the mod's own teams, areas,
 * kits and the game's roles where it needs them. A mechanic is offered only once its section
 * file lists it (`./offered.ts`, B741). **An island each** (B903) also writes the Skyblock starter's
 * island and its chest's loot table into the mod the first time it is added (`ownIslandChanges`),
 * in the same undo step, where the host can apply changes.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import type { ContentBundle } from '@msm/plugin-api';
import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { createItem, updateItem } from '../../../gamehub/add-game';
import { type BlocksItemsStudioHost, useBlocksItemsStudioHost } from '../../blocks-items/host';
import { Section } from '../../worldgen/parts';
import { listOf } from '../games-model';
import { At, type GameParts } from './fields';
import {
  LOBBY_DEFAULT,
  MECHANIC_WORDS,
  type MechanicType,
  mechanicContext,
  mechanicDefault,
  missingMechanics,
  ownIslandChanges,
  roleDefault,
} from './game-model';
import { MECHANIC_OFFERED } from './offered';

/**
 * **An island each** with its island (B903): the Skyblock starter built in the mod's namespace with
 * its defaults gives the island, its chest's loot table and where players stand; they and the
 * mechanic go in as one undo step. Without the host's changes, or when the starter cannot be
 * built, the mechanic alone goes in (its check then asks for an island).
 */
async function addOwnIslands(
  parts: GameParts,
  host: BlocksItemsStudioHost | null,
  index: number,
): Promise<void> {
  const { studio } = parts;
  const mechanic = mechanicDefault(
    'own_islands',
    mechanicContext(studio.project, parts.game, studio.element.id),
  );
  const alone = (): void => parts.set(['mechanics', index], mechanic);
  if (host?.applyChanges === undefined) return alone();
  try {
    const { libraryStarters } = await import('@msm/plugin-library');
    const starter = libraryStarters.find((one) => one.id === 'skyblock');
    if (starter === undefined) return alone();
    const namespace = studio.element.id.slice(0, studio.element.id.indexOf(':'));
    const values = Object.fromEntries(
      (starter.parameters ?? []).map((one) => [one.id, one.default as Json]),
    );
    const bundle = (await starter.build({
      namespace,
      projectName: studio.project.name,
      target: studio.target,
      values,
    })) as ContentBundle;
    const { things, spawn } = ownIslandChanges(studio.project, studio.element.id, bundle);
    const withSpawn = spawn === undefined ? mechanic : { ...mechanic, spawn: [...spawn] };
    const mechanics = [...listOf(parts.game.mechanics)];
    mechanics[index] = withSpawn;
    await host.applyChanges(
      [
        ...things.map((one) => createItem(one)),
        updateItem(studio.element, { ...parts.game, mechanics }),
      ],
      `Add ${MECHANIC_WORDS.own_islands.name}`,
      [],
    );
  } catch {
    alone();
  }
}

/** **Add something to this game**. */
export function AddSomething(props: { parts: GameParts }) {
  const { parts } = props;
  const missing = missingMechanics(parts.game).filter((type) => MECHANIC_OFFERED[type]);
  const count = listOf(parts.game.mechanics).length;
  const host = useBlocksItemsStudioHost();
  const add = (type: MechanicType): void => {
    if (type === 'own_islands') {
      void addOwnIslands(parts, host, count);
      return;
    }
    parts.set(
      ['mechanics', count],
      mechanicDefault(
        type,
        mechanicContext(parts.studio.project, parts.game, parts.studio.element.id),
      ),
    );
  };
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
                onClick={() => add(type)}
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
