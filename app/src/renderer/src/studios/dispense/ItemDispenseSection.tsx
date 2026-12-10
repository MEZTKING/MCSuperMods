/**
 * The Item Studio's **When a dispenser uses it** (ADR 0149 D4; B1212): which dispense behaviour a
 * dispenser plays with the item, the vanilla component `dispense_behavior` written through the
 * passthrough `msm:components`. The choices are the project's behaviours and vanilla's (from the
 * target's facts), each in words; a list of steps written in place stays as it is and is edited
 * under Every setting. On a target without dispense behaviours the section says so and offers only
 * to remove a setting the item already has. A chunk of its own, loaded by `ItemStudio.tsx`.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject, Project, TargetFacts } from '@msm/plugin-api';
import type { FormProblem } from '../../forms';
import { ProblemsAt } from '../blocks-items/parts';
import { WordsSelect } from '../words-select';
import { Section } from '../worldgen/parts';
import {
  behaviourChoices,
  dispenseComponentKey,
  itemSetting,
  stepsOf,
  stepsWords,
} from './dispense-model';

/** Props of {@link ItemDispenseSection}. */
export interface ItemDispenseSectionProps {
  project: Project;
  data: Json;
  target: TargetFacts;
  problems: readonly FormProblem[];
  /** The item's `msm:components`, or `undefined` when it has none. */
  passthrough: JsonObject | undefined;
  setPassthrough(next: JsonObject | undefined): void;
}

/** The section. */
export default function ItemDispenseSection(props: ItemDispenseSectionProps) {
  const { project, data, target, problems, passthrough } = props;
  const facts = target.items?.dispenseBehaviours;
  const key = dispenseComponentKey(facts);
  const value = itemSetting(data, key);
  const ownKey =
    passthrough !== undefined && passthrough[key] === undefined && value !== undefined
      ? key.slice(key.indexOf(':') + 1)
      : key;
  const choices = behaviourChoices(project, facts);
  const write = (next: Json | undefined) => {
    const rest: JsonObject = { ...(passthrough ?? {}) };
    delete rest[ownKey];
    if (next !== undefined) rest[key] = next;
    props.setPassthrough(Object.keys(rest).length === 0 ? undefined : rest);
  };
  const pointer = `/components/msm:components/${ownKey.replaceAll('~', '~0').replaceAll('/', '~1')}`;

  return (
    <Section
      title="When a dispenser uses it"
      testId="item-dispense"
      why="What a dispenser does with the item when powered: shoot it, place it, pour it, or just drop it."
    >
      {facts === undefined ? (
        <p role="status" className="text-muted text-xs" data-testid="item-dispense-not-in-version">
          Minecraft {target.mcVersion} has no dispense behaviours: a dispenser drops the item.
          {value !== undefined &&
            ' Remove the setting this item has, or move your mod to a newer Minecraft.'}
        </p>
      ) : Array.isArray(value) ? (
        <p className="text-sm" data-testid="item-dispense-own-steps">
          Its own steps: {stepsWords(stepsOf(value))} Change them under “Every setting”, at the
          bottom.
        </p>
      ) : (
        <WordsSelect
          label="A dispenser"
          value={typeof value === 'string' ? value : undefined}
          choices={choices.map((choice) => choice.id)}
          words={Object.fromEntries(choices.map((choice) => [choice.id, choice.words]))}
          emptyLabel="Does what it does with most items (drops it)"
          testId="item-dispense-behaviour"
          onChange={(next) => write(next)}
        />
      )}
      {value !== undefined && (facts === undefined || Array.isArray(value)) && (
        <button
          type="button"
          className="self-start text-accent text-xs underline"
          data-testid="item-dispense-remove"
          onClick={() => write(undefined)}
        >
          Remove the setting
        </button>
      )}
      <ProblemsAt problems={problems} pointer={pointer} />
    </Section>
  );
}
