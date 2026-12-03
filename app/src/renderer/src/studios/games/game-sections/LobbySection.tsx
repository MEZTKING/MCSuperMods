/**
 * **Lobby** (B732; ADR 0132 D1): where players wait before a round (focused by the hub's Areas
 * tab at `/lobby/spawn`) and how they are put into teams; the lobby's area and a building placed
 * for it in More options. The hub's Lobby tab shows this section alone.
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { ChoiceField } from '../../entities/MobKindSection';
import { Section } from '../../worldgen/parts';
import { AREA_KIND, objectOf, STRUCTURE_KIND, textOf } from '../games-model';
import { NamedIdField } from '../pickers';
import { At, type GameParts, OwnThingField, PlaceField, RemoveButton } from './fields';
import { LOBBY_DEFAULT } from './game-model';

/** How players are put into teams, in words. */
export const LOBBY_TEAMS_LABELS: Readonly<Record<string, string>> = Object.freeze({
  auto: 'Split evenly when the round starts',
  pick: 'Each player picks a team',
  none: 'No teams',
});

/** **Lobby**. */
export function LobbySection(props: { parts: GameParts }) {
  const { parts } = props;
  const lobby = parts.game.lobby === undefined ? undefined : objectOf(parts.game.lobby);
  if (lobby === undefined) {
    return (
      <Section
        title="Lobby"
        testId="game-lobby"
        why="Where players wait before a round, and how they are put into teams."
      >
        <p className="text-sm" data-testid="game-lobby-none">
          Your game has no lobby: a round starts where players stand.
        </p>
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-lobby-add"
          onClick={() => parts.set(['lobby'], { ...LOBBY_DEFAULT })}
        >
          <Plus size={14} aria-hidden />
          Add a lobby
        </button>
      </Section>
    );
  }
  const building = lobby.building === undefined ? undefined : objectOf(lobby.building);
  return (
    <Section
      title="Lobby"
      testId="game-lobby"
      why="Where players wait before a round, and how they are put into teams."
      more={
        <>
          <At field="lobby.area">
            <OwnThingField
              parts={parts}
              kind={AREA_KIND}
              label="The lobby’s area (players who walk out are put back)"
              value={lobby.area}
              emptyLabel="None"
              testId="game-lobby-area"
              onChange={(value) => parts.set(['lobby', 'area'], value)}
            />
          </At>
          <At field="lobby.building.structure">
            <NamedIdField
              project={parts.studio.project}
              label="A building placed for the lobby"
              value={textOf(building?.structure)}
              registry="structure"
              kinds={[STRUCTURE_KIND]}
              testId="game-lobby-building"
              emptyLabel="None"
              suggest={parts.studio.suggest}
              onChange={(value) =>
                parts.set(
                  ['lobby', 'building'],
                  value === undefined
                    ? undefined
                    : { at: [0, 100, 0], ...building, structure: value },
                )
              }
            />
          </At>
          {building !== undefined && (
            <PlaceField
              parts={parts}
              label="Where the building’s corner goes"
              path={['lobby', 'building', 'at']}
              field="lobby.building.at"
              testId="game-lobby-building-at"
            />
          )}
          <RemoveButton
            label="Take the lobby out of this game"
            testId="game-lobby-remove"
            onClick={() => parts.set(['lobby'], undefined)}
          />
        </>
      }
    >
      <PlaceField
        parts={parts}
        label="Where players wait"
        path={['lobby', 'spawn']}
        field="lobby.spawn"
        testId="game-lobby-spawn"
      />
      <At field="lobby.teams" pointer="/lobby/teams">
        <ChoiceField
          label="Teams"
          value={textOf(lobby.teams) || 'auto'}
          choices={Object.keys(LOBBY_TEAMS_LABELS)}
          labels={LOBBY_TEAMS_LABELS}
          testId="game-lobby-teams"
          onChange={(value) => parts.set(['lobby', 'teams'], value ?? 'auto')}
        />
      </At>
    </Section>
  );
}
