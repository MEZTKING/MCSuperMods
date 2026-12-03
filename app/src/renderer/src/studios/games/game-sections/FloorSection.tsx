/**
 * **The floor** (B732; the `floor` mechanic): the area that is the floor, its block and the tool
 * that breaks it; whether broken blocks drop, a building to rebuild it from and the corners MSM
 * copies from the area in More options.
 *
 * @packageDocumentation
 */

import { CheckField } from '../../blocks-items/parts';
import { Section } from '../../worldgen/parts';
import { AREA_KIND, STRUCTURE_KIND, textOf } from '../games-model';
import { NamedIdField } from '../pickers';
import {
  At,
  ItemField,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  OwnThingField,
  PlaceField,
  TakeOut,
} from './fields';

const F = 'mechanics[floor]';

/** **The floor**. */
export function FloorSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const at = ['mechanics', props.mechanic.index] as const;
  return (
    <Section
      title="The floor"
      testId="game-floor"
      why="A floor players break under each other, rebuilt for every round."
      more={
        <>
          <At field={`${F}.drops`}>
            <CheckField
              label="Broken floor blocks drop as items"
              checked={data.drops === true}
              testId="game-floor-drops"
              onChange={(checked) => set(['drops'], checked)}
            />
          </At>
          <At field={`${F}.structure`}>
            <NamedIdField
              project={studio.project}
              label="Rebuild it from a building"
              value={textOf(data.structure)}
              registry="structure"
              kinds={[STRUCTURE_KIND]}
              testId="game-floor-structure"
              emptyLabel="No: fill the area with the block"
              suggest={studio.suggest}
              onChange={(value) => set(['structure'], value)}
            />
          </At>
          <p className="text-muted text-xs">
            MSM copies the floor’s corners from its area when your game is exported.
          </p>
          <PlaceField
            parts={props.parts}
            label="One corner"
            path={[...at, 'from']}
            field={`${F}.from`}
            testId="game-floor-from"
          />
          <PlaceField
            parts={props.parts}
            label="The other corner"
            path={[...at, 'to']}
            field={`${F}.to`}
            testId="game-floor-to"
          />
          <TakeOut {...props} label="Take the floor out of this game" />
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.area`} pointer={mechanicPointer(props, ['area'])}>
          <OwnThingField
            parts={props.parts}
            kind={AREA_KIND}
            label="The floor’s area"
            value={data.area}
            emptyLabel="Pick an area"
            testId="game-floor-area"
            onChange={(value) => set(['area'], value ?? '')}
          />
        </At>
        <At field={`${F}.block`} pointer={mechanicPointer(props, ['block'])}>
          <ItemField
            parts={props.parts}
            sort="block"
            label="Made of"
            value={data.block}
            testId="game-floor-block"
            onChange={(value) => set(['block'], value ?? 'minecraft:snow_block')}
          />
        </At>
        <At field={`${F}.tool`} pointer={mechanicPointer(props, ['tool'])}>
          <ItemField
            parts={props.parts}
            label="Broken with"
            value={data.tool}
            testId="game-floor-tool"
            onChange={(value) => set(['tool'], value ?? 'minecraft:diamond_shovel')}
          />
        </At>
      </div>
      <p className="text-muted text-xs">
        Players get the tool and can break only the floor’s block with it. A fast tool breaks a
        block at once.
      </p>
    </Section>
  );
}
