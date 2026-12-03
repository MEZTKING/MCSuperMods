/**
 * **Tracking compass** (B732; the `tracker` mechanic): who holds the compass, whom it points at
 * and how often; where it points in another dimension and its name in More options.
 *
 * @packageDocumentation
 */

import { TextField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { textOf } from '../games-model';
import {
  At,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  RoleField,
  TakeOut,
} from './fields';

const F = 'mechanics[tracker]';

/** **Tracking compass**. */
export function TrackerSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { roles } = props.parts;
  return (
    <Section
      title="Tracking compass"
      testId="game-tracker"
      why="A compass that points at the nearest player of a role."
      more={
        <>
          <At field={`${F}.other_dimension`}>
            <ChoiceField
              label="When they are in another dimension, it points"
              value={textOf(data.other_dimension) || 'last_place'}
              choices={['last_place', 'spin']}
              labels={{
                last_place: 'Where they left this dimension',
                spin: 'Nowhere (the needle spins)',
              }}
              testId="game-tracker-other"
              onChange={(value) => set(['other_dimension'], value ?? 'last_place')}
            />
          </At>
          <At field={`${F}.name`}>
            <TextField
              label="The compass’s name"
              value={data.name}
              placeholder="Compass"
              testId="game-tracker-name"
              onCommit={(value) => set(['name'], value, true)}
            />
          </At>
          <TakeOut {...props} label="Take the compass out of this game" />
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.holder`} pointer={mechanicPointer(props, ['holder'])}>
          <RoleField
            label="Who holds it"
            roles={roles}
            value={textOf(data.holder)}
            testId="game-tracker-holder"
            onChange={(value) => set(['holder'], value ?? '')}
          />
        </At>
        <At field={`${F}.target`} pointer={mechanicPointer(props, ['target'])}>
          <RoleField
            label="Who it points at"
            roles={roles}
            value={textOf(data.target)}
            testId="game-tracker-target"
            onChange={(value) => set(['target'], value ?? '')}
          />
        </At>
        <At field={`${F}.every_seconds`} pointer={mechanicPointer(props, ['every_seconds'])}>
          <NumberField
            label="Points again every (seconds)"
            value={typeof data.every_seconds === 'number' ? data.every_seconds : 1}
            integer
            testId="game-tracker-every"
            onCommit={(value) =>
              value !== undefined && set(['every_seconds'], Math.min(60, Math.max(1, value)), true)
            }
          />
        </At>
      </div>
      {roles.length === 0 && (
        <p className="text-muted text-xs" data-testid="game-tracker-no-roles">
          The compass needs roles, such as a runner and hunters: add them below.
        </p>
      )}
    </Section>
  );
}
