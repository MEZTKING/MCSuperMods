/**
 * **Head start** (B732; the `head_start` mechanic): which role waits, for how long, and whether
 * it is also blinded.
 *
 * @packageDocumentation
 */

import { CheckField } from '../../blocks-items/parts';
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

const F = 'mechanics[head_start]';

/** **Head start**. */
export function HeadStartSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  return (
    <Section
      title="Head start"
      testId="game-head-start"
      why="One role waits while the others get away."
      more={<TakeOut {...props} label="Take the head start out of this game" />}
    >
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.held`} pointer={mechanicPointer(props, ['held'])}>
          <RoleField
            label="Who waits"
            roles={props.parts.roles}
            value={textOf(data.held)}
            testId="game-head-start-held"
            onChange={(value) => set(['held'], value ?? '')}
          />
        </At>
        <At field={`${F}.seconds`} pointer={mechanicPointer(props, ['seconds'])}>
          <NumberField
            label="For (seconds)"
            value={typeof data.seconds === 'number' ? data.seconds : 10}
            integer
            testId="game-head-start-seconds"
            onCommit={(value) =>
              value !== undefined && set(['seconds'], Math.min(600, Math.max(1, value)), true)
            }
          />
        </At>
      </div>
      <At field={`${F}.blind`} pointer={mechanicPointer(props, ['blind'])}>
        <CheckField
          label="They cannot see while they wait"
          checked={data.blind === true}
          testId="game-head-start-blind"
          onChange={(checked) => set(['blind'], checked)}
        />
      </At>
    </Section>
  );
}
