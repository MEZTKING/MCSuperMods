/**
 * **Team bases** (B732; the `team_base` mechanic): one base per team, its bed and where its
 * players come back, each place focused by the hub's Areas tab; how long a player waits before
 * coming back.
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { RovingList } from '../../../components/ui/RovingList';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { listOf, objectOf, TEAM_KIND, textOf } from '../games-model';
import {
  At,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  OwnThingField,
  PlaceField,
  RemoveButton,
  TakeOut,
} from './fields';
import { namesOf } from './game-model';

const F = 'mechanics[team_base]';

/** **Team bases**. */
export function TeamBaseSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const bases = listOf(data.bases).map(objectOf);
  const teamNames = namesOf(props.parts.studio.project, TEAM_KIND);
  const at = ['mechanics', props.mechanic.index, 'bases'] as const;
  return (
    <Section
      title="Team bases"
      testId="game-team-base"
      why="While a team’s bed stands, its players come back at their base; once it is broken, a player who dies is out."
      more={<TakeOut {...props} label="Take team bases out of this game" />}
    >
      <At field={`${F}.respawn_seconds`} pointer={mechanicPointer(props, ['respawn_seconds'])}>
        <NumberField
          label="Seconds before a player comes back"
          value={typeof data.respawn_seconds === 'number' ? data.respawn_seconds : 5}
          integer
          testId="game-team-base-respawn"
          onCommit={(value) =>
            value !== undefined && set(['respawn_seconds'], Math.min(60, Math.max(0, value)), true)
          }
        />
      </At>
      <RovingList label="Team bases" className="flex flex-col gap-3" testId="game-team-base-list">
        {bases.map((base, b) => {
          const team = textOf(base.team);
          const whose = team === '' ? 'A team' : (teamNames.get(team) ?? team);
          return (
            <li
              key={b}
              aria-label={`${whose}’s base`}
              className="flex flex-col gap-2 rounded border border-border p-2"
              data-pointer={mechanicPointer(props, ['bases', b])}
              data-testid="game-team-base-entry"
            >
              <At field={`${F}.bases[].team`}>
                <OwnThingField
                  parts={props.parts}
                  kind={TEAM_KIND}
                  label="Team"
                  value={base.team}
                  emptyLabel="Pick a team"
                  testId={`game-team-base-${b}-team`}
                  onChange={(value) => set(['bases', b, 'team'], value ?? '')}
                />
              </At>
              <PlaceField
                parts={props.parts}
                label={`${whose}’s bed`}
                path={[...at, b, 'bed']}
                field={`${F}.bases[].bed`}
                testId={`game-team-base-${b}-bed`}
              />
              <PlaceField
                parts={props.parts}
                label={`Where ${whose === 'A team' ? 'its' : `${whose}’s`} players come back`}
                path={[...at, b, 'spawn']}
                field={`${F}.bases[].spawn`}
                testId={`game-team-base-${b}-spawn`}
              />
              {bases.length > 1 && (
                <RemoveButton
                  label="Remove this base"
                  testId={`game-team-base-${b}-remove`}
                  onClick={() => set(['bases', b], undefined)}
                />
              )}
            </li>
          );
        })}
      </RovingList>
      {bases.length < 16 && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-team-base-add"
          onClick={() =>
            set(['bases', bases.length], {
              team: '',
              bed: [bases.length * 20, 64, 0],
              spawn: [bases.length * 20, 65, 2],
            })
          }
        >
          <Plus size={14} aria-hidden />
          Add a base
        </button>
      )}
    </Section>
  );
}
