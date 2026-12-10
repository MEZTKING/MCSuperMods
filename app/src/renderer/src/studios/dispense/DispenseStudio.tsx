/**
 * The dispense behaviour Studio (ADR 0149 D4; B1212) for `minecraft:dispense_behavior`: **What the
 * dispenser does**, the steps it tries in order in plain words (each a thing a dispenser can do,
 * from the target's facts), with the settings a step takes (a shot's power, spread, distance and
 * sound; a block change's rule); **Items that use it**, the project's items that name it. The id
 * and the raw list are the shared Name, Where it goes and Every setting. The live view is the
 * preview panel's (`DispenseLiveView`) and Try it's dispenser. Loaded lazily by `./studios.tsx`.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';
import { DISPENSE_TYPE_WORDS, type DispenseEntry, dispenseTypeWords } from '@msm/sim';
import { Button } from '../../components/ui/Button';
import { typingKey } from '../../forms/context';
import { ProblemsAt } from '../blocks-items/parts';
import { IdField, NumberField } from '../structures/pickers';
import type { StudioProps } from '../types';
import { WordsSelect } from '../words-select';
import { Section } from '../worldgen/parts';
import {
  dataOf,
  dispenseComponentKey,
  itemsUsing,
  newStep,
  playedInTryIt,
  stepsOf,
  stepsWords,
} from './dispense-model';

/** The words of each type, with a capital letter, for the step picker. */
const STEP_WORDS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(DISPENSE_TYPE_WORDS).map(([type, words]) => [
    type,
    words.charAt(0).toUpperCase() + words.slice(1),
  ]),
);

/** The settings of a shot, in words. */
const SHOT_FIELDS: readonly (readonly [string, string])[] = [
  ['power', 'Speed (vanilla 1.1)'],
  ['uncertainty', 'Spread (vanilla 6)'],
  ['scale', 'How far out it starts (blocks)'],
];

/** The settings of one step. */
function StepSettings(props: {
  step: DispenseEntry;
  index: number;
  suggest: StudioProps['suggest'];
  onSettings(next: DispenseEntry['settings'], coalesce?: string): void;
}) {
  const { step, index, onSettings } = props;
  if (step.type === 'transform_block') {
    const value = step.settings.transformer;
    return (
      <IdField
        label="How the block changes"
        value={typeof value === 'string' ? value : ''}
        registry="block_transformer"
        suggest={props.suggest}
        testId={`dispense-step-${index}-transformer`}
        onCommit={(text) => onSettings({ ...step.settings, transformer: text })}
      />
    );
  }
  if (step.type !== 'shoot_projectile') return null;
  const sound =
    typeof step.settings.sound === 'object' &&
    step.settings.sound !== null &&
    !Array.isArray(step.settings.sound)
      ? step.settings.sound
      : undefined;
  return (
    <div className="flex flex-wrap items-end gap-2">
      {SHOT_FIELDS.map(([key, label]) => (
        <NumberField
          key={key}
          label={label}
          value={step.settings[key]}
          testId={`dispense-step-${index}-${key}`}
          onCommit={(value) =>
            onSettings({ ...step.settings, [key]: value ?? 0 }, typingKey(`/${index}/${key}`))
          }
        />
      ))}
      <IdField
        label="Sound"
        value={typeof sound?.sound === 'string' ? sound.sound : ''}
        registry="sound_event"
        suggest={props.suggest}
        testId={`dispense-step-${index}-sound`}
        onCommit={(text) => {
          const { sound: _old, ...rest } = step.settings;
          onSettings(
            text.trim() === ''
              ? rest
              : { ...rest, sound: { volume: 1, pitch: 1, ...(sound ?? {}), sound: text.trim() } },
          );
        }}
      />
    </div>
  );
}

/** The dispense behaviour Studio. */
export default function DispenseStudio(props: StudioProps) {
  const { project, element, problems, onChange, target } = props;
  const facts = target.items?.dispenseBehaviours;
  const steps = stepsOf(element.data);
  const types = facts?.types.map((type) => type.id) ?? Object.keys(DISPENSE_TYPE_WORDS);
  const write = (next: readonly DispenseEntry[], coalesce?: string) =>
    onChange('', dataOf(next) as Json, coalesce === undefined ? undefined : { coalesce });
  const replace = (index: number, step: DispenseEntry, coalesce?: string) =>
    write(
      steps.map((one, at) => (at === index ? step : one)),
      coalesce,
    );
  const move = (index: number, by: number) => {
    const next = [...steps];
    const [step] = next.splice(index, 1);
    if (step !== undefined) next.splice(index + by, 0, step);
    write(next);
  };
  const users = itemsUsing(project, element.id, dispenseComponentKey(facts));

  return (
    <section
      aria-label="Dispense behaviour Studio"
      data-testid="dispense-studio"
      className="flex flex-col gap-4"
    >
      <ProblemsAt problems={problems} pointer="" />
      {facts === undefined && (
        <p role="status" className="text-warning text-sm" data-testid="dispense-not-in-version">
          Minecraft {target.mcVersion} has no dispense behaviours, so this one is left out of the
          mod. Move your mod to a newer Minecraft with File, Move to another Minecraft version… to
          use it.
        </p>
      )}
      <Section
        title="What the dispenser does"
        testId="dispense-steps"
        why="A dispenser holding an item that uses this tries these in order; the first that can happen does."
      >
        <p className="text-sm" data-testid="dispense-steps-words">
          {stepsWords(steps)}
        </p>
        <ol className="flex flex-col gap-3">
          {steps.map((step, index) => (
            <li key={index} className="flex flex-col gap-1" data-testid={`dispense-step-${index}`}>
              <div className="flex flex-wrap items-end gap-2">
                <WordsSelect
                  label={index === 0 ? 'First it tries to' : 'Or else'}
                  value={step.type}
                  choices={types.includes(step.type) ? types : [...types, step.type]}
                  words={STEP_WORDS}
                  testId={`dispense-step-${index}-type`}
                  onChange={(type) => {
                    if (type !== undefined) replace(index, newStep(type));
                  }}
                />
                <Button
                  className="text-xs"
                  disabled={index === 0}
                  aria-label="Try this one sooner"
                  data-testid={`dispense-step-${index}-up`}
                  onClick={() => move(index, -1)}
                >
                  Sooner
                </Button>
                <Button
                  className="text-xs"
                  disabled={index === steps.length - 1}
                  aria-label="Try this one later"
                  data-testid={`dispense-step-${index}-down`}
                  onClick={() => move(index, 1)}
                >
                  Later
                </Button>
                <Button
                  className="text-xs"
                  data-testid={`dispense-step-${index}-remove`}
                  onClick={() => write(steps.filter((_, at) => at !== index))}
                >
                  Remove
                </Button>
              </div>
              {!playedInTryIt(step.type) && (
                <p className="text-muted text-xs" data-testid={`dispense-step-${index}-said`}>
                  Try it says this one instead of playing it: it {dispenseTypeWords(step.type)} only
                  in Minecraft.
                </p>
              )}
              <StepSettings
                step={step}
                index={index}
                suggest={props.suggest}
                onSettings={(settings, coalesce) =>
                  replace(index, { type: step.type, settings }, coalesce)
                }
              />
              <ProblemsAt problems={problems} pointer={`/${index}`} />
              <ProblemsAt problems={problems} pointer={`/${index}/type`} />
            </li>
          ))}
        </ol>
        <Button
          className="self-start text-xs"
          data-testid="dispense-add-step"
          onClick={() => write([...steps, newStep('drop_item')])}
        >
          Add a step
        </Button>
      </Section>
      <Section
        title="Items that use it"
        testId="dispense-users"
        why="An item uses it when its “When a dispenser uses it” names it, in the Item Studio."
      >
        {users.length === 0 ? (
          <p className="text-muted text-xs" data-testid="dispense-users-none">
            No item of this project uses it yet. Pick it in an item’s “When a dispenser uses it”.
          </p>
        ) : (
          <ul className="text-sm" data-testid="dispense-users-list">
            {users.map((id) => (
              <li key={id}>{id.slice(id.indexOf(':') + 1).replace(/_/g, ' ')}</li>
            ))}
          </ul>
        )}
      </Section>
    </section>
  );
}
