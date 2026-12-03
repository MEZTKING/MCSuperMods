/**
 * **Kits** (B732; the `kit_on` mechanic): the kit players get when a round starts and when they
 * come back after dying. A role's own kit wins over these.
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { useHub } from '../../../gamehub/tabs/shared/hub-context';
import { Section } from '../../worldgen/parts';
import {
  At,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  OwnThingField,
  TakeOut,
} from './fields';
import { KIT_KIND } from './game-model';

const F = 'mechanics[kit_on]';

/** **Kits**. */
export function KitOnSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const hub = useHub();
  return (
    <Section
      title="Kits"
      testId="game-kit-on"
      why="The gear players get when a round starts and when they come back."
      more={<TakeOut {...props} label="Take kits out of this game" />}
    >
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.start`} pointer={mechanicPointer(props, ['start'])}>
          <OwnThingField
            parts={props.parts}
            kind={KIT_KIND}
            label="When a round starts"
            value={data.start}
            emptyLabel="No kit"
            testId="game-kit-on-start"
            onChange={(value) => set(['start'], value)}
          />
        </At>
        <At field={`${F}.respawn`} pointer={mechanicPointer(props, ['respawn'])}>
          <OwnThingField
            parts={props.parts}
            kind={KIT_KIND}
            label="When they come back"
            value={data.respawn}
            emptyLabel="No kit"
            testId="game-kit-on-respawn"
            onChange={(value) => set(['respawn'], value)}
          />
        </At>
      </div>
      <p className="text-muted text-xs">A player whose role has its own kit gets that one.</p>
      {hub.project !== null && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-kit-on-make"
          onClick={() => hub.onMakeNew(KIT_KIND)}
        >
          <Plus size={14} aria-hidden />
          Make a kit
        </button>
      )}
    </Section>
  );
}
