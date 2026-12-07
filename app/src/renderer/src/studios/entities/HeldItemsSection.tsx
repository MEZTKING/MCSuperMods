/**
 * The Mob Studio's **Held items** (ADR 0142 D6; B1011): the hand bones of `msm:animated_model`
 * (picked from the model's bones), the items of `msm:held_items` in the main and off hand and the
 * chance they drop. The preview panel's **Aiming** shows the arms in the target's
 * `client.heldItems.aimPose`, the pose a mob takes while it pulls a bow or crossbow without an
 * `aim` animation; the held items are named under the preview.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { boneNames } from '../../preview/geo/json';
import { normaliseId, projectElementsOfKind } from '../../preview/model-chain';
import { asObject, pointerOf } from '../blocks-items/blocks-items-model';
import { ProblemsAt } from '../blocks-items/parts';
import { IdField, NumberField, SelectField } from '../structures/pickers';
import { Section } from '../worldgen/parts';
import { GEO_MODEL_KIND } from './entities-model';
import { componentTools, FieldProblems } from './MobKindSection';
import type { MobSectionProps } from './mob-kinds';

const HELD = 'msm:held_items';
const HANDS_PATH = ['components', 'msm:animated_model', 'hands'] as const;

/** The bone names of the mob's geo model, or none when it has no model in the project. */
export function mobBoneNames(
  project: MobSectionProps['project'],
  data: Json | undefined,
): string[] {
  const model = asObject(asObject(asObject(data).components)['msm:animated_model']).model;
  if (typeof model !== 'string' || model.trim() === '') return [];
  const element = projectElementsOfKind(project, GEO_MODEL_KIND).get(normaliseId(model));
  return element === undefined ? [] : boneNames(element.data);
}

/** The item id of an `ItemStackTemplate` value. */
export function stackId(value: Json | undefined): string {
  if (typeof value === 'string') return value;
  const id = asObject(value).id;
  return typeof id === 'string' ? id : '';
}

/** The words under the section: what it holds and where. */
export function heldWords(data: Json | undefined): string {
  const components = asObject(asObject(data).components);
  const held = asObject(components[HELD]);
  const hands = asObject(asObject(components['msm:animated_model']).hands);
  const main = stackId(held.main_hand);
  const off = stackId(held.off_hand);
  if (main === '' && off === '') return 'It holds nothing when it appears.';
  const at = (bone: Json | undefined) =>
    typeof bone === 'string' && bone !== ''
      ? `at the bone ${bone}`
      : 'but no hand bone is picked, so it is not drawn';
  const parts = [
    main === '' ? undefined : `${main} in the main hand ${at(hands.right)}`,
    off === '' ? undefined : `${off} in the off hand ${at(hands.left)}`,
  ].filter((part): part is string => part !== undefined);
  const chance = typeof held.drop_chance === 'number' ? held.drop_chance : 0.085;
  return `It holds ${parts.join(' and ')}. Each drops ${Math.round(chance * 1000) / 10}% of the time when it dies.`;
}

/** The "Held items" section. */
export function HeldItemsSection(props: MobSectionProps) {
  const tools = componentTools(props, HELD);
  const { value } = tools;
  const bones = mobBoneNames(props.project, props.data);
  const hands = asObject(
    asObject(asObject(asObject(props.data).components)['msm:animated_model']).hands,
  );
  const hasModel = asObject(asObject(props.data).components)['msm:animated_model'] !== undefined;
  const setHand = (side: 'right' | 'left', bone: string | undefined) =>
    props.set([...HANDS_PATH, side], bone);
  const setStack = (slot: 'main_hand' | 'off_hand', id: string) =>
    tools.setField(slot, id === '' ? undefined : { ...asObject(value[slot]), id });
  return (
    <Section title="Held items" testId="mob-held-items">
      {hasModel ? (
        <div className="flex flex-wrap items-end gap-2" data-testid="mob-held-items-hands">
          <SelectField
            label="Right hand bone"
            value={typeof hands.right === 'string' ? hands.right : undefined}
            choices={bones}
            emptyLabel="(none)"
            testId="mob-hand-right"
            onChange={(bone) => setHand('right', bone)}
          />
          <SelectField
            label="Left hand bone"
            value={typeof hands.left === 'string' ? hands.left : undefined}
            choices={bones}
            emptyLabel="(none)"
            testId="mob-hand-left"
            onChange={(bone) => setHand('left', bone)}
          />
        </div>
      ) : (
        <p className="text-muted text-xs" data-testid="mob-held-items-no-model">
          Give it a model under Appearance to pick the bones its hands are.
        </p>
      )}
      <ProblemsAt problems={props.problems} pointer={pointerOf(HANDS_PATH)} />
      <div className="flex flex-wrap items-end gap-2">
        <IdField
          label="Main hand"
          value={stackId(value.main_hand)}
          registry="item"
          suggest={props.suggest}
          testId="mob-held-main"
          onCommit={(text) => setStack('main_hand', text)}
        />
        <IdField
          label="Off hand"
          value={stackId(value.off_hand)}
          registry="item"
          suggest={props.suggest}
          testId="mob-held-off"
          onCommit={(text) => setStack('off_hand', text)}
        />
        {tools.on && (
          <NumberField
            label="Drop chance (0 to 1)"
            value={value.drop_chance}
            allowEmpty
            testId="mob-held-drop-chance"
            onCommit={(next) => tools.setField('drop_chance', next, true)}
          />
        )}
      </div>
      <p className="text-muted text-xs" data-testid="mob-held-items-words">
        {heldWords(props.data)}
      </p>
      <p className="text-muted text-xs">
        A bow or crossbow pulls by itself while the mob uses it. Turn on Aiming in the preview to
        see the arms as the game holds them. Items in hands need the Fabric mod jar.
      </p>
      <FieldProblems
        problems={props.problems}
        component={HELD}
        keys={['main_hand', 'off_hand', 'drop_chance']}
      />
    </Section>
  );
}

export default HeldItemsSection;
