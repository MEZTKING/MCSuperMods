/**
 * The Story Studio's sections (B742): **Start and tab**, **People** and **Steps**, each in plain
 * words with its ids and rarer settings in **More options** (ADR 0130). Every field sits in an
 * `At` naming the schema fields it edits, so the Studio's test can walk the schema.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import {
  readStory,
  STORY_DOES_KINDS,
  STORY_WHEN_KINDS,
  type StoryModel,
  storyNames,
} from '@msm/plugin-games';
import { Play, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { buttonClass } from '../../../components/ui/Button';
import { inputClass } from '../../../forms';
import { CheckField, TextField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import {
  At,
  type GameParts,
  ItemField,
  OwnThingField,
  PlaceField,
  RemoveButton,
} from '../game-sections/fields';
import {
  DIALOG_KIND,
  FUNCTION_KIND,
  isObject,
  type JsonObject,
  LOOT_TABLE_KIND,
  listOf,
  objectOf,
  STRUCTURE_KIND,
  textOf,
} from '../games-model';
import { NamedIdField } from '../pickers';
import { CommandLines } from '../shell';
import {
  DOES_LABELS,
  doesWords,
  LOOK_LABELS,
  START_WORDS,
  WHEN_LABELS,
  whenWords,
} from './story-words';

/** The most people and steps a story holds (the schema's limits). */
const MOST_PEOPLE = 32;
const MOST_STEPS = 64;
const MOST_DOES = 16;

const num = (value: Json | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** An id from words: lower case letters, digits and `_`, at most 32. */
export function idFrom(words: string, taken: readonly string[], fallback: string): string {
  const base =
    words
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/g, '_')
      .replaceAll(/^_+|_+$/g, '')
      .slice(0, 28) || fallback;
  let id = base;
  for (let n = 2; taken.includes(id); n += 1) id = `${base}_${n}`;
  return id;
}

/** Lines typed one a line. */
export function LinesField(props: {
  label: string;
  value: Json | undefined;
  testId: string;
  onCommit(lines: string[]): void;
}) {
  const id = useId();
  const external = listOf(props.value)
    .filter((line): line is string => typeof line === 'string')
    .join('\n');
  const [text, setText] = useState(external);
  const [shown, setShown] = useState(external);
  if (shown !== external) {
    setShown(external);
    setText(external);
  }
  return (
    <div className="flex min-w-0 flex-col gap-0.5 text-xs">
      <label htmlFor={id} className="text-muted">
        {props.label}
      </label>
      <textarea
        id={id}
        rows={2}
        className={inputClass}
        data-testid={props.testId}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          const lines = event.target.value.split('\n');
          // A line being typed stays; empty lines at the end are left out.
          while (lines.length > 0 && lines.at(-1)?.trim() === '') lines.pop();
          props.onCommit(lines.slice(0, 16));
        }}
      />
    </div>
  );
}

const START_CHOICES = ['first_join', 'game_start', 'command'];

/** **Start and tab**: the name, when it starts, its tab and whether it can be played again. */
export function StartSection(props: { parts: GameParts; storyId: string }) {
  const { parts } = props;
  const tab = objectOf(parts.game.tab);
  const names = storyNames(props.storyId);
  const lines = [
    `/function ${names.fn('start')}`,
    `/function ${names.fn('start_everyone')}`,
    ...(parts.game.repeatable === true ? [`/function ${names.fn('restart')}`] : []),
    `/advancement revoke @s from ${names.root}`,
  ];
  return (
    <Section
      title="Start and tab"
      testId="story-start"
      more={
        <div className="flex flex-col gap-2">
          <At field="tab.background">
            <TextField
              label="The tab’s background picture (empty: the game’s stone)"
              value={tab.background}
              testId="story-tab-background"
              onCommit={(value) =>
                parts.set(['tab', 'background'], value === '' ? undefined : value, true)
              }
            />
          </At>
          <CommandLines lines={lines} testId="story-command-lines" />
        </div>
      }
    >
      <At field="name">
        <TextField
          label="Name"
          value={parts.game.name}
          testId="story-name"
          onCommit={(value) => parts.set(['name'], value ?? '', true)}
        />
      </At>
      <At field="start">
        <ChoiceField
          label="It starts"
          value={textOf(parts.game.start) || 'command'}
          choices={START_CHOICES}
          labels={START_WORDS}
          testId="story-start-when"
          onChange={(value) => value !== undefined && parts.set(['start'], value)}
        />
      </At>
      <At field="tab.title">
        <TextField
          label="The tab’s title in the advancements screen"
          value={tab.title}
          testId="story-tab-title"
          onCommit={(value) => parts.set(['tab', 'title'], value ?? '', true)}
        />
      </At>
      <At field="tab.description">
        <TextField
          label="The line under the title"
          value={tab.description}
          testId="story-tab-description"
          onCommit={(value) => parts.set(['tab', 'description'], value ?? '', true)}
        />
      </At>
      <At field="tab.icon">
        <ItemField
          parts={parts}
          label="The tab’s picture"
          value={tab.icon}
          testId="story-tab-icon"
          onChange={(value) => value !== undefined && parts.set(['tab', 'icon'], value)}
        />
      </At>
      <At field="repeatable">
        <CheckField
          label="Players can play it again once it is finished (Start again)"
          checked={parts.game.repeatable === true}
          testId="story-repeatable"
          onChange={(checked) => parts.set(['repeatable'], checked)}
        />
      </At>
    </Section>
  );
}

/** **People**: who players talk to, how they look, where they stand and what they say. */
export function PeopleSection(props: { parts: GameParts }) {
  const { parts } = props;
  const people = listOf(parts.game.people);
  const ids = people.map((person) => textOf(objectOf(person).id));
  return (
    <Section
      title="People"
      testId="story-people"
      more={
        <div className="flex flex-col gap-2">
          {people.map((value, at) => (
            <At key={`more-${at}`} field="people[].id">
              <TextField
                label={`${textOf(objectOf(value).name) || `Person ${at + 1}`}: id, used by the steps`}
                value={objectOf(value).id}
                testId={`story-person-${at}-id`}
                onCommit={(next) => parts.set(['people', at, 'id'], next ?? '', true)}
              />
            </At>
          ))}
        </div>
      }
    >
      {people.length === 0 && (
        <p className="text-muted text-xs" data-testid="story-people-none">
          No people yet. Add someone for players to talk to.
        </p>
      )}
      {people.map((value, at) => {
        const person = objectOf(value);
        const look = textOf(person.look) || 'villager';
        return (
          <div
            key={`person-${at}`}
            className="flex flex-col gap-2 rounded border border-border p-2"
            data-testid={`story-person-${at}`}
          >
            <div className="flex flex-wrap items-end gap-2">
              <At field="people[].name">
                <TextField
                  label="Name"
                  value={person.name}
                  testId={`story-person-${at}-name`}
                  onCommit={(next) => parts.set(['people', at, 'name'], next ?? '', true)}
                />
              </At>
              <At field="people[].look">
                <ChoiceField
                  label="Looks like"
                  value={look}
                  choices={Object.keys(LOOK_LABELS)}
                  labels={LOOK_LABELS}
                  testId={`story-person-${at}-look`}
                  onChange={(next) => next !== undefined && parts.set(['people', at, 'look'], next)}
                />
              </At>
              {look === 'mob' && (
                <At field="people[].mob">
                  <ItemField
                    parts={parts}
                    sort="mob"
                    label="Which mob"
                    value={person.mob}
                    testId={`story-person-${at}-mob`}
                    onChange={(next) => parts.set(['people', at, 'mob'], next)}
                  />
                </At>
              )}
              <RemoveButton
                label="Remove"
                testId={`story-person-${at}-remove`}
                onClick={() => parts.set(['people', at], undefined)}
              />
            </div>
            <PlaceField
              parts={parts}
              label="Stands at"
              path={['people', at, 'at']}
              field="people[].at"
              testId={`story-person-${at}-at`}
            />
            <At field="people[].lines">
              <LinesField
                label="What they say, one line a line"
                value={person.lines}
                testId={`story-person-${at}-lines`}
                onCommit={(lines) => parts.set(['people', at, 'lines'], lines, true)}
              />
            </At>
          </div>
        );
      })}
      {people.length < MOST_PEOPLE && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="story-person-add"
          onClick={() =>
            parts.set(
              ['people'],
              [
                ...people,
                {
                  id: idFrom('person', ids, 'person'),
                  name: 'Someone',
                  look: 'villager',
                  at: [0, 64, 0],
                  lines: ['Hello!'],
                },
              ],
            )
          }
        >
          <Plus size={14} aria-hidden />
          Add a person
        </button>
      )}
    </Section>
  );
}

/** The fields of a step's `when`. */
function WhenFields(props: {
  parts: GameParts;
  at: number;
  when: JsonObject;
  model: StoryModel;
  stepId: string;
}) {
  const { parts, at, when, model } = props;
  const path = ['steps', at, 'when'];
  const type = textOf(when.type) || 'given';
  const set = (key: string, value: Json | undefined, typing?: boolean) =>
    parts.set([...path, key], value, typing);
  switch (type) {
    case 'talks_to':
      return (
        <At field="steps[].when.person">
          <ChoiceField
            label="Who"
            value={textOf(when.person) || undefined}
            choices={model.people.map((person) => person.id)}
            labels={Object.fromEntries(model.people.map((person) => [person.id, person.name]))}
            emptyLabel="Nobody yet"
            testId={`story-step-${at}-person`}
            onChange={(next) => set('person', next ?? '')}
          />
        </At>
      );
    case 'enters_area':
      return (
        <At field="steps[].when.area">
          <OwnThingField
            parts={parts}
            kind="msm:area"
            label="Which area"
            value={when.area}
            testId={`story-step-${at}-area`}
            emptyLabel="No area yet"
            onChange={(next) => set('area', next ?? '')}
          />
        </At>
      );
    case 'has_item':
      return (
        <At field="steps[].when.item">
          <ItemField
            parts={parts}
            label="Which item"
            value={when.item}
            testId={`story-step-${at}-item`}
            onChange={(next) => next !== undefined && set('item', next)}
          />
        </At>
      );
    case 'defeats':
      return (
        <div className="flex flex-wrap items-end gap-2">
          <At field="steps[].when.entity_type">
            <ItemField
              parts={parts}
              sort="mob"
              label="Which mob"
              value={when.entity_type}
              testId={`story-step-${at}-mob`}
              onChange={(next) => next !== undefined && set('entity_type', next)}
            />
          </At>
          <At field="steps[].when.count">
            <NumberField
              label="How many"
              value={num(when.count, 1)}
              integer
              testId={`story-step-${at}-count`}
              onCommit={(next) =>
                next !== undefined && set('count', Math.min(1000, Math.max(1, next)), true)
              }
            />
          </At>
        </div>
      );
    case 'finishes_step': {
      const others = model.steps.filter((step) => step.id !== props.stepId);
      return (
        <At field="steps[].when.step">
          <ChoiceField
            label="Which step"
            value={textOf(when.step) || undefined}
            choices={others.map((step) => step.id)}
            labels={Object.fromEntries(others.map((step) => [step.id, step.title]))}
            emptyLabel="No step yet"
            testId={`story-step-${at}-waits-for`}
            onChange={(next) => set('step', next ?? '')}
          />
        </At>
      );
    }
    default:
      return null;
  }
}

/** A new `when` of `type`, with its fields filled. */
function newWhen(type: string, model: StoryModel): JsonObject {
  switch (type) {
    case 'talks_to':
      return { type, person: model.people[0]?.id ?? '' };
    case 'enters_area':
      return { type, area: '' };
    case 'has_item':
      return { type, item: 'minecraft:emerald' };
    case 'defeats':
      return { type, entity_type: 'minecraft:zombie', count: 1 };
    case 'finishes_step':
      return { type, step: model.steps[0]?.id ?? '' };
    default:
      return { type: 'given' };
  }
}

/** A new `does` of `type`, with its fields filled. */
function newDoes(type: string): JsonObject {
  switch (type) {
    case 'say':
      return { type, lines: ['Well done!'] };
    case 'dialog':
      return { type, dialog: '' };
    case 'give':
      return { type, item: 'minecraft:emerald', count: 1 };
    case 'teleport':
      return { type, at: [0, 64, 0] };
    case 'start_timer':
      return { type, timer: '' };
    case 'place_building':
      return { type, structure: '', at: [0, 64, 0] };
    case 'run_function':
      return { type, function: '' };
    case 'experience':
      return { type, amount: 10 };
    default:
      return { type: 'loot', loot_table: 'minecraft:chests/simple_dungeon' };
  }
}

/** A named id (a dialog, building, function or loot table): the project's and the game's names. */
function NamedId(props: {
  parts: GameParts;
  kind: string;
  registry: string;
  label: string;
  value: Json | undefined;
  testId: string;
  emptyLabel: string;
  onChange(value: string | undefined): void;
}) {
  const { studio } = props.parts;
  return (
    <NamedIdField
      project={studio.project}
      label={props.label}
      value={textOf(props.value)}
      registry={props.registry}
      kinds={[props.kind]}
      testId={props.testId}
      emptyLabel={props.emptyLabel}
      suggest={studio.suggest}
      onChange={props.onChange}
    />
  );
}

/** The fields of one thing a step does. */
function DoesFields(props: {
  parts: GameParts;
  path: readonly (string | number)[];
  does: JsonObject;
  testId: string;
}) {
  const { parts, does, testId } = props;
  const path = props.path;
  const set = (key: string, value: Json | undefined, typing?: boolean) =>
    parts.set([...path, key], value, typing);
  switch (textOf(does.type)) {
    case 'say':
      return (
        <At field="steps[].does[].lines">
          <LinesField
            label="The lines, one a line"
            value={does.lines}
            testId={`${testId}-lines`}
            onCommit={(lines) => set('lines', lines, true)}
          />
        </At>
      );
    case 'dialog':
      return (
        <At field="steps[].does[].dialog">
          <NamedId
            parts={parts}
            kind={DIALOG_KIND}
            registry="dialog"
            label="Which dialog"
            value={does.dialog}
            testId={`${testId}-dialog`}
            emptyLabel="No dialog yet"
            onChange={(next) => set('dialog', next ?? '')}
          />
        </At>
      );
    case 'give':
      return (
        <div className="flex flex-wrap items-end gap-2">
          <At field="steps[].does[].kit">
            <OwnThingField
              parts={parts}
              kind="msm:kit"
              label="A kit"
              value={does.kit}
              testId={`${testId}-kit`}
              emptyLabel="No kit: an item"
              onChange={(next) => set('kit', next)}
            />
          </At>
          {does.kit === undefined && (
            <>
              <At field="steps[].does[].item">
                <ItemField
                  parts={parts}
                  label="The item"
                  value={does.item}
                  testId={`${testId}-item`}
                  onChange={(next) => set('item', next)}
                />
              </At>
              <At field="steps[].does[].count">
                <NumberField
                  label="How many"
                  value={num(does.count, 1)}
                  integer
                  testId={`${testId}-count`}
                  onCommit={(next) =>
                    next !== undefined && set('count', Math.min(99, Math.max(1, next)), true)
                  }
                />
              </At>
            </>
          )}
        </div>
      );
    case 'teleport':
      return (
        <PlaceField
          parts={parts}
          label="To"
          path={[...path, 'at']}
          field="steps[].does[].at"
          testId={`${testId}-at`}
        />
      );
    case 'start_timer':
      return (
        <At field="steps[].does[].timer">
          <OwnThingField
            parts={parts}
            kind="msm:timer"
            label="Which timer"
            value={does.timer}
            testId={`${testId}-timer`}
            emptyLabel="No timer yet"
            onChange={(next) => set('timer', next ?? '')}
          />
        </At>
      );
    case 'place_building':
      return (
        <div className="flex flex-col gap-2">
          <At field="steps[].does[].structure">
            <NamedId
              parts={parts}
              kind={STRUCTURE_KIND}
              registry="structure"
              label="Which building"
              value={does.structure}
              testId={`${testId}-structure`}
              emptyLabel="No building yet"
              onChange={(next) => set('structure', next ?? '')}
            />
          </At>
          <PlaceField
            parts={parts}
            label="Its corner at"
            path={[...path, 'at']}
            field="steps[].does[].at"
            testId={`${testId}-at`}
          />
        </div>
      );
    case 'run_function':
      return (
        <At field="steps[].does[].function">
          <NamedId
            parts={parts}
            kind={FUNCTION_KIND}
            registry="function"
            label="Which function"
            value={does.function}
            testId={`${testId}-function`}
            emptyLabel="No function yet"
            onChange={(next) => set('function', next ?? '')}
          />
        </At>
      );
    case 'experience':
      return (
        <At field="steps[].does[].amount">
          <NumberField
            label="Experience points"
            value={num(does.amount, 10)}
            integer
            testId={`${testId}-amount`}
            onCommit={(next) =>
              next !== undefined && set('amount', Math.min(100_000, Math.max(1, next)), true)
            }
          />
        </At>
      );
    case 'loot':
      return (
        <At field="steps[].does[].loot_table">
          <NamedId
            parts={parts}
            kind={LOOT_TABLE_KIND}
            registry="loot_table"
            label="Which loot"
            value={does.loot_table}
            testId={`${testId}-loot`}
            emptyLabel="No loot yet"
            onChange={(next) => set('loot_table', next ?? '')}
          />
        </At>
      );
    default:
      return null;
  }
}

/** **Steps**: each step's title, the step it comes after, what finishes it and what happens then. */
export function StepsSection(props: { parts: GameParts; onPlayFrom(stepId: string): void }) {
  const { parts } = props;
  const steps = listOf(parts.game.steps);
  const model = readStory(parts.game);
  const ids = steps.map((step) => textOf(objectOf(step).id));
  const project = parts.studio.project;
  return (
    <Section
      title="Steps"
      testId="story-steps"
      more={
        <div className="flex flex-col gap-2">
          {steps.map((value, at) => {
            const step = objectOf(value);
            const when = objectOf(step.when);
            return (
              <div key={`more-${at}`} className="flex flex-wrap items-end gap-2">
                <At field="steps[].id">
                  <TextField
                    label={`${textOf(step.title) || `Step ${at + 1}`}: id, used by the other steps`}
                    value={step.id}
                    testId={`story-step-${at}-id`}
                    onCommit={(next) => parts.set(['steps', at, 'id'], next ?? '', true)}
                  />
                </At>
                {textOf(when.type) === 'has_item' && (
                  <At field="steps[].when.custom_data">
                    <TextField
                      label="Only an item with this custom data (as the game writes it)"
                      value={when.custom_data}
                      testId={`story-step-${at}-custom-data`}
                      onCommit={(next) =>
                        parts.set(
                          ['steps', at, 'when', 'custom_data'],
                          next === '' ? undefined : next,
                          true,
                        )
                      }
                    />
                  </At>
                )}
                <At field="steps[].toast">
                  <CheckField
                    label="Show a toast when it is finished"
                    checked={step.toast !== false}
                    testId={`story-step-${at}-toast`}
                    onChange={(checked) => parts.set(['steps', at, 'toast'], checked)}
                  />
                </At>
              </div>
            );
          })}
        </div>
      }
    >
      {steps.map((value, at) => {
        const step = objectOf(value);
        const stepId = textOf(step.id);
        const when = objectOf(step.when);
        const whenType = textOf(when.type) || 'given';
        const does = listOf(step.does).filter(isObject);
        const others = model.steps.filter((one) => one.id !== stepId);
        const parsed = model.steps[at];
        return (
          <div
            key={`step-${at}`}
            className="flex flex-col gap-2 rounded border border-border p-2"
            data-testid={`story-step-${at}`}
          >
            <p className="font-medium text-sm" data-testid={`story-step-${at}-sentence`}>
              {parsed === undefined ? '' : whenWords(parsed, model, project)}
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <At field="steps[].title">
                <TextField
                  label="Title"
                  value={step.title}
                  testId={`story-step-${at}-title`}
                  onCommit={(next) => parts.set(['steps', at, 'title'], next ?? '', true)}
                />
              </At>
              <At field="steps[].description">
                <TextField
                  label="The line under it"
                  value={step.description}
                  testId={`story-step-${at}-description`}
                  onCommit={(next) => parts.set(['steps', at, 'description'], next ?? '', true)}
                />
              </At>
              <At field="steps[].after">
                <ChoiceField
                  label="Comes after"
                  value={textOf(step.after) || undefined}
                  choices={others.map((one) => one.id)}
                  labels={Object.fromEntries(others.map((one) => [one.id, one.title]))}
                  emptyLabel="Nothing: a first step"
                  testId={`story-step-${at}-after`}
                  onChange={(next) => parts.set(['steps', at, 'after'], next)}
                />
              </At>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <At field="steps[].when.type">
                <ChoiceField
                  label="Finished when the player"
                  value={whenType}
                  choices={STORY_WHEN_KINDS}
                  labels={WHEN_LABELS}
                  testId={`story-step-${at}-when`}
                  onChange={(next) =>
                    next !== undefined && parts.set(['steps', at, 'when'], newWhen(next, model))
                  }
                />
              </At>
              <WhenFields parts={parts} at={at} when={when} model={model} stepId={stepId} />
            </div>
            <div className="flex flex-col gap-1" data-testid={`story-step-${at}-does`}>
              <span className="text-muted text-xs">Then</span>
              {does.length === 0 && (
                <p className="text-muted text-xs" data-testid={`story-step-${at}-does-none`}>
                  Nothing else happens.
                </p>
              )}
              {does.map((one, j) => {
                const testId = `story-step-${at}-does-${j}`;
                const shown = parsed?.does[j];
                return (
                  <div
                    key={`does-${j}`}
                    className="flex flex-wrap items-end gap-2"
                    data-testid={testId}
                  >
                    <At field="steps[].does[].type">
                      <ChoiceField
                        label={shown === undefined ? 'What happens' : doesWords(shown, project)}
                        value={textOf(one.type)}
                        choices={STORY_DOES_KINDS}
                        labels={DOES_LABELS}
                        testId={`${testId}-type`}
                        onChange={(next) =>
                          next !== undefined && parts.set(['steps', at, 'does', j], newDoes(next))
                        }
                      />
                    </At>
                    <DoesFields
                      parts={parts}
                      path={['steps', at, 'does', j]}
                      does={one}
                      testId={testId}
                    />
                    <RemoveButton
                      label="Remove"
                      testId={`${testId}-remove`}
                      onClick={() => parts.set(['steps', at, 'does', j], undefined)}
                    />
                  </div>
                );
              })}
              {does.length < MOST_DOES && (
                <button
                  type="button"
                  className={`${buttonClass} self-start`}
                  data-testid={`story-step-${at}-does-add`}
                  onClick={() =>
                    parts.set(['steps', at, 'does'], [...listOf(step.does), newDoes('say')])
                  }
                >
                  <Plus size={14} aria-hidden />
                  Add what happens
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <At field="steps[].hidden">
                <CheckField
                  label="Hidden in the advancements screen until it is finished"
                  checked={step.hidden === true}
                  testId={`story-step-${at}-hidden`}
                  onChange={(checked) => parts.set(['steps', at, 'hidden'], checked)}
                />
              </At>
              <At field="steps[].announce">
                <CheckField
                  label="Tell everyone in the chat"
                  checked={step.announce === true}
                  testId={`story-step-${at}-announce`}
                  onChange={(checked) => parts.set(['steps', at, 'announce'], checked)}
                />
              </At>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={buttonClass}
                data-testid={`story-step-${at}-play`}
                disabled={stepId === ''}
                onClick={() => props.onPlayFrom(stepId)}
              >
                <Play size={14} aria-hidden />
                Play from here
              </button>
              {steps.length > 1 && (
                <RemoveButton
                  label="Remove this step"
                  testId={`story-step-${at}-remove`}
                  onClick={() => parts.set(['steps', at], undefined)}
                />
              )}
            </div>
          </div>
        );
      })}
      {steps.length < MOST_STEPS && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="story-step-add"
          onClick={() => {
            const last = model.steps.at(-1);
            parts.set(
              ['steps'],
              [
                ...steps,
                {
                  id: idFrom('next step', ids, 'step'),
                  title: 'Next step',
                  description: '',
                  hidden: false,
                  ...(last === undefined || last.id === '' ? {} : { after: last.id }),
                  when: { type: 'given' },
                  does: [],
                  toast: true,
                  announce: false,
                },
              ],
            );
          }}
        >
          <Plus size={14} aria-hidden />
          Add a step
        </button>
      )}
    </Section>
  );
}
