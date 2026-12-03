/**
 * **Lives** (B732; the `elimination` mechanic): how many deaths a player has before they are out,
 * what a player who is out does, and whether everyone is told.
 *
 * @packageDocumentation
 */

import { CheckField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { textOf } from '../games-model';
import { At, type MechanicProps, mechanicPointer, mechanicSetter, TakeOut } from './fields';

const F = 'mechanics[elimination]';

/** **Lives**. */
export function EliminationSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  return (
    <Section
      title="Lives"
      testId="game-elimination"
      why="How many times a player can die before they are out of the round."
      more={
        <>
          <At field={`${F}.announce`}>
            <CheckField
              label="Tell everyone when a player is out"
              checked={data.announce !== false}
              testId="game-elimination-announce"
              onChange={(checked) => set(['announce'], checked)}
            />
          </At>
          <TakeOut {...props} label="Take lives out of this game" />
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.lives`} pointer={mechanicPointer(props, ['lives'])}>
          <NumberField
            label="Lives"
            value={typeof data.lives === 'number' ? data.lives : 1}
            integer
            testId="game-elimination-lives"
            onCommit={(value) =>
              value !== undefined && set(['lives'], Math.min(100, Math.max(1, value)), true)
            }
          />
        </At>
        <At field={`${F}.out`} pointer={mechanicPointer(props, ['out'])}>
          <ChoiceField
            label="A player who is out"
            value={textOf(data.out) || 'spectate'}
            choices={['spectate', 'lobby']}
            labels={{ spectate: 'Watches as a spectator', lobby: 'Goes back to the lobby' }}
            testId="game-elimination-out"
            onChange={(value) => set(['out'], value ?? 'spectate')}
          />
        </At>
      </div>
    </Section>
  );
}
