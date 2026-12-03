/**
 * **Falling out** (B732; the `fall_out` mechanic): the height a player falls below and what
 * happens to them then.
 *
 * @packageDocumentation
 */

import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { textOf } from '../games-model';
import { At, type MechanicProps, mechanicPointer, mechanicSetter, TakeOut } from './fields';

const F = 'mechanics[fall_out]';

/** **Falling out**. */
export function FallOutSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  return (
    <Section
      title="Falling out"
      testId="game-fall-out"
      why="A player who falls below a height has fallen out."
      more={<TakeOut {...props} label="Take falling out out of this game" />}
    >
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.below_y`} pointer={mechanicPointer(props, ['below_y'])}>
          <NumberField
            label="Below the height"
            value={typeof data.below_y === 'number' ? data.below_y : 0}
            integer
            testId="game-fall-out-below"
            onCommit={(value) =>
              value !== undefined && set(['below_y'], Math.min(2048, Math.max(-2048, value)), true)
            }
          />
        </At>
        <At field={`${F}.action`} pointer={mechanicPointer(props, ['action'])}>
          <ChoiceField
            label="They"
            value={textOf(data.action) || 'out'}
            choices={['out', 'die', 'back']}
            labels={{
              out: 'Are out of the round',
              die: 'Die (and come back if the game lets them)',
              back: 'Are put back where the round started',
            }}
            testId="game-fall-out-action"
            onChange={(value) => set(['action'], value ?? 'out')}
          />
        </At>
      </div>
    </Section>
  );
}
