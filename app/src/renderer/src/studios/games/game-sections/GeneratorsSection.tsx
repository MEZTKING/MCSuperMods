/**
 * **Generators** (B732; the `generators` mechanic): places that drop an item every few seconds;
 * each place focused by the hub's Areas tab. How many may lie there and whose it is are in More
 * options.
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { RovingList } from '../../../components/ui/RovingList';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { type JsonObject, listOf, objectOf, TEAM_KIND } from '../games-model';
import {
  At,
  ItemField,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  OwnThingField,
  PlaceField,
  RemoveButton,
  TakeOut,
} from './fields';
import { itemWords } from './game-model';

const F = 'mechanics[generators]';

/** "Generator 1: iron ingot every 2 seconds", a row's name for a screen reader. */
function generatorWords(generator: JsonObject, g: number): string {
  const item = itemWords(typeof generator.item === 'string' ? generator.item : '');
  const every = typeof generator.every_seconds === 'number' ? generator.every_seconds : 2;
  return `Generator ${g + 1}: ${item} every ${every === 1 ? 'second' : `${every} seconds`}`;
}

/** **Generators**. */
export function GeneratorsSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const generators = listOf(data.generators).map(objectOf);
  const at = ['mechanics', props.mechanic.index, 'generators'] as const;
  return (
    <Section
      title="Generators"
      testId="game-generators"
      why="Places that drop an item every few seconds, for players to spend in the shops."
      more={
        <>
          {generators.map((generator, g) => (
            <fieldset key={g} className="flex flex-wrap items-end gap-3">
              <legend className="text-muted text-xs">
                Generator {g + 1}:{' '}
                {itemWords(typeof generator.item === 'string' ? generator.item : '')}
              </legend>
              <At field={`${F}.generators[].cap`}>
                <NumberField
                  label="Stops when this many lie there"
                  value={typeof generator.cap === 'number' ? generator.cap : 32}
                  integer
                  testId={`game-generator-${g}-cap`}
                  onCommit={(value) =>
                    value !== undefined &&
                    set(['generators', g, 'cap'], Math.min(64, Math.max(1, value)), true)
                  }
                />
              </At>
              <At field={`${F}.generators[].team`}>
                <OwnThingField
                  parts={props.parts}
                  kind={TEAM_KIND}
                  label="Whose it is"
                  value={generator.team}
                  emptyLabel="Everyone’s"
                  testId={`game-generator-${g}-team`}
                  onChange={(value) => set(['generators', g, 'team'], value)}
                />
              </At>
            </fieldset>
          ))}
          <TakeOut {...props} label="Take generators out of this game" />
        </>
      }
    >
      <RovingList label="Generators" className="flex flex-col gap-3" testId="game-generators-list">
        {generators.map((generator, g) => (
          <li
            key={g}
            aria-label={generatorWords(generator, g)}
            className="flex flex-col gap-2 rounded border border-border p-2"
            data-pointer={mechanicPointer(props, ['generators', g])}
            data-testid="game-generator-entry"
          >
            <div className="flex flex-wrap items-end gap-3">
              <At field={`${F}.generators[].item`}>
                <ItemField
                  parts={props.parts}
                  label="Drops"
                  value={generator.item}
                  testId={`game-generator-${g}-item`}
                  onChange={(value) =>
                    set(['generators', g, 'item'], value ?? 'minecraft:iron_ingot')
                  }
                />
              </At>
              <At field={`${F}.generators[].every_seconds`}>
                <NumberField
                  label="Every (seconds)"
                  value={typeof generator.every_seconds === 'number' ? generator.every_seconds : 2}
                  integer
                  testId={`game-generator-${g}-every`}
                  onCommit={(value) =>
                    value !== undefined &&
                    set(
                      ['generators', g, 'every_seconds'],
                      Math.min(3600, Math.max(1, value)),
                      true,
                    )
                  }
                />
              </At>
            </div>
            <PlaceField
              parts={props.parts}
              label="Where"
              path={[...at, g, 'at']}
              field={`${F}.generators[].at`}
              testId={`game-generator-${g}-at`}
            />
            {generators.length > 1 && (
              <RemoveButton
                label="Remove this generator"
                testId={`game-generator-${g}-remove`}
                onClick={() => set(['generators', g], undefined)}
              />
            )}
          </li>
        ))}
      </RovingList>
      {generators.length < 64 && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-generators-add"
          onClick={() =>
            set(['generators', generators.length], {
              at: [0, 64, 0],
              item: 'minecraft:iron_ingot',
              every_seconds: 2,
              cap: 32,
            })
          }
        >
          <Plus size={14} aria-hidden />
          Add a generator
        </button>
      )}
    </Section>
  );
}
