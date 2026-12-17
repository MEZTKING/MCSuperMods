/**
 * Item Studio (B97) for `msm:item` element data (ADR 0025 D3, D5): model ("Go to model"),
 * display name, stack size (shown as 1 while `msm:durability` is set, as the runtime forces
 * it), rarity, creative tab, food, tool (type and tier), durability, `msm:on_use` with
 * cooldown, `msm:throwable` (B205, ADR 0056 D1: damage, speed, gravity, spread, hold to
 * throw, what happens after the throw, cooldown, sound, dispensers and the two hit events), and
 * the events editor shared with the Block Studio, with its "Triggers" section (B239, ADR 0061
 * D1: on hit, on use on a block, while held, while worn) and "Fuel and compost" (ADR 0060 D4),
 * and the Boat section (B538, ADR 0110 D1: `BoatSection.tsx`); "Never wears out" and "Starts
 * with enchantments" with their tooltip (ADR 0127 D2, D3: `ItemWearFields.tsx`); the Adventure
 * mode section, Can break and Can place on (ADR 0117 Y16: `AdventureSection.tsx`), whose lines
 * join the same tooltip; **When a dispenser uses it** (ADR 0149 D4: `../dispense/`), where the
 * target has dispense behaviours.
 * Choices come from the schema; everything
 * else is in "Every setting".
 */

import type { JsonObject } from '@msm/plugin-api';
import { lazy, Suspense, useMemo } from 'react';
import { ModelPicturesAi } from '../../components/ai-pictures/StudioAiPictures';
import { typingKey } from '../../forms/context';
import { BedrockOnly } from '../bedrock/studios';
import { projectHudIds } from '../controls/controls-model';
import { RulesSlot } from '../RulesSlot';
import { projectHandlers } from '../scripting/script-model';
import { IdField, NumberField, SelectField } from '../structures/pickers';
import type { StudioProps } from '../types';
import { WordsSelect } from '../words-select';
import { Section } from '../worldgen/parts';
import { AdventureSection, adventureTooltipLines } from './AdventureSection';
import { BoatSection } from './BoatSection';
import {
  asObject,
  choicesAt,
  eventNames,
  pathSetter,
  pointerOf,
  projectEffects,
} from './blocks-items-model';
import { EventsEditor } from './EventsEditor';
import { ItemInventorySection } from './ItemInventorySection';
import { ItemWearFields, wearTooltipLines } from './ItemWearFields';
import { CheckField, EventSelect, ModelField, ProblemsAt, TextField } from './parts';
import { projectPortals } from './portal-model';
import { FuelCompostFields, TriggersSection } from './triggers';

/** The Rules section (ADR 0082 D7 (b)), a chunk of its own. */
const RulesSection = lazy(() => import('../rules/RulesSection'));
/** **Particles in the hand** and **Trail** (ADR 0142 D8, B1011). */
const ItemParticlesSection = lazy(() => import('./ItemParticlesSection'));
/** **When a dispenser uses it** (ADR 0149 D4, B1212), a chunk of its own in `studios/dispense/`. */
const ItemDispenseSection = lazy(() => import('../dispense/ItemDispenseSection'));

/** New component values when a component is switched on (ADR 0025 D3 examples). */
const NEW_FOOD = { nutrition: 4, saturation: 0.3 };
const NEW_DURABILITY = { max: 250 };

/** What happens after a throw (`AfterThrow` in `definition.mcdoc`), when the schema has none. */
const AFTER_THROW: readonly string[] = ['consume', 'keep', 'drop', 'return'];

/** The components a throwable cannot be combined with (ADR 0056 D2), with their words. */
const THROWABLE_CONFLICTS: readonly (readonly [string, string])[] = [
  ['msm:armor', 'armour'],
  ['msm:ranged_weapon', 'a bow or crossbow'],
  ['msm:shield', 'a shield'],
  ['msm:consumable', 'a drink or consumable'],
  ['msm:food', 'food'],
];

export function ItemStudio(props: StudioProps) {
  const { project, element, node, problems, suggest, onChange } = props;
  const registries = useMemo(
    () => props.context.registries(project, element.kind),
    [props.context, project, element.kind],
  );
  const data = asObject(element.data);
  const set = pathSetter(element.data, onChange);
  const events = eventNames(element.data);
  const components = asObject(data.components);
  const choices = (path: readonly string[]) => choicesAt(node, element.data, path);
  const at = (path: readonly string[]) => (
    <ProblemsAt problems={problems} pointer={pointerOf(path)} />
  );
  const hasErrorAt = (path: readonly string[]) => {
    const pointer = pointerOf(path);
    return problems.some((problem) => problem.path === pointer && problem.severity === 'error');
  };

  const durable = components['msm:durability'] !== undefined;
  const itemName = typeof data.display_name === 'string' ? data.display_name : element.id;
  const setPassthrough = (next: JsonObject | undefined) =>
    set(['components', 'msm:components'], next);
  // The item's tooltip as the game draws it, shared by the wear fields and Adventure mode.
  const tooltip = [
    ...wearTooltipLines(components, itemName),
    ...adventureTooltipLines(project, components),
  ];
  const general = (
    <Section title="Item" testId="item-general">
      <ModelField
        project={project}
        value={data.model}
        suggest={suggest}
        invalid={hasErrorAt(['model'])}
        onCommit={(value) => set(['model'], value)}
      />
      {at(['model'])}
      {typeof data.model === 'string' && (
        <ModelPicturesAi
          project={project}
          model={data.model}
          name={typeof data.display_name === 'string' ? data.display_name : element.id}
          kind="item"
          testId="item-model-ai"
        />
      )}
      <TextField
        label="Display name"
        value={data.display_name}
        testId="item-display-name"
        onCommit={(value) => set(['display_name'], value, typingKey('/display_name'))}
      />
      {at(['display_name'])}
      <div className="flex flex-wrap items-end gap-2">
        {durable ? (
          <div className="flex flex-col gap-0.5 text-xs">
            <span className="text-muted">Stack size</span>
            <output data-testid="item-stack-forced" aria-label="Stack size" className="text-sm">
              1
            </output>
          </div>
        ) : (
          <NumberField
            label="Stack size"
            value={data.max_stack_size}
            integer
            allowEmpty
            testId="item-stack"
            onCommit={(value) => set(['max_stack_size'], value, typingKey('/max_stack_size'))}
          />
        )}
        <WordsSelect
          label="Rarity"
          value={typeof data.rarity === 'string' ? data.rarity : undefined}
          choices={choices(['rarity'])}
          emptyLabel="Common (the usual)"
          testId="item-rarity"
          onChange={(value) => set(['rarity'], value)}
        />
        <IdField
          label="Creative tab"
          value={typeof data.creative_tab === 'string' ? data.creative_tab : ''}
          registry="creative_mode_tab"
          suggest={suggest}
          testId="item-tab"
          onCommit={(value) => set(['creative_tab'], value === '' ? undefined : value)}
        />
      </div>
      {durable && <p className="text-muted text-xs">Items with durability always stack to 1.</p>}
      {at(['max_stack_size'])}
      {at(['rarity'])}
      {at(['creative_tab'])}
    </Section>
  );

  const food = asObject(components['msm:food']);
  const hasFood = components['msm:food'] !== undefined;
  const foodPath = ['components', 'msm:food'];
  const foodSection = (
    <Section title="Food" testId="item-food">
      <CheckField
        label="Edible"
        checked={hasFood}
        testId="item-food-toggle"
        onChange={(checked) => set(foodPath, checked ? NEW_FOOD : undefined)}
      />
      {hasFood && (
        <div className="flex flex-wrap items-end gap-2">
          <NumberField
            label="Nutrition"
            value={food.nutrition}
            integer
            testId="item-food-nutrition"
            onCommit={(value) =>
              set([...foodPath, 'nutrition'], value, typingKey('/components/msm:food/nutrition'))
            }
          />
          <NumberField
            label="Saturation"
            value={food.saturation}
            testId="item-food-saturation"
            onCommit={(value) =>
              set([...foodPath, 'saturation'], value, typingKey('/components/msm:food/saturation'))
            }
          />
          <CheckField
            label="Can always eat"
            checked={food.can_always_eat === true}
            onChange={(checked) => set([...foodPath, 'can_always_eat'], checked ? true : undefined)}
          />
        </div>
      )}
      {['nutrition', 'saturation', 'can_always_eat'].map((key) => (
        <ProblemsAt key={key} problems={problems} pointer={pointerOf([...foodPath, key])} />
      ))}
    </Section>
  );

  const tool = asObject(components['msm:tool']);
  const hasTool = components['msm:tool'] !== undefined;
  const toolPath = ['components', 'msm:tool'];
  const toolTypes = choices([...toolPath, 'type']);
  const toolTiers = choices([...toolPath, 'tier']);
  const durability = asObject(components['msm:durability']);
  const toolSection = (
    <Section title="Tool and durability" testId="item-tool">
      <CheckField
        label="Tool"
        checked={hasTool}
        testId="item-tool-toggle"
        onChange={(checked) =>
          set(
            toolPath,
            checked
              ? {
                  type: toolTypes.includes('pickaxe') ? 'pickaxe' : (toolTypes[0] ?? ''),
                  tier: toolTiers.includes('iron') ? 'iron' : (toolTiers[0] ?? ''),
                }
              : undefined,
          )
        }
      />
      {hasTool && (
        <div className="flex flex-wrap items-end gap-2">
          <SelectField
            label="Tool type"
            value={typeof tool.type === 'string' ? tool.type : undefined}
            choices={toolTypes}
            testId="item-tool-type"
            onChange={(value) => {
              if (value !== undefined) set([...toolPath, 'type'], value);
            }}
          />
          <SelectField
            label="Tool tier"
            value={typeof tool.tier === 'string' ? tool.tier : undefined}
            choices={toolTiers}
            testId="item-tool-tier"
            onChange={(value) => {
              if (value !== undefined) set([...toolPath, 'tier'], value);
            }}
          />
        </div>
      )}
      {at([...toolPath, 'type'])}
      {at([...toolPath, 'tier'])}
      <CheckField
        label="Durability"
        checked={durable}
        testId="item-durability-toggle"
        onChange={(checked) =>
          set(['components', 'msm:durability'], checked ? NEW_DURABILITY : undefined)
        }
      />
      {durable && (
        <NumberField
          label="Uses"
          value={durability.max}
          integer
          testId="item-durability-max"
          onCommit={(value) =>
            set(
              ['components', 'msm:durability', 'max'],
              value,
              typingKey('/components/msm:durability/max'),
            )
          }
        />
      )}
      {at(['components', 'msm:durability', 'max'])}
      <ItemWearFields
        components={components}
        name={itemName}
        suggest={suggest}
        tooltip={tooltip}
        setPassthrough={setPassthrough}
      />
      {at(['components', 'msm:components', 'minecraft:enchantments'])}
    </Section>
  );

  const onUse = asObject(components['msm:on_use']);
  const behaviour = (
    <Section title="Behaviour" testId="item-behaviour">
      <div className="flex flex-wrap items-end gap-2">
        <EventSelect
          label="On use"
          value={onUse.event}
          events={events}
          testId="item-on-use"
          onChange={(value) =>
            value === undefined
              ? set(['components', 'msm:on_use'], undefined)
              : set(['components', 'msm:on_use', 'event'], value)
          }
        />
        {components['msm:on_use'] !== undefined && (
          <NumberField
            label="Use cooldown (ticks)"
            value={onUse.cooldown_ticks ?? 0}
            integer
            allowEmpty
            testId="item-on-use-cooldown"
            onCommit={(value) =>
              set(
                ['components', 'msm:on_use', 'cooldown_ticks'],
                value,
                typingKey('/components/msm:on_use/cooldown_ticks'),
              )
            }
          />
        )}
      </div>
      {at(['components', 'msm:on_use', 'event'])}
      {at(['components', 'msm:on_use', 'cooldown_ticks'])}
    </Section>
  );

  const throwablePath = ['components', 'msm:throwable'];
  const hasThrowable = components['msm:throwable'] !== undefined;
  const throwable = asObject(components['msm:throwable']);
  const afterThrow = choices([...throwablePath, 'after_throw']);
  const conflicts = THROWABLE_CONFLICTS.filter(([key]) => components[key] !== undefined).map(
    ([, words]) => words,
  );
  if (hasThrowable && asObject(components['msm:tool']).type === 'mace') conflicts.push('a mace');
  const throwNumber = (key: string, label: string, testId: string, integer = false) => (
    <NumberField
      label={label}
      value={throwable[key]}
      integer={integer}
      allowEmpty
      testId={testId}
      onCommit={(value) =>
        set([...throwablePath, key], value, typingKey(`/components/msm:throwable/${key}`))
      }
    />
  );
  const hitEvent = (key: string, label: string, testId: string) => (
    <EventSelect
      label={label}
      value={asObject(throwable[key]).event}
      events={events}
      testId={testId}
      onChange={(value) =>
        value === undefined
          ? set([...throwablePath, key], undefined)
          : set([...throwablePath, key, 'event'], value)
      }
    />
  );
  const throwableSection = (
    <Section title="Throwable" testId="item-throwable">
      <CheckField
        label="Throwable"
        checked={hasThrowable}
        testId="item-throwable-toggle"
        onChange={(checked) => set(throwablePath, checked ? {} : undefined)}
      />
      {hasThrowable && (
        <>
          <p className="text-muted text-xs">
            Using the item throws it; it flies as its own picture. Empty fields use the snowball's
            values.
          </p>
          {conflicts.length > 0 && (
            <p role="status" className="text-warning text-xs" data-testid="item-throwable-conflict">
              A throwable item cannot also be {conflicts.join(', ')}: the game applies none of them.
            </p>
          )}
          <div className="flex flex-wrap items-end gap-2">
            {throwNumber('damage', 'Damage (half hearts)', 'item-throwable-damage')}
            {throwNumber('speed', 'Speed (default 1.5)', 'item-throwable-speed')}
            {throwNumber('gravity', 'Gravity (default 0.03)', 'item-throwable-gravity')}
            {throwNumber('inaccuracy', 'Spread (default 1)', 'item-throwable-inaccuracy')}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {throwNumber(
              'charge_ticks',
              'Hold to throw (ticks, 0 throws at once)',
              'item-throwable-charge',
              true,
            )}
            {throwNumber('cooldown_ticks', 'Cooldown (ticks)', 'item-throwable-cooldown', true)}
            <SelectField
              label="After the throw"
              value={typeof throwable.after_throw === 'string' ? throwable.after_throw : undefined}
              choices={afterThrow.length > 0 ? afterThrow : AFTER_THROW}
              emptyLabel="(default: consume)"
              testId="item-throwable-after"
              onChange={(value) => set([...throwablePath, 'after_throw'], value)}
            />
          </div>
          <p className="text-muted text-xs">
            consume uses one item; keep uses none; drop leaves the item where it lands; return puts
            it back in the thrower's inventory. keep, drop and return take one durability per throw
            when the item has durability.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <IdField
              label="Throw sound"
              value={typeof throwable.sound === 'string' ? throwable.sound : ''}
              registry="sound_event"
              suggest={suggest}
              testId="item-throwable-sound"
              onCommit={(value) =>
                set([...throwablePath, 'sound'], value === '' ? undefined : value)
              }
            />
            <CheckField
              label="Dispensers throw it"
              checked={throwable.dispensable !== false}
              testId="item-throwable-dispensable"
              onChange={(checked) =>
                set([...throwablePath, 'dispensable'], checked ? undefined : false)
              }
            />
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {hitEvent('on_hit_entity', 'On hit entity', 'item-throwable-hit-entity')}
            {hitEvent('on_hit_block', 'On hit block', 'item-throwable-hit-block')}
          </div>
          <p className="text-muted text-xs">
            In the hit events "self" is the thrower and "other" is the mob hit, so "Apply effect",
            "Hurt" and "Launch (push)" with target other act on the mob.
          </p>
        </>
      )}
      {[
        'damage',
        'speed',
        'gravity',
        'inaccuracy',
        'charge_ticks',
        'cooldown_ticks',
        'after_throw',
        'sound',
        'dispensable',
      ].map((key) => (
        <ProblemsAt key={key} problems={problems} pointer={pointerOf([...throwablePath, key])} />
      ))}
      {at([...throwablePath, 'on_hit_entity', 'event'])}
      {at([...throwablePath, 'on_hit_block', 'event'])}
      {at(throwablePath)}
    </Section>
  );

  return (
    <section aria-label="Item Studio" data-testid="item-studio" className="flex flex-col gap-4">
      <ProblemsAt problems={problems} pointer="" />
      {general}
      {foodSection}
      {toolSection}
      {behaviour}
      {throwableSection}
      <Suspense fallback={null}>
        <ItemParticlesSection
          project={project}
          data={element.data}
          target={props.target}
          problems={problems}
          suggest={suggest}
          set={set}
        />
      </Suspense>
      <ItemInventorySection
        data={element.data}
        events={events}
        problems={problems}
        suggest={suggest}
        set={set}
        replace={(next) => onChange('', next)}
      />
      <BoatSection
        project={project}
        element={element}
        target={props.target}
        problems={problems}
        suggest={suggest}
        set={set}
        replace={(next) => onChange('', next)}
      />
      <AdventureSection
        project={project}
        components={components}
        registries={registries}
        texturesFolder={props.target.folders.resource.textures}
        tooltip={tooltip}
        problems={problems}
        setPassthrough={setPassthrough}
      />
      {(props.target.items?.dispenseBehaviours !== undefined ||
        asObject(components['msm:components'])['minecraft:dispense_behavior'] !== undefined ||
        asObject(components['msm:components']).dispense_behavior !== undefined) && (
        <Suspense fallback={null}>
          <ItemDispenseSection
            project={project}
            data={element.data}
            target={props.target}
            problems={problems}
            passthrough={
              components['msm:components'] === undefined
                ? undefined
                : asObject(components['msm:components'])
            }
            setPassthrough={setPassthrough}
          />
        </Suspense>
      )}
      <FuelCompostFields
        base={[]}
        data={element.data}
        node={node}
        problems={problems}
        set={set}
        testId="item"
      />
      <BedrockOnly {...props} />
      <RulesSlot>
        <Suspense
          fallback={
            <p className="text-muted text-xs" data-testid="rules-section-loading">
              Loading the Rules section…
            </p>
          }
        >
          <RulesSection
            project={project}
            element={element}
            target={props.target}
            context={props.context}
          />
        </Suspense>
      </RulesSlot>
      <EventsEditor
        element={element}
        project={project}
        target={props.target}
        problems={problems}
        suggest={suggest}
        onChange={onChange}
        handlers={projectHandlers(project)}
        portals={projectPortals(project)}
        huds={projectHudIds(project)}
        effects={projectEffects(project)}
        triggers={
          <TriggersSection
            kind={element.kind}
            data={element.data}
            node={node}
            events={events}
            problems={problems}
            set={set}
            notes={{
              'msm:while_worn':
                components['msm:armor'] === undefined ? (
                  <p
                    role="status"
                    className="text-warning text-xs"
                    data-testid="trigger-while-worn-no-armour"
                  >
                    Only armour can be worn: give the item an armour piece under “Every setting”, at
                    the bottom, or this trigger never fires.
                  </p>
                ) : undefined,
            }}
          />
        }
      />
    </section>
  );
}
