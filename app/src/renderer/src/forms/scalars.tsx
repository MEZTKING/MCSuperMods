/**
 * Scalar controls: text (with completions), number (with slider when bounded), switch and
 * choice (select, or a segmented control for up to four values). A sound event or sound file
 * field has a Play button beside it (ADR 0121 D2, B622).
 */
import type { Json } from '@msm/core';
import type { NumericRange, SchemaNode } from '@msm/schemas';
import { useContext, useId, useMemo, useState } from 'react';
import { splitSoundId } from '../audio/resolve';
import { SoundPlayButton } from '../audio/SoundPlayButton';
import { isSoundEventRegistry, isSoundFileRegistry } from '../audio/sound-pickers';
import { ThingPicker, thingSections } from '../components/thing-picker/ThingPicker';
import { buttonClass } from '../components/ui/Button';
import { MoreOptions, usePlain } from '../components/ui/MoreOptions';
import { PlainThingsContext, plainIdWords, registrySort } from '../studios/plain-things';
import { type CompletionSource, typingKey, useForm } from './context';
import { plainHelp, valueWords } from './field-words';
import { isFractional, stripMinecraft } from './schema-utils';

const MAX_SUGGESTIONS = 50;

export const inputClass =
  'w-full min-w-0 min-h-7 rounded border border-border bg-bg px-1.5 py-0.5 text-sm aria-[invalid=true]:border-error';

interface ScalarProps {
  pointer: string;
  label: string;
  invalid: boolean;
  /** The schema's own key, naming the control inside a field's More options (ADR 0148 D2). */
  rawLabel?: string;
}

/** Suggestions for a string node from the host's completion source. */
export function suggestionsFor(
  node: SchemaNode & { kind: 'string' },
  completions: CompletionSource | undefined,
  prefix: string,
): string[] {
  if (completions === undefined) return [];
  const tags = node.tags ?? [];
  const out = new Set<string>();
  const registry = node.idRegistry;
  const idPath = node.idPath;
  if (tags.includes('texture_slot') || registry === 'texture') {
    for (const id of completions.projectIds('texture', prefix, idPath)) out.add(id);
  }
  if (registry === 'model') {
    for (const id of completions.projectIds('model', prefix)) out.add(id);
  }
  if (registry !== undefined && registry !== '') {
    for (const id of completions.suggest(registry, prefix, idPath)) out.add(id);
  }
  if (tags.includes('translation_key')) {
    for (const id of completions.suggest('translation_key', prefix)) out.add(id);
  }
  return [...out].slice(0, MAX_SUGGESTIONS);
}

/** The Play button of a sound event or sound file field, or `null`. */
function soundPlayFor(registry: string | undefined, value: string) {
  if (value === '') return null;
  if (isSoundEventRegistry(registry)) return <SoundPlayButton event={value} compact />;
  if (isSoundFileRegistry(registry)) {
    return <SoundPlayButton file={splitSoundId(value)} compact />;
  }
  return null;
}

/** Text input; typing coalesces into one undo step per field. */
export function StringControl(
  props: ScalarProps & { node: SchemaNode & { kind: 'string' }; value: string | undefined },
) {
  const plain = usePlain();
  const registry = props.node.idRegistry;
  // Plain (ADR 0148 D2): an id field shows the thing by name; the id is in its More options.
  if (plain && registry !== undefined && registry !== '') {
    return (
      <>
        <span className="flex min-w-0 items-center gap-1">
          <PlainIdValue
            label={props.label}
            registry={registry}
            value={props.value ?? ''}
            pointer={props.pointer}
          />
          {soundPlayFor(registry, (props.value ?? '').trim())}
        </span>
        <MoreOptions storageKey={`field${props.pointer}`}>
          <StringInput {...props} label={props.rawLabel ?? props.label} withoutPlay />
        </MoreOptions>
      </>
    );
  }
  return <StringInput {...props} />;
}

/** The words of an id field's value, with a picker by name where the registry has one. */
function PlainIdValue(props: { label: string; registry: string; value: string; pointer: string }) {
  const { onChange } = useForm();
  const things = useContext(PlainThingsContext);
  const [open, setOpen] = useState(false);
  const sort = registrySort(props.registry);
  const sections = useMemo(
    () =>
      open && things !== null && sort !== undefined
        ? thingSections({
            project: things.project,
            registries: things.registries,
            sort,
            texturesFolder: things.texturesFolder,
          })
        : [],
    [open, things, sort],
  );
  const words =
    props.value.trim() === '' ? 'None' : plainIdWords(things?.project, props.value, sort);
  if (sort === undefined || things === null) {
    return (
      <span className="py-0.5 text-sm" data-plain-id>
        {words}
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        className={`${buttonClass} self-start`}
        aria-label={`${props.label}: ${words}`}
        data-plain-id
        onClick={() => setOpen(true)}
      >
        {words}
      </button>
      {open && (
        <ThingPicker
          title={`${props.label}: pick one`}
          sort={sort}
          sections={sections}
          value={props.value === '' ? undefined : props.value}
          pictures={null}
          noneLabel="None"
          onCancel={() => setOpen(false)}
          onPick={(id) => {
            setOpen(false);
            onChange(props.pointer, id ?? '');
          }}
        />
      )}
    </>
  );
}

/** The text input of a string field, with its suggestions and a sound's Play button. */
function StringInput({
  node,
  value,
  pointer,
  label,
  invalid,
  withoutPlay,
}: ScalarProps & {
  node: SchemaNode & { kind: 'string' };
  value: string | undefined;
  /** Set where the Play button already stands beside the field's words (ADR 0148 D2). */
  withoutPlay?: boolean;
}) {
  const { onChange, completions } = useForm();
  const [text, setText] = useState(value ?? '');
  const listId = useId();
  // Reset during render, not in an effect: a mount effect can run after the first keystroke and wipe it.
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setText(value ?? '');
  }
  const suggestions = suggestionsFor(node, completions, text);
  const sound = withoutPlay === true ? null : soundPlayFor(node.idRegistry, (value ?? '').trim());
  const input = (
    <input
      type="text"
      aria-label={label}
      aria-invalid={invalid}
      className={inputClass}
      spellCheck={false}
      list={suggestions.length > 0 ? listId : undefined}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        onChange(pointer, event.target.value, { coalesce: typingKey(pointer) });
      }}
    />
  );
  return (
    <>
      {sound === null ? (
        input
      ) : (
        <span className="flex min-w-0 items-center gap-1">
          {input}
          {sound}
        </span>
      )}
      {suggestions.length > 0 && (
        <datalist id={listId}>
          {suggestions.map((entry) => (
            <option key={entry} value={entry} />
          ))}
        </datalist>
      )}
    </>
  );
}

function isBounded(range: NumericRange | undefined): range is { min: number; max: number } {
  return (
    range?.min !== undefined &&
    range.max !== undefined &&
    Number.isFinite(range.min) &&
    Number.isFinite(range.max)
  );
}

/** Number input, plus a slider when both bounds are finite. */
export function NumberControl({
  node,
  value,
  pointer,
  label,
  invalid,
}: ScalarProps & { node: SchemaNode & { kind: 'number' }; value: number | undefined }) {
  const { onChange } = useForm();
  const [text, setText] = useState(value === undefined ? '' : String(value));
  // Reset during render, not in an effect: a mount effect can run after the first keystroke and wipe it.
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setText(value === undefined ? '' : String(value));
  }
  const fractional = isFractional(node.numberKind);
  const range = node.range;
  const commit = (raw: string) => {
    const parsed = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(parsed)) return;
    onChange(pointer, parsed, { coalesce: typingKey(pointer) });
  };
  return (
    <div className="flex min-w-0 items-center gap-2">
      <input
        type="number"
        aria-label={label}
        aria-invalid={invalid}
        className={inputClass}
        step={fractional ? 'any' : 1}
        min={range?.min}
        max={range?.max}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          commit(event.target.value);
        }}
      />
      {isBounded(range) && (
        <input
          type="range"
          aria-label={`${label} slider`}
          className="min-w-16 flex-1 accent-accent"
          min={range.min}
          max={range.max}
          step={fractional ? (range.max - range.min) / 100 : 1}
          value={value ?? range.min}
          onChange={(event) => {
            setText(event.target.value);
            commit(event.target.value);
          }}
        />
      )}
    </div>
  );
}

/** Toggle switch. */
export function BooleanControl({
  value,
  pointer,
  label,
  invalid,
}: ScalarProps & { value: boolean | undefined }) {
  const { onChange } = useForm();
  const checked = value === true;
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      aria-invalid={invalid}
      onClick={() => onChange(pointer, !checked)}
      className={
        'relative inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full border border-border ' +
        (checked ? 'bg-accent' : 'bg-bg')
      }
    >
      <span
        aria-hidden
        className={
          'inline-block size-3 rounded-full bg-panel shadow transition-transform ' +
          (checked ? 'translate-x-3' : 'translate-x-0.5')
        }
      />
    </button>
  );
}

/** One choice of a select or segmented control. */
export interface Choice {
  value: string | number | boolean;
  label: string;
  desc?: string;
}

/** Whether `current` selects `choice`, accepting a `minecraft:` prefix on strings. */
function matches(choice: Choice['value'], current: Json | undefined): boolean {
  if (choice === current) return true;
  return (
    typeof choice === 'string' && typeof current === 'string' && choice === stripMinecraft(current)
  );
}

/**
 * Select over fixed values; four or fewer render as a segmented control (a radio group).
 * A current value outside the choices stays visible as an extra option.
 */
export function ChoiceControl({
  choices: given,
  value,
  pointer,
  label,
  invalid,
  onPick,
  forceSelect,
}: ScalarProps & {
  choices: readonly Choice[];
  value: Json | undefined;
  /** Overrides the default edit (setting the value at `pointer`). */
  onPick?: (value: Choice['value']) => void;
  forceSelect?: boolean;
}) {
  const { onChange } = useForm();
  const plain = usePlain();
  const groupName = useId();
  // Plain (ADR 0148 D2): each value in words, its description only where it reads as words.
  const choices = !plain
    ? given
    : given.map((choice) => {
        const desc = plainHelp(choice.desc);
        return {
          value: choice.value,
          label: valueWords(choice.value),
          ...(desc === undefined ? {} : { desc }),
        };
      });
  const pick = onPick ?? ((next: Choice['value']) => onChange(pointer, next));
  const selected = choices.findIndex((choice) => matches(choice.value, value));
  if (choices.length <= 4 && forceSelect !== true && (selected >= 0 || value === undefined)) {
    return (
      <div
        role="radiogroup"
        aria-label={label}
        aria-invalid={invalid}
        className="inline-flex overflow-hidden rounded border border-border"
      >
        {choices.map((choice, index) => (
          <label
            key={String(choice.value)}
            title={choice.desc}
            className={
              'cursor-pointer px-2 py-0.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ' +
              (index === selected ? 'bg-accent text-panel' : 'bg-bg hover:bg-panel')
            }
          >
            <input
              type="radio"
              className="sr-only"
              name={groupName}
              checked={index === selected}
              onChange={() => pick(choice.value)}
            />
            {choice.label}
          </label>
        ))}
      </div>
    );
  }
  const otherValue = selected < 0 && value !== undefined ? '__other' : undefined;
  return (
    <select
      aria-label={label}
      aria-invalid={invalid}
      className={inputClass}
      value={selected >= 0 ? String(selected) : (otherValue ?? '')}
      onChange={(event) => {
        const choice = choices[Number(event.target.value)];
        if (choice !== undefined) pick(choice.value);
      }}
    >
      {selected < 0 && value === undefined && (
        <option value="" disabled>
          Choose...
        </option>
      )}
      {otherValue !== undefined && (
        <option value={otherValue} disabled>
          {plain && (typeof value === 'string' || typeof value === 'number')
            ? valueWords(value)
            : JSON.stringify(value)}{' '}
          (not allowed)
        </option>
      )}
      {choices.map((choice, index) => (
        <option key={String(choice.value)} value={String(index)} title={choice.desc}>
          {choice.label}
        </option>
      ))}
    </select>
  );
}

/** Choices of an enum node. */
export function enumChoices(node: SchemaNode & { kind: 'enum' }): Choice[] {
  return node.values.map((entry) => ({
    value: entry.value,
    label: String(entry.value),
    ...(entry.desc === undefined ? {} : { desc: entry.desc }),
  }));
}
