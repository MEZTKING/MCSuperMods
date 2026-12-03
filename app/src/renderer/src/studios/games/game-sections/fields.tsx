/**
 * The parts every Game Studio section is made of (B732): what a section receives
 * ({@link GameParts}), the wrapper that names each control's place in the game ({@link At}: the
 * schema field it edits, for the test that every field is reachable, and the pointer the hub's
 * Areas and Teams tabs focus), the pickers for the game's own roles and the mod's own things,
 * a length of time, a raw value and an item made for the game.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { Trash2 } from 'lucide-react';
import { createContext, type ReactNode, useContext, useId, useState } from 'react';
import type { ThingSort } from '../../../components/thing-picker/ThingPicker';
import { buttonClass } from '../../../components/ui/Button';
import { inputClass } from '../../../forms';
import { typingKey } from '../../../forms/context';
import { asObject, pathSetter } from '../../blocks-items/blocks-items-model';
import { TextField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import type { StudioProps } from '../../types';
import { type JsonObject, objectOf, textOf } from '../games-model';
import { NamedIdField, PosField, ThingField } from '../pickers';
import {
  DURATION_UNITS,
  type DurationUnit,
  durationUnitOf,
  type GameMechanic,
  type GameRole,
  recipeCells,
  recipeFromCells,
  rolesOf,
} from './game-model';

/** A path into the game's data. */
export type GamePath = readonly (string | number)[];

/** What the Game Studio's sections receive. */
export interface GameParts {
  readonly studio: StudioProps;
  /** The game's data. */
  readonly game: JsonObject;
  /** Sets a value at a path of the game (`undefined` removes it). */
  set(path: GamePath, value: Json | undefined, typing?: boolean): void;
  /** The game's roles. */
  readonly roles: readonly GameRole[];
}

/** {@link GameParts} for a Studio. */
export function gameParts(studio: StudioProps): GameParts {
  const game = asObject(studio.element.data);
  const setter = pathSetter(studio.element.data, studio.onChange);
  return {
    studio,
    game,
    roles: rolesOf(game),
    set: (path, value, typing) =>
      setter(path, value, typing === true ? typingKey(pointerOf(path)) : undefined),
  };
}

/** The pointer of a path. */
export function pointerOf(path: GamePath): string {
  return path.map((key) => `/${String(key).replaceAll('~', '~0').replaceAll('/', '~1')}`).join('');
}

/**
 * The pointer the Studio was last asked to focus (kept after it is focused, so a field moved out
 * of More options for it stays in view), or `null`.
 */
export const FocusContext = createContext<string | null>(null);

/** Whether the field at `pointer` (or inside it) was asked for: show it in the main area. */
export function useAskedFor(pointer: string): boolean {
  const asked = useContext(FocusContext);
  return asked !== null && (asked === pointer || asked.startsWith(`${pointer}/`));
}

/**
 * One place in the game: `field` names the schema fields it edits, space-separated
 * (`mechanics[hearts].start`, read by the test that every field is reachable), `pointer` where
 * the Studio focuses it.
 */
export function At(props: { field: string; pointer?: string; children: ReactNode }) {
  return (
    <div
      className="flex min-w-0 flex-col gap-1"
      data-field={props.field}
      data-pointer={props.pointer}
    >
      {props.children}
    </div>
  );
}

/** A choice of the game's roles (the role's name; its id is in More options of the Roles). */
export function RoleField(props: {
  label: string;
  roles: readonly GameRole[];
  value: string;
  testId: string;
  emptyLabel?: string;
  onChange(value: string | undefined): void;
}) {
  const labels = Object.fromEntries(props.roles.map((role) => [role.id, role.name]));
  return (
    <ChoiceField
      label={props.label}
      value={props.value === '' ? undefined : props.value}
      choices={props.roles.map((role) => role.id)}
      labels={labels}
      testId={props.testId}
      {...(props.emptyLabel === undefined ? {} : { emptyLabel: props.emptyLabel })}
      onChange={props.onChange}
    />
  );
}

/** One of the mod's own things of `kind` (a team, area, timer, score or kit), by its name. */
export function OwnThingField(props: {
  parts: GameParts;
  kind: string;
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
      registry={props.kind}
      kinds={[props.kind]}
      testId={props.testId}
      emptyLabel={props.emptyLabel}
      suggest={studio.suggest}
      onChange={props.onChange}
    />
  );
}

/** A length of time typed in seconds, minutes, hours or days. */
export function DurationField(props: {
  label: string;
  seconds: number;
  testId: string;
  disabled?: boolean;
  onCommit(seconds: number): void;
}) {
  const [unit, setUnit] = useState<DurationUnit>(() => durationUnitOf(props.seconds));
  const id = useId();
  const count = props.seconds / DURATION_UNITS[unit];
  return (
    <div className="flex flex-wrap items-end gap-2" data-testid={props.testId}>
      <NumberField
        label={props.label}
        value={Number.isInteger(count) ? count : Number(count.toFixed(2))}
        testId={`${props.testId}-count`}
        onCommit={(value) => {
          if (value === undefined || value <= 0) return;
          props.onCommit(Math.max(1, Math.round(value * DURATION_UNITS[unit])));
        }}
      />
      <div className="flex flex-col gap-0.5 text-xs">
        <label htmlFor={id} className="sr-only">
          {props.label}: unit
        </label>
        <select
          id={id}
          className={inputClass}
          data-testid={`${props.testId}-unit`}
          value={unit}
          disabled={props.disabled}
          onChange={(event) => setUnit(event.target.value as DurationUnit)}
        >
          {Object.keys(DURATION_UNITS).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

/**
 * A raw value typed as text (an item's components, kept as the game reads them); shown only in
 * More options. An empty box removes it.
 */
export function RawField(props: {
  label: string;
  value: Json | undefined;
  testId: string;
  onCommit(value: Json | undefined): void;
}) {
  const id = useId();
  const external = props.value === undefined ? '' : JSON.stringify(props.value, null, 1);
  const [text, setText] = useState(external);
  const [shown, setShown] = useState(external);
  const [bad, setBad] = useState(false);
  if (shown !== external) {
    setShown(external);
    setText(external);
    setBad(false);
  }
  return (
    <div className="flex min-w-0 flex-col gap-0.5 text-xs">
      <label htmlFor={id} className="text-muted">
        {props.label}
      </label>
      <textarea
        id={id}
        rows={2}
        className={`${inputClass} font-mono`}
        data-testid={props.testId}
        aria-invalid={bad}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          if (event.target.value.trim() === '') {
            setBad(false);
            props.onCommit(undefined);
            return;
          }
          try {
            props.onCommit(JSON.parse(event.target.value) as Json);
            setBad(false);
          } catch {
            setBad(true);
          }
        }}
      />
    </div>
  );
}

/** A button that removes one thing of a list. */
export function RemoveButton(props: { label: string; testId: string; onClick(): void }) {
  return (
    <button
      type="button"
      className={`${buttonClass} self-start`}
      data-testid={props.testId}
      onClick={props.onClick}
    >
      <Trash2 size={14} aria-hidden />
      {props.label}
    </button>
  );
}

/** One item: the button with its name (the id in More options). */
export function ItemField(props: {
  parts: GameParts;
  label: string;
  value: Json | undefined;
  testId: string;
  sort?: ThingSort;
  emptyLabel?: string;
  onChange(value: string | undefined): void;
}) {
  const { studio } = props.parts;
  return (
    <ThingField
      project={studio.project}
      target={studio.target}
      sort={props.sort ?? 'item'}
      label={props.label}
      value={textOf(props.value)}
      testId={props.testId}
      suggest={studio.suggest}
      {...(props.emptyLabel === undefined ? {} : { emptyLabel: props.emptyLabel })}
      onChange={props.onChange}
    />
  );
}

/** A position, focused by the hub at `path`. */
export function PlaceField(props: {
  parts: GameParts;
  label: string;
  path: GamePath;
  field: string;
  testId: string;
  fallback?: [number, number, number];
}) {
  const value = props.path.reduce<Json | undefined>(
    (at, key) =>
      Array.isArray(at)
        ? at[key as number]
        : typeof at === 'object' && at !== null
          ? (at as JsonObject)[String(key)]
          : undefined,
    props.parts.game,
  );
  return (
    <At field={props.field} pointer={pointerOf(props.path)}>
      <PosField
        label={props.label}
        value={value}
        testId={props.testId}
        {...(props.fallback === undefined ? {} : { fallback: props.fallback })}
        onCommit={(pos) => props.parts.set(props.path, pos)}
      />
    </At>
  );
}

/** The nine cells of a shaped recipe, each an item. */
export function RecipeGrid(props: {
  parts: GameParts;
  value: Json | undefined;
  testId: string;
  onCommit(recipe: JsonObject | undefined): void;
}) {
  const cells = recipeCells(props.value);
  return (
    <fieldset className="flex flex-col gap-1" data-testid={props.testId}>
      <legend className="text-muted text-xs">The crafting grid</legend>
      <div className="grid w-fit grid-cols-3 gap-1">
        {cells.map((item, at) => (
          <ItemField
            key={at}
            parts={props.parts}
            label={`Row ${Math.floor(at / 3) + 1}, place ${(at % 3) + 1}`}
            value={item}
            emptyLabel="Empty"
            testId={`${props.testId}-${at}`}
            onChange={(value) => {
              const next = [...cells];
              next[at] = value ?? '';
              props.onCommit(recipeFromCells(next));
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

/**
 * An item made for the game (a Heart, a revive item): its name and the item it is made from in
 * the main area; its look and its crafting grid in More options (`more`).
 */
export function GameItemFields(props: {
  parts: GameParts;
  value: Json | undefined;
  path: GamePath;
  field: string;
  testId: string;
  /** Where the look and the grid go: rendered by the caller in its More options. */
  where: 'main' | 'more';
}) {
  const item = objectOf(props.value);
  const set = (key: string, value: Json | undefined, typing?: boolean) =>
    props.parts.set([...props.path, key], value, typing);
  if (props.where === 'main') {
    return (
      <div className="flex flex-wrap items-end gap-2">
        <At field={`${props.field}.name`}>
          <TextField
            label="Its name"
            value={item.name}
            testId={`${props.testId}-name`}
            onCommit={(value) => set('name', value ?? '', true)}
          />
        </At>
        <At field={`${props.field}.item`}>
          <ItemField
            parts={props.parts}
            label="Made from"
            value={item.item}
            testId={`${props.testId}-item`}
            onChange={(value) => set('item', value ?? 'minecraft:red_dye')}
          />
        </At>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <At field={`${props.field}.model`}>
        <TextField
          label="Its look (an item model; empty keeps the item’s own)"
          value={item.model}
          testId={`${props.testId}-model`}
          onCommit={(value) => set('model', value, true)}
        />
      </At>
      <At field={`${props.field}.recipe.pattern ${props.field}.recipe.key`}>
        <RecipeGrid
          parts={props.parts}
          value={item.recipe}
          testId={`${props.testId}-recipe`}
          onCommit={(recipe) => set('recipe', recipe)}
        />
      </At>
    </div>
  );
}

/** What a mechanic's section receives. */
export interface MechanicProps {
  readonly parts: GameParts;
  readonly mechanic: GameMechanic;
}

/** Sets a value at a path of the mechanic. */
export function mechanicSetter(props: MechanicProps) {
  return (path: GamePath, value: Json | undefined, typing?: boolean): void =>
    props.parts.set(['mechanics', props.mechanic.index, ...path], value, typing);
}

/** The pointer of the mechanic (or of a path in it). */
export function mechanicPointer(props: MechanicProps, path: GamePath = []): string {
  return pointerOf(['mechanics', props.mechanic.index, ...path]);
}

/** **Take … out of this game**, in a mechanic's More options. */
export function TakeOut(props: MechanicProps & { label: string }) {
  return (
    <At field="mechanics[].type">
      <RemoveButton
        label={props.label}
        testId={`game-take-out-${props.mechanic.type}`}
        onClick={() => props.parts.set(['mechanics', props.mechanic.index], undefined)}
      />
    </At>
  );
}
